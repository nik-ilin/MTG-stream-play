import { local, type Library } from "./store";
import { cloud } from "./firebase";
import {
  batches,
  identifiers,
  metadata,
  pendingGroups,
  type ImageUris,
  type PrintData,
  type Identifier,
} from "./prints";
import { norm } from "./cards";
import type { Card } from "./model";
import { useSyncExternalStore } from "react";
type Print = {
  id: string;
  oracle_id?: string;
  printed_name?: string;
  set_name: string;
  finishes: string[];
  variation?: boolean;
  full_art?: boolean;
  promo?: boolean;
  frame_effects?: string[];
  image_uris?: ImageUris;
  scryfall_uri: string;
  name: string;
  set: string;
  collector_number: string;
  rarity: string;
  colors?: string[];
  color_identity: string[];
  mana_cost?: string;
  cmc: number;
  type_line: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  lang: string;
  prices: { eur: string | null; eur_foil: string | null };
  card_faces?: Print[];
};
const images = (v?: ImageUris) =>
  v ? { normal: v.normal, large: v.large, small: v.small } : undefined;
function convert(x: Print) {
  const info: PrintData = {
    id: x.id,
    oracleId: x.oracle_id,
    printedName: x.printed_name,
    setName: x.set_name,
    imageUris: images(x.image_uris),
    cardFaces:
      x.card_faces?.map((f) => ({
        name: f.name,
        imageUris: images(f.image_uris),
        oracleId: f.oracle_id,
      })) ?? [],
    scryfallUri: x.scryfall_uri,
    metadataUpdatedAt: new Date().toISOString(),
    alternate: !!(
      x.variation ||
      x.full_art ||
      x.promo ||
      x.frame_effects?.some((v) => ["showcase", "extendedart"].includes(v))
    ),
    finishes: x.finishes,
    prices: [x.prices.eur ?? "", x.prices.eur_foil ?? ""],
  };
  return {
    name: x.name,
    scryfall: x.id,
    image: x.image_uris?.normal ?? x.card_faces?.[0]?.image_uris?.normal ?? "",
    metadata: JSON.stringify(info),
    set: x.set,
    number: x.collector_number,
    rarity: x.rarity,
    color: x.colors?.join("") || "C",
    identity: x.color_identity.join("") || "C",
    mana:
      x.mana_cost ?? x.card_faces?.map((f) => f.mana_cost).join(" // ") ?? "",
    mv: String(x.cmc),
    type: x.type_line,
    text:
      x.oracle_text ?? x.card_faces?.map((f) => f.oracle_text).join("\n") ?? "",
    power: x.power ?? "",
    toughness: x.toughness ?? "",
    lang: x.lang,
    price: info.prices[0],
    foilPrice: info.prices[1],
    source: "Scryfall",
    quoted: info.metadataUpdatedAt.slice(0, 10),
  };
}
type Result = ReturnType<typeof convert>;
type Page = { cards: Result[]; more: boolean };
function owned(c: Card): Result {
  const {
    name,
    scryfall,
    image,
    metadata: details,
    set,
    number,
    rarity,
    color,
    identity,
    mana,
    mv,
    type,
    text,
    power,
    toughness,
    lang,
  } = c;
  const info = metadata(c)!;
  return {
    name,
    scryfall,
    image,
    metadata: details,
    set,
    number,
    rarity,
    color,
    identity,
    mana,
    mv,
    type,
    text,
    power,
    toughness,
    lang,
    price: info.prices?.[0] ?? "",
    foilPrice: info.prices?.[1] ?? "",
    source: "Scryfall",
    quoted: info.metadataUpdatedAt?.slice(0, 10) ?? "",
  };
}
const inflight = new Map<string, Promise<Page>>();
let chain = Promise.resolve(),
  blocked = 0;
