import { enrich } from "./scry";
import { useMemo, useState } from "react";
import { columns, guess, labels, parse, plan, type Column } from "./cards";
import { download, run, type Card } from "./model";
import type { Library } from "./store";
export async function backup(cards: Card[], ext: string) {
  if (ext === "json") return download(JSON.stringify(cards), "collection.json");
  const x = await import("xlsx");
  const sheet = x.utils.aoa_to_sheet([
    columns,
    ...cards.map((c) =>
      columns.map((k) =>
        ext === "csv" && /^[\s]*[=+@-]/.test(String(c[k]))
          ? "'" + c[k]
          : (c[k] ?? ""),
      ),
    ),
  ]);
  const book = x.utils.book_new();
  x.utils.book_append_sheet(book, sheet, "Collection");
  x.writeFile(book, "collection." + ext);
}
type Sheets = Record<string, string[][]>;
export async function read(file: File) {
  if (file.size > 15000000) throw Error("Máximo 15 MB");
  if (file.name.toLowerCase().endsWith(".json")) {
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list)) throw Error("Se esperaba una lista JSON");
    return {
      JSON: [
        columns,
        ...list.map((row) => columns.map((k) => String(row[k] ?? ""))),
      ],
    } as Sheets;
  }
  const x = await import("xlsx"),
    book = x.read(await file.arrayBuffer(), { raw: true, cellDates: true });
  return Object.fromEntries(
    book.SheetNames.map((name) => [
      name,
      x.utils.sheet_to_json<string[]>(book.Sheets[name], {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
        dateNF: "yyyy-mm-dd",
      }),
    ]),
  );
}
export default function Import({
  lib,
  close,
}: {
  lib: Library;
  close: () => void;
}) {
  const [identify, identifySet] = useState(false);
  const [attempt, newAttempt] = useState(crypto.randomUUID());
  const [again, G] = useState(false),
    [sheets, S] = useState<Sheets>({}),
    [sheet, H] = useState(""),
    [map, M] = useState<(Column | "")[]>([]),
    [mode, D] = useState("separate"),
    [progress, P] = useState(""),
    [busy, B] = useState(false);
  function select(s: Sheets, name: string) {
    G(false);
    newAttempt(crypto.randomUUID());
    H(name);
    M((s[name]?.[0] ?? []).map(guess));
    P("");
  }
  async function load(file?: File) {
    if (!file) return;
    const s = await read(file);
    S(s);
    select(s, Object.keys(s)[0]);
  }
  const parsed = useMemo(() => {
    const errors: string[] = [],
      cards: Card[] = [];
    const rows = sheets[sheet]?.slice(1) ?? [];
    rows.forEach((row, i) => {
      try {
        cards.push(
          parse(
            Object.fromEntries(map.flatMap((k, j) => (k ? [[k, row[j]]] : []))),
          ),
        );
      } catch (e) {
        errors.push("Fila " + (i + 2) + " · " + e);
      }
    });
    return { cards, errors };
  }, [map, sheet, sheets]);
  const result = useMemo(() => {
    const { cards, errors } = parsed;
    try {
      return { ...plan(lib.cards, cards, mode), errors };
    } catch (e) {
      return { rows: [], duplicates: 0, errors: [...errors, String(e)] };
    }
  }, [lib.cards, parsed, mode]);
  async function save() {
    if (
      again &&
      !confirm("Se ignorarán los comprobantes anteriores. ¿Continuar?")
    )
      return;
    if (
      !confirm(
        mode === "replace"
          ? "¿Sustituir las fichas coincidentes? Prevalece la última fila."
          : "¿Confirmar importación?",
      )
    )
      return;
    B(true);
    try {
      const key = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(
              JSON.stringify([sheets[sheet], map, mode, again ? attempt : ""]),
            ),
          ),
        ),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      const added: Card[] = [];
      for (let i = 0; i < result.rows.length; i += 200) {
        P(i + " / " + result.rows.length);
        const committed = await lib.write(
          "collection",
          result.rows.slice(i, i + 200),
          "set",
          key + "_" + i,
        );
        if (committed !== false)
          added.push(
            ...result.rows
              .slice(i, i + 200)
              .map((c) => ({ ...c, rev: c.rev + 1 })),
          );
      }
      if (identify) run(enrich(lib, added));
      P("Completado · Los lotes ya procesados se omiten.");
    } finally {
      B(false);
    }
  }
  return (
    <section
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!busy) run(load(e.dataTransfer.files[0]));
      }}
    >
      <div className="row">
        <h2>Importar colección</h2>
        <button disabled={busy} onClick={close}>
          Cerrar
        </button>
      </div>
      <fieldset disabled={busy}>
        <label>
          Arrastra o elige Excel, CSV o JSON
          <input
            type="file"
            accept=".xlsx,.xls,.csv,.json"
            onChange={(e) => run(load(e.target.files?.[0]))}
          />
        </label>
        {sheet && (
          <>
            <select
              aria-label="Hoja"
              value={sheet}
              onChange={(e) => select(sheets, e.target.value)}
            >
              {Object.keys(sheets).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {map.map((v, i) => (
                      <th key={i}>
                        {sheets[sheet][0][i]}
                        <select
                          value={v}
                          onChange={(e) =>
                            M(
                              map.map((k, j) =>
                                j === i ? (e.target.value as Column) : k,
                              ),
                            )
                          }
                        >
                          <option value="">Ignorar</option>
                          {columns.map((k) => (
                            <option key={k} value={k}>
                              {labels[k]}
                            </option>
                          ))}
                        </select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheets[sheet].slice(1, 6).map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <select
              aria-label="Duplicados"
              value={mode}
              onChange={(e) => D(e.target.value)}
            >
              <option value="separate">Mantener separados</option>
              <option value="merge">Sumar copias</option>
              <option value="replace">Sustituir fichas</option>
            </select>
            <p>
              {result.rows.length} fichas · {result.duplicates} coincidencias ·{" "}
              {result.errors.length} errores
            </p>
            <label>
              <input
                type="checkbox"
                checked={again}
                onChange={(e) => G(e.target.checked)}
              />{" "}
              Forzar otra importación idéntica (puede duplicar copias)
            </label>
            <label>
              <input
                type="checkbox"
                checked={identify}
                onChange={() => identifySet(!identify)}
              />{" "}
              Completar en segundo plano con Scryfall (ID o edición y número)
            </label>
            {result.errors.slice(0, 6).map((x) => (
              <p key={x}>{x}</p>
            ))}
            <button
              className="gold"
              disabled={
                !result.rows.length ||
                !!result.errors.length ||
                new Set(map.filter(Boolean)).size !== map.filter(Boolean).length
              }
              onClick={() => run(save())}
            >
              Confirmar importación
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{progress}</p>
    </section>
  );
}
