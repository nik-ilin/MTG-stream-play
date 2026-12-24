import { type Move, type Room, legacy } from "./model";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { local } from "./store";
import { run } from "./model";
import { catalog, scenes } from "./scenes";
import { environment } from "./environment";
export const classic = {
  captain: "Capitán del norte",
  duelist: "Duelista",
  bard: "Barda",
  monk: "Monje",
  witch: "Bruja del páramo",
  knight: "Caballero",
  ranger: "Explorador",
  queen: "Reina del ocaso",
  pirate: "Corsaria",
  scholar: "Erudito",
  orc: "Orco",
  countess: "Condesa élfica",
  seer: "Vidente",
  merchant: "Mercader",
  veteran: "Veterano",
  nomad: "Nómada",
};
export function Gallery({
  selected,
  choose,
}: {
  selected: string;
  choose: (id: string) => void;
}) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Galería de escenarios</summary>
      {open && (
        <div className="battlefields">
          {catalog.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={selected === s.id}
              onClick={() => choose(s.id)}
            >
              <img loading="lazy" src={s.thumbnail} alt="" />
              {s.name}
              <small>{s.description}</small>
            </button>
          ))}
        </div>
      )}
    </details>
  );
}
type Prefs = {
  scene: string;
  quality: string;
  motion: string;
  ambient: boolean;
};
export function useGraphics() {
  const [prefs, set] = useState<Prefs>(() => ({
    scene: "forest",
    quality: "Auto",
    motion: "Full",
    ambient: true,
    ...JSON.parse(localStorage.graphics || "{}"),
  }));
  function change(patch: Partial<Prefs>) {
    const next = { ...prefs, ...patch };
    localStorage.graphics = JSON.stringify(next);
    set(next);
  }
  return { prefs, change };
}
export function Graphics({
  settings,
  share,
  common,
}: {
  settings: ReturnType<typeof useGraphics>;
  share?: (k: string) => void;
  common?: string;
}) {
  const { prefs: p, change } = settings;
  const options = Object.entries(scenes).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));
  return (
    <>
      <label>
        Escenario local
        <select
          value={p.scene}
          onChange={(e) => change({ scene: e.target.value })}
        >
          {common && <option value="">Seguir la sala</option>}
          {options}
          <option value="custom">Imagen personal</option>
        </select>
      </label>
      <Gallery selected={p.scene} choose={(scene) => change({ scene })} />
      {p.scene === "custom" && (
        <input
          aria-label="Fondo personalizado"
          type="file"
          accept="image/png,image/webp,image/jpeg"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && ["image/png", "image/webp", "image/jpeg"].includes(f.type))
              run(
                local
                  .then((db) => db.put("cache", f, "backdrop"))
                  .then(() => window.dispatchEvent(new Event("backdrop"))),
              );
          }}
        />
      )}
      {share && (
        <label>
          Escenario de sala
          <select
            value={common}
            onChange={(e) => {
              share(e.target.value);
              change({ scene: "" });
            }}
          >
            {options}
          </select>
        </label>
      )}
      <label>
        Calidad
        <select
          value={p.quality}
          onChange={(e) => change({ quality: e.target.value })}
        >
          {["Auto", "Low", "Medium", "High"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Animaciones
        <select
          value={p.motion}
          onChange={(e) => change({ motion: e.target.value })}
        >
          {["Full", "Reduced", "Off"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={p.ambient}
          onChange={() => change({ ambient: !p.ambient })}
        />{" "}
        Efectos ambientales
      </label>
    </>
  );
}
export const portraits = {
  owl: "Búho",
  dragon: "Dragón anciano",
  fox: "Zorro místico",
  wolf: "Lobo espectral",
  kraken: "Kraken",
  eagle: "Águila celestial",
  serpent: "Serpiente ancestral",
  bat: "Murciélago nocturno",
  fire: "Mago del fuego",
  necro: "Nigromante",
  psychic: "Mentalista",
  druid: "Druida ancestral",
  paladin: "Paladín celestial",
  demon: "Demonio",
  angel: "Ángel guerrero",
  vampire: "Vampiro aristócrata",
  mask: "Guerrero enmascarado",
  mimic: "Mimic",
};
export function preset(avatar: string, index = 0) {
  const keys = Object.keys({ ...portraits, ...classic });
  return keys.includes(avatar)
    ? avatar
    : (keys[legacy.indexOf(avatar)] ?? keys[index % keys.length]);
}
export function Portrait({
  avatar,
  index = 0,
  photo,
}: {
  avatar: string;
  index?: number;
  photo?: string;
}) {
  const src =
    avatar === "photo" &&
    photo &&
    /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(photo)
      ? photo
      : "/avatars/" + preset(avatar, index) + ".webp";
  return (
    <span
      className="portrait"
      style={{ backgroundSize: "cover", backgroundImage: "url(" + src + ")" }}
    />
  );
}
export function GroupLog({
  m,
  room,
  ignored,
}: {
  m: Move;
  room: Room;
  ignored: boolean;
}) {
  return (
    <details>
      <summary>
        {new Date(m.time).toLocaleTimeString()} ·{" "}
        {ignored ? "Sin efecto · " : m.undo ? "Deshacer · " : ""}
        {room.players.find((p) => p?.uid === m.by)?.name} →{" "}
        {room.players[m.seat]?.name}
      </summary>
      {Array.isArray(m.changes) &&
        m.changes.map(
          (c, i) =>
            c && (
              <p key={i}>
                {c.counter} · {c.before} → {c.after} ({c.delta > 0 ? "+" : ""}
                {c.delta})
              </p>
            ),
        )}
    </details>
  );
}
export function Modal({
  title,
  escape,
  close,
  children,
}: {
  title: string;
  escape?: () => void;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        (escape ?? close)();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="window">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Backdrop({
  name,
  settings,
}: {
  name: string;
  settings: ReturnType<typeof useGraphics>;
}) {
  const [src, S] = useState(""),
    [paused, P] = useState(document.hidden);
  const { ambient, quality, motion } = settings.prefs;
  useEffect(() => {
    let url = "",
      live = true;
    function load() {
      if (name === "custom")
        run(
          local
            .then((db) => db.get("cache", "backdrop"))
            .then((f) => {
              if (f && live) {
                URL.revokeObjectURL(url);
                url = URL.createObjectURL(f);
                S(url);
              }
            }),
        );
    }
    const pause = () => P(document.hidden);
    load();
    window.addEventListener("backdrop", load);
    document.addEventListener("visibilitychange", pause);
    return () => {
      live = false;
      URL.revokeObjectURL(url);
      window.removeEventListener("backdrop", load);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [name]);
  const scene = catalog.find((s) => s.id === name) ?? catalog[0];
  const background = name === "custom" && src ? src : scene.backgroundLayers[0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState("");
  useEffect(() => {
    let live = true;
    const image = new Image();
    image.src = background;
    image
      .decode()
      .then(() => {
        if (live) setReady(background);
      })
      .catch(() => {
        if (live) setReady("");
      });
    return () => {
      live = false;
    };
  }, [background]);
  const active = ambient && motion === "Full" && !paused;
  useEffect(() => {
    if (!active || !canvas.current) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    function sync() {
      stop?.();
      if (!media.matches && canvas.current)
        try {
          stop = environment(
            canvas.current,
            quality,
            scene.color,
            scene.visualEffects,
          );
        } catch {
          stop = undefined;
        }
    }
    sync();
    media.addEventListener("change", sync);
    return () => {
      stop?.();
      media.removeEventListener("change", sync);
    };
  }, [active, quality, scene]);
  return (
    <div
      aria-hidden
      className={"land " + name}
      style={{ backgroundImage: scene.fallbackBackground }}
    >
      {ready === background && (
        <div
          className="vista"
          key={ready}
          style={{ backgroundImage: "url(" + ready + ")" }}
        />
      )}
      {active && <canvas ref={canvas} />}
    </div>
  );
}
