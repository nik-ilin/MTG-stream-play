export function scan(
  collector: string,
  lang: string,
  overrides: Record<string, unknown> = {},
) {
  const languageIds: Record<string, string> = {
    en: "1",
    es: "2",
    ja: "3",
    zht: "4",
  };
  return {
    object: "card",
    id:
      "12345678-1111-2222-3333-" +
      collector.padStart(11, "0").replace("a", "9") +
      languageIds[lang],
    oracle_id: "same-card",
    illustration_id: "art-" + collector,
    name: "Test card",
    set: "tst",
    collector_number: collector,
    set_name: "Test",
    lang,
    image_status: "highres_scan",
    image_uris: {
      normal: "https://cards.scryfall.io/" + collector + "/" + lang,
    },
    finishes: ["nonfoil", "foil", "etched"],
    rarity: "rare",
    color_identity: ["R"],
    type_line: "Creature",
    cmc: 2,
    prices: { eur: "1", eur_foil: "2" },
    ...overrides,
  };
}
