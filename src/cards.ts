import { blank, id, type Card, type Field } from "./model.ts";
export const labels = {
  name: "Nombre",
  qty: "Cantidad",
  set: "Edición",
  number: "Número de coleccionista",
  scryfall: "Scryfall ID",
  metadata: "Metadatos Scryfall",
  image: "Imagen de Scryfall",
  rarity: "Rareza",
  color: "Color",
  identity: "Identidad de color",
  mana: "Coste de maná",
  mv: "Valor de maná",
  type: "Tipo",
  text: "Habilidades",
  power: "Fuerza",
  toughness: "Resistencia",
  lang: "Idioma",
  condition: "Estado",
  finish: "Acabado",
  price: "Precio EUR",
  source: "Fuente",
  quoted: "Fecha de precio",
  location: "Ubicación",
  date: "Adquisición",
  notes: "Notas",
  added: "Alta",
};
export type Column = keyof typeof labels;
export const columns = Object.keys(labels) as Column[];
const aliases: Partial<Record<Column, string>> = {
  name: "card name|carta|nombre de carta",
  qty: "count|quantity|copias|cantidad de copias",
  set: "set code|edition|expansion",
  number: "collector number|numero",
  identity: "color identity",
  mana: "mana cost",
  mv: "cmc|mana value",
  type: "type line|tipo de carta",
  text: "oracle text|abilities",
  lang: "language",
  condition: "estado de conservacion",
  finish: "foil",
  price: "precio|eur|price eur",
  location: "ubicacion fisica",
  date: "fecha de adquisicion|acquisition date",
  scryfall: "scryfall_id",
};
export const norm = (x: string) =>
  x
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
export const guess = (header: string) =>
  columns.find((k) =>
    [k, norm(labels[k]), ...(aliases[k]?.split("|") ?? [])].includes(
      norm(header),
    ),
  ) ?? "";
export function parse(row: Partial<Record<Column, unknown>>): Card {
  const c = { ...blank, id: id(), rev: 0, qty: Number(row.qty ?? 1) };
  for (const k of Object.keys(blank) as Field[])
    if (row[k] != null) c[k] = String(row[k]).trim();
  c.finish = norm(c.finish);
  if (["1", "true", "si", "yes"].includes(c.finish)) c.finish = "foil";
  if (["0", "false", "no", "non-foil", ""].includes(c.finish))
    c.finish = "nonfoil";
  c.price = c.price.replace(",", ".");
  if (!c.name || c.name.length > 200 || !/[\p{L}\p{N}]/u.test(c.name))
    throw Error("Nombre inválido");
  if (!Number.isInteger(c.qty) || c.qty < 1 || c.qty > 1000000)
    throw Error("Cantidad inválida");
  if ([c.price, c.mv].some((v) => v && (!Number.isFinite(+v) || +v < 0)))
    throw Error("Precio o maná inválido");
  if (!["foil", "etched", "nonfoil"].includes(c.finish))
    throw Error("Acabado desconocido");
  if (c.image && !/^https:\/\/cards\.scryfall\.io\//.test(c.image))
    throw Error("URL de imagen incorrecta");
  if (c.scryfall && !/^[a-f0-9-]{36}$/i.test(c.scryfall))
    throw Error("ID Scryfall inválido");
  if (c.metadata) {
    const data = JSON.parse(c.metadata);
    if (
      !data ||
      typeof data !== "object" ||
      data.id !== c.scryfall ||
      typeof data.setName !== "string" ||
      !Array.isArray(data.cardFaces) ||
      data.cardFaces.some(
        (face: { name?: unknown }) => typeof face?.name !== "string",
      )
    )
      throw Error("Metadatos inválidos");
  }
  if (JSON.stringify(c).length > 19000) throw Error("Registro demasiado largo");
  c.added ||= new Date().toISOString();
  c.lang ||= "en";
  c.condition ||= "NM";
  return c;
}
export const signature = (c: Card) =>
  JSON.stringify(
    [
      c.name,
      c.set,
      c.number,
      c.scryfall,
      c.lang,
      c.finish,
      c.condition,
      c.location,
    ].map((v) => v.trim().toLowerCase()),
  );
export function plan(existing: Card[], rows: Card[], mode: string) {
  const by = new Map(existing.map((c) => [signature(c), c])),
    out = new Map<string, Card>();
  let duplicates = 0;
  for (const c of rows) {
    const k = signature(c),
      old = by.get(k);
    if (old) duplicates++;
    if (old && mode !== "separate") {
      if (!c.scryfall && (!c.set || !c.number))
        throw Error(
          "Versión ambigua de " +
            c.name +
            ". Completa edición y número o conserva por separado.",
        );
      const next =
        mode === "merge"
          ? { ...old, qty: old.qty + c.qty }
          : { ...c, id: old.id, rev: old.rev };
      if (next.qty > 1000000) throw Error("Demasiadas copias");
      by.set(k, next);
      out.set(k, next);
    } else {
      by.set(k, c);
      out.set(mode === "separate" ? c.id : k, c);
    }
  }
  return { rows: [...out.values()], duplicates };
}
