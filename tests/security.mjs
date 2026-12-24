import {
  initializeTestEnvironment,
  assertFails as denied,
  assertSucceeds as ok,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { blank } from "../src/model.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { serverTimestamp } from "firebase/database";
const env = await initializeTestEnvironment({
  projectId: "demo-companion",
  database: { rules: readFileSync("database.rules.json", "utf8") },
  firestore: { rules: readFileSync("firestore.rules", "utf8") },
});
try {
  const user = (uid) =>
    env.authenticatedContext(uid, {
      firebase: { sign_in_provider: "password" },
    });
  const a = user("alice"),
    b = user("bob"),
    path = "users/alice/collection/x",
    doc = a.firestore().doc(path);
  await ok(doc.set({ payload: { ...blank, name: "Test" }, qty: 1, rev: 1 }));
  const { metadata, ...legacy } = blank;
  await ok(
    a
      .firestore()
      .doc("users/alice/collection/old")
      .set({ payload: { ...legacy, name: "Legacy" }, qty: 1, rev: 1 }),
  );
  await ok(
    a
      .firestore()
      .doc("users/alice/decks/test")
      .set({
        payload: {
          name: "Test",
          commander: "",
          items: {},
          format: "Commander",
          updatedAt: Date.now(),
        },
        rev: 1,
        qty: 1,
      }),
  );
  await denied(b.firestore().doc(path).get());
  await denied(doc.update({ qty: -1, rev: 2 }));
  await denied(doc.update({ qty: 2 }));
  await denied(doc.update({ "payload.finish": "unknown", rev: 2 }));
  await denied(doc.update({ "payload.name": 123, rev: 2 }));
  await denied(env.unauthenticatedContext().firestore().doc(path).get());
  for (const k of ["decks", "matches", "settings"])
    await denied(
      b
        .firestore()
        .doc("users/alice/" + k + "/x")
        .get(),
    );
  const key = randomUUID(),
    room = (c) => c.database().ref("rooms/" + key),
    A = room(a),
    B = room(b);
  const player = (uid) => ({
    uid,
    name: uid,
    avatar: "A",
    deck: "",
    commander: "",
  });
  await denied(b.database().ref("rooms").once("value"));
  await ok(
    A.update({
      metadata: {
        host: "alice",
        size: 2,
        name: "A",
        life: 40,
        custom: "",
        format: "Commander",
        created: Date.now(),
      },
      "players/0": player("alice"),
      "seats/alice": "0",
    }),
  );
  await denied(B.child("players/0/name").set("B"));
  await denied(B.update({ "players/2": player("bob"), "seats/bob": "2" }));
  await ok(B.update({ "players/1": player("bob"), "seats/bob": "1" }));
  await denied(B.child("lobby/0").set({ ready: true }));
  await denied(B.child("lobby/1").set({ ready: true, votes: { unknown: 4 } }));
  await denied(B.child("lobby/1").set({ ready: true, items: { secret: 1 } }));
  await ok(B.child("lobby/1").set({ ready: true, votes: { grove: 100 } }));
  const move = (by, seat, kind = "counter") => ({
    by,
    seat,
    kind,
    key: "Vida",
    value: 1,
    time: serverTimestamp(),
    undo: "",
  });
  await denied(
    B.update({ "actions/s": move("bob", 1, "start"), started: "s" }),
  );
  await ok(A.update({ "actions/s": move("alice", 0, "start"), started: "s" }));
  await denied(B.child("lobby/1/ready").set(false));
  await denied(B.child("players/1/deck").set("late"));
  await denied(B.child("actions/x").set(move("bob", 0)));
  await Promise.all([
    ok(A.child("actions/a").set(move("alice", 1))),
    ok(B.child("actions/b").set(move("bob", 1))),
  ]);
  assert.equal((await B.child("actions").once("value")).numChildren(), 3);
  await denied(B.child("actions/b").remove());
  const rad = { ...move("bob", 1), key: "Radiación" };
  await ok(B.child("actions/rad").set(rad));
  await denied(B.child("actions/wrong").set({ ...rad, seat: 0 }));
  await denied(
    B.child("actions/badRad").set({ ...rad, kind: "resolveRad", value: 2 }),
  );
  await denied(
    B.child("actions/badKey").set({
      ...rad,
      kind: "resolveRad",
      key: "Veneno",
      value: -1,
    }),
  );
  await ok(
    B.child("actions/resolve").set({ ...rad, kind: "resolveRad", value: -1 }),
  );
  await denied(
    B.child("actions/scene").set({ ...rad, kind: "scene", key: "forest" }),
  );
  await denied(
    B.child("actions/m").set({
      ...rad,
      kind: "marker",
      key: "Monarca",
      value: 5,
    }),
  );
  await denied(
    A.child("actions/unknown").set({
      ...move("alice", 0, "scene"),
      key: "invalid",
    }),
  );
  const av = "users/alice/avatars/current";
  await ok(a.firestore().doc(av).set({ image: "data:image/webp;base64,AAAA" }));
  await denied(
    a.firestore().doc(av).set({ image: "data:image/svg+xml;base64,AAAA" }),
  );
  await denied(b.firestore().doc(av).get());
  const shared = "roomAvatars/" + key + "/alice";
  await ok(a.database().ref(shared).set("data:image/webp;base64,AAAA"));
  await denied(b.database().ref(shared).set("owl"));
  await ok(b.database().ref(shared).once("value"));
  await denied(user("outside").database().ref(shared).once("value"));
  const edit = {
    ...move("bob", 1, "group"),
    seq: 1,
    previous: "",
    actionId: randomUUID(),
    matchId: key,
    playerId: "bob",
    changes: [{ counter: "Vida", before: 42, after: 40, delta: -2 }],
  };
  const first = B.child("actions/firstEdit");
  await denied(first.set({ ...edit, seat: 0, playerId: "alice" }));
  await denied(
    first.set({
      ...edit,
      changes: [{ counter: "Radiación", before: 1, after: -1, delta: -2 }],
    }),
  );
  await denied(
    first.set({
      ...edit,
      changes: [{ counter: "Vida", before: 1, after: 4, delta: 2 }],
    }),
  );
  await ok(first.set(edit));
  await denied(first.set(edit));
  const extra = await A.once("value");
  await denied(
    a
      .database()
      .ref("rooms/" + randomUUID())
      .update({
        metadata: { ...extra.val().metadata, size: 5 },
        "players/0": player("alice"),
        "seats/alice": "0",
      }),
  );
  await ok(
    A.update({ "actions/end": move("alice", 1, "finish"), finished: "end" }),
  );
  await denied(B.child("actions/z").set(move("bob", 1)));
  console.log("Rules OK");
} finally {
  await env.cleanup();
}
