import { RAD, type Room, type Move } from "./model.ts";
export const lifeFor = (format: string, n: number) =>
  format === "Commander" ? 40 : format === "Brawl" ? (n === 2 ? 25 : 30) : 20;
export function reduceRoom(r: Room) {
  const log = Object.entries(r.actions ?? {}).sort(
    ([a, x], [b, y]) =>
      x.time - y.time ||
      (x.kind === "finish" ? Infinity : (x.seq ?? 0)) -
        (y.kind === "finish" ? Infinity : (y.seq ?? 0)) ||
      (a < b ? -1 : 1),
  );
  let scene = "forest";
  const ignored = new Set<string>();
  const markers = new Map<string, number>();
  let start = 0,
    end = 0,
    turn = 0,
    winner = -1;
  let counts = new Map<string, number>(),
    changes = new Map<string, Move>();
  const seen = new Set<string>();
  const read = (i: number, k: string) =>
    isMarker(k)
      ? Number(markers.get(k) === i)
      : (k === "Vida" ? r.metadata.life : 0) + (counts.get(i + "/" + k) ?? 0);
  const refresh = (k: string) => {
    const m = [...changes.values()]
      .reverse()
      .find(
        (x) =>
          (x.kind === "marker" && x.key === k) ||
          x.changes?.some((c) => c.counter === k),
      );
    markers.set(
      k,
      m &&
        (m.kind === "marker"
          ? m.value
          : m.changes?.find((c) => c.counter === k)?.after)
        ? m.seat
        : -1,
    );
  };
  for (const [id, m] of log) {
    if (end) break;
    switch (m.kind) {
      case "group": {
        const list = m.changes,
          old = changes.get(m.undo);
        if (
          !m.actionId ||
          seen.has(m.actionId) ||
          !Array.isArray(list) ||
          !list.length ||
          list.length > 100 ||
          !start ||
          m.playerId !== r.players[m.seat]?.uid ||
          (m.undo &&
            (!old ||
              old.by !== m.by ||
              old.seat !== m.seat ||
              old.changes?.length !== list.length)) ||
          new Set(list.map((c) => c?.counter)).size !== list.length ||
          Array.from(list).some(
            (c, i) =>
              !c ||
              !valid(c.counter, c.before, c.after, c.delta) ||
              c.before !== read(m.seat, c.counter) ||
              (m.undo &&
                (old?.changes?.[i].counter !== c.counter ||
                  (!isMarker(c.counter) && old.changes[i].delta !== -c.delta))),
          )
        ) {
          ignored.add(id);
          break;
        }
        seen.add(m.actionId);
        if (m.undo) changes.delete(m.undo);
        else changes.set(id, m);
        for (const c of list) {
          if (isMarker(c.counter)) refresh(c.counter);
          else
            counts.set(
              m.seat + "/" + c.counter,
              c.after - (c.counter === "Vida" ? r.metadata.life : 0),
            );
        }
        break;
      }
      case "scene":
        scene = m.key;
        break;
      case "start":
      case "reset":
        if (m.kind === "start" && m.battlefield) scene = m.battlefield.id;
        start = m.time;
        turn = m.seat;
        markers.clear();
        counts = new Map();
        changes = new Map();
        break;
      case "turn":
        turn = m.seat;
        break;
      case "finish":
        end = m.time;
        winner = m.seat;
        break;
      case "resolveRad":
      case "combat":
      case "marker":
      case "counter": {
        const key = m.seat + "/" + m.key;
        const n = (counts.get(key) ?? 0) + m.value;
        const old = changes.get(m.undo);
        // Reject the entire compound action on underflow, including its life delta.
        if (
          (m.undo &&
            (!old ||
              old.by !== m.by ||
              old.kind !== m.kind ||
              old.seat !== m.seat ||
              old.key !== m.key ||
              old.value !== -m.value)) ||
          ((m.key === RAD || m.key.startsWith("Daño #")) && n < 0) ||
          (m.kind === "resolveRad" &&
            (m.key !== RAD || (!m.undo && m.value > 0))) ||
          (m.kind === "combat" &&
            (!m.key.startsWith("Daño #") || (!m.undo && m.value <= 0)))
        ) {
          ignored.add(id);
          break;
        }
        if (m.undo) changes.delete(m.undo);
        else changes.set(id, m);
        if (m.kind === "marker") {
          refresh(m.key);
          break;
        }
        counts.set(key, n);
        if (m.kind === "combat" || m.kind === "resolveRad") {
          const hp = m.seat + "/Vida";
          counts.set(
            hp,
            (counts.get(hp) ?? 0) + (m.kind === "combat" ? -m.value : m.value),
          );
        }
        break;
      }
    }
  }
  return {
    log,
    start,
    end,
    turn,
    winner,
    changes,
    scene,
    ignored,
    markers,
    get: (i: number, k: string) =>
      markers.has(k)
        ? Number(markers.get(k) === i)
        : (k === "Vida" ? r.metadata.life : 0) + (counts.get(i + "/" + k) ?? 0),
  };
}
export function counters(r: Room) {
  return [
    ...new Set([
      "Vida",
      "Veneno",
      RAD,
      "Tormenta",
      "Monarca",
      "Iniciativa",
      "Energía",
      "Experiencia",
      "Commander Tax",
      ...r.metadata.custom
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      ...r.players.flatMap((p, i) =>
        (p.commander || p.name)
          .split(",")
          .map((n) => "Daño #" + (i + 1) + " · " + n.trim()),
      ),
    ]),
  ];
}
export function random(n: number) {
  let x;
  do {
    x = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (x >= 2 ** 32 - (2 ** 32 % n));
  return x % n;
}
export const duration = (ms: number) =>
  [
    Math.floor(ms / 3600000),
    Math.floor(ms / 60000) % 60,
    Math.floor(ms / 1000) % 60,
  ]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");

export type Draft = Map<string, { delta: number; base?: number }>;
export const isMarker = (key: string) =>
  key === "Monarca" || key === "Iniciativa";
function valid(k: string, b: number, a: number, d: number) {
  return (
    typeof k === "string" &&
    k.length > 0 &&
    k.length <= 140 &&
    Number.isInteger(b) &&
    Number.isInteger(d) &&
    Math.abs(d) <= 9999 &&
    a === b + d &&
    Math.abs(a) <= 999999 &&
    (k === "Vida" || a >= 0) &&
    (!isMarker(k) || a <= 1)
  );
}
export function prepare(
  room: Room,
  matchId: string,
  by: string,
  seat: number,
  actionId: string,
  draft: Draft,
  undo = "",
) {
  const g = reduceRoom(room);
  if (g.log.some(([, m]) => m.actionId === actionId)) return;
  if (!g.start || g.end) throw Error("La partida no está activa");
  const last = g.log.filter(([, m]) => m.kind === "group").at(-1);
  const original = g.changes.get(undo);
  if (
    undo &&
    (!original?.changes || original.by !== by || original.seat !== seat)
  )
    throw Error("Ya no se puede deshacer");
  const edits: Draft = original?.changes
    ? new Map(original.changes.map((c) => [c.counter, { delta: -c.delta }]))
    : draft;
  const changes = Array.from(edits, ([counter, { delta, base }]) => {
    const before = g.get(seat, counter);
    if (base !== undefined && base !== before)
      throw Error(
        counter + " ha cambiado. Revisa y confirma el valor absoluto.",
      );
    if (undo && isMarker(counter)) {
      const remaining = [...g.changes]
        .filter(([key]) => key !== undo)
        .reverse()
        .find(
          ([, x]) =>
            (x.kind === "marker" && x.key === counter) ||
            x.changes?.some((c) => c.counter === counter),
        );
      const holder = remaining?.[1];
      delta =
        Number(
          holder?.seat === seat &&
            !!(holder.kind === "marker"
              ? holder.value
              : holder.changes?.find((c) => c.counter === counter)?.after),
        ) - before;
    }
    const after = before + delta;
    if (!valid(counter, before, after, delta))
      throw Error("Cantidad fuera de rango · " + counter);
    return { counter, before, after, delta };
  });
  if (!changes.length || changes.length > 100)
    throw Error("Selecciona entre 1 y 100 cambios");
  const move: Move = {
    by,
    seat,
    actionId,
    matchId,
    playerId: room.players[seat].uid,
    seq: (last?.[1].seq ?? 0) + 1,
    previous: last?.[0] ?? "",
    kind: "group",
    changes,
    time: Date.now(),
    key: "",
    value: 0,
    undo,
  };
  return { slot: last?.[1].actionId ?? "firstEdit", move };
}