async function request(path: string, signal: AbortSignal, ids?: Identifier[]) {
  const body = ids ? JSON.stringify({ identifiers: ids }) : undefined,
    key = path + (body ?? "");
  const existing = inflight.get(key);
  if (existing && !signal.aborted) return existing;
  const task = chain.then(async () => {
    signal.throwIfAborted();
    if (Date.now() < blocked)
      throw Error(
        "Scryfall en pausa. Reanuda después de " +
          new Date(blocked).toLocaleTimeString(),
      );
    const r = await fetch("https://api.scryfall.com/" + path, {
      method: ids ? "POST" : "GET",
      signal,
      body,
      headers: {
        Accept: "application/json",
        ...(ids ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (r.status === 429) {
      blocked =
        Date.now() +
        1000 * Math.max(30, Number(r.headers.get("Retry-After")) || 30);
      throw Error(
        "Scryfall 429 · pausa hasta " + new Date(blocked).toLocaleTimeString(),
      );
    }
    if (!r.ok)
      throw Error(
        r.status === 404 ? "Sin coincidencias" : "Scryfall " + r.status,
      );
    const raw = await r.json();
    const result = {
      cards: (raw.data as Print[]).map(convert),
      more: Boolean(raw.has_more),
    };
    const tx = (await local).transaction("cache", "readwrite");
    for (const x of result.cards) {
      const data: PrintData = JSON.parse(x.metadata);
      for (const name of [
        x.name,
        data.printedName,
        ...data.cardFaces.map((face) => face.name),
      ])
        if (name) void tx.store.put(x, "name/" + norm(name) + "/" + x.scryfall);
      for (const k of [
        { id: x.scryfall },
        { set: x.set, collector_number: x.number.toLowerCase() },
      ])
        void tx.store.put(x, "print/" + JSON.stringify(k) + "/" + x.lang);
    }
    if (!ids) void tx.store.put({ result, at: Date.now() }, path);
    await tx.done;
    return result;
  });
  chain = task
    .catch(() => {})
    .then(() => new Promise<void>((resolve) => setTimeout(resolve, 560)));
  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}
export async function search(
  q: string,
  page: number,
  cards: Card[],
  signal: AbortSignal,
  force = false,
): Promise<Page> {
  const term = norm(q);
  if (!force && page === 1) {
    const matches = cards.filter(
      (c) =>
        c.scryfall &&
        c.image &&
        metadata(c) &&
        [
          c.name,
          metadata(c)?.printedName ?? "",
          ...(metadata(c)?.cardFaces?.map((f) => f.name) ?? []),
        ].some((x) => norm(x) === term),
    );
    if (matches.length)
      return {
        cards: [
          ...new Map(matches.map((c) => [c.scryfall, owned(c)])).values(),
        ],
        more: false,
      };
  }
  if (!force && page === 1) {
    const prefix = "name/" + term + "/";
    const hits = await (
      await local
    ).getAll("cache", IDBKeyRange.bound(prefix, prefix + "\uffff"), 175);
    if (hits.length) return { cards: hits, more: false };
  }
  const path =
    "cards/search?unique=prints&order=released&page=" +
    page +
    "&q=" +
    encodeURIComponent(q.trim());
  const cached = await (await local).get("cache", path);
  if (
    !force &&
    cached &&
    (!navigator.onLine || Date.now() - cached.at < 86400000)
  )
    return cached.result;
  return request(path, signal);
}
const listeners = new Set<() => void>();
let status = { owner: "", message: "", running: false };
let controller: AbortController | undefined;
function notify(message: string, running = true) {
  status = { ...status, message, running };
  listeners.forEach((f) => f());
}
export function useJob() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => status,
  );
}
export function cancelJob() {
  controller?.abort();
}
export async function enrich(lib: Library, rows = lib.cards) {
  if (status.running) return;
  const groups = pendingGroups(rows);
  if (!groups.size) return;
  status.owner = lib.uid;
  controller = new AbortController();
  const { signal } = controller;
  const check = () => {
    signal.throwIfAborted();
    if (
      (cloud?.auth.currentUser?.isAnonymous
        ? ""
        : cloud?.auth.currentUser?.uid || "") !== lib.uid
    )
      throw Error("Cambio de sesión");
  };
  const known = new Map<string, Result>();
  for (const c of lib.cards)
    if (c.metadata && c.image)
      for (const k of identifiers(c))
        known.set(JSON.stringify(k) + "/" + c.lang, owned(c));
  let done = 0,
    updated = 0;
  notify("Identificando " + groups.size + " impresiones…");
  try {
    const db = await local;
    for (const batch of batches([...groups])) {
      check();
      const needed: Identifier[] = [];
      for (const [key, list] of batch) {
        for (const c of list) {
          const k = key + "/" + c.lang;
          if (!known.has(k)) {
            const hit = await db.get("cache", "print/" + k);
            if (hit) known.set(k, hit);
          }
        }
        if (list.some((c) => !known.has(key + "/" + c.lang)))
          needed.push(JSON.parse(key));
      }
      if (needed.length) {
        const page = await request("cards/collection", signal, needed);
        for (const hit of page.cards)
          for (const k of [
            { id: hit.scryfall },
            { set: hit.set, collector_number: hit.number.toLowerCase() },
          ])
            known.set(JSON.stringify(k) + "/" + hit.lang, hit);
      }
      const writes: Card[] = [];
      for (const [key, list] of batch)
        for (const c of list) {
          const x = known.get(key + "/" + c.lang);
          if (!x || !x.image) continue;
          const print: PrintData = JSON.parse(x.metadata);
          const names = [
            x.name,
            print.printedName ?? "",
            ...print.cardFaces.map((face) => face.name),
          ];
          if (!c.scryfall && !names.some((name) => norm(name) === norm(c.name)))
            continue;
          const { foilPrice, ...fields } = x;
          const price =
            c.finish === "foil"
              ? foilPrice
              : c.finish === "etched"
                ? ""
                : x.price;
          writes.push({
            ...c,
            ...fields,
            price: c.price || price,
            source: c.price ? c.source : x.source,
            quoted: c.price ? c.quoted : x.quoted,
          });
        }
      for (let i = 0; i < writes.length; i += 200) {
        check();
        const part = writes.slice(i, i + 200);
        await lib.write("collection", part);
        updated += part.length;
      }
      done += batch.length;
      notify("Scryfall · " + done + " / " + groups.size);
    }
    notify("Scryfall · " + updated + " fichas completadas", false);
  } catch (e) {
    notify(signal.aborted ? "Identificación cancelada" : String(e), false);
  }
}
