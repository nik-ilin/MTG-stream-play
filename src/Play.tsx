import { analyze, archetypes, vote } from "./analysis";
import { catalogVersion, modes, pick, scenes, type Mode } from "./scenes";
import { Gallery } from "./Visual";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  useSearchParams,
  useParams,
  useNavigate,
  Link,
  Navigate,
} from "react-router-dom";
import { signInAnonymously } from "firebase/auth";
import {
  get,
  runTransaction,
  onValue,
  ref,
  onDisconnect,
  push,
  set,
  update,
  serverTimestamp,
  remove,
} from "firebase/database";
import {
  preset,
  GroupLog,
  Graphics,
  Backdrop,
  Modal,
  useGraphics,
} from "./Visual";
import { Seat, useImpacts } from "./Seat";
import "./arena.css";
import {
  Maximize,
  Undo2,
  Copy,
  ExternalLink,
  Settings,
  ScrollText,
  ArrowLeft,
} from "lucide-react";
import { cloud } from "./firebase";
import {
  formats,
  id,
  report,
  run,
  type Move,
  type Room,
  type Player,
} from "./model";
import {
  prepare,
  type Draft,
  counters,
  duration,
  lifeFor,
  random,
  reduceRoom,
} from "./game";
import { local, type Library } from "./store";
const roomRef = (code: string) => ref(cloud!.rt, "rooms/" + code);
function Timer({ start, end }: { start: number; end: number }) {
  const [now, N] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => N(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <b>{duration(Math.max(0, (end || now) - start))}</b>;
}
export function Play({ lib }: { lib: Library }) {
  const { matchId } = useParams(),
    navigate = useNavigate();
  const [params] = useSearchParams(),
    settings = useGraphics();
  const [panel, panelSet] = useState(""),
    [override, overrideSet] = useState(
      () => sessionStorage.getItem("prefer-local/" + matchId) === "1",
    );
  const code =
      matchId && !matchId.startsWith("local-")
        ? matchId
        : params.get("room") || "",
    online = !!code;
  const lastKey = "last-room/" + (cloud?.auth.currentUser?.uid || "");
  const recent = sessionStorage.getItem(lastKey);
  const resume =
    recent && /^[a-f0-9-]{36}$/.test(recent) ? (
      <Link className="tool" to={"/play/match/" + recent}>
        Volver a sala online
      </Link>
    ) : null;
  const uid = online ? cloud?.auth.currentUser?.uid || "local" : "local";
  const [state, R] = useState<{ code: string; room: Room | null }>(),
    [connected, C] = useState(false);
  const r = state?.code === code ? state.room : undefined;
  const [format, F] = useState(lib.profile.format),
    [size, S] = useState(2),
    [life, L] = useState(lifeFor(format, size)),
    [join, J] = useState(""),
    [win, W] = useState(0);
  const [order, orderSet] = useState<number[]>([]);
  const preferencesKey = (key: string) =>
    "battle/" + (lib.uid || "guest") + "/" + key;
  const [savedChoice] = useState(
    () =>
      JSON.parse(
        sessionStorage.getItem(preferencesKey(matchId ?? "")) || "{}",
      ) as {
        deck?: string;
        commander?: string;
        theme?: string;
        share?: boolean;
        publicName?: boolean;
        mode?: Mode;
        manual?: string;
      },
  );
  const [deck, D] = useState(savedChoice.deck ?? ""),
    [commander, K] = useState(savedChoice.commander ?? "");
  const me = r?.players.findIndex((p) => p?.uid === uid) ?? -1,
    host = r?.metadata.host === uid;
  const game = useMemo(() => (r ? reduceRoom(r) : null), [r]);
  const [photos, photosSet] = useState<Record<string, string>>({});
  const mine =
    lib.profile.avatar === "photo" ? lib.photo : preset(lib.profile.avatar);
  useEffect(() => {
    photosSet({});
    if (!code || me < 0 || !cloud) return;
    return onValue(
      ref(cloud.rt, "roomAvatars/" + code),
      (s) => photosSet(s.val() ?? {}),
      report,
    );
  }, [code, me, uid]);
  useEffect(() => {
    if (!code || me < 0 || !connected || !mine || !lib.ready || game?.end)
      return;
    const path = ref(cloud!.rt, "roomAvatars/" + code + "/" + uid);
    let active = true;
    run(
      get(path).then((s) => {
        if (active && s.val() !== mine) return set(path, mine);
      }),
    );
    return () => {
      active = false;
    };
  }, [code, uid, me, mine, lib.ready, connected, game?.end]);
  const saved = useRef("");
  const [finishing, wait] = useState(false);
  const [archived, archive] = useState("");

  const effects = useImpacts(game, settings.prefs.motion);
  useEffect(() => {
    let active = true;
    if (!code) {
      const channel = new BroadcastChannel("table/" + (lib.uid || "guest"));
      const load = () =>
        local
          .then((db) => db.get("data", "game/" + (lib.uid || "guest")))
          .then((room) => {
            if (active) R({ code, room: room ?? null });
          });
      void load();
      channel.onmessage = load;
      return () => {
        channel.close();
        active = false;
      };
    }
    if (!cloud || !/^[a-f0-9-]{36}$/.test(code)) {
      report("Enlace incorrecto o Firebase sin configurar");
      R({ code, room: null });
      return;
    }
    if (uid === "local") {
      run(signInAnonymously(cloud.auth));
      return;
    }
    const off = onValue(
      roomRef(code),
      (s) => R({ code, room: s.val() }),
      report,
    );
    const conn = onValue(ref(cloud.rt, ".info/connected"), (s) => C(s.val()));
    return () => {
      off();
      conn();
    };
  }, [code, uid]);
  useEffect(() => {
    if (!code || me < 0 || !connected) return;
    const path = push(ref(cloud!.rt, "rooms/" + code + "/presence/" + uid));
    let active = true;
    run(
      onDisconnect(path)
        .remove()
        .then(() => (active ? set(path, true) : undefined)),
    );
    return () => {
      active = false;
      run(remove(path));
    };
  }, [code, me, connected, uid]);
  useEffect(() => {
    if (!r || me < 0 || finishing) return;
    if (code) {
      if (!game?.end) sessionStorage.setItem(lastKey, code);
      else if (sessionStorage.getItem(lastKey) === code)
        sessionStorage.removeItem(lastKey);
    }
    if (code && lib.uid && !game?.end)
      localStorage.setItem("pending/" + uid + "/" + code, "1");
    if (!game?.end) return;
    const key = game.end + "-" + (code || r.metadata.created);
    if (saved.current === key) return;
    if (lib.matches.some((m) => m.id === key)) {
      archive(key);
      return;
    }
    saved.current = key;
    const { metadata, actions } = r;
    const chosen = JSON.parse(
      sessionStorage.getItem(preferencesKey(code)) || "{}",
    ).deck;
    const privateDeck = lib.decks.find((d) => d.id === chosen);
    const players = r.players.map((p, i) =>
      i === me && online && privateDeck ? { ...p, deck: privateDeck.name } : p,
    );
    run(
      lib
        .write("matches", [
          { id: key, rev: 0, seat: me, room: { metadata, players, actions } },
        ])
        .then(() => {
          archive(key);
          if (code) localStorage.removeItem("pending/" + uid + "/" + code);
        })
        .catch((e) => {
          saved.current = "";
          throw e;
        }),
    );
  }, [game, r, lib.matches, me, code, finishing]);
  const [theme, setTheme] = useState(savedChoice.theme ?? ""),
    [share, setShare] = useState(savedChoice.share ?? false),
    [mode, modeSet] = useState<Mode>(savedChoice.mode ?? "Adaptive"),
    [manual, manualSet] = useState(
      savedChoice.manual ??
        (settings.prefs.scene === "custom"
          ? "forest"
          : settings.prefs.scene || "forest"),
    );
  const [publicName, allowName] = useState(savedChoice.publicName ?? false);
  function remember(k: string) {
    sessionStorage.setItem(
      preferencesKey(k),
      JSON.stringify({
        theme,
        share,
        mode,
        manual,
        publicName,
        deck,
        commander,
      }),
    );
  }
  const selected = lib.decks.find((d) => d.id === deck);
  const profile = useMemo(
    () =>
      selected?.analysis && selected.commander === commander
        ? selected.analysis
        : analyze({ commander, items: {}, rev: 0 }, commander ? lib.cards : []),
    [commander, selected, lib.cards],
  );
  function lobby(net: boolean) {
    return {
      ready: true,
      ...(!net || share ? { votes: vote(profile, theme) } : {}),
    };
  }
  const scenarioControls = (
    <>
      <label>
        Selección de escenario
        <select value={mode} onChange={(e) => modeSet(e.target.value as Mode)}>
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {mode === "Manual" && (
        <>
          <label>
            Campo de batalla
            <select value={manual} onChange={(e) => manualSet(e.target.value)}>
              {Object.entries(scenes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <Gallery selected={manual} choose={manualSet} />
        </>
      )}
    </>
  );
  function choose(v: string) {
    D(v);
    K(lib.decks.find((d) => d.id === v)?.commander ?? "");
  }
  const deckInput = (
    <>
      <label>
        Mi mazo
        <select value={deck} onChange={(e) => choose(e.target.value)}>
          <option value="">Sin mazo</option>
          {lib.decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Comandantes, separados por coma
        <input
          maxLength={100}
          value={commander}
          onChange={(e) => K(e.target.value)}
        />
      </label>
      <label>
        Temática manual
        <select value={theme} onChange={(e) => setTheme(e.target.value)}>
          <option value="">Automática</option>
          {archetypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <small>
        {theme || profile.manualOverride.join(", ") || profile.primaryArchetype}{" "}
        · {theme ? "Manual" : profile.confidence + "% estimado"}
      </small>
      {cloud && (
        <>
          <label>
            <input
              type="checkbox"
              checked={share}
              onChange={(e) => setShare(e.target.checked)}
            />{" "}
            Compartir hasta tres preferencias de escenario online
          </label>
          <label>
            <input
              type="checkbox"
              checked={publicName}
              onChange={(e) => allowName(e.target.checked)}
            />{" "}
            Mostrar nombre de mazo y comandantes en la sala
          </label>
        </>
      )}
    </>
  );
  async function identity() {
    return (
      cloud!.auth.currentUser ?? (await signInAnonymously(cloud!.auth)).user
    ).uid;
  }
  function player(uid: string): Player {
    return {
      uid,
      avatar: lib.profile.avatar,
      name: lib.profile.name,
      deck: uid === "local" || publicName ? (selected?.name ?? "") : "",
      commander: uid === "local" || publicName ? commander : "",
    };
  }
  async function enter() {
    const u = await identity(),
      room = (await get(roomRef(code))).val() as Room;
    if (room.players.some((p) => p?.uid === u)) return;
    const slot = Array.from({ length: room.metadata.size }, (_, i) => i).find(
      (i) => !room.players[i],
    );
    if (slot === undefined) throw Error("Sala completa");
    remember(code);
    await update(roomRef(code), {
      ["players/" + slot]: player(u),
      ["lobby/" + slot]: lobby(true),
      ["seats/" + u]: String(slot),
    });
  }
  async function create(f: FormData, net: boolean) {
    orderSet([]);
    archive("");
    const host = net ? await identity() : "local";
    const metadata = {
      host,
      format,
      life,
      size,
      created: Date.now(),
      custom: String(f.get("custom")),
      name: String(f.get("name")),
    };
    if (net) {
      const key = id();
      await update(roomRef(key), {
        metadata,
        "players/0": player(host),
        "lobby/0": lobby(true),
        ["seats/" + host]: "0",
      });
      remember(key);
      navigate("/play/match/" + key);
      return;
    }
    const localDeck = (i: number) =>
      lib.decks.find((d) => d.name === f.get("d" + i));
    const players = [
      player(host),
      ...Array.from({ length: size - 1 }, (_, i) => ({
        uid: "seat" + i,
        name: String(f.get("p" + i)) || "Jugador " + (i + 2),
        avatar: "",
        deck: String(f.get("d" + i)),
        commander: String(f.get("c" + i)) || localDeck(i)?.commander || "",
      })),
    ];
    await persist({
      metadata,
      players,
      lobby: Object.fromEntries(
        players.map((p, i) => [
          i,
          i === 0
            ? lobby(false)
            : {
                ready: true,
                votes: vote(
                  (localDeck(i - 1)?.commander === p.commander
                    ? localDeck(i - 1)?.analysis
                    : undefined) ??
                    analyze(
                      { commander: p.commander, items: {}, rev: 0 },
                      lib.cards,
                    ),
                  String(f.get("theme" + i) || ""),
                ),
              },
        ]),
      ),
    });
    remember("local-" + metadata.created);
    navigate("/play/match/local-" + metadata.created);
  }
  async function persist(room: Room | null) {
    await (await local).put("data", room, "game/" + (lib.uid || "guest"));
    R({ code: "", room });
    const bus = new BroadcastChannel("table/" + (lib.uid || "guest"));
    bus.postMessage(true);
    bus.close();
  }
  async function commit(
    seat: number,
    actionId: string,
    draft: Draft,
    undo = "",
  ) {
    if (!r || !matchId) throw Error("Mesa no disponible");
    const build = (room: Room) =>
      prepare(room, matchId, uid, seat, actionId, draft, undo);
    if (!online) return append((current) => build(current)?.move);
    if (!connected) throw Error("Sin conexión. Reintenta al reconectar.");
    let current = r;
    for (let attempt = 0; attempt < 8; attempt++) {
      const edit = build(current);
      if (!edit) return;
      const location = ref(
        cloud!.rt,
        "rooms/" + code + "/actions/" + edit.slot,
      );
      // The next immutable slot serializes edits without write access to siblings.
      const result = await runTransaction(
        location,
        (v) =>
          v == null ? { ...edit.move, time: serverTimestamp() } : undefined,
        { applyLocally: false },
      );
      if (result.committed) return;
      current = (await get(roomRef(code))).val();
    }
    throw Error("La mesa está ocupada. Reintenta.");
  }
  async function append(input: Move | ((current: Room) => Move | undefined)) {
    const db = await local,
      tx = db.transaction("data", "readwrite"),
      key = "game/" + (lib.uid || "guest");
    const current: Room = await tx.store.get(key);
    if (
      !current ||
      current.metadata.created !== r?.metadata.created ||
      reduceRoom(current).end
    )
      throw Error("Partida cerrada");
    const m = typeof input === "function" ? input(current) : input;
    if (!m) return;
    m.time = Math.max(
      m.time,
      ...Object.values(current.actions ?? {}).map((x) => x.time + 1),
    );
    const room = { ...current, actions: { ...current.actions, [id()]: m } };
    await tx.store.put(room, key);
    await tx.done;
    R({ code: "", room });
    const bus = new BroadcastChannel("table/" + (lib.uid || "guest"));
    bus.postMessage(true);
    bus.close();
  }
  function move(kind: Move["kind"], seat = 0, key = "", value = 0, undo = "") {
    if (!r) return;
    const m: Move = { by: uid, time: Date.now(), kind, seat, key, value, undo };
    if (kind === "start") {
      const rows = Object.values(r.lobby ?? {}).map((x) => x?.votes ?? {});
      const recent = lib.matches
        .slice(0, 3)
        .map((x) => reduceRoom(x.room).scene);
      const choice = pick(
        mode,
        manual,
        rows,
        r.metadata.size,
        recent,
        random(1000000) / 1000000,
      );
      m.battlefield = { id: choice.id, mode, version: catalogVersion };
      const img = new Image();
      img.src = "/scenes/" + choice.id + ".webp";
    }
    if (online) {
      const k = push(roomRef(code)).key!;
      if (kind === "finish") wait(true);
      run(
        update(roomRef(code), {
          ["actions/" + k]: { ...m, time: serverTimestamp() },
          ...(kind === "finish"
            ? { finished: k }
            : kind === "start"
              ? { started: k }
              : {}),
        }).finally(() => {
          if (kind === "finish") wait(false);
        }),
      );
    } else run(append(m));
  }
  if (!matchId && code && !/^[a-f0-9-]{36}$/.test(code))
    return <Navigate replace to="/play" />;
  if (!matchId && code) return <Navigate replace to={"/play/match/" + code} />;
  if (r === undefined) return <p>Conectando…</p>;
  if (online && !r)
    return (
      <button onClick={() => navigate("/play")}>
        Sala inexistente · Volver
      </button>
    );
  if (matchId && !online && (!r || matchId !== "local-" + r.metadata.created))
    return (
      <Link className="tool" to="/play">
        Mesa cerrada · Volver
      </Link>
    );
  if (!matchId && r)
    return (
      <section>
        {resume}
        <h2>{r.metadata.name}</h2>
        <Link
          className="tool gold"
          to={"/play/match/local-" + r.metadata.created}
        >
          Volver a la mesa
        </Link>{" "}
        <button
          onClick={() => {
            if (game?.end || confirm("¿Descartar mesa local?"))
              run(persist(null));
          }}
        >
          Nueva mesa
        </button>
      </section>
    );
  if (!r || !game)
    return (
      <div className="split">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(
              create(
                new FormData(e.currentTarget),
                (e.nativeEvent as SubmitEvent).submitter?.id === "online",
              ),
            );
          }}
        >
          {resume}
          <h2>Nueva partida</h2>
          <label>
            Nombre de sala
            <input required maxLength={60} name="name" defaultValue="Mesa 01" />
          </label>
          <div className="fields">
            <label>
              Formato
              <select
                value={format}
                onChange={(e) => {
                  F(e.target.value);
                  L(lifeFor(e.target.value, size));
                }}
              >
                {formats.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Jugadores
              <select
                value={size}
                onChange={(e) => {
                  S(+e.target.value);
                  L(lifeFor(format, +e.target.value));
                }}
              >
                {[2, 3, 4].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Vida inicial
              <input
                required
                type="number"
                min={1}
                max={999}
                value={life}
                onChange={(e) => L(+e.target.value)}
              />
            </label>
            {deckInput}
            <label>
              Contadores separados por coma
              <input name="custom" maxLength={80} />
            </label>
          </div>
          <details>
            <summary>Jugadores locales · orden de turno</summary>
            <datalist id="localDecks">
              {lib.decks.map((x) => (
                <option key={x.id} value={x.name} />
              ))}
            </datalist>
            {Array.from({ length: size - 1 }, (_, i) => (
              <div className="fields" key={i}>
                <input name={"p" + i} placeholder={"Jugador " + (i + 2)} />
                <input list="localDecks" name={"d" + i} placeholder="Mazo" />
                <input name={"c" + i} placeholder="Comandante" />
                <select
                  aria-label={"Temática jugador " + (i + 2)}
                  name={"theme" + i}
                >
                  <option value="">Automática</option>
                  {archetypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            ))}
          </details>
          <div className="row">
            <button className="gold">Crear local</button>
            {cloud && <button id="online">Crear online</button>}
          </div>
        </form>
        <section>
          {scenarioControls}
          <Graphics
            settings={{
              ...settings,
              change: (p) => {
                settings.change(p);
                if (p.scene && p.scene !== "custom") {
                  modeSet("Manual");
                  manualSet(p.scene);
                }
              },
            }}
          />
          <h2>Unirse a sala</h2>
          {cloud ? (
            <>
              <input
                placeholder="Código o enlace"
                value={join}
                onChange={(e) => J(e.target.value)}
              />
              <button
                onClick={() =>
                  navigate(
                    "/play/match/" +
                      join
                        .trim()
                        .split(/room=|\//)
                        .pop(),
                  )
                }
              >
                Abrir invitación
              </button>
            </>
          ) : (
            <p>
              El modo online requiere configurar Firebase. Puedes jugar en local
              y compartir pantalla por Discord.
            </p>
          )}
        </section>
      </div>
    );
  const { players, metadata: meta } = r;
  const { log, start, end, turn, get: count, changes } = game;
  const seats = Array.from({ length: meta.size }, (_, i) => i);
  const sequence = order.length === meta.size ? order : seats;
  const requested =
    log
      .find(([, m]) => m.kind === "start")?.[1]
      .key.split(",")
      .map(Number) ?? [];
  const turns =
    requested.length === meta.size && seats.every((i) => requested.includes(i))
      ? requested
      : seats;
  const undo = [...changes].reverse().find(([, m]) => m.by === uid);
  const common =
    start && (online || log.some(([, m]) => m.battlefield)) ? game.scene : "";
  const scene =
    common && !override && settings.prefs.scene !== "custom"
      ? common
      : settings.prefs.scene || common || "forest";
  const active = !!start && !end && (!online || connected);
  return (
    <div
      className="arena"
      data-motion={settings.prefs.motion}
      data-quality={settings.prefs.quality}
    >
      <Backdrop name={scene} settings={settings} />
      <div className="hud">
        <Link className="tool" aria-label="Dashboard" to="/">
          <ArrowLeft />
        </Link>
        <div className="title">
          {meta.name}
          <small>
            {meta.format}{" "}
            {online ? (connected ? "· Online" : "· Reconectando") : ""}
          </small>
        </div>
        {!!start && <Timer start={start} end={end} />}
        {online && (
          <button
            onClick={() =>
              run(
                navigator.clipboard
                  .writeText(location.href)
                  .then(() => report("Invitación copiada")),
              )
            }
          >
            <Copy />
            Invitar
          </button>
        )}
        <a
          className="tool"
          aria-label="Abrir mesa en otra pestaña"
          href={location.href}
          target="_blank"
          rel="noopener"
        >
          <ExternalLink />
        </a>
        <button
          aria-label="Escenario y ajustes"
          onClick={() => panelSet("settings")}
        >
          <Settings />
        </button>
        <button
          aria-label="Historial de acciones"
          onClick={() => panelSet("log")}
        >
          <ScrollText />
        </button>
        <button
          aria-label="Pantalla completa"
          onClick={() =>
            run(
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen(),
            )
          }
        >
          <Maximize />
        </button>
      </div>
      {panel === "settings" && (
        <Modal title="Mesa" close={() => panelSet("")}>
          <Graphics
            common={common}
            share={
              online && host && common && !end
                ? (key) => {
                    move("scene", 0, key);
                    overrideSet(false);
                  }
                : undefined
            }
            settings={{
              prefs: {
                ...settings.prefs,
                scene:
                  common && !override && settings.prefs.scene !== "custom"
                    ? ""
                    : settings.prefs.scene || "forest",
              },
              change: (p) => {
                settings.change(p);
                if (p.scene !== undefined) {
                  overrideSet(!!p.scene);
                  sessionStorage.setItem(
                    "prefer-local/" + matchId,
                    p.scene ? "1" : "0",
                  );
                }
              },
            }}
          />
          {online ? (
            <p>{code}</p>
          ) : (
            <button
              onClick={() => {
                if (end || confirm("¿Descartar partida local?"))
                  run(persist(null).then(() => navigate("/play")));
              }}
            >
              Nueva mesa
            </button>
          )}
        </Modal>
      )}
      {me < 0 ? (
        <section>
          {deckInput}
          <button onClick={() => run(enter())}>
            Unirme como {lib.profile.name}
          </button>
        </section>
      ) : (
        <>
          {!start && (
            <div className="order lobby">
              <div className="row">
                {players.map(
                  (p, i) =>
                    p && (
                      <span key={i}>
                        {p.name} · {r.lobby?.[i]?.ready ? "Listo" : "En espera"}
                      </span>
                    ),
                )}
              </div>
              <details>
                <summary>Preparación de mesa{host ? " · " + mode : ""}</summary>
                <small>
                  {
                    Object.values(r.lobby ?? {}).filter(
                      (x) => Object.keys(x?.votes ?? {}).length,
                    ).length
                  }
                  /{meta.size} preferencias disponibles. Sin preferencias,
                  Adaptive sortea el escenario.
                </small>
                {host && scenarioControls}
                {deckInput}
                <button
                  onClick={() => {
                    remember(matchId!);
                    const l = lobby(online);
                    if (online)
                      run(
                        update(roomRef(code), {
                          ["lobby/" + me]: l,
                          ["players/" + me]: player(uid),
                        }),
                      );
                    else
                      run(
                        persist({
                          ...r,
                          players: players.map((p, i) =>
                            i === me ? player(uid) : p,
                          ),
                          lobby: { ...r.lobby, [me]: l },
                        }),
                      );
                  }}
                >
                  Confirmar selección
                </button>
                <button
                  onClick={() =>
                    online
                      ? run(
                          set(
                            ref(
                              cloud!.rt,
                              "rooms/" + code + "/lobby/" + me + "/ready",
                            ),
                            !r.lobby?.[me]?.ready,
                          ),
                        )
                      : run(
                          persist({
                            ...r,
                            lobby: {
                              ...r.lobby,
                              [me]: {
                                ...r.lobby?.[me],
                                ready: !r.lobby?.[me]?.ready,
                              },
                            },
                          }),
                        )
                  }
                >
                  Cambiar disponibilidad
                </button>
              </details>
            </div>
          )}
          {!start && host && (
            <>
              <details className="order">
                <summary>Orden de turnos</summary>
                {sequence.map((seat, index) => (
                  <div className="row" key={seat}>
                    {index + 1} · {players[seat]?.name || "Plaza " + (seat + 1)}
                    <button
                      disabled={!index}
                      onClick={() => {
                        const next = [...sequence];
                        next.splice(index, 1);
                        next.splice(index - 1, 0, seat);
                        orderSet(next);
                      }}
                    >
                      Subir
                    </button>
                  </div>
                ))}
              </details>
              <button
                className="gold"
                disabled={players.filter(Boolean).length !== meta.size}
                onClick={() => move("start", sequence[0], sequence.join(","))}
              >
                Iniciar partida · {players.filter(Boolean).length}/{meta.size}
              </button>
            </>
          )}
          {end > 0 && (
            <h2
              className={
                effects.some((x) => x.m.kind === "finish")
                  ? "victory celebrate"
                  : "victory"
              }
            >
              Victoria · {players[game.winner]?.name}
              <small>
                {archived ? "Historial guardado" : "Guardando resultado…"}
              </small>
            </h2>
          )}
          <div className="seats" data-size={meta.size}>
            {players.map(
              (p, i) =>
                p && (
                  <Seat
                    key={p.uid}
                    room={r}
                    game={game}
                    mode={settings.prefs.motion}
                    i={i}
                    online={online}
                    commit={(actionId, draft) => commit(i, actionId, draft)}
                    portrait={i === me ? mine : photos[p.uid]}
                    writable={active && (host || i === me)}
                    effects={effects.filter((x) => x.m.seat === i)}
                  />
                ),
            )}
          </div>
          {active && (
            <div className="dock">
              <div className="row">
                {host && (
                  <>
                    <button
                      className="gold"
                      onClick={() =>
                        move(
                          "turn",
                          turns[(turns.indexOf(turn) + 1) % turns.length],
                        )
                      }
                    >
                      Pasar turno
                    </button>
                    <button
                      onClick={() =>
                        move("turn", random(players.length), "Sorteo")
                      }
                    >
                      Sortear inicio
                    </button>
                  </>
                )}
                <button
                  disabled={!undo}
                  onClick={() => {
                    if (undo) {
                      const [k, m] = undo;
                      if (m.kind === "group") {
                        run(commit(m.seat, id(), new Map(), k));
                        return;
                      }
                      if (
                        (m.key === "Radiación" || m.key.startsWith("Daño #")) &&
                        m.value > count(m.seat, m.key)
                      ) {
                        report(
                          "No se puede deshacer sin dejar el contador negativo.",
                        );
                        return;
                      }
                      move(m.kind, m.seat, m.key, -m.value, k);
                    }
                  }}
                >
                  <Undo2 />
                  Deshacer contador
                </button>
                <button onClick={() => move("roll", me, "D20", random(20) + 1)}>
                  D20
                </button>
                <button onClick={() => panelSet("dice")}>Dados</button>
                {panel === "dice" && (
                  <Modal title="Dados y moneda" close={() => panelSet("")}>
                    <div className="choices">
                      {[4, 6, 8, 10, 12, 2].map((n) => (
                        <button
                          key={n}
                          onClick={() => {
                            panelSet("");
                            move(
                              "roll",
                              me,
                              n === 2 ? "Moneda" : "D" + n,
                              random(n) + 1,
                            );
                          }}
                        >
                          {n === 2 ? "Moneda" : "D" + n}
                        </button>
                      ))}
                    </div>
                  </Modal>
                )}
              </div>
              {host && (
                <div className="row">
                  <button
                    onClick={() =>
                      confirm("¿Reiniciar contadores y reloj?") &&
                      move("reset", turns[0])
                    }
                  >
                    Reiniciar
                  </button>
                  <select
                    aria-label="Ganador"
                    value={win}
                    onChange={(e) => W(+e.target.value)}
                  >
                    {players.map((p, i) => (
                      <option key={i} value={i}>
                        Ganador · {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      confirm(
                        "¿Finalizar con victoria de " + players[win].name + "?",
                      ) && move("finish", win)
                    }
                  >
                    Finalizar
                  </button>
                </div>
              )}
            </div>
          )}
          {log.at(-1)?.[1].kind === "roll" && (
            <div className="roll">
              {players[log.at(-1)![1].seat]?.name} · roll {log.at(-1)![1].key} ·{" "}
              {log.at(-1)![1].key === "Moneda"
                ? log.at(-1)![1].value === 1
                  ? "Cara"
                  : "Cruz"
                : log.at(-1)![1].value}
            </div>
          )}
          {panel === "log" && (
            <Modal title="Crónica" close={() => panelSet("")}>
              <div className="results">
                {[...log].reverse().map(([k, m]) =>
                  m.kind === "group" ? (
                    <GroupLog
                      key={k}
                      m={m}
                      room={r}
                      ignored={game.ignored.has(k)}
                    />
                  ) : (
                    <p key={k}>
                      {new Date(m.time).toLocaleTimeString()} ·{" "}
                      {game.ignored.has(k) ? "Sin efecto · " : ""}
                      {players[m.seat]?.name} · {m.undo ? "Deshacer" : m.kind}{" "}
                      {m.key}{" "}
                      {m.key === "Moneda"
                        ? m.value === 1
                          ? "Cara"
                          : "Cruz"
                        : m.value || ""}
                    </p>
                  ),
                )}
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
