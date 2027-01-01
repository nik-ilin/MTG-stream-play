import { get, ref } from "firebase/database";
import { cloud } from "./firebase";
import { GroupLog, Portrait } from "./Visual";
import { Art } from "./Gallery";
import { download } from "./model";
import { useEffect, useRef, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Upload,
  Swords,
  Layers,
  LibraryBig,
  Trophy,
  Coins,
} from "lucide-react";
import { money, worth, type Card, type Match } from "./model";
import { reduceRoom, duration, counters } from "./game";
import type { Library } from "./store";
import { useEnglishPrices } from "./useEnglishPrices";
import { englishPrice } from "./scry";
export function Bars({
  title,
  cards,
  field,
}: {
  title: string;
  cards: Card[];
  field: keyof Card;
}) {
  const values = new Map<string, number>();
  for (const c of cards) {
    const k = String(c[field] || "—").split(" — ")[0];
    values.set(k, (values.get(k) ?? 0) + c.qty);
  }
  const total = cards.reduce((s, c) => s + c.qty, 0);
  return (
    <section>
      <h2>{title}</h2>
      {!cards.length ? (
        <p>Sin cartas registradas</p>
      ) : (
        [...values]
          .sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true }))
          .map(([k, v]) => (
            <div key={k} className="bar">
              <span>{k}</span>
              <progress max={total} value={v} />
              <b>{v}</b>
            </div>
          ))
      )}
    </section>
  );
}
export function summary(m: Match) {
  const g = reduceRoom(m.room);
  return {
    win: m.seat === g.winner,
    ms: g.end - g.start,
    deck: m.room.players[m.seat]?.deck || "Sin mazo",
    format: m.room.metadata.format,
    g,
  };
}
function MatchPlayers({
  m,
  lib,
  g,
}: {
  m: Match;
  lib: Library;
  g: ReturnType<typeof reduceRoom>;
}) {
  const [shared, show] = useState<Record<string, string>>({});
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const details = node.current?.closest("details");
    const code = m.id.slice(m.id.indexOf("-") + 1);
    if (
      !details ||
      !cloud ||
      !/^([a-f0-9-]{36})$/.test(code) ||
      m.room.players[m.seat]?.uid !== cloud.auth.currentUser?.uid
    )
      return;
    const path = ref(cloud.rt, "roomAvatars/" + code);
    function load() {
      if (details?.open) {
        details.removeEventListener("toggle", load);
        get(path)
          .then((s) => show(s.val() ?? {}))
          .catch(() => {});
      }
    }
    details.addEventListener("toggle", load);
    load();
    return () => details.removeEventListener("toggle", load);
  }, [m.id]);
  return (
    <div ref={node}>
      {m.room.players.map((p, j) => {
        const portrait = j === m.seat ? lib.photo : shared[p.uid];
        return (
          <p key={j}>
            <Portrait
              index={j}
              avatar={
                j === m.seat
                  ? lib.profile.avatar
                  : portrait?.startsWith("data:")
                    ? "photo"
                    : portrait || p.avatar
              }
              photo={portrait}
            />{" "}
            {g.winner === j ? "🏆 " : ""}
            {p.name} · {p.deck} ·{" "}
            {counters(m.room)
              .map((k) => k + " " + g.get(j, k))
              .join(" / ")}
          </p>
        );
      })}
    </div>
  );
}
export function Stats({ lib, home = false }: { lib: Library; home?: boolean }) {
  const { cards, matches } = lib;
  const { references, loading } = useEnglishPrices(cards, home);
  const { referenceWorth, unpriced } = useMemo(() => {
    let referenceWorth = 0;
    let unpriced = 0;
    if (home) {
      for (const card of cards) {
        if (card.price) continue;
        const reference = englishPrice(card, references);
        if (reference === undefined) unpriced++;
        else referenceWorth += reference * card.qty;
      }
    }
    return { referenceWorth, unpriced };
  }, [cards, references, home]);
  const stats = useMemo(() => matches.map(summary), [matches]);
  const n = stats.length,
    wins = stats.filter((s) => s.win).length;
  const [page, P] = useState(0);
  return (
    <>
      {home && (
        <section className="hero">
          <small>✦ &nbsp; Santuario del jugador</small>
          <h1>
            <Portrait avatar={lib.profile.avatar} photo={lib.photo} />{" "}
            {lib.profile.name}
          </h1>
          <p>
            {lib.profile.format} ·{" "}
            {n
              ? wins + " victorias en " + n + " partidas"
              : "Sin partidas registradas"}
          </p>
          <div className="row">
            <Link className="gold" to="/play">
              <Swords />
              Comenzar partida
            </Link>
            <Link to="/collection">
              <LibraryBig />
              Mi colección
            </Link>
            <Link to="/collection?import=1">
              <Upload />
              Importar cartas
            </Link>
          </div>
        </section>
      )}
      <div className="metrics">
        {(home
          ? ([
              [
                "Cartas físicas",
                cards.reduce((s, c) => s + c.qty, 0),
                LibraryBig,
              ],
              [
                "Nombres únicos",
                new Set(cards.map((c) => c.name.toLowerCase())).size,
                Layers,
              ],
              ["Mazos", lib.decks.length, Layers],
              ["Valor estimado", money(worth(cards) + referenceWorth), Coins],
              ["Partidas", n, Swords],
              [
                "Victorias",
                n ? Math.round((wins / n) * 100) + "%" : "—",
                Trophy,
              ],
            ] as const)
          : ([
              ["Partidas", n, Swords],
              ["Victorias", wins, Trophy],
              ["Derrotas", n - wins, Swords],
              [
                "Porcentaje",
                n ? Math.round((wins / n) * 100) + "%" : "—",
                Trophy,
              ],
              [
                "Duración media",
                n ? duration(stats.reduce((s, x) => s + x.ms, 0) / n) : "—",
                Layers,
              ],
            ] as const)
        ).map(([k, v, Icon]) => (
          <article key={k}>
            <Icon />
            <small>{k}</small>
            <b>{v}</b>
            {k === "Valor estimado" && (
              <small aria-live="polite">
                {loading
                  ? "Consultando referencias EN…"
                  : referenceWorth > 0
                    ? "Incluye " + money(referenceWorth) + " de referencias EN"
                    : null}
              </small>
            )}
          </article>
        ))}
      </div>
      {home ? (
        <>
          <small>
            {!loading &&
              (unpriced === 1
                ? "1 ficha sin cotización excluida del valor."
                : unpriced + " fichas sin cotización excluidas del valor.")}
          </small>
          <div className="split homeLists">
            <section>
              <h2>Mazos recientes</h2>
              {lib.decks.length ? (
                [...lib.decks]
                  .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
                  .slice(0, 3)
                  .map((d) => (
                    <Link
                      className="entry"
                      to={"/decks?deck=" + d.id}
                      key={d.id}
                    >
                      <Layers />
                      {d.name}
                      <small>{d.commander || d.format}</small>
                    </Link>
                  ))
              ) : (
                <Link to="/decks">Construir mi primer mazo →</Link>
              )}
            </section>
            <section>
              <h2>Últimas partidas</h2>
              {matches.length ? (
                matches.slice(0, 3).map((m, i) => (
                  <Link className="entry" to="/history" key={m.id}>
                    <Swords />
                    {stats[i].win ? "Victoria" : "Derrota"} · {stats[i].format}
                    <small>
                      {stats[i].deck} ·{" "}
                      {new Date(stats[i].g.end).toLocaleDateString()}
                    </small>
                  </Link>
                ))
              ) : (
                <Link to="/play">Crear una mesa →</Link>
              )}
            </section>
          </div>
          <div className="split">
            <Bars title="Distribución por color" field="color" cards={cards} />
            <Bars title="Rareza" field="rarity" cards={cards} />
          </div>
          <section>
            <h2>Últimas incorporaciones</h2>
            {!cards.length && (
              <Link to="/collection">Añadir tu primera carta →</Link>
            )}
            {[...cards]
              .sort((a, b) => b.added.localeCompare(a.added))
              .slice(0, 5)
              .map((c) => (
                <Link className="recent" to="/collection" key={c.id}>
                  <Art c={c} />
                  <span>
                    {c.qty} × {c.name} · {c.set} · {c.location}
                  </span>
                </Link>
              ))}
          </section>
        </>
      ) : (
        <>
          <div className="split">
            {(["deck", "format"] as const).map((k) => (
              <section key={k}>
                <h2>{k === "deck" ? "Por mazo" : "Por formato"}</h2>
                {[...new Set(stats.map((x) => x[k]))].map((name) => {
                  const list = stats.filter((x) => x[k] === name);
                  return (
                    <p key={name}>
                      {name} · {list.filter((x) => x.win).length}/{list.length}{" "}
                      victorias
                    </p>
                  );
                })}
              </section>
            ))}
          </div>
          {!n && <p>No hay partidas finalizadas.</p>}
          {matches.slice(page * 15, page * 15 + 15).map((m, i) => {
            const { g, ms, win, format } = stats[page * 15 + i];
            return (
              <section key={m.id}>
                <details>
                  <summary>
                    {win ? "Victoria" : "Derrota"} · {format} ·{" "}
                    {new Date(g.end).toLocaleString()} · {duration(ms)}
                  </summary>
                  <MatchPlayers lib={lib} m={m} g={g} />
                  <button
                    onClick={() =>
                      download(
                        JSON.stringify(
                          {
                            ...m,
                            final: m.room.players.map((_, i) =>
                              Object.fromEntries(
                                counters(m.room).map((k) => [k, g.get(i, k)]),
                              ),
                            ),
                          },
                          null,
                          2,
                        ),
                        m.id + ".json",
                      )
                    }
                  >
                    Exportar partida JSON
                  </button>
                  <div className="results">
                    {g.log.map(([key, a]) =>
                      a.kind === "group" ? (
                        <GroupLog
                          key={key}
                          m={a}
                          room={m.room}
                          ignored={g.ignored.has(key)}
                        />
                      ) : (
                        <small key={key}>
                          {new Date(a.time).toLocaleTimeString()} ·{" "}
                          {m.room.players[a.seat]?.name} ·{" "}
                          {g.ignored.has(key) ? "Sin efecto · " : ""}
                          {a.undo ? "Deshacer " : ""}
                          {a.kind} {a.key} {a.value}
                        </small>
                      ),
                    )}
                  </div>
                </details>
              </section>
            );
          })}
          {n > 15 && (
            <div className="row">
              <button disabled={!page} onClick={() => P(page - 1)}>
                Anterior
              </button>
              <button
                disabled={(page + 1) * 15 >= n}
                onClick={() => P(page + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
