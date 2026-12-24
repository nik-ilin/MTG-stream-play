import test from "node:test";
import assert from "node:assert/strict";
import { analyze, vote, leaders } from "../src/analysis.ts";
import { catalog, pick } from "../src/scenes.ts";
import { Adaptive } from "../src/quality.ts";
import { blank } from "../src/model.ts";
const profile = (commander = "", type = "", text = "") =>
  analyze({ commander, rev: 1, items: { a: { n: 12, name: "A" } } }, [
    { ...blank, id: "a", name: "A", type, text },
  ]);
test("Known and partner commanders", () => {
  for (const [name, tag] of [
    ["The Wise Mothman", "Radiation"],
    ["Wilhelt, the Rotcleaver", "Zombies"],
    ["Edgar Markov", "Vampires"],
    ["Krenko, Mob Boss", "Goblins"],
    ["Atraxa, Praetors’ Voice", "Proliferate"],
  ]) {
    const p = profile(name);
    assert.equal(p.primaryArchetype, tag);
    assert.equal(p.confidence, 30);
  }
  assert.equal(leaders("Wilhelt, the Rotcleaver,Edgar Markov").length, 2);
  const p = profile(
    "Atraxa, Praetors’ Voice",
    "Creature — Mutant",
    "Toxic 2. Proliferate.",
  );
  assert.ok(
    p.affinityScores.Poison &&
      p.affinityScores.Proliferate &&
      p.affinityScores.Mutants,
  );
  assert.equal(profile().primaryArchetype, "Unknown");
});
test("Oracle context, card types and manual override", () => {
  const a = profile(
    "",
    "Instant",
    "Remove a counter. Exile target Zombie card from a graveyard.",
  );
  for (const k of ["Mill", "Poison", "Zombies", "Treasure"])
    assert.equal(a.affinityScores[k], undefined);
  const b = profile(
    "",
    "Creature — Zombie",
    "Target player mills two cards. Create a Treasure token.",
  );
  assert.ok(
    b.affinityScores.Zombies &&
      b.affinityScores.Mill &&
      b.affinityScores.Treasure,
  );
  assert.equal(vote({ ...b, manualOverride: ["Elves"] }, "").grove, 100);
});
test("Affinity pairs, confidence, random and manual", () => {
  for (const [a, b, targets] of [
    ["Zombies", "Vampires", "necropolis blood"],
    ["Artifacts", "Spellslinger", "workshop storm"],
    ["Elves", "Landfall", "grove"],
    ["Eldrazi", "Exile", "void"],
    ["Radiation", "Mill", "waste archives"],
    ["Angels", "Vampires", "sanctum blood"],
  ]) {
    const rows = [a, b].map((x) => vote(profile(), x));
    for (const r of [0, 0.5, 0.999])
      assert.ok(
        targets.split(" ").includes(pick("Adaptive", "", rows, 2, [], r).id),
      );
    assert.equal(pick("Adaptive", "", rows, 4, [], 0).confidence, 0.5);
  }
  assert.equal(pick("Manual", "void", [], 4, [], 0).id, "void");
  assert.equal(pick("Random", "", [], 4, [], 0.999).id, catalog.at(-1).id);
  assert.equal(pick("Adaptive", "", [], 2, [], 0).confidence, 0);
});
test("Auto waits before restoring detail", () => {
  const a = new Adaptive(2);
  for (let i = 0; i < 200; i++) a.observe(40);
  assert.equal(a.level, 0);
  for (let i = 0; i < 300; i++) a.observe(16);
  assert.equal(a.level, 0);
  for (let i = 0; i < 1800; i++) a.observe(16);
  assert.equal(a.level, 2);
});
