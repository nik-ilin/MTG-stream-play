import { scan } from "./scryfall-fixture";
import { test, expect } from "@playwright/test";
test("Dos dispositivos y sala", async ({ browser, page: a, baseURL }) => {
  const b = await browser.newPage({ baseURL });
  for (const p of [a, b]) {
    p.on("pageerror", (e) => console.log(e.message));
    p.on("dialog", (d) => d.accept());
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
  }
  const email = Date.now() + "@example.com";
  for (const p of [a, b]) {
    await p.goto("/profile");
    await p.getByLabel("Correo").fill(email);
    await p.getByLabel("Contraseña").fill("Testing123!");
    await p.getByText(p === a ? "Registro" : "Entrar", { exact: true }).click();
    await p.getByText("Cerrar sesión").waitFor();
    await p.goto("/collection");
  }
  for (const p of [a, b]) await p.goto("/profile");
  await a.getByText("Custom Image").click();
  await a
    .locator(".crop input[type=file]")
    .first()
    .setInputFiles("public/avatars/fire.webp");
  await a.getByText("Confirmar recorte").click();
  await a.getByText("Guardar", { exact: true }).click();
  await expect(b.locator("header .portrait")).toHaveCSS(
    "background-image",
    /data:image/,
  );
  for (const p of [a, b]) await p.goto("/collection");
  await a.getByText("Añadir carta").click();
  await a.getByLabel("Nombre", { exact: true }).fill("Alpha");
  await a.getByText("Guardar carta").click();
  await b.getByText("Alpha").waitFor();
  await Promise.all(
    [a, b].map((p) => p.getByText("+", { exact: true }).click()),
  );
  for (const p of [a, b]) await p.getByText("× 3").waitFor();
  await a.route("https://api.scryfall.com/cards/tst/7/es", (r) =>
    r.fulfill({ json: scan("7", "es", { printed_name: "Carta en español" }) }),
  );
  await a.goto("/collection?import=1");
  await a.locator("[type=file]").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        {
          name: "Carta en español",
          set: "tst",
          number: "7",
          lang: "es",
          qty: 2,
          price: "5",
        },
      ]),
    ),
  });
  await a.getByText("Confirmar importación").click();
  await a.getByText(/Completado/).waitFor();
  await a.getByRole("button", { name: "Cerrar", exact: true }).click();
  await a.getByRole("button", { name: /Completar con Scryfall/ }).click();
  await expect(a.getByRole("status")).toContainText(
    "1 fichas completadas · 1 pendientes",
  );
  await expect(
    b.locator(".print").filter({ hasText: "Carta en español" }),
  ).toContainText(/TST #7 · ES · nonfoil.*5,00/);
  await a.goto("/decks");
  await a.getByPlaceholder("Nombre del mazo").fill("Private strategy");
  await a.getByText("Crear mazo").click();
  await a.getByLabel("Comandantes", { exact: true }).fill("Edgar Markov");
  await a.getByLabel("Comandantes", { exact: true }).blur();
  await b.goto("/decks");
  await b.getByText(/Private strategy/).click();
  await expect(b.getByText(/Vampires · Tokens/)).toBeVisible();
  await b.goto("/profile");
  await b.getByText("Cerrar sesión").click();
  await b.getByText("Registro", { exact: true }).waitFor();
  await b.goto("/collection");
  await b.getByText(/No hay cartas/).waitFor();
  await a.goto("/collection?import=1");
  const file = {
    name: "cards.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Name,Quantity,Set,Collector number\nAlpha Two,2,MH2,45",
    ),
  };
  for (let i = 0; i < 2; i++) {
    await a.locator("[type=file]").setInputFiles(file);
    await a.getByText("Alpha Two", { exact: true }).waitFor();
    await a.getByText("Confirmar importación").click();
    await a.getByText(/Completado/).waitFor();
    await a.reload();
  }
  await a.goto("/collection");
  await expect(a.getByText("Alpha Two", { exact: true })).toHaveCount(1);
  await a.goto("/play");
  await a.getByLabel("Mi mazo").selectOption({ label: "Private strategy" });
  await a.getByLabel("Temática manual").selectOption("Elves");
  await a.getByLabel(/Compartir hasta tres/).check();
  await a.getByText("Crear online").click();
  await a.getByText("Invitar").waitFor();
  await b.goto(a.url());
  await b.getByText(/Unirme como/).click();
  await a.getByText(/Iniciar partida · 2/).click();
  await expect(b.locator(".seat .portrait").first()).toHaveCSS(
    "background-image",
    /data:image/,
  );
  for (const p of [a, b]) await expect(p.locator(".land")).toHaveClass(/grove/);
  await expect(b.locator(".seats")).not.toContainText("Private strategy");
  await expect(b.locator(".seats")).not.toContainText("Edgar Markov");
  await b.getByText("D20", { exact: true }).click();
  await a.getByText(/roll D20/).waitFor();
  for (const p of [a, b]) await p.locator(".hp").last().hover();
  await Promise.all(
    [a, b].map((p) => p.getByText("+5", { exact: true }).last().click()),
  );
  await Promise.all([a, b].map((p) => p.getByText("Apply & Close").click()));
  for (const p of [a, b])
    await expect(p.getByText("50", { exact: true })).toBeVisible();
  await a.evaluate(() => {
    const ids: string[] = [];
    Object.assign(window, { impactIds: ids });
    new MutationObserver((records) =>
      records.forEach((r) =>
        r.addedNodes.forEach((n) => {
          if (n instanceof HTMLElement && n.dataset.effect === "Radiación")
            ids.push(n.dataset.event!);
        }),
      ),
    ).observe(document.body, { childList: true, subtree: true });
  });
  await b.locator(".seat").last().hover();
  await b.locator(".seat").last().locator(".add").click();

  await b.getByLabel("Añadir Radiación").click();
  await b.getByLabel("Añadir Veneno").click();
  await expect(a.locator('[data-key="Radiación"]')).toHaveCount(0);
  await a.locator(".hp").last().hover();
  await a.locator(".hp").last().getByText("-1", { exact: true }).click();
  await a.getByText("Apply & Close").click();
  await expect(b.locator("dialog").getByLabel("Editar Vida")).toHaveText("49");
  await b.getByText("Apply & Close").click();
  await expect(a.locator('[data-key="Radiación"]')).toHaveText("1");
  await a.getByLabel("Escenario y ajustes").click();
  await a
    .getByRole("combobox", { name: "Escenario de sala" })
    .selectOption("water");
  await a.keyboard.press("Escape");
  await expect(b.locator(".land")).toHaveClass(/water/);
  await expect
    .poll(() => a.evaluate(() => Reflect.get(window, "impactIds").length))
    .toBe(1);
  await b.getByText("Deshacer contador").click();
  await expect(a.locator('[data-key="Radiación"]')).toHaveCount(0);
  await expect(a.locator('[data-key="Veneno"]')).toHaveCount(0);
  await expect(a.locator(".hp span").last()).toHaveText("49");
  await a.getByLabel("Historial de acciones").click();
  await a.locator("dialog details summary").first().click();
  await expect(a.locator("dialog details").first()).toContainText("Veneno");
  await expect(a.locator("dialog details").first()).toContainText("Radiación");
  await a.keyboard.press("Escape");
  await a.getByText("Finalizar", { exact: true }).click();
  await b.getByText(/Victoria ·/).waitFor();
  await a.goto("/history");
  await a.getByText(/Victoria · Commander/).waitFor();
  await b.goto("/collection");
  await b.getByText("Añadir carta").click();
  await b.getByLabel("Nombre", { exact: true }).fill("Beta");
  await b.getByText("Guardar carta").click();
  await b.getByText("Beta").waitFor();
  await b.goto("/profile");
  await b.getByLabel("Correo").fill("other" + email);
  await b.getByLabel("Contraseña").fill("Testing123!");
  await b.getByText("Convertir cuenta").click();
  await b.getByText("Migrar colección local").click();
  await b.getByText(/Migración completada/).waitFor();
  await b.getByText("Migrar colección local").click();
  await b.goto("/collection");
  await expect(b.getByText("Beta")).toHaveCount(1);
  await expect(b.getByText("Alpha")).toHaveCount(0);
  await b.close();
});
