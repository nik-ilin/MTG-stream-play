import { openDB } from "idb";
import { useEffect, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
  increment,
  getDocFromServer,
  query,
  orderBy,
  limit,
  startAfter,
  getDocs,
  documentId,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { cloud } from "./firebase";
import {
  defaultProfile,
  report,
  type Bucket,
  type Row,
  type Card,
  type Deck,
  type Match,
  type Profile,
} from "./model";
export const local = openDB("companion", 1, {
  upgrade(db) {
    db.createObjectStore("data");
    db.createObjectStore("cache");
  },
});
const range = (prefix: string) =>
  IDBKeyRange.bound(prefix + "/", prefix + "/\uffff");
export const guestRows = async (bucket: Bucket): Promise<Row[]> =>
  (await local).getAll("data", range(bucket));
const signal = new BroadcastChannel("mtg-data");
function decode(d: QueryDocumentSnapshot) {
  const { payload, qty, rev } = d.data();
  return { ...payload, id: d.id, qty, rev } as Row;
}
export function useLibrary(uid: string) {
  const [data, set] = useState<Partial<Record<Bucket, Row[]>>>({});
  const [status, state] = useState<Record<string, string>>({});
  const [online, connect] = useState(navigator.onLine);
  useEffect(() => {
    const change = () => connect(navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    const stops = (
      ["collection", "decks", "matches", "settings"] as Bucket[]
    ).map((b) => {
      let active = true,
        loaded = false;
      const put = (xs: Row[]) => active && set((d) => ({ ...d, [b]: xs }));
      if (uid && cloud) {
        const col = collection(cloud.db, "users", uid, b);
        const q =
          b === "settings"
            ? query(col, where(documentId(), "==", "profile"))
            : b === "matches"
              ? query(col, orderBy("ended", "desc"), limit(50))
              : query(col);
        return onSnapshot(
          q,
          { includeMetadataChanges: true },
          (s) => {
            state((v) => ({
              ...v,
              [b]: s.metadata.hasPendingWrites
                ? "Pendiente"
                : s.metadata.fromCache
                  ? "Caché"
                  : "",
            }));
            if (
              s.docChanges().length ||
              s.empty ||
              (b === "matches" && !loaded)
            ) {
              if (b !== "matches") {
                const changes = s.docChanges();
                // The SDK calculates indices relative to the preceding change.
                if (changes.length > 0 && changes.length < s.size / 2) {
                  set((d) => {
                    const next = d[b]?.slice();
                    if (!next) return { ...d, [b]: s.docs.map(decode) };
                    for (const change of changes) {
                      if (change.oldIndex >= 0) next.splice(change.oldIndex, 1);
                      if (change.newIndex >= 0)
                        next.splice(change.newIndex, 0, decode(change.doc));
                    }
                    return { ...d, [b]: next };
                  });
                } else put(s.docs.map(decode));
              } else {
                const merge = (page: QueryDocumentSnapshot[]) =>
                  active &&
                  set((d) => ({
                    ...d,
                    matches: [
                      ...new Map(
                        [...(d.matches ?? []), ...page.map(decode)].map((m) => [
                          m.id,
                          m,
                        ]),
                      ).values(),
                    ].sort((a, b) => b.id.localeCompare(a.id)),
                  }));
                merge(s.docs);
                if (s.size === 50 && !loaded && !s.metadata.fromCache) {
                  loaded = true;
                  void (async () => {
                    let page = s.docs;
                    while (active && page.length === 50) {
                      page = (
                        await getDocs(
                          query(
                            col,
                            orderBy("ended", "desc"),
                            startAfter(page.at(-1)),
                            limit(50),
                          ),
                        )
                      ).docs;
                      merge(page);
                    }
                  })().catch(report);
                }
              }
            }
          },
          report,
        );
      }
      const load = () =>
        void guestRows(b)
          .then((xs) => put(b === "matches" ? xs.reverse() : xs))
          .catch(report);
      load();
      window.addEventListener(b, load);
      const changed = (e: MessageEvent) => {
        if (e.data === b) load();
      };
      signal.addEventListener("message", changed);
      return () => {
        active = false;
        window.removeEventListener(b, load);
        signal.removeEventListener("message", changed);
      };
    });
    return () => {
      stops.forEach((f) => f());
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, [uid]);
  async function write(
    b: Bucket,
    rows: Row[],
    mode: "set" | "delete" | "delta" | "enrich" = "set",
    receipt = "",
    photo?: string | null,
  ) {
    if (uid && cloud) {
      const db = cloud.db,
        batch = writeBatch(db);
      if (
        b === "matches" &&
        navigator.onLine &&
        (await getDocFromServer(doc(db, "users", uid, b, rows[0].id))).exists()
      )
        return;
      if (receipt) {
        const marker = doc(db, "users", uid, "settings", "i" + receipt);
        if ((await getDocFromServer(marker)).exists()) return false;
        batch.set(marker, { qty: 1, payload: {}, rev: 1 });
      }
      for (const row of rows) {
        const ref = doc(db, "users", uid, b, row.id);
        const { id, rev, qty = 1, ...payload } = row as Card;
        if (mode === "delete") batch.delete(ref);
        else if (mode === "delta")
          batch.update(ref, { qty: increment(qty), rev: increment(1) });
        else if (mode === "enrich")
          batch.update(ref, { payload, rev: rev + 1 });
        else
          batch.set(ref, {
            payload,
            qty,
            rev: rev + 1,
            ...(b === "matches" ? { ended: Number(id.split("-")[0]) } : {}),
          });
      }
      if (photo !== undefined) {
        const target = doc(db, "users", uid, "avatars", "current");
        if (photo) batch.set(target, { image: photo });
        else batch.delete(target);
      }
      await batch.commit();
      return;
    }
    const tx = (await local).transaction("data", "readwrite"),
      s = tx.store;
    if (receipt && (await s.get("receipt/" + receipt))) return false;
    // Issue IndexedDB requests together inside the same bounded transaction.
    const originals = await Promise.all(
      rows.map((row) => s.get(b + "/" + row.id)),
    );
    const pending: Promise<unknown>[] = [];
    for (const [index, row] of rows.entries()) {
      const key = b + "/" + row.id,
        old = originals[index];
      if (b === "matches" && old) continue;
      if (mode === "delta" && old) {
        const qty = old.qty + (row as Card).qty;
        if (qty < 1 || qty > 1000000) {
          tx.abort();
          throw Error("Cantidad fuera de rango");
        }
        pending.push(s.put({ ...old, qty, rev: old.rev + 1 }, key));
      } else if ((mode === "enrich" && !old) || (old?.rev ?? 0) !== row.rev) {
        tx.abort();
        throw Error("Conflicto de versión. Vuelve a abrir la ficha.");
      } else if (mode === "delete") pending.push(s.delete(key));
      else pending.push(s.put({ ...row, rev: row.rev + 1 }, key));
    }
    if (photo !== undefined)
      pending.push(photo ? s.put(photo, "avatar") : s.delete("avatar"));
    await Promise.all(pending);
    if (receipt) await s.put(true, "receipt/" + receipt);
    await tx.done;
    window.dispatchEvent(new Event(b));
    signal.postMessage(b);
  }
  const profile = (data.settings?.find((x) => x.id === "profile") ?? {
    ...defaultProfile,
    id: "profile",
    rev: 0,
    username: uid.slice(0, 8),
  }) as Profile & { id: string; rev: number };
  const [photo, setPhoto] = useState<string>();
  useEffect(() => {
    if (profile.avatar !== "photo") {
      setPhoto(undefined);
      return;
    }
    if (uid && cloud)
      return onSnapshot(
        doc(cloud.db, "users", uid, "avatars", "current"),
        (d) => setPhoto(d.data()?.image),
        (e) => report(e.message),
      );
    let live = true;
    local
      .then((db) => db.get("data", "avatar"))
      .then((v) => {
        if (live) setPhoto(v);
      });
    return () => {
      live = false;
    };
  }, [uid, profile.avatar, uid ? 0 : profile.rev]);
  return {
    photo,
    uid,
    ready: Object.keys(data).length === 4,
    status: !online
      ? "Sin conexión"
      : !uid
        ? "Local · IndexedDB"
        : (Object.values(status).includes("Pendiente")
            ? "Pendiente"
            : Object.values(status).find(Boolean)) || "Sincronizado",
    profile,
    cards: (data.collection ?? []) as Card[],
    decks: (data.decks ?? []) as Deck[],
    matches: (data.matches ?? []) as Match[],
    write,
  };
}
export type Library = ReturnType<typeof useLibrary>;
