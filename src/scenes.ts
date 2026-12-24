import { profiles } from "./quality.ts";
export const catalogVersion = 1;
export const modes = ["Adaptive", "Random", "Manual"] as const;
export type Mode = (typeof modes)[number];
function scene(
  id: string,
  name: string,
  description: string,
  color: string,
  effects: string,
  primary: string,
  secondary: string,
) {
  const tags = primary.split("|");
  return {
    id,
    name,
    description,
    color,
    thumbnail: "/thumbs/" + id + ".webp",
    backgroundLayers: ["/scenes/" + id + ".webp"],
    visualEffects: effects.split(" "),
    themeTags: tags,
    archetypeAffinity: Object.fromEntries([
      ...secondary.split("|").map((x) => [x, 0.45]),
      ...tags.map((x) => [x, 1]),
    ]) as Record<string, number>,
    qualityProfiles: profiles,
    fallbackBackground: "radial-gradient(ellipse," + color + "38,#061312)",
    assetCredits:
      "MTG Companion · original generado con ImageGen · " + id + ".webp",
  };
}
export const catalog = [
  scene(
    "forest",
    "Dark Forest",
    "Claro nocturno",
    "#ffee82",
    "rays leaves",
    "Tribal",
    "Elves|Ramp",
  ),
  scene(
    "ruins",
    "Ancient Ruins",
    "Piedra y polvo",
    "#ffe1ae",
    "rays cloud",
    "Combo",
    "Equipment|Exile",
  ),
  scene(
    "waste",
    "Radioactive Wasteland",
    "Reactor abandonado",
    "#d0ff42",
    "bolt cloud",
    "Radiation|Poison|Infect|Toxic|Mutants|Proliferate",
    "Mill|+1/+1 Counters",
  ),
  scene(
    "inferno",
    "Infernal Realm",
    "Caldera demoníaca",
    "#ff6030",
    "heat lava",
    "Demons|Burn",
    "Sacrifice|Aggro",
  ),
  scene(
    "water",
    "Water Temple",
    "Espejos de agua",
    "#83eaff",
    "water ring",
    "Control",
    "Merfolk|Enchantments",
  ),
  scene(
    "necropolis",
    "Necropolis",
    "Criptas bajo la luna",
    "#95efdb",
    "cloud torch",
    "Zombies|Reanimator|Graveyard",
    "Vampires|Sacrifice|Aristocrats",
  ),
  scene(
    "blood",
    "Blood Cathedral",
    "Vidrieras carmesí",
    "#ff5140",
    "torch rays",
    "Vampires|Aristocrats|Sacrifice",
    "Lifegain|Zombies|Angels",
  ),
  scene(
    "archives",
    "Forgotten Archives",
    "Biblioteca de runas",
    "#72bfff",
    "runes water",
    "Mill|Control",
    "Spellslinger|Graveyard|Radiation",
  ),
  scene(
    "forge",
    "Infernal Forge",
    "Canales de lava",
    "#ff8520",
    "lava heat",
    "Dragons|Burn",
    "Artifacts|Goblins|Aggro",
  ),
  scene(
    "grove",
    "Ancient Grove",
    "Bosque esmeralda",
    "#caff72",
    "leaves rays",
    "Elves|Ramp|Landfall|+1/+1 Counters",
    "Tokens|Tribal",
  ),
  scene(
    "sanctum",
    "Celestial Sanctum",
    "Mármol entre nubes",
    "#ffdf97",
    "rays cloud",
    "Angels|Lifegain|Enchantments|Aura",
    "Voltron|Vampires",
  ),
  scene(
    "void",
    "The Eternal Void",
    "Monolitos astrales",
    "#c492ff",
    "portal cloud",
    "Eldrazi|Exile",
    "Control",
  ),
  scene(
    "abyss",
    "Abyssal Depths",
    "Ciudad sumergida",
    "#67ffff",
    "fish rays",
    "Merfolk|Sea monsters",
    "Control",
  ),
  scene(
    "workshop",
    "Arcane Workshop",
    "Cristales y engranajes",
    "#5ffaff",
    "gear torch",
    "Artifacts|Treasure|Energy|Combo",
    "Spellslinger|Equipment",
  ),
  scene(
    "storm",
    "Storm Citadel",
    "Tormenta sobre la fortaleza",
    "#b2bfff",
    "bolt cloud",
    "Spellslinger|Storm",
    "Artifacts|Control",
  ),
  scene(
    "kingdom",
    "War-Torn Kingdom",
    "Campo de asedio",
    "#ffc482",
    "torch banner",
    "Soldiers|Goblins|Aggro|Tokens|Equipment|Voltron|Humans|Knights",
    "Vampires|Tribal",
  ),
];
export const scenes = Object.fromEntries(catalog.map((s) => [s.id, s.name]));
export function rank(scores: Record<string, number>[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const s of catalog)
    result[s.id] =
      scores.reduce((total, row) => {
        let sum = 0,
          dot = 0;
        for (const [k, v] of Object.entries(row)) {
          sum += v;
          dot += v * (s.archetypeAffinity[k] ?? 0);
        }
        return total + (sum ? dot / sum : 0);
      }, 0) / Math.max(1, scores.length);
  return result;
}
export function pick(
  mode: Mode,
  manual: string,
  votes: Record<string, number>[],
  participants: number,
  recent: string[],
  random: number,
) {
  const rows = votes.filter((row) => Object.values(row).some((x) => x > 0));
  const confidence = rows.length / participants;
  const candidates = catalog.map((s) => ({
    id: s.id,
    score: rows.reduce(
      (n, row) => n + (row[s.id] || 0) / Math.max(...Object.values(row)),
      0,
    ),
  }));
  const max = Math.max(...candidates.map((x) => x.score));
  if (mode === "Manual" && Object.hasOwn(scenes, manual))
    return { id: manual, confidence };
  if (!max || mode === "Random")
    return { id: catalog[Math.floor(random * catalog.length)].id, confidence };
  const top = candidates
    .filter((x) => x.score >= max * (0.68 + 0.12 * confidence))
    .map((x) => ({
      ...x,
      weight:
        (x.score / max) ** (1 + confidence * 2) *
        (recent.includes(x.id) ? 0.61 : 1),
    }));
  let cursor = random * top.reduce((n, x) => n + x.weight, 0);
  return {
    id: (top.find((x) => (cursor -= x.weight) <= 0) ?? top[0]).id,
    confidence,
  };
}
