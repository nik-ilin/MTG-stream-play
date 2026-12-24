import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from "firebase/firestore";
import { getDatabase, connectDatabaseEmulator } from "firebase/database";
const e = import.meta.env;
function init() {
  const app = initializeApp({
    apiKey: e.VITE_API_KEY,
    authDomain: e.VITE_AUTH_DOMAIN,
    projectId: e.VITE_PROJECT_ID,
    databaseURL: e.VITE_DATABASE_URL,
    appId: e.VITE_APP_ID,
  });
  const auth = getAuth(app),
    db = initializeFirestore(
      app,
      localStorage.trusted === "yes"
        ? {
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          }
        : {},
    ),
    rt = getDatabase(app);
  if (e.VITE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    connectDatabaseEmulator(rt, "127.0.0.1", 9000);
  }
  return { auth, db, rt };
}
export const cloud =
  e.VITE_PROJECT_ID &&
  e.VITE_DATABASE_URL &&
  e.VITE_API_KEY &&
  e.VITE_AUTH_DOMAIN &&
  e.VITE_APP_ID
    ? init()
    : null;
