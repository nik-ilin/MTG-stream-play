import test from "node:test";
import assert from "node:assert/strict";
import { parse, guess, signature, plan } from "../src/cards.ts";
import { reduceRoom, lifeFor } from "../src/game.ts";
test("Cabeceras y validación", () => {
  assert.equal(guess("Edición"), "set");
  assert.equal(guess("Collector number"), "number");
  for (const qty of [0, -5, 1.2, "x"])
    assert.throws(() => parse({ name: "Test", qty }));
  assert.throws(() => parse({ name: " " }));
});
test("Importar 5000 fichas sin perder variantes", () => {
  const c = parse({ name: "Test", number: "1", set: "TST" });
  const rows = Array.from({ length: 5000 }, () => ({
    ...c,
    id: crypto.randomUUID(),
  }));
  assert.equal(plan([c], rows, "merge").rows[0].qty, 5001);
  assert.equal(plan([c], rows, "replace").rows[0].qty, 1);
  assert.equal(plan([c], rows, "separate").rows.length, 5000);
  for (const field of [
    "lang",
    "condition",
    "finish",
    "location",
    "number",
    "set",
  ])
    assert.notEqual(signature(c), signature({ ...c, [field]: "x" }));
  assert.throws(() =>
    plan([], [parse({ name: "a" }), parse({ name: "a" })], "merge"),
  );
});
test("Compensación concurrente y turno", () => {
  const move = {
    by: "a",
    kind: "counter",
    seat: 1,
    key: "Vida",
    time: 1,
    value: 5,
  };
  const r = {
    metadata: { life: 40 },
    actions: {
      a: move,
      b: { ...move, by: "b", value: -3 },
      c: { ...move, time: 2, undo: "a", value: -5 },
      d: { ...move, time: 3, undo: "a", value: -5 },
      e: { ...move, time: 4, kind: "turn" },
    },
  };
  assert.equal(reduceRoom(r).get(1, "Vida"), 37);
  assert.equal(reduceRoom(r).turn, 1);
  assert.equal(lifeFor("Brawl", 3), 30);
});
test("Radiación conjunta, sobreconsumo, fuentes, estado exclusivo y formatos anteriores", () => {
  const m = (time, kind, seat, key, value, undo = "") => ({
    by: "a",
    time,
    kind,
    seat,
    key,
    value,
    undo,
  });
  const r = {
    metadata: { life: 40, size: 6 },
    actions: {
      a: m(1, "counter", 5, "Radiación", 3),
      b: m(2, "resolveRad", 5, "Radiación", -2),
      c: m(3, "resolveRad", 5, "Radiación", -2),
      d: m(4, "marker", 1, "Monarca", 1),
      e: m(5, "marker", 2, "Monarca", 1),
      f: m(6, "combat", 5, "Daño #1 · A", 11),
      g: m(7, "counter", 5, "Daño #2 · B", 11),
    },
  };
  let state = reduceRoom(r);
  assert.equal(state.get(5, "Vida"), 27);
  assert.equal(state.get(5, "Radiación"), 1);
  assert.equal(state.get(5, "Veneno"), 0);
  assert.equal(state.get(1, "Monarca"), 0);
  assert.equal(state.get(2, "Monarca"), 1);
  assert.ok(state.ignored.has("c"));
  r.actions.h = m(8, "resolveRad", 5, "Radiación", 2, "b");
  r.actions.i = m(9, "marker", 2, "Monarca", -1, "e");
  state = reduceRoom(r);
  assert.equal(state.get(5, "Vida"), 29);
  assert.equal(state.get(5, "Radiación"), 3);
  assert.equal(state.get(1, "Monarca"), 1);
});
import { prepare } from "../src/game.ts";
test("Grupo idempotente, conflicto absoluto y compensación sobre ediciones posteriores", () => {
  const r = {
    metadata: { life: 40 },
    players: [{ uid: "a" }, { uid: "b" }],
    actions: { start: { kind: "start", seat: 0, time: 1 } },
  };
  function apply(user, seat, id, changes, undo = "") {
    const edit = prepare(r, "match", user, seat, id, new Map(changes), undo);
    if (edit) r.actions[edit.slot] = edit.move;
    return edit;
  }
  const list = [
    ["Vida", { delta: -5 }],
    ["Radiación", { delta: 2 }],
    ["Monarca", { delta: 1 }],
  ];
  const first = apply("a", 0, "1", list);
  assert.equal(apply("a", 0, "1", list), undefined);
  assert.throws(
    () => apply("a", 0, "2", [["Vida", { base: 40, delta: -1 }]]),
    /ha cambiado/,
  );
  const next = apply("b", 0, "3", [["Vida", { delta: 3 }]]);
  assert.deepEqual(next.move.changes, [
    { counter: "Vida", before: 35, after: 38, delta: 3 },
  ]);
  apply("b", 1, "4", [["Monarca", { delta: 1 }]]);
  assert.throws(() => apply("b", 0, "5", [], first.slot));
  apply("a", 0, "6", [], first.slot);
  const g = reduceRoom(r);
  assert.equal(g.get(0, "Vida"), 43);
  assert.equal(g.get(0, "Radiación"), 0);
  assert.equal(g.get(1, "Monarca"), 1);
  assert.throws(() => apply("a", 0, "7", [], first.slot));
  assert.throws(() =>
    apply("b", 1, "8", [
      ["Vida", { delta: -4 }],
      ["Veneno", { delta: -1 }],
    ]),
  );
  assert.equal(reduceRoom(r).get(1, "Vida"), 40);
});
