import { chromium } from "@playwright/test";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
mkdirSync("test-results", { recursive: true });
const server = await preview({
  preview: { port: 5190, strictPort: true, host: "127.0.0.1" },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 840 } });
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("http://127.0.0.1:5190/");
  await p.getByText("Cartas físicas").waitFor({ timeout: 8000 });
  await p.screenshot({ path: "test-results/dashboard.png" });
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await p.getByText("Cartas físicas").waitFor({ timeout: 8000 });
  await p.getByRole("link", { name: "Play", exact: true }).click();
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  await p.getByText("D20", { exact: true }).click();
  await p.getByText(/roll D20/).waitFor({ timeout: 5000 });
  await p.locator(".hp").first().hover();
  await p.locator(".hp").first().getByText("-5", { exact: true }).click();
  await p.getByText("Apply & Close").click();
  await p
    .locator(".hp span")
    .filter({ hasText: "35" })
    .waitFor({ timeout: 3000 });
  await p.evaluate(async () => {
    for (const el of document.querySelectorAll(".portrait")) {
      const image = new Image();
      image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
      await image.decode();
    }
  });
  console.log("Production offline OK");
  if (process.env.LIVE_SCRYFALL) {
    await p.context().setOffline(false);
    p.on("requestfailed", (r) => console.log(r.failure()?.errorText));
    p.on("response", (r) => {
      if (r.url().includes("scryfall.com")) console.log(r.status());
    });
    await p.getByRole("link", { name: "Dashboard" }).click();
    await p.getByRole("link", { name: "Collection", exact: true }).click();
    await p.getByText("Añadir carta").click();
    await p.getByPlaceholder("Lightning Bolt").fill("Lightning Bolt");
    await p
      .getByText("Selecciona la edición exacta")
      .waitFor({ timeout: 10000 });
    await p.locator(".results button").first().click();
    await p.getByText("Guardar carta").click();
    await p.locator("article img").waitFor({ timeout: 5000 });
    await p.waitForFunction(
      () => document.querySelector("article img")?.naturalWidth > 0,
      undefined,
      { timeout: 10000 },
    );
    console.log("Search and image OK");
    let queries = 0;
    p.on("request", (req) => {
      if (req.url().startsWith("https://api.scryfall.com/")) queries++;
    });
    await p.reload();
    await p.waitForFunction(
      () => document.querySelector("article img")?.naturalWidth > 0,
      undefined,
      { timeout: 10000 },
    );
    if (queries) throw Error("Unexpected metadata request");
    await p.evaluate(async () => {
      if (
        !(await caches.open("companion-prints-v1").then((c) => c.keys())).length
      )
        throw Error("No cached image");
    });
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForFunction(
      () => document.querySelector("article img")?.naturalWidth > 0,
      undefined,
      { timeout: 10000 },
    );
    console.log("Offline card and no metadata refetch OK");
    await p.context().setOffline(false);
    p.on("dialog", (d) => d.accept());
    await p.getByText("Importar", { exact: true }).click();
    await p.locator("[type=file]").setInputFiles({
      name: "faces.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Name,Set,Collector number,Finish\nDelver of Secrets,mid,47,foil\nDelver of Secrets,isd,51,nonfoil",
      ),
    });
    await p.getByLabel(/Completar en segundo/).check();
    await p.getByText("Confirmar importación").click();
    await p.getByText(/Completado/).waitFor();
    await p.getByText("Cerrar", { exact: true }).click();
    await p.getByText(/2 fichas completadas/).waitFor({ timeout: 15000 });
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll("article img")].filter(
          (x) => x.naturalWidth,
        ).length === 3,
      undefined,
      { timeout: 10000 },
    );
    await p.screenshot({ path: "/private/tmp/realcards.png" });
    await p
      .getByRole("button", { name: "Ampliar Delver", exact: false })
      .first()
      .click();
    await p.getByText("Girar carta").click();
    await p.waitForFunction(
      () =>
        document.querySelector("dialog img")?.src.includes("/back/") &&
        document.querySelector("dialog img")?.naturalWidth > 0,
      undefined,
      { timeout: 10000 },
    );
    await p.screenshot({ path: "/private/tmp/detail.png" });
    console.log("Live bulk, foil, two prints and flip OK");
  }
} finally {
  await b.close();
  server.httpServer.close();
}
