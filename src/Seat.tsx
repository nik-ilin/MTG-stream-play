import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Plus,
  Skull,
  Crown,
  Zap,
  Compass,
  Star,
  CloudLightning,
  Shield,
} from "lucide-react";
import { id, RAD, type Move, type Room, report } from "./model";
import { type Draft, reduceRoom, counters } from "./game";
import { Portrait, Modal } from "./Visual";
type Game = ReturnType<typeof reduceRoom>;
type Impact = { id: string; m: Move; until?: number };
export function useImpacts(game: Game | null, mode: string) {
  const seen = useRef<Set<string> | null>(null);
  const [list, show] = useState<Impact[]>([]);
  useEffect(() => {
    if (!game) {
      seen.current = null;
      show([]);
      return;
    }
    if (!seen.current) {
      seen.current = new Set(game.log.map(([id, m]) => m.actionId ?? id));
      return;
    }
    const added: Impact[] = [];
    for (const [id, m] of game.log) {
      const event = m.actionId ?? id;
      if (seen.current.has(event)) continue;
      seen.current.add(event);
      if (mode !== "Off" && !game.ignored.has(id) && !document.hidden) {
        if (m.kind === "group")
          m.changes?.forEach((c, j) => {
            if (c.delta)
              added.push({
                id: m.actionId + "-" + j,
                m: { ...m, kind: "counter", key: c.counter, value: c.delta },
              });
          });
        else if (
          ["counter", "combat", "resolveRad", "marker", "finish"].includes(
            m.kind,
          )
        )
          added.push({ id, m });
      }
    }
    if (added.length) {
      const now = performance.now();
      show((old) => {
        const tails = new Map(old.map((x) => [x.m.seat, x.until ?? now]));
        return [
          ...old,
          ...added.map((x) => {
            const until = Math.max(now, tails.get(x.m.seat) ?? now) + 1080;
            tails.set(x.m.seat, until);
            return { ...x, until };
          }),
        ];
      });
    }
  }, [game, mode]);
  useEffect(() => {
    if (!list.length) return;
    if (mode === "Off") {
      show([]);
      return;
    }
    const next = Math.min(...list.map((x) => x.until!));
    const timer = setTimeout(
      () => show((q) => q.filter((x) => x.until! > next)),
      Math.max(0, next - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [list, mode]);
  return mode === "Off"
    ? []
    : list.filter((x, i) => list.findIndex((y) => y.m.seat === x.m.seat) === i);
}
const markers = ["Monarca", "Iniciativa"];
const names: Record<string, string> = {
  Veneno: "POISON",
  Radiación: "RADIATION",
  Energía: "ENERGY",
  Experiencia: "EXPERIENCE",
};
const icons: Record<string, typeof Skull> = {
  Veneno: Skull,
  Energía: Zap,
  Experiencia: Star,
  Monarca: Crown,
  Iniciativa: Compass,
  Tormenta: CloudLightning,
};
function Icon({ name }: { name: string }) {
  const Glyph = Object.hasOwn(icons, name) ? icons[name] : Shield;
  return name === RAD ? (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden>
      <circle cx="16" cy="16" r="3" />
      {[0, 120, 240].map((angle) => (
        <path
          key={angle}
          transform={"rotate(" + angle + " 16 16)"}
          d="M13 11 8 4 Q16 0 24 4 L19 11 16 9Z"
        />
      ))}
    </svg>
  ) : (
    <Glyph />
  );
}
function Burst({ m, id }: { m: Move; id: string }) {
  const cmd = m.key.startsWith("Daño #"),
    hp = m.key === "Vida";
  const style = hp ? (m.value > 0 ? "gain" : "loss") : cmd ? "cmd" : m.key;
  if (!["combat", "counter", "resolveRad", "marker"].includes(m.kind))
    return null;
  return (
    <div aria-hidden className="burst" data-event={id} data-effect={style}>
      <em>
        {hp
          ? ""
          : cmd
            ? "COMMANDER DAMAGE"
            : Object.hasOwn(names, m.key)
              ? names[m.key]
              : m.key}{" "}
        {m.value > 0 ? "+" : ""}
        {m.value}
        {hp ? " HP" : ""}
      </em>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ transform: "rotate(" + 36 * i + "deg)" }} />
      ))}
    </div>
  );
}
type SeatProps = {
  room: Room;
  game: Game;
  i: number;
  mode: string;
  online: boolean;
  writable: boolean;
  effects: Impact[];
  portrait?: string;
  commit: (actionId: string, draft: Draft) => Promise<void>;
};
export function Seat({
  room,
  game,
  i,
  mode,
  online,
  writable,
  portrait,
  commit,
  effects,
}: SeatProps) {
  const [panel, open] = useState(""),
    [pins, pin] = useState<string[]>([]),
    [hidden, hide] = useState<string[]>([]);
  const reduced = useReducedMotion();
  const player = room.players[i],
    keys = counters(room),
    cmdKeys = keys.filter((k) => k.startsWith("Daño #")),
    extras = keys.filter((k) => k !== "Vida" && !cmdKeys.includes(k));
  const value = (k: string) => game.get(i, k),
    life = value("Vida"),
    max = Math.max(0, ...cmdKeys.map(value)),
    commander = room.metadata.format === "Commander";
  const defeated =
    life <= 0 || value("Veneno") >= 10 || (commander && max >= 21);
  const active = game.turn === i && !game.end;
  const [draft, edit] = useState<Draft>(new Map());
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [visibility, stage] = useState(new Map<string, boolean>());
  const dirty = draft.size > 0 || visibility.size > 0;
  function publishVisibility() {
    for (const [key, visible] of visibility) {
      pin((old) =>
        visible ? [...new Set([...old, key])] : old.filter((x) => x !== key),
      );
      hide((old) =>
        visible ? old.filter((x) => x !== key) : [...new Set([...old, key])],
      );
    }
  }
  const token = useRef(""),
    editor = useRef<HTMLDivElement>(null);
  const projected = (k: string) => {
    const d = draft.get(k);
    return (d?.base ?? value(k)) + (d?.delta ?? 0);
  };
  function reset() {
    stage(new Map());
    edit(new Map());
    fail("");
    token.current = "";
  }
  function cancel() {
    if (!busy) {
      reset();
      open("");
    }
  }
  function close() {
    if (!dirty || confirm("¿Descartar cambios pendientes?")) cancel();
  }
  useEffect(() => {
    if (!panel) return;
    function unload(e: BeforeUnloadEvent) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function keydown(e: KeyboardEvent) {
      if (
        e.key === "Enter" &&
        !(e.target as HTMLElement).closest("button,input,textarea,select")
      ) {
        e.preventDefault();
        void apply();
      }
    }
    const at = location.href,
      idx = history.state?.idx;
    function back(e: PopStateEvent) {
      if (
        !dirty ||
        location.href === at ||
        confirm("¿Descartar cambios pendientes?")
      )
        return;
      e.stopImmediatePropagation();
      const distance = idx - e.state?.idx;
      if (distance) history.go(distance);
      else history.pushState({ idx }, "", at);
    }
    window.addEventListener("popstate", back, true);
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("popstate", back, true);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", keydown);
    };
  });
  useEffect(() => {
    if (panel) editor.current?.focus();
  }, [panel]);
  async function apply() {
    if (busy) return;

    const next = new Map(draft);
    for (const [k, d] of draft) {
      if (d.base !== undefined && d.base !== value(k)) {
        if (
          !confirm(
            k +
              " ha cambiado a " +
              value(k) +
              ". ¿Fijar en " +
              projected(k) +
              "?",
          )
        )
          return;
        const delta = projected(k) - value(k);
        if (delta) next.set(k, { base: value(k), delta });
        else next.delete(k);
      }
    }
    if (!next.size) {
      publishVisibility();
      return cancel();
    }
    wait(true);
    fail("");
    const dialog = editor.current?.closest("dialog");
    if (dialog && mode === "Full" && !reduced)
      await dialog
        .animate(
          [{ opacity: 1 }, { opacity: 0, transform: "translateY(12px)" }],
          130,
        )
        .finished.catch(() => {});
    dialog?.close();
    try {
      token.current ||= id();
      await commit(token.current, next);
      publishVisibility();
      reset();
      open("");
    } catch (e) {
      fail(String(e));
      if (dialog?.isConnected) dialog.showModal();
    } finally {
      wait(false);
    }
  }
  function step(k: string, n: number, kind = "counter") {
    if (!writable || busy || !Number.isInteger(n) || Math.abs(n) > 9999 || !n)
      return;
    token.current = "";
    edit((old) => {
      const next = new Map(old);
      function add(key: string, amount: number) {
        const d = next.get(key),
          delta = (d?.delta ?? 0) + amount;
        if (!delta) next.delete(key);
        else next.set(key, { ...d, delta });
      }
      add(k, n);
      if (kind === "combat" || kind === "resolveRad")
        add("Vida", kind === "combat" ? -n : n);
      return next;
    });
    if (!panel) open(k);
  }
  function exact(k: string) {
    const s = prompt("Nuevo valor · " + k, String(projected(k)));
    if (!s?.trim() || !Number.isInteger(+s)) return;
    const next = new Map(draft);
    if (+s === value(k)) next.delete(k);
    else next.set(k, { base: value(k), delta: +s - value(k) });
    token.current = "";
    edit(next);
  }
  function line(k: string) {
    const exclusive = markers.includes(k);
    const visible =
      visibility.get(k) ??
      (!!(projected(k) || pins.includes(k)) && !hidden.includes(k));
    return (
      <div key={k} className="line">
        <div className="counter">
          <span>
            <Icon name={k} />
            {k}
            {draft.has(k) && (
              <strong>
                {" "}
                {value(k)} → {projected(k)} (
                {projected(k) - value(k) > 0 ? "+" : ""}
                {projected(k) - value(k)})
              </strong>
            )}
          </span>
          {exclusive ? (
            <button
              disabled={!writable}
              onClick={() => step(k, projected(k) ? -1 : 1)}
            >
              {projected(k) ? "Ceder" : "Tomar"}
            </button>
          ) : (
            <>
              <button
                aria-label={"Restar " + k}
                disabled={!writable || (projected(k) <= 0 && k !== "Vida")}
                onClick={() => step(k, -1)}
              >
                −
              </button>
              <button
                disabled={!writable}
                aria-label={"Editar " + k}
                onClick={() => exact(k)}
              >
                {projected(k)}
              </button>
              <button
                aria-label={"Añadir " + k}
                disabled={!writable}
                onClick={() => step(k, 1)}
              >
                +
              </button>
            </>
          )}
        </div>
        {k === "Vida" && writable && (
          <div className="row">
            {[-5, 5].map((n) => (
              <button key={n} onClick={() => step(k, n)}>
                {n > 0 ? "+5" : "-5"}
              </button>
            ))}
            <button
              onClick={() => step(k, Number(prompt("Variación de vida (+/−)")))}
            >
              Variación ±
            </button>
          </div>
        )}
        {cmdKeys.includes(k) && (
          <button
            disabled={!writable}
            onClick={() => {
              const n = Number(
                prompt(
                  "Daño nuevo de combate que también se restará de la vida",
                ),
              );
              if (n > 0) step(k, n, "combat");
            }}
          >
            Aplicar daño y restar vida
          </button>
        )}
        {k === RAD && (
          <button
            disabled={!writable || !projected(k)}
            onClick={() => {
              const s = prompt(
                "¿Cuántas cartas no tierra enviaste al cementerio por radiación? (0–" +
                  projected(k) +
                  ")",
              );
              if (s === null) return;
              const n = Number(s);
              if (
                !s.trim() ||
                !Number.isInteger(n) ||
                n < 0 ||
                n > projected(k)
              ) {
                alert("Introduce un entero entre 0 y " + projected(k));
                return;
              }
              step(k, -n, "resolveRad");
            }}
          >
            Resolver radiación
          </button>
        )}
        {k !== "Vida" && !cmdKeys.includes(k) && (
          <button onClick={() => stage(new Map(visibility).set(k, !visible))}>
            {visible ? "Ocultar" : "Mostrar"}
          </button>
        )}
      </div>
    );
  }
  return (
    <div
      className={
        "seat" + (active ? " current" : "") + (defeated ? " defeated" : "")
      }
      data-seat={i}
    >
      <div className="medallion">
        <Portrait
          photo={portrait}
          avatar={
            portrait?.startsWith("data:") ? "photo" : portrait || player.avatar
          }
          index={i}
        />
        {online && (
          <i
            className={
              "presence " + (room.presence?.[player.uid] ? "connected" : "")
            }
            title={room.presence?.[player.uid] ? "En línea" : "Ausente"}
          />
        )}
        <button
          className="add"
          aria-label={"Contadores de " + player.name}
          onClick={() => open("Contadores")}
        >
          <Plus />
        </button>
        {effects.map((x) => (
          <Burst key={x.id} {...x} />
        ))}
      </div>
      <h2>{player.name}</h2>
      {(player.deck || player.commander) && (
        <small>
          {[player.deck, player.commander].filter(Boolean).join(" · ")}
        </small>
      )}
      <div className="scores">
        <div className="hp" tabIndex={0}>
          <button
            className="number"
            disabled={!writable}
            aria-label={"Vida " + player.name}
            onClick={(e) => {
              if (
                e.detail === 0 ||
                !matchMedia("(pointer:coarse)").matches ||
                e.currentTarget.parentElement?.dataset.tap
              )
                open("Vida");
              else e.currentTarget.parentElement!.dataset.tap = "1";
            }}
            onBlur={(e) => delete e.currentTarget.parentElement!.dataset.tap}
          >
            <motion.span
              key={life}
              initial={
                mode !== "Full" ||
                reduced ||
                !effects.some(
                  (x) =>
                    x.m.key === "Vida" ||
                    x.m.kind === "combat" ||
                    x.m.kind === "resolveRad",
                )
                  ? false
                  : { y: 4, opacity: 0.6 }
              }
              animate={{ y: 0, opacity: 1 }}
            >
              {life}
            </motion.span>
            <small>HP</small>
          </button>
          <div className="steps">
            {[-5, -1, 1, 5].map((n) => (
              <button
                disabled={!writable}
                key={n}
                onClick={() => step("Vida", n)}
              >
                {n > 0 ? "+" : ""}
                {n}
              </button>
            ))}
          </div>
        </div>
        {(commander || max > 0) && (
          <button
            className="number cmd"
            aria-label={"Daño de comandante " + player.name}
            onClick={() => open("Daño de comandante")}
          >
            {max}
            <sub>/21</sub>
            <small>CMD</small>
          </button>
        )}
      </div>
      {defeated && <strong>Revisar derrota</strong>}
      <div className="badges">
        {extras
          .filter((k) => (value(k) || pins.includes(k)) && !hidden.includes(k))
          .map((k) => (
            <button
              key={k}
              title={k}
              aria-label={k + " " + player.name}
              data-key={k}
              onClick={() => open(k)}
            >
              <Icon name={k} />
              {!markers.includes(k) && value(k)}
            </button>
          ))}
      </div>
      {panel && (
        <Modal
          title={player.name + " · Acciones"}
          close={close}
          escape={cancel}
        >
          <div className="draft" ref={editor} tabIndex={-1}>
            {error && <p role="alert">{error}</p>}
            <fieldset disabled={busy}>
              {[...keys]
                .sort(
                  (a, b) =>
                    Number(
                      b === panel ||
                        (panel === "Daño de comandante" && cmdKeys.includes(b)),
                    ) -
                    Number(
                      a === panel ||
                        (panel === "Daño de comandante" && cmdKeys.includes(a)),
                    ),
                )
                .map(line)}
            </fieldset>
            <div className="row confirmEdit">
              <button
                className="gold"
                disabled={busy}
                onClick={() => void apply()}
              >
                Apply &amp; Close
              </button>
              <button disabled={busy} onClick={cancel}>
                Cancel
              </button>
              <button disabled={busy} onClick={reset}>
                Reset Changes
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
