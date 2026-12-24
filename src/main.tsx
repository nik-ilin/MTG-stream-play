import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  Swords,
  LibraryBig,
  Layers,
  History,
  Settings,
  UserRound,
  Gem,
  Menu,
} from "lucide-react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { get, ref } from "firebase/database";
import { reduceRoom } from "./game";
import { cloud } from "./firebase";
import { useLibrary } from "./store";
import { run } from "./model";
import { Stats } from "./Stats";
import { Account } from "./Account";
import "@fontsource-variable/manrope";
import "@fontsource-variable/cinzel";
import "./style.css";
import { Portrait } from "./Visual";
const Collection = lazy(() =>
  import("./Collection").then((m) => ({ default: m.Collection })),
);
const Play = lazy(() => import("./Play").then((m) => ({ default: m.Play })));
const Decks = lazy(() => import("./Decks").then((m) => ({ default: m.Decks })));
const pages = [
  ["/", "Dashboard", LayoutDashboard],
  ["/play", "Play", Swords],
  ["/collection", "Collection", LibraryBig],
  ["/decks", "Decks", Layers],
  ["/history", "Match History", History],
  ["/profile", "Profile", UserRound],
  ["/settings", "Settings", Settings],
] as const;
function Workspace({ user }: { user: User | null }) {
  const lib = useLibrary(user && !user.isAnonymous ? user.uid : "");
  const [open, O] = useState(false),
    path = useLocation().pathname;
  useEffect(() => {
    if (lib.ready && lib.uid && !lib.profile.rev)
      run(
        lib.write("settings", [
          {
            ...lib.profile,
            created: Date.parse(user!.metadata.creationTime!) || Date.now(),
            name:
              user?.displayName?.slice(0, 40) ||
              "Jugador " + lib.uid.slice(0, 4),
          },
        ]),
      );
  }, [lib.ready, lib.uid]);
  useEffect(() => {
    if (!lib.ready || !lib.uid || !cloud) return;
    const prefix = "pending/" + lib.uid + "/";
    for (const k of Object.keys(localStorage).filter((k) =>
      k.startsWith(prefix),
    )) {
      const code = k.slice(prefix.length);
      run(
        (async () => {
          const snapshot = await get(ref(cloud!.rt, "rooms/" + code));
          const room = snapshot.val();
          if (!room?.finished) return;
          const { metadata, players, actions } = room;
          const seat = players.findIndex(
            (p: { uid: string }) => p.uid === lib.uid,
          );
          if (seat < 0) return;
          const key = reduceRoom(room).end + "-" + code;
          if (!lib.matches.some((m) => m.id === key))
            await lib.write("matches", [
              { id: key, rev: 0, room: { metadata, players, actions }, seat },
            ]);
          localStorage.removeItem(k);
        })(),
      );
    }
  }, [lib.ready, lib.uid]);
  if (path.startsWith("/play/match/"))
    return (
      <Suspense fallback={<p>Abriendo mesa…</p>}>
        {lib.ready && (
          <Routes>
            <Route path="/play/match/:matchId" element={<Play lib={lib} />} />
          </Routes>
        )}
      </Suspense>
    );
  return (
    <>
      <aside className={open ? "show" : ""}>
        <div className="brand">
          <Gem />
          MTG <span>Companion</span>
        </div>
        <nav>
          {pages.map(([url, label, Icon]) => (
            <NavLink key={url} to={url} onClick={() => O(false)}>
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main data-page={path}>
        <header>
          <button aria-label="Menú" onClick={() => O(!open)}>
            <Menu />
          </button>
          <h2>{pages.find(([url]) => path === url)?.[1]}</h2>
          <small className="sync">● {lib.status}</small>
          <NavLink to="/profile">
            <Portrait photo={lib.photo} avatar={lib.profile.avatar} />{" "}
            <span>{lib.profile.name}</span>
          </NavLink>
        </header>
        <Suspense fallback={<p>Cargando…</p>}>
          {lib.ready ? (
            <Routes>
              <Route path="/" element={<Stats lib={lib} home />} />
              <Route
                path="/profile"
                element={
                  <>
                    <Account lib={lib} user={user} />
                    <Stats lib={lib} />
                  </>
                }
              />
              <Route
                path="/settings"
                element={<Account lib={lib} user={user} settings />}
              />
              <Route path="/collection" element={<Collection lib={lib} />} />
              <Route path="/play" element={<Play lib={lib} />} />
              <Route path="/decks" element={<Decks lib={lib} />} />
              <Route path="/history" element={<Stats lib={lib} />} />
              <Route
                path="*"
                element={<NavLink to="/">Volver al panel</NavLink>}
              />
            </Routes>
          ) : (
            <p>Cargando biblioteca…</p>
          )}
        </Suspense>
      </main>
    </>
  );
}
function App() {
  const [auth, A] = useState<{ user: User | null } | null>(
      cloud ? null : { user: null },
    ),
    [notice, N] = useState("");
  useEffect(() => {
    const show = (e: Event) => N((e as CustomEvent).detail);
    window.addEventListener("notice", show);
    const off = cloud && onIdTokenChanged(cloud.auth, (user) => A({ user }));
    return () => {
      off?.();
      window.removeEventListener("notice", show);
    };
  }, []);
  return (
    <BrowserRouter>
      {notice && (
        <button className="notice" role="alert" onClick={() => N("")}>
          {notice} ×
        </button>
      )}
      {auth ? (
        <Workspace
          key={(auth.user?.uid || "") + auth.user?.isAnonymous}
          user={auth.user}
        />
      ) : (
        <p>Abriendo sesión…</p>
      )}
    </BrowserRouter>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
