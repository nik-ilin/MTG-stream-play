import { useEffect, useMemo, useState } from "react";
import { Grid2x2, Table2, Plus, Upload, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { columns, labels, parse, signature, type Column } from "./cards";
import { blank, id, money, run, type Card } from "./model";
import type { Library } from "./store";
import Import, { backup } from "./Import";
import { search, enrich, cancelJob, useJob } from "./scry";
import { Gallery } from "./Gallery";
import { metadata, pendingGroups } from "./prints";
import { norm } from "./cards";
const collator = new Intl.Collator("es", { numeric: true });
function Editor({
  card,
  lib,
  close,
}: {
  card: Card;
  lib: Library;
  close: () => void;
}) {
  const [force, refresh] = useState(false),
    [language, setLanguage] = useState("");
  const [c, C] = useState(card),
    [q, Q] = useState(""),
    [page, P] = useState(1),
    [msg, M] = useState(""),
    [hits, H] = useState<Awaited<ReturnType<typeof search>>>(),
    [prices, F] = useState<string[]>();
  useEffect(() => {
    H(undefined);
    M("");
    if (q.trim().length < 2) return;
    const control = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      M("Buscando…");
      search(
        q + (language ? " lang:" + language : ""),
        page,
        lib.cards,
        control.signal,
        force,
      )
        .then((r) => {
          if (active) {
            H(r);
            M("Selecciona la edición exacta");
          }
        })
        .catch((e) => active && M(String(e)));
    }, 450);
    return () => {
      control.abort();
      active = false;
      clearTimeout(timer);
    };
  }, [q, page, force, language]);
  return (
    <section>
      <div className="row">
        <h2>{c.rev ? "Editar ficha" : "Añadir carta"}</h2>
        <button onClick={close}>Cerrar</button>
      </div>
      <label>
        Buscar en Scryfall · nombre o sintaxis avanzada
        <input
          value={q}
          placeholder="Lightning Bolt"
          onChange={(e) => {
            refresh(false);
            Q(e.target.value);
            P(1);
          }}
        />
      </label>
      <label>
        Idioma de búsqueda
        <select
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value);
            P(1);
          }}
        >
          <option value="">Preferente</option>
          {[
            "any",
            "en",
            "es",
            "ru",
            "it",
            "fr",
            "de",
            "pt",
            "ja",
            "ko",
            "zhs",
            "zht",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {q && (
        <button
          onClick={() => {
            refresh(true);
            P(1);
          }}
        >
          Buscar otras impresiones en Scryfall
        </button>
      )}
      {c.name && (
        <button
          onClick={() => {
            setLanguage("");
            refresh(true);
            P(1);
            Q(
              c.name +
                (c.set ? " set:" + c.set : "") +
                (c.lang ? " lang:" + c.lang : ""),
            );
          }}
        >
          Actualizar referencia
        </button>
      )}
      <small>{msg}</small>
      <div className="results">
        {hits?.cards.map(({ foilPrice, ...x }) => (
          <button
            key={x.scryfall}
            onClick={() => {
              const supported: string[] = JSON.parse(x.metadata).finishes ?? [];
              const finish =
                supported.length && !supported.includes(c.finish)
                  ? supported[0]
                  : c.finish;
              C({
                ...c,
                finish,
                ...x,
                price:
                  finish === "foil"
                    ? foilPrice
                    : finish === "etched"
                      ? ""
                      : x.price,
              });
              F([x.price, foilPrice]);
              Q("");
            }}
          >
            {x.name} · {x.set.toUpperCase()} #{x.number} · {x.lang}
          </button>
        ))}
      </div>
      {hits?.more && <button onClick={() => P(page + 1)}>Más ediciones</button>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            (async () => {
              const next = { ...parse(c), id: c.id, rev: c.rev };
              const same = lib.cards.find(
                (x) =>
                  signature(x) === signature(next) &&
                  x.notes === next.notes &&
                  x.date === next.date,
              );
              if (
                !c.rev &&
                same &&
                confirm(
                  "Ya existe. ¿Sumar copias en la misma ficha? Cancelar crea una ficha separada.",
                )
              ) {
                await lib.write(
                  "collection",
                  [{ ...same, qty: next.qty }],
                  "delta",
                );
                close();
                return;
              }
              await lib.write("collection", [next]);
              close();
            })(),
          );
        }}
      >
        <div className="fields">
          {columns
            .filter((k) => k !== "added" && k !== "metadata")
            .map((k) => {
              function change(v: string) {
                C({
                  ...c,
                  [k]: k === "qty" ? Number(v) : v,
                  ...(["lang", "set", "number", "scryfall"].includes(k)
                    ? {
                        metadata: "",
                        image: "",
                        ...(k !== "scryfall" ? { scryfall: "" } : {}),
                      }
                    : {}),
                  ...(k === "price"
                    ? {
                        source: "Manual",
                        quoted: new Date().toISOString().slice(0, 10),
                      }
                    : {}),
                  ...(k === "finish"
                    ? { price: prices?.[["nonfoil", "foil"].indexOf(v)] ?? "" }
                    : {}),
                });
              }
              return (
                <label key={k}>
                  {labels[k]}
                  {k === "finish" ? (
                    <select
                      value={c[k]}
                      onChange={(e) => change(e.target.value)}
                    >
                      {["nonfoil", "foil", "etched"]
                        .filter(
                          (x) =>
                            !metadata(c)?.finishes?.length ||
                            metadata(c)?.finishes?.includes(x) ||
                            x === c.finish,
                        )
                        .map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                    </select>
                  ) : k === "text" || k === "notes" ? (
                    <textarea
                      value={c[k]}
                      onChange={(e) => change(e.target.value)}
                    />
                  ) : (
                    <input
                      required={k === "name" || k === "qty"}
                      type={
                        k === "qty"
                          ? "number"
                          : ["date", "quoted"].includes(k)
                            ? "date"
                            : "text"
                      }
                      value={c[k]}
                      onChange={(e) => change(e.target.value)}
                    />
                  )}
                </label>
              );
            })}
        </div>
        <button className="gold">Guardar carta</button>
      </form>
    </section>
  );
}
export function Collection({ lib }: { lib: Library }) {
  const [density, densitySet] = useState(210),
    [review, reviewSet] = useState(false),
    [type, typeSet] = useState("");
  const job = useJob(),
    pending = useMemo(() => pendingGroups(lib.cards), [lib.cards]);
  const [params, setParams] = useSearchParams(),
    [edit, E] = useState<Card>(),
    [table, T] = useState(lib.profile.compact),
    [filters, F] = useState<Record<string, string>>({}),
    [sort, S] = useState<Column>("name"),
    [desc, D] = useState(false),
    [page, P] = useState(0),
    [selected, A] = useState<string[]>([]),
    [dups, U] = useState(false);
  const filtered = useMemo(() => {
    const counts = new Map<string, number>();
    if (dups)
      for (const c of lib.cards)
        counts.set(signature(c), (counts.get(signature(c)) ?? 0) + 1);
    return lib.cards
      .filter(
        (c) =>
          (!review || !c.image || !c.metadata) &&
          (!type ||
            type
              .split(" ")
              .every((part) => c.type.toLowerCase().includes(part))) &&
          (!dups || c.qty > 1 || counts.get(signature(c))! > 1) &&
          Object.entries(filters).every(
            ([k, v]) =>
              !v ||
              (k === "name"
                ? norm(
                    c.name + " " + (metadata(c)?.printedName ?? ""),
                  ).includes(norm(v))
                : k === "qty" || k === "price"
                  ? Number(c[k]) >= Number(v)
                  : k === "finish"
                    ? c.finish === v
                    : String(c[k as Column])
                        .toLowerCase()
                        .includes(v.toLowerCase())),
          ),
      )
      .sort(
        (a, b) =>
          (desc ? -1 : 1) *
          (["qty", "price", "mv"].includes(sort)
            ? Number(a[sort]) - Number(b[sort])
            : collator.compare(String(a[sort]), String(b[sort]))),
      );
  }, [lib.cards, filters, sort, desc, dups, type, review]);
  const offset = Math.max(
      0,
      Math.min(page, Math.ceil(filtered.length / 36) - 1),
    ),
    shown = filtered.slice(offset * 36, offset * 36 + 36);
  function field(k: Column) {
    return (
      <input
        key={k}
        aria-label={"Filtrar " + labels[k]}
        placeholder={
          k === "name"
            ? "Buscar en mi colección"
            : labels[k] + (["price", "qty"].includes(k) ? " ≥" : "")
        }
        value={filters[k] ?? ""}
        onChange={(e) => {
          P(0);
          F({ ...filters, [k]: e.target.value });
        }}
      />
    );
  }
  async function bulk(rows: Card[], del: boolean) {
    const location = del ? "" : prompt("Nueva ubicación");
    if (
      location === null ||
      (del && !confirm("¿Eliminar " + rows.length + " fichas?"))
    )
      return;
    for (let i = 0; i < rows.length; i += 200)
      await lib.write(
        "collection",
        rows.slice(i, i + 200).map((c) => ({ ...c, location })),
        del ? "delete" : "set",
      );
    A([]);
  }
  if (edit) return <Editor lib={lib} card={edit} close={() => E(undefined)} />;
  if (params.has("import"))
    return <Import lib={lib} close={() => setParams({})} />;
  return (
    <>
      <div className="row">
        <button
          className="gold"
          onClick={() => E({ ...blank, id: id(), rev: 0, qty: 1 })}
        >
          <Plus />
          Añadir carta
        </button>
        <button onClick={() => setParams({ import: "1" })}>
          <Upload />
          Importar
        </button>
        {["xlsx", "csv", "json"].map((x) => (
          <button key={x} onClick={() => run(backup(lib.cards, x))}>
            {x.toUpperCase()}
          </button>
        ))}
      </div>
      <section>
        <div className="row">
          <Search />
          {field("name")}
          <select
            aria-label="Tipo de carta"
            value={type}
            onChange={(e) => typeSet(e.target.value)}
          >
            {Object.entries({
              "": "Todos los tipos",
              creature: "Criaturas",
              "legendary creature": "Criaturas legendarias",
              artifact: "Artefactos",
              enchantment: "Encantamientos",
              instant: "Instantáneos",
              sorcery: "Conjuros",
              planeswalker: "Planeswalkers",
              battle: "Batallas",
              land: "Tierras",
            }).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
          {!table && (
            <select
              aria-label="Densidad"
              value={density}
              onChange={(e) => densitySet(+e.target.value)}
            >
              <option value="155">Compacta</option>
              <option value="210">Normal</option>
              <option value="300">Amplia</option>
            </select>
          )}
          <select
            aria-label="Ordenar"
            value={sort}
            onChange={(e) => S(e.target.value as Column)}
          >
            {columns.map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
          <button onClick={() => D(!desc)}>{desc ? "↓" : "↑"}</button>
          <button aria-label="Cambiar vista" onClick={() => T(!table)}>
            {table ? <Grid2x2 /> : <Table2 />}
          </button>
        </div>
        <details>
          <summary>Filtros · {filtered.length} fichas</summary>
          <div className="fields">
            {columns
              .slice(1)
              .filter((k) => k !== "metadata")
              .map(field)}
          </div>
          <label>
            <input type="checkbox" checked={dups} onChange={() => U(!dups)} />{" "}
            Repetidas
          </label>
          <button
            onClick={() => {
              typeSet("");
              reviewSet(false);
              F({});
              U(false);
            }}
          >
            Limpiar
          </button>
        </details>
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={review}
              onChange={() => reviewSet(!review)}
            />{" "}
            Pendientes ·{" "}
            {lib.cards.filter((c) => !c.image || !c.metadata).length}
          </label>
          {pending.size > 0 && !job.running && (
            <button onClick={() => run(enrich(lib))}>
              Completar con Scryfall ({pending.size})
            </button>
          )}
          {job.owner === lib.uid && <small role="status">{job.message}</small>}
          {job.running && <button onClick={cancelJob}>Cancelar</button>}
          {shown.length > 0 && (
            <button
              onClick={() => A(selected.length ? [] : shown.map((c) => c.id))}
            >
              {selected.length ? "Deseleccionar" : "Seleccionar página"}
            </button>
          )}
          {!!selected.length &&
            [false, true].map((d) => (
              <button
                key={String(d)}
                onClick={() =>
                  run(
                    bulk(
                      lib.cards.filter((c) => selected.includes(c.id)),
                      d,
                    ),
                  )
                }
              >
                {d ? "Eliminar" : "Mover"} ({selected.length})
              </button>
            ))}
        </div>
      </section>
      {!shown.length && (
        <p>
          No hay cartas que mostrar. Añade una ficha o importa una colección.
        </p>
      )}
      {!table ? (
        <Gallery
          cards={filtered}
          lib={lib}
          edit={E}
          selected={selected}
          select={A}
          remove={bulk}
          density={density}
        />
      ) : (
        <>
          <div className="list">
            {shown.map((c) => (
              <article key={c.id}>
                <div>
                  <input
                    aria-label={"Seleccionar " + c.name}
                    type="checkbox"
                    checked={selected.includes(c.id)}
                    onChange={(e) =>
                      A(
                        e.target.checked
                          ? [...selected, c.id]
                          : selected.filter((x) => x !== c.id),
                      )
                    }
                  />
                  <button className="link" onClick={() => E(c)}>
                    {c.name}
                  </button>
                  <small>
                    {c.set.toUpperCase()} #{c.number} · {c.lang} · {c.finish} ·{" "}
                    {c.condition} · {c.location}
                  </small>
                </div>
                <div>
                  <b>{c.price ? money(+c.price) : "Sin precio"}</b>
                  <small>
                    {c.source} {c.quoted}
                  </small>
                  {table && (
                    <small>
                      {c.type} {c.mana} · {c.rarity}
                    </small>
                  )}
                </div>
                <div className="row">
                  {[-1, 1].map((n) => (
                    <button
                      key={n}
                      onClick={() =>
                        run(
                          c.qty === 1 && n < 0
                            ? bulk([c], true)
                            : lib.write(
                                "collection",
                                [{ ...c, qty: n }],
                                "delta",
                              ),
                        )
                      }
                    >
                      {n === 1 ? "+" : "−"}
                    </button>
                  ))}
                  <b>× {c.qty}</b>
                </div>
              </article>
            ))}
          </div>
          <div className="row">
            <button disabled={!offset} onClick={() => P(offset - 1)}>
              Anterior
            </button>
            {offset + 1} / {Math.ceil(filtered.length / 36) || 1}
            <button
              disabled={(offset + 1) * 36 >= filtered.length}
              onClick={() => P(offset + 1)}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
      <small>
        Datos y precios orientativos de{" "}
        <a href="https://scryfall.com">Scryfall</a>. Imágenes © Wizards of the
        Coast.
      </small>
    </>
  );
}
