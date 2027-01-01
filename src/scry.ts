import { local, type Library } from "./store";
import { cloud } from "./firebase";
import {
  batches,
  identifiers,
  metadata,
  pendingGroups,
  printIdentification,
  printKey,
  printLanguage,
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
  illustration_id?: string;
  image_status?: string;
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
  prices: {
    eur: string | null;
    eur_foil: string | null;
    eur_etched?: string | null;
  };
  card_faces?: Print[];
};
const images = (v?: ImageUris) =>
  v ? { normal: v.normal, large: v.large, small: v.small } : undefined;
const hasScan = (x: Print) =>
  !["missing", "placeholder"].includes(x.image_status ?? "");

function convert(x: Print) {
  const info: PrintData = {
    id: x.id,
    oracleId: x.oracle_id,
    illustrationId: x.illustration_id,
    printedName: x.printed_name,
    setName: x.set_name,
    imageUris: hasScan(x) ? images(x.image_uris) : undefined,
    cardFaces:
      x.card_faces?.map((f) => ({
        name: f.name,
        printedName: f.printed_name,
        imageUris: hasScan(x) ? images(f.image_uris) : undefined,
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
    prices: [
      x.prices.eur ?? "",
      x.prices.eur_foil ?? "",
      x.prices.eur_etched ?? "",
    ],
  };
  return {
    name: x.name,
    scryfall: x.id,
    image: info.imageUris?.normal ?? info.cardFaces[0]?.imageUris?.normal ?? "",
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
const inflight = new Map<
  string,
  { task: Promise<Page>; signal: AbortSignal }
>();
let chain = Promise.resolve(),
  blocked = 0;
class ScryfallError extends Error {
  constructor(public status: number) {
    super(status === 404 ? "Sin coincidencias" : "Scryfall " + status);
  }
}
async function request(path: string, signal: AbortSignal, ids?: Identifier[]) {
  const body = ids ? JSON.stringify({ identifiers: ids }) : undefined,
    key = path + (body ?? "");
  const existing = inflight.get(key);
  signal.throwIfAborted();
  if (existing && !existing.signal.aborted) return existing.task;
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
    if (!r.ok) throw new ScryfallError(r.status);
    const raw = await r.json();
    const result = {
      cards: (raw.object === "card"
        ? [raw as Print]
        : (raw.data as Print[])
      ).map(convert),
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
      void tx.store.put(
        x,
        "localized-print/" + printKey({ id: x.scryfall }, ""),
      );
      void tx.store.put(x, "localized-print/" + printKey(setNumber(x), x.lang));
    }
    if (path.startsWith("cards/search?"))
      void tx.store.put({ result, at: Date.now() }, path);
    await tx.done;
    return result;
  });
  chain = task
    .catch(() => {})
    .then(() => new Promise<void>((resolve) => setTimeout(resolve, 560)));
  inflight.set(key, { task, signal });
  try {
    return await task;
  } finally {
    if (inflight.get(key)?.task === task) inflight.delete(key);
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
        !metadata(c)?.referenceOnly &&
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
type SetNumber = Extract<Identifier, { set: string }>;
const setNumber = (x: Result): SetNumber => ({
  set: x.set.toLowerCase(),
  collector_number: x.number.toLowerCase(),
});
const namesMatch = (card: Card, hit: Result, info: PrintData) =>
  [
    hit.name,
    info.printedName,
    ...info.cardFaces.flatMap((face) => [face.name, face.printedName]),
    info.cardFaces.map((face) => face.printedName || face.name).join(" // "),
  ].some((name) => name && norm(name) === norm(card.name));

function sameArtwork(localized: PrintData, english: PrintData) {
  return (
    (!localized.illustrationId ||
      !english.illustrationId ||
      localized.illustrationId === english.illustrationId) &&
    (!localized.oracleId ||
      !english.oracleId ||
      localized.oracleId === english.oracleId) &&
    localized.cardFaces.length === english.cardFaces.length
  );
}

export function englishPriceIdentifier(card: Card) {
  if (card.price || printLanguage(card) !== "es") return;
  return identifiers(card).find((id): id is SetNumber => "set" in id);
}

export async function englishPriceReferences(
  ids: SetNumber[],
  signal: AbortSignal,
) {
  const db = await local;
  const references = new Map<string, PrintData>();
  const missing: SetNumber[] = [];
  for (const id of ids) {
    signal.throwIfAborted();
    const key = printKey(id, "en");
    const cached: Result | undefined = await db.get(
      "cache",
      "localized-print/" + key,
    );
    const info: PrintData | undefined =
      cached?.lang === "en" ? JSON.parse(cached.metadata) : undefined;
    if (info && Date.now() - Date.parse(info.metadataUpdatedAt) < 86400000)
      references.set(key, info);
    else missing.push(id);
  }
  if (!navigator.onLine) return references;
  for (const part of batches(missing)) {
    const keys = new Set(part.map((id) => printKey(id, "en")));
    try {
      const result = await request("cards/collection", signal, part);
      for (const hit of result.cards) {
        const key = printKey(setNumber(hit), hit.lang);
        if (keys.has(key)) references.set(key, JSON.parse(hit.metadata));
      }
    } catch {
      signal.throwIfAborted();
      // References are optional. Keep any prices already read from the cache.
      break;
    }
  }
  return references;
}

export function englishPrice(
  card: Card,
  references: ReadonlyMap<string, PrintData>,
) {
  const id = englishPriceIdentifier(card);
  const reference = id && references.get(printKey(id, "en"));
  if (!reference?.finishes.includes(card.finish)) return;
  const original = metadata(card);
  if (original && !sameArtwork(original, reference)) return;
  const index = ["nonfoil", "foil", "etched"].indexOf(card.finish);
  const price = reference.prices[index];
  if (price && Number.isFinite(Number(price)) && Number(price) >= 0)
    return Number(price);
}

function enrichCard(
  card: Card,
  exact: Result | undefined,
  english: Result | undefined,
  identified: Result | undefined,
) {
  const match = exact ?? english;
  if (!match) return "Impresión no encontrada en Scryfall";
  if (card.scryfall && card.scryfall.toLowerCase() !== match.scryfall) {
    if (
      !identified ||
      printKey(setNumber(identified), "") !== printKey(setNumber(match), "")
    )
      return "El ID de Scryfall no corresponde a la edición y número de la ficha";
  }
  const info: PrintData = JSON.parse(match.metadata);
  if (!card.scryfall && !namesMatch(card, match, info))
    return "El nombre no coincide con la edición y número de la ficha";

  const referenceOnly = !exact;
  const fallback =
    exact && !exact.image && english?.image ? english : undefined;
  const fallbackInfo: PrintData | undefined =
    fallback && JSON.parse(fallback.metadata);
  const borrow =
    fallbackInfo && sameArtwork(info, fallbackInfo) ? fallback : undefined;
  const art = exact?.image
    ? exact
    : (borrow ?? (referenceOnly ? english : undefined));
  const image = card.image || art?.image;
  if (!image)
    return "No hay imagen de esta impresión ni una alternativa inglesa compatible";

  const imageInfo: PrintData | undefined =
    (!card.image && art && JSON.parse(art.metadata)) || undefined;
  const scryfall = exact?.scryfall ?? card.scryfall;
  const details: PrintData = {
    ...info,
    id: scryfall,
    ...(referenceOnly
      ? { referenceOnly: true, printedName: undefined, scryfallUri: undefined }
      : {}),
    ...(!card.image && art && art.lang !== printLanguage(card)
      ? { imageSource: { id: art.scryfall, lang: art.lang } }
      : {}),
    imageUris:
      card.image && card.image !== match.image
        ? undefined
        : (imageInfo ?? info).imageUris,
    cardFaces: info.cardFaces.map((face, index) => ({
      ...face,
      imageUris:
        card.image && card.image !== match.image
          ? undefined
          : (imageInfo ?? info).cardFaces[index]?.imageUris,
    })),
  };
  const price =
    card.finish === "foil"
      ? match.foilPrice
      : card.finish === "nonfoil"
        ? match.price
        : "";
  const result = {
    ...card,
    scryfall,
    image,
    metadata: JSON.stringify(details),
    set: card.set || match.set,
    number: card.number || match.number,
    price: card.price || price,
    source: card.source || (!card.price && price ? match.source : ""),
    quoted: card.quoted || (!card.price && price ? match.quoted : ""),
  };
  for (const field of [
    "rarity",
    "color",
    "identity",
    "mana",
    "mv",
    "type",
    "text",
    "power",
    "toughness",
  ] as const)
    result[field] ||= match[field];
  return result;
}

export async function enrich(lib: Library, rows = lib.cards) {
  if (status.running) return;
  const pending = rows.filter((card) => !card.image || !card.metadata);
  if (!pending.length) return;
  const groups = pendingGroups(pending);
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

  let updated = 0,
    done = 0,
    terminal = "";
  const reasons = new Map<string, number>();
  const note = (reason: string, count = 1) =>
    reasons.set(reason, (reasons.get(reason) ?? 0) + count);
  const skipped = pending.filter((card) => !printIdentification(card)).length;
  if (skipped) note("Falta ID de Scryfall o edición y número", skipped);
  notify("Identificando " + groups.size + " impresiones…");
  try {
    const db = await local;
    const known = new Map<string, Result>();
    const misses = new Set<string>();
    const index = (hit: Result) => {
      known.set(printKey({ id: hit.scryfall }, ""), hit);
      known.set(printKey(setNumber(hit), hit.lang), hit);
    };
    async function lookup(id: Identifier, lang: string) {
      const key = printKey(id, lang);
      if (known.has(key)) return known.get(key);
      const cacheKey = printKey(id, "id" in id ? "" : lang);
      const hit: Result | undefined =
        (await db.get("cache", "localized-print/" + cacheKey)) ??
        (lang === "en"
          ? await db.get("cache", "print/" + cacheKey)
          : undefined);
      if (hit) index(hit);
      return known.get(key);
    }
    async function bulk(ids: Identifier[]) {
      const missing = new Map<string, Identifier>();
      for (const id of ids) {
        const lang = "id" in id ? "" : "en";
        const key = printKey(id, lang);
        if (!misses.has(key) && !(await lookup(id, lang))) missing.set(key, id);
      }
      for (const part of batches([...missing.values()])) {
        check();
        const page = await request("cards/collection", signal, part);
        page.cards.forEach(index);
      }
      for (const key of missing.keys()) if (!known.has(key)) misses.add(key);
    }
    async function localized(id: SetNumber, lang: string) {
      const cached = await lookup(id, lang);
      const key = printKey(id, lang);
      if (cached || misses.has(key) || lang === "en") return cached;
      const path =
        "cards/" +
        [id.set, id.collector_number, lang].map(encodeURIComponent).join("/");
      try {
        check();
        const page = await request(path, signal);
        page.cards.forEach(index);
      } catch (error) {
        if (!(error instanceof ScryfallError && error.status === 404))
          throw error;
      }
      const hit = known.get(key);
      if (!hit) misses.add(key);
      return hit;
    }
    for (const c of lib.cards) {
      const info = metadata(c);
      if (
        c.scryfall &&
        c.image &&
        info?.id === c.scryfall &&
        !info.imageSource &&
        !info.referenceOnly
      )
        index(owned(c));
    }
    for (const batch of batches([...groups.values()])) {
      check();
      const targets = batch.map((list) => ({
        list,
        id: printIdentification(list[0])!,
        lang: printLanguage(list[0]),
      }));
      await bulk(
        targets
          .filter(({ id, lang }) => "id" in id || lang === "en")
          .map(({ id }) => id),
      );
      const resolved = [];
      const references: Identifier[] = [];
      for (const { id, lang, list } of targets) {
        const byId = "id" in id ? await lookup(id, "") : undefined;
        const tuple = "set" in id ? id : byId && setNumber(byId);
        const exact = tuple ? await localized(tuple, lang) : undefined;
        if (tuple && lang !== "en" && !exact?.image) references.push(tuple);
        for (const c of list)
          if (c.scryfall && c.scryfall.toLowerCase() !== exact?.scryfall)
            references.push({ id: c.scryfall.toLowerCase() });
        resolved.push({ list, exact, tuple });
      }
      await bulk(references);
      const writes: Card[] = [];
      for (const { list, exact, tuple } of resolved) {
        const english = tuple && (await lookup(tuple, "en"));
        for (const card of list) {
          const identified = card.scryfall
            ? await lookup({ id: card.scryfall.toLowerCase() }, "")
            : undefined;
          const result = enrichCard(card, exact, english, identified);
          if (typeof result === "string") note(result);
          else writes.push(result);
        }
      }
      for (let i = 0; i < writes.length; i += 200) {
        check();
        const part = writes.slice(i, i + 200);
        await lib.write("collection", part, "enrich");
        updated += part.length;
      }
      done += batch.length;
      notify("Scryfall · " + done + " / " + groups.size);
    }
  } catch (error) {
    terminal = signal.aborted
      ? "Identificación cancelada"
      : error instanceof Error
        ? error.message
        : String(error);
  }
  const details = [...reasons].map(
    ([reason, count]) => reason + " (" + count + ")",
  );
  if (terminal) details.push(terminal);
  notify(
    "Scryfall · " +
      updated +
      " fichas completadas · " +
      (pending.length - updated) +
      " pendientes" +
      (details.length ? " · " + details.join(" · ") : ""),
    false,
  );
}
