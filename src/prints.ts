import type { Card } from "./model.ts";
export type ImageUris = { normal?: string; large?: string; small?: string };
export type PrintData = {
  id: string;
  oracleId?: string;
  printedName?: string;
  setName: string;
  imageUris?: ImageUris;
  cardFaces: { name: string; imageUris?: ImageUris; oracleId?: string }[];
  scryfallUri?: string;
  metadataUpdatedAt: string;
  alternate: boolean;
  finishes: string[];
  prices: string[];
};
export function metadata(c: Card): PrintData | undefined {
  if (!c.metadata) return;
  try {
    return JSON.parse(c.metadata);
  } catch {
    return;
  }
}
export function visualKey(c: Card) {
  const key =
    c.scryfall ||
    (c.set && c.number
      ? JSON.stringify([c.name, c.set, c.number, c.image])
      : c.id);
  return JSON.stringify([key.toLowerCase(), c.lang.toLowerCase(), c.finish]);
}
export type Identifier =
  { id: string } | { set: string; collector_number: string };
export function identifiers(c: Card): Identifier[] {
  const out: Identifier[] = [];
  if (c.scryfall) out.push({ id: c.scryfall.toLowerCase() });
  if (c.set && c.number)
    out.push({
      set: c.set.toLowerCase(),
      collector_number: c.number.toLowerCase(),
    });
  return out;
}
export const batchSize = 75;
export function pendingGroups(cards: Card[]) {
  const groups = new Map<string, Card[]>();
  for (const c of cards) {
    if (c.image && c.metadata) continue;
    const key = identifiers(c)[0];
    if (!key) continue;
    const k = JSON.stringify(key);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(c);
  }
  return groups;
}
export function batches<T>(items: T[]) {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize)
    result.push(items.slice(i, i + batchSize));
  return result;
}
