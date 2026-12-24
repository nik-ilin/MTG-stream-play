import { AvatarPicker } from "./AvatarPicker";
import { Graphics, useGraphics, Portrait } from "./Visual";
import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { cloud } from "./firebase";
import { formats, run, report } from "./model";
import { guestRows, type Library } from "./store";
export function Account({
  lib,
  user,
  settings = false,
}: {
  lib: Library;
  user: User | null;
  settings?: boolean;
}) {
  const graphics = useGraphics();
  const [email, E] = useState(""),
    [password, P] = useState("");
  const p = lib.profile,
    a = cloud?.auth;
  async function login(mode: string) {
    if (!a) return;
    const guest = user?.isAnonymous && user;
    if (mode === "reset") {
      await sendPasswordResetEmail(a, email);
      report("Revisa tu correo");
      return;
    }
    if (mode === "google") {
      const provider = new GoogleAuthProvider();
      await (guest
        ? linkWithPopup(guest, provider)
        : signInWithPopup(a, provider));
      return;
    }
    if (mode === "login") {
      await signInWithEmailAndPassword(a, email, password);
      return;
    }
    const result = await (guest
      ? linkWithCredential(guest, EmailAuthProvider.credential(email, password))
      : createUserWithEmailAndPassword(a, email, password));
    await sendEmailVerification(result.user);
    report("Comprueba tu correo para verificar la cuenta");
  }
  async function migrate() {
    const rows = await guestRows("collection");
    if (
      !rows.length ||
      !confirm(
        "¿Copiar " +
          rows.length +
          " registros locales a esta cuenta? Se conservan los originales.",
      )
    )
      return;
    for (let i = 0; i < rows.length; i += 200) {
      const slice = rows
        .slice(i, i + 200)
        .filter((r) => !lib.cards.some((c) => c.id === r.id));
      if (slice.length)
        await lib.write(
          "collection",
          slice.map((r) => ({ ...r, rev: 0 })),
        );
    }
    report("Migración completada");
  }
  return (
    <div className="split">
      {settings && (
        <section>
          <h2>Gráficos</h2>
          <Graphics settings={graphics} />
        </section>
      )}
      <form
        key={p.rev}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (f.has("cropPending"))
            return report("Confirma el recorte o cancela antes de guardar.");
          run(
            lib
              .write(
                "settings",
                [
                  {
                    ...p,
                    name: String(f.get("name")).trim() || p.name,
                    username: String(f.get("username")),
                    avatar: String(f.get("avatar")),
                    format: String(f.get("format")),
                    compact: f.has("compact"),
                  },
                ],
                "set",
                "",
                String(f.get("photo") || "") ||
                  (p.avatar === "photo" && f.get("avatar") !== "photo"
                    ? null
                    : undefined),
              )
              .then(() => report("Guardado")),
          );
        }}
      >
        <h2>
          <Portrait photo={lib.photo} avatar={p.avatar} /> {p.name}
        </h2>
        <small>
          {lib.uid || "Perfil local compartido en este navegador"} ·{" "}
          {new Date(p.created).toLocaleDateString()}
        </small>
        <label>
          Nombre visible
          <input name="name" required maxLength={40} defaultValue={p.name} />
        </label>
        <label>
          Usuario
          <input name="username" maxLength={32} defaultValue={p.username} />
        </label>
        <AvatarPicker avatar={p.avatar} photo={lib.photo} />
        <label>
          Formato preferido
          <select name="format" defaultValue={p.format}>
            {formats.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <input name="compact" type="checkbox" defaultChecked={p.compact} />{" "}
          Vista de tabla por defecto
        </label>
        <button className="gold">Guardar</button>
      </form>
      <section>
        <h2>{settings ? "Datos y privacidad" : "Cuenta"}</h2>
        {!a ? (
          <p>
            Modo local activo. Configura Firebase para acceder desde otros
            dispositivos.
          </p>
        ) : lib.uid && user ? (
          <>
            <p>
              {user.email} ·{" "}
              {user.emailVerified ? "Verificado" : "Sin verificar"}
            </p>
            {!user.emailVerified && (
              <button
                onClick={() =>
                  run(
                    sendEmailVerification(user).then(() =>
                      report("Verificación enviada"),
                    ),
                  )
                }
              >
                Reenviar verificación
              </button>
            )}
            <button onClick={() => run(migrate())}>
              Migrar colección local
            </button>
          </>
        ) : (
          <>
            <input
              aria-label="Correo"
              type="email"
              placeholder="Correo electrónico"
              value={email}
              onChange={(e) => E(e.target.value)}
            />
            <input
              aria-label="Contraseña"
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => P(e.target.value)}
            />
            <div className="row">
              {["login", "register", "google", "reset"].map((m, i) => (
                <button key={m} onClick={() => run(login(m))}>
                  {
                    [
                      "Entrar",
                      user ? "Convertir cuenta" : "Registro",
                      user ? "Vincular Google" : "Google",
                      "Recuperar contraseña",
                    ][i]
                  }
                </button>
              ))}
            </div>
          </>
        )}
        {user && (
          <button
            disabled={lib.status === "Pendiente"}
            onClick={() => run(signOut(a!))}
          >
            Cerrar sesión
          </button>
        )}
        {settings && (
          <>
            <p>
              Solo en equipos privados. La caché permanece en disco tras salir.
              Recarga al cambiar.
            </p>
            <label>
              <input
                type="checkbox"
                defaultChecked={localStorage.trusted === "yes"}
                onChange={(e) => {
                  localStorage.trusted = e.target.checked ? "yes" : "no";
                  location.reload();
                }}
              />{" "}
              Persistencia offline de Firestore
            </label>
          </>
        )}
      </section>
    </div>
  );
}
