import { analyze, archetypes, version } from "./analysis";
import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { formats, id, download, money, run, worth, type Deck } from "./model";
import type { Library } from "./store";
import { Bars } from "./Stats";
export function Decks({ lib }: { lib: Library }) {
  const [page, P] = useState(0);
  const [params] = useSearchParams();
  const [key, K] = useState(params.get("deck") || ""),
    [q, Q] = useState("");
  const d = lib.decks.find((x) => x.id === key);
  useEffect(() => {
    if (lib.ready && d && d.analysis?.analysisVersion !== version)
      run(
        lib.write("decks", [
          { ...d, analysis: analyze(d, lib.cards, d.analysis?.manualOverride) },
        ]),
      );
  }, [lib.ready, d?.id, d?.analysis?.analysisVersion]);
  if (!d)
    return (
      <>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              key = id();
            run(
              lib
                .write("decks", [
                  {
                    id: key,
                    analysis: analyze({ items: {}, commander: "", rev: 0 }, []),
                    updatedAt: Date.now(),
                    name: String(f.get("name")),
                    format: String(f.get("format")),
                    commander: "",
                    items: {},
                    rev: 0,
                  },
                ])
                .then(() => K(key)),
            );
          }}
        >
          <h2>Nuevo mazo</h2>
          <div className="row">
            <input
              name="name"
              required
              maxLength={80}
              placeholder="Nombre del mazo"
            />
            <select name="format" defaultValue={lib.profile.format}>
              {formats.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="gold">Crear mazo</button>
          </div>
        </form>
        <div className="cards">
          {lib.decks.map((x) => (
            <button key={x.id} onClick={() => K(x.id)}>
              {x.name} · {x.format}
            </button>
          ))}
        </div>
      </>
    );
  const by = new Map(lib.cards.map((c) => [c.id, c]));
  const items = Object.entries(d.items),
    total = items.reduce((s, [, x]) => s + x.n, 0);
  const cards = items.flatMap(([k, x]) =>
    by.has(k) ? [{ ...by.get(k)!, qty: x.n }] : [],
  );
  const available = lib.cards.filter((c) =>
    [c.name, c.set, c.number, c.location]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const min = d.format === "Commander" ? 100 : d.format === "Custom" ? 0 : 60;
  const commanders = d.commander
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const save = (patch: Partial<Deck>) => {
    const next = { ...d, ...patch, updatedAt: Date.now() };
    next.analysis =
      patch.analysis ?? analyze(next, lib.cards, d.analysis?.manualOverride);
    run(lib.write("decks", [next]));
  };
  function change(k: string, name: string, n: number) {
    const items = { ...d!.items },
      qty = (items[k]?.n ?? 0) + n;
    if (qty > 0) items[k] = { name, n: qty };
    else delete items[k];
    save({ items });
  }
  return (
    <>
      <div className="row">
        <button onClick={() => K("")}>← Mazos</button>
        <h2>
          {d.name} · {d.format}
        </h2>
        <button
          onClick={() =>
            download(
              items.map(([, x]) => x.n + " " + x.name).join("\n"),
              d.name + ".txt",
            )
          }
        >
          Exportar TXT
        </button>
        <button
          onClick={() =>
            confirm("¿Eliminar mazo?") && run(lib.write("decks", [d], "delete"))
          }
        >
          Eliminar
        </button>
      </div>
      <section>
        <label>
          Comandantes
          <input
            key={key}
            maxLength={100}
            defaultValue={d.commander}
            onBlur={(e) => {
              if (e.target.value !== d.commander)
                save({ commander: e.target.value });
            }}
          />
        </label>
        {d.analysis && (
          <>
            <h3>Perfil estimado · {d.analysis.confidence}% de confianza</h3>
            <p>
              {[
                d.analysis.primaryArchetype,
                ...d.analysis.secondaryArchetypes,
              ].join(" · ")}
            </p>
            <small>
              Estimación temática parcial basada en los datos disponibles. La
              corrección manual tiene prioridad al elegir escenario.
            </small>
            <label>
              Corregir temas
              <select
                multiple
                value={d.analysis.manualOverride}
                onChange={(e) =>
                  save({
                    analysis: {
                      ...d.analysis!,
                      manualOverride: Array.from(
                        e.target.selectedOptions,
                        (x) => x.value,
                      ),
                    },
                  })
                }
              >
                {archetypes.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <button onClick={() => save({})}>Reanalizar</button>
              <button
                onClick={() =>
                  save({ analysis: { ...d.analysis!, manualOverride: [] } })
                }
              >
                Usar estimación
              </button>
            </div>
          </>
        )}
        <h2>
          {total} cartas · {money(worth(cards))}
        </h2>
        <small>
          Estructura orientativa ·{" "}
          {d.format === "Commander"
            ? "100 cartas incluyendo comandante"
            : d.format === "Custom"
              ? "Tamaño libre"
              : "Referencia de 60 cartas"}{" "}
          · Sin verificación completa de legalidad
        </small>
        {min > total && (
          <p>Faltan {min - total} cartas para el tamaño de referencia.</p>
        )}
        {d.format === "Commander" && total > 100 && (
          <strong>Exceso de {total - 100} cartas</strong>
        )}
        {["Commander", "Brawl"].includes(d.format) &&
          (!commanders.length ||
            commanders.some(
              (n) =>
                !items.some(
                  ([, x]) => x.name.toLowerCase() === n.toLowerCase(),
                ),
            )) && <p>Falta un comandante en la lista.</p>}
      </section>
      <div className="split">
        <section>
          <h2>Biblioteca</h2>
          <input
            placeholder="Buscar carta"
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              P(0);
            }}
          />
          <div className="results">
            {available.slice(page * 50, page * 50 + 50).map((c) => (
              <button key={c.id} onClick={() => change(c.id, c.name, 1)}>
                + {c.name} · {c.set} #{c.number} · {c.qty} disponibles
              </button>
            ))}
          </div>
          {available.length > 50 && (
            <div className="row">
              <button disabled={!page} onClick={() => P(page - 1)}>
                Anterior
              </button>
              <button
                disabled={(page + 1) * 50 >= available.length}
                onClick={() => P(page + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </section>
        <section>
          <h2>Lista</h2>
          {items.map(([k, x]) => {
            const missing = x.n - (by.get(k)?.qty ?? 0);
            return (
              <div key={k} className="row">
                <button onClick={() => change(k, x.name, -1)}>−</button>
                {x.n} × {x.name}
                {missing > 0 && <strong>Faltan {missing}</strong>}
              </div>
            );
          })}
        </section>
      </div>
      <div className="split">
        <Bars cards={cards} title="Curva de maná" field="mv" />
        <Bars cards={cards} title="Colores" field="color" />
        <Bars cards={cards} title="Tipos" field="type" />
      </div>
    </>
  );
}
