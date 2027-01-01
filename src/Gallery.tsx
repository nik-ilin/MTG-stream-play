import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil, RotateCw } from "lucide-react";
import { money, run, type Card } from "./model";
import { Modal } from "./Visual";
import type { Library } from "./store";
import { metadata, printKey, visualKey, type PrintData } from "./prints";
import {
  englishPrice,
  englishPriceIdentifier,
  englishPriceReferences,
  useJob,
} from "./scry";
import "./gallery.css";
export function Art({
  c,
  large = false,
  face = 0,
}: {
  c: Card;
  large?: boolean;
  face?: number;
}) {
  const data = metadata(c),
    uris = face
      ? data?.cardFaces?.[face]?.imageUris
      : (data?.imageUris ?? data?.cardFaces?.[0]?.imageUris);
  const src = (large && uris?.large) || uris?.normal || c.image;
  const [failed, fail] = useState("");
  return typeof src === "string" &&
    src.startsWith("https://cards.scryfall.io/") &&
    failed !== src ? (
    <img
      crossOrigin="anonymous"
      loading={large ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      src={src}
      alt={c.name}
      onError={() => fail(src)}
    />
  ) : (
    <div className="missing">
      <span>◇</span>
      {failed ? "Imagen no disponible" : "Pendiente de identificar"}
    </div>
  );
}
type Props = {
  cards: Card[];
  lib: Library;
  edit: (c: Card) => void;
  selected: string[];
  select: (ids: string[]) => void;
  remove: (cs: Card[], del: boolean) => Promise<void>;
  density: number;
};
function formatPriceRange(prices: number[]) {
  if (!prices.length) return "";
  const min = Math.min(...prices),
    max = Math.max(...prices);
  return min === max ? money(min) : money(min) + " – " + money(max);
}

export function Gallery({
  cards,
  lib,
  edit,
  selected,
  select,
  remove,
  density,
}: Props) {
  const [key, open] = useState(""),
    [face, flip] = useState(0),
    [take, more] = useState(36);
  const sentinel = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => {
    const map = new Map<string, Card[]>();
    for (const c of cards) {
      const k = visualKey(c);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(c);
    }
    return map;
  }, [cards]);

  const visible = useMemo(
    () => Array.from(groups).slice(0, take),
    [groups, take],
  );
  const job = useJob();
  const [references, setReferences] = useState(new Map<string, PrintData>());
  const priceTargets = useMemo(() => {
    const ids = new Map<
      string,
      NonNullable<ReturnType<typeof englishPriceIdentifier>>
    >();
    for (const [, list] of visible) {
      for (const card of list) {
        const id = englishPriceIdentifier(card);
        if (id) ids.set(printKey(id, "en"), id);
      }
    }
    return JSON.stringify(
      [...ids.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, id]) => id),
    );
  }, [visible]);
  useEffect(() => {
    if (job.running || priceTargets === "[]") return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void englishPriceReferences(JSON.parse(priceTargets), controller.signal)
        .then((prices) => {
          if (!controller.signal.aborted) setReferences(prices);
        })
        .catch(() => {});
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [job.running, priceTargets]);
  const reference = (card: Card) => englishPrice(card, references);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (x) => {
        if (x[0].isIntersecting) more((n) => n + 36);
      },
      { rootMargin: "350px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [take, groups.size]);
  const group = groups.get(key),
    first = group?.[0],
    info = first && metadata(first);
  const total = (list: Card[]) => list.reduce((v, c) => v + c.qty, 0);
  function step(c: Card, n: number) {
    run(
      c.qty === 1 && n < 0
        ? remove([c], true)
        : lib.write("collection", [{ ...c, qty: n }], "delta"),
    );
  }
  const controls = (c: Card) => (
    <div className="tools">
      <button onClick={() => step(c, -1)}>−</button>
      <button onClick={() => step(c, 1)}>+</button>
      <button aria-label={"Editar " + c.name} onClick={() => edit(c)}>
        <Pencil />
      </button>
    </div>
  );
  return (
    <>
      <div
        className="gallery"
        style={{
          gridTemplateColumns:
            "repeat(auto-fill,minmax(min(100%," + density + "px),1fr))",
        }}
      >
        {visible.map(([k, list]) => {
          const price = formatPriceRange(
            list
              .filter((card) => card.price && Number.isFinite(+card.price))
              .map((card) => +card.price),
          );
          const estimate = formatPriceRange(
            list.flatMap((card) => {
              const amount = reference(card);
              return amount === undefined ? [] : [amount];
            }),
          );
          const c = list.find((x) => x.image) ?? list[0],
            meta = metadata(c);
          return (
            <article key={k} className="print" data-finish={c.finish}>
              <button
                className="art"
                aria-label={"Ampliar " + c.name}
                onClick={() => {
                  open(k);
                  flip(0);
                }}
              >
                <Art c={c} />
              </button>
              <b className="copies">× {total(list)}</b>
              <div className="caption">
                <input
                  type="checkbox"
                  aria-label={"Seleccionar " + c.name}
                  checked={list.every((x) => selected.includes(x.id))}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...new Set([...selected, ...list.map((x) => x.id)])]
                        : selected.filter(
                            (id) => !list.some((x) => x.id === id),
                          ),
                    )
                  }
                />
                <button
                  className="link"
                  onClick={() => {
                    open(k);
                    flip(0);
                  }}
                >
                  {c.name}
                </button>
              </div>
              <small>
                {c.set.toUpperCase()} #{c.number} · {c.lang.toUpperCase()} ·{" "}
                <em>{c.finish}</em>
                {meta?.alternate ? " · Alternativa" : ""}
                {" · "}
                {price && <span title="Precio por carta">{price}</span>}
                {price && estimate && " · "}
                {estimate && (
                  <span title="Precio orientativo de la misma impresión en inglés">
                    Referencia EN {estimate}
                  </span>
                )}
                {!price && !estimate && "Sin precio"}
              </small>
              {list.length === 1 ? (
                controls(c)
              ) : (
                <button onClick={() => open(k)}>{list.length} fichas</button>
              )}
            </article>
          );
        })}
      </div>
      {groups.size > take && (
        <div ref={sentinel}>
          <button onClick={() => more(take + 36)}>Mostrar más</button>
        </div>
      )}
      {first && group && (
        <Modal title={first.name} close={() => open("")}>
          <div className="detail">
            <div>
              <Art c={first} face={face} large />
              {!!info?.cardFaces?.[1]?.imageUris && (
                <button onClick={() => flip(1 - face)}>
                  <RotateCw />
                  Girar carta
                </button>
              )}
            </div>
            <div>
              <h2>
                {info?.cardFaces?.[face]?.name ||
                  info?.printedName ||
                  first.name}
              </h2>
              <p>
                {info?.setName || first.set} #{first.number} · {first.rarity}
              </p>
              <b>
                {first.type} {first.mana}
              </b>
              <p style={{ whiteSpace: "pre-line" }}>{first.text}</p>
              <p>
                {first.lang} · {first.finish} · {total(group)} copias
              </p>
              <p>
                Mazos ·{" "}
                {lib.decks
                  .filter((d) => group.some((c) => d.items[c.id]))
                  .map((d) => d.name)
                  .join(", ") || "Ninguno"}
              </p>
              {group.map((c) => {
                const amount = reference(c);
                const label = c.price
                  ? money(+c.price)
                  : amount === undefined
                    ? "Sin precio"
                    : "Referencia EN " + money(amount);
                return (
                  <div key={c.id}>
                    <b>
                      × {c.qty} · {c.condition} ·{" "}
                      {c.location || "Sin ubicación"}
                    </b>
                    <small>
                      {label} {c.source} {c.quoted}
                    </small>
                    <p>{c.notes}</p>
                    {controls(c)}
                  </div>
                );
              })}
              <button onClick={() => edit(first)}>Reparar con Scryfall</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
