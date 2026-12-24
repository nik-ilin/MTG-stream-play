import type { Card, Deck } from "./model.ts";
import { rank } from "./scenes.ts";
export const version = 1;
export const weights = { leader: 0.35, list: 0.55, color: 0.1 };
export type Profile = {
  analysisVersion: number;
  analyzedAt: number;
  primaryArchetype: string;
  secondaryArchetypes: string[];
  affinityScores: Record<string, number>;
  confidence: number;
  deckRevision: string;
  manualOverride: string[];
};
const tribes: Record<string, string> = {
  Zombie: "Zombies",
  Vampire: "Vampires",
  Elf: "Elves",
  Dragon: "Dragons",
  Angel: "Angels",
  Eldrazi: "Eldrazi",
  Merfolk: "Merfolk",
  Demon: "Demons",
  Soldier: "Soldiers",
  Human: "Humans",
  Knight: "Knights",
  Mutant: "Mutants",
  Goblin: "Goblins",
  Kraken: "Sea monsters",
  Leviathan: "Sea monsters",
  Serpent: "Sea monsters",
};
const rules: Record<string, RegExp> = {
  Tokens: /\bcreate(?:s)?\b[^.]{0,100}\btokens?\b/i,
  Aristocrats: /whenever .*?(dies|sacrifice).*?(loses?|gain|damage)/i,
  Sacrifice:
    /\bsacrifice (?:a|an|another|two|one|x|any number of) (?:other )?(?:artifact|creature|permanent|token)/i,
  Reanimator:
    /return [^.]*creature[^.]*from [^.]*graveyard[^.]*battlefield|put [^.]*creature[^.]*graveyard onto the battlefield/i,
  Graveyard:
    /\b(flashback|dredge|escape|unearth|delve|surveil)\b|cards? in your graveyard|cast [^.]* from your graveyard/i,
  Mill: /\bmills?(?:ed|ing)?\b|top [^.]*librar(?:y|ies)[^.]*into [^.]*graveyard/i,
  Poison: /\b(gets?|give|put)\b[^.]{0,60}poison counters?|\b(infect|toxic)\b/i,
  Infect: /\binfect\b/i,
  Toxic: /\btoxic \d/i,
  Radiation: /\brad counters?\b/i,
  Proliferate: /\bproliferate\b/i,
  "+1/+1 Counters": /\+1\/\+1 counters?/i,
  Energy: /\{E\}|energy counters?/i,
  Lifegain: /\bgains? (?:\d+|x|that much)? ?life\b|\blifelink\b/i,
  Burn: /deals? [^.]*damage to (?:any target|each opponent|target player|each player)/i,
  Control:
    /counter target|destroy all|exile all|return all [^.]*hand|can't (?:attack|cast)/i,
  Ramp: /search [^.]*land[^.]*battlefield|play an additional land|:\s*add (?:\{|one|two|three)/i,
  Landfall: /landfall|whenever a land enters/i,
  Spellslinger:
    /instant or sorcery|noncreature spell|copy target (?:instant|spell)|\bprowess\b/i,
  Storm: /\bstorm\b|for each spell [^.]*this turn/i,
  Voltron:
    /equipped creature gets|enchanted creature gets|commander creatures you own get/i,
  Treasure: /create[^.]*treasure tokens?/i,
  Exile: /cast [^.]*exile|play [^.]*exile|whenever [^.]*exile|exile the top/i,
  Combo:
    /untap (?:all|another|target)|copy target (?:triggered|activated)|win the game/i,
  Aggro: /\bhaste\b|additional combat|whenever [^.]*attacks/i,
  Tribal: /creature type of your choice|choose a creature type/i,
};
export const archetypes = [
  ...new Set([
    ...Object.values(tribes),
    "Artifacts",
    "Enchantments",
    "Equipment",
    "Aura",
    ...Object.keys(rules),
    "Unknown",
  ]),
];
const known: Record<string, string[]> = {
  "the wise mothman": ["Radiation", "Mill", "Mutants", "+1/+1 Counters"],
  "edgar markov": ["Vampires", "Tokens", "Aggro"],
  "wilhelt, the rotcleaver": ["Zombies", "Tokens", "Sacrifice"],
  "krenko, mob boss": ["Goblins", "Tokens", "Aggro"],
  "atraxa, praetors' voice": ["Proliferate"],
};
const norm = (s: string) => s.toLowerCase().replaceAll("’", "'").trim();
export function leaders(s: string, cards: Card[] = []) {
  const names = [...Object.keys(known), ...cards.map((c) => norm(c.name))]
    .filter((x) => x.includes(","))
    .sort((a, b) => b.length - a.length);
  let rest = norm(s);
  const result: string[] = [];
  while (rest) {
    const name =
      names.find((n) => rest === n || rest.startsWith(n + ",")) ??
      rest.split(",")[0];
    if (name) result.push(name);
    rest = rest.slice(name.length + 1).trim();
  }
  return result;
}
function signals(c: Card) {
  const out = new Set<string>();
  const type = c.type.split(" // ").join(" ");
  const words = type.split(/[\s—]+/);
  if (words.includes("Land") && !c.text.match(/landfall/i)) return out;
  for (const word of words)
    if (Object.hasOwn(tribes, word)) out.add(tribes[word]);
  for (const k of ["Artifact", "Enchantment", "Equipment", "Aura"])
    if (words.includes(k))
      out.add(k === "Artifact" || k === "Enchantment" ? k + "s" : k);
  for (const [key, re] of Object.entries(rules))
    if (re.test(c.text)) out.add(key);
  return out;
}
export function analyze(
  d: Pick<Deck, "commander" | "items" | "rev">,
  cards: Card[],
  manual: string[] = [],
  now = Date.now(),
): Profile {
  const by = new Map(cards.map((c) => [c.id, c])),
    names = leaders(d.commander, cards);
  const lead: Record<string, number> = {},
    hits: Record<string, number> = {},
    scores: Record<string, number> = {};
  let total = 0,
    covered = 0,
    colors = "";
  names.forEach((name, i) => {
    const c = cards.find((x) => norm(x.name) === name);
    if (c) colors += c.identity;
    for (const k of [
      ...(Object.hasOwn(known, name) ? known[name] : []),
      ...(c ? signals(c) : []),
    ])
      lead[k] = Math.max(lead[k] ?? 0, i ? 0.75 : 1);
  });
  for (const [id, x] of Object.entries(d.items)) {
    const c = by.get(id);
    total += x.n;
    if (!c || !(c.type || c.text)) continue;
    covered += x.n;
    if (names.includes(norm(c.name))) continue;
    for (const k of signals(c)) hits[k] = (hits[k] ?? 0) + x.n;
    if (/\b(Instant|Sorcery)\b/.test(c.type))
      hits.Spellslinger = (hits.Spellslinger ?? 0) + 0.34 * x.n;
  }
  if (hits.Sacrifice && hits.Tokens)
    hits.Aristocrats =
      (hits.Aristocrats || 0) + Math.min(hits.Sacrifice, hits.Tokens) * 0.6;
  if (hits.Treasure)
    hits.Artifacts = (hits.Artifacts || 0) + hits.Treasure * 0.35;
  const tint: Record<string, string> = {
    Vampires: "B",
    Zombies: "B",
    Mill: "U",
    Control: "U",
    Ramp: "G",
    Elves: "G",
    Burn: "R",
    Angels: "W",
    Lifegain: "W",
  };
  for (const k of new Set([...Object.keys(lead), ...Object.keys(hits)])) {
    const density = Math.min(1, (hits[k] || 0) / Math.max(5, total * 0.18));
    if (!lead[k] && density < 0.15) continue;
    scores[k] = +(
      weights.leader * (lead[k] || 0) +
      weights.list * density +
      (tint[k] && colors.includes(tint[k]) ? weights.color : 0)
    ).toFixed(3);
  }
  const sorted = Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
  const primary = sorted[0] ?? "Unknown";
  return {
    analysisVersion: version,
    analyzedAt: now,
    primaryArchetype: primary,
    secondaryArchetypes: sorted
      .slice(1)
      .filter((k) => scores[k] >= scores[primary] * 0.42)
      .slice(0, 5),
    affinityScores: scores,
    confidence: sorted.length
      ? Math.min(
          95,
          Math.round(
            (Object.keys(lead).length ? 30 : 0) +
              (70 * covered) / Math.max(99, total),
          ),
        )
      : 0,
    deckRevision: String(d.rev + 1),
    manualOverride: manual,
  };
}
export function vote(profile: Profile, theme: string) {
  const keys = theme ? [theme] : profile.manualOverride;
  const vector = rank([
    keys.length
      ? Object.fromEntries(keys.map((k) => [k, 1]))
      : profile.affinityScores,
  ]);
  const best = Math.max(...Object.values(vector));
  return Object.fromEntries(
    Object.entries(vector)
      .filter(([, n]) => n > 0 && n >= best * 0.45)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, n]) => [id, Math.round((n / best) * 100)]),
  );
}
