import { test, expect } from "@playwright/test";
for (const n of [2, 3, 4])
  test("Mesa " + n, async ({ page: p }) => {
    p.on("pageerror", (e) => console.log(e.message));
    const width = n === 4 ? 375 : 1366;
    await p.setViewportSize({ width, height: 820 });
    await p.goto("/");
    await p.getByText("Cartas físicas").waitFor();
    await p.screenshot({ path: "/private/tmp/home" + n + ".png" });
    await p.goto("/play");
    await p
      .getByRole("combobox", { name: "Jugadores" })
      .selectOption(String(n));
    await p.getByLabel("Comandantes, separados por coma").fill("Sol,Luna");
    await p.getByText("Crear local").click();
    await expect(p).toHaveURL(/play\/match\/local-/);
    await p.getByText(/Iniciar partida/).click();
    const seats = p.locator(".seat");
    await expect(seats).toHaveCount(n);
    await expect(p.locator("aside")).toHaveCount(0);
    await p.mouse.move(1, 1);
    await p.screenshot({
      path: "/private/tmp/mesa" + n + ".png",
      fullPage: true,
    });
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    const seat = seats.first();
    const hp = seat.locator(".hp");
    await hp.hover();
    await expect(hp.locator(".steps")).toHaveCSS("opacity", "1");
    await hp.getByText("-5", { exact: true }).click();
    await expect(hp.locator("span")).toHaveText("40");
    await p.getByText("Apply & Close").click();
    await expect(hp.locator("span")).toHaveText("35");
    await seat.locator(".add").focus();
    await p.keyboard.press("Enter");

    const modal = p.locator("dialog");
    for (let i = 0; i < 3; i++)
      await modal.getByLabel("Añadir Radiación").click();
    await expect(modal.getByLabel("Editar Radiación")).toHaveText("3");
    await p.getByText("Apply & Close").click();
    await seat.getByLabel("Radiación Invitado").click();
    p.once("dialog", (d) => d.accept("2"));
    await modal.getByText("Resolver radiación").click();
    await expect(modal.getByLabel("Editar Radiación")).toHaveText("1");
    await p.getByText("Apply & Close").click();
    await expect(hp.locator("span")).toHaveText("33");
    await p.getByText("Deshacer contador").click();
    await expect(hp.locator("span")).toHaveText("35");
    await expect(seat.getByLabel("Radiación Invitado")).toHaveText("3");
    await seat.locator(".cmd").click();
    for (const x of ["Sol", "Luna"]) {
      p.once("dialog", (d) => d.accept("11"));
      await modal.getByLabel("Editar Daño #1 · " + x).click();
    }
    await p.getByText("Apply & Close").click();
    await expect(seat.locator(".cmd")).toContainText("11");
    await expect(seat).not.toHaveClass(/defeated/);
    await seat.locator(".cmd").click();
    p.once("dialog", (d) => d.accept("10"));
    await modal.getByText("Aplicar daño y restar vida").first().click();
    await p.getByText("Apply & Close").click();
    await expect(seat).toHaveClass(/defeated/);
    await expect(hp.locator("span")).toHaveText("25");
    await p.keyboard.press("Escape");
    await p.reload();
    await expect(seat.locator(".burst")).toHaveCount(0);
    await expect(hp.locator("span")).toHaveText("25");
    const popup = p.waitForEvent("popup");
    await p.getByLabel("Abrir mesa en otra pestaña").click();
    const other = await popup;
    await expect(other.locator(".hp span").first()).toHaveText("25");
    await other.locator(".hp").first().hover();
    await other.locator(".hp").first().getByText("+1", { exact: true }).click();
    await other.getByText("Apply & Close").click();
    await expect(hp.locator("span")).toHaveText("26");
    await other.close();
    await p.getByLabel("Pantalla completa").click();
    await expect
      .poll(() => p.evaluate(() => !!document.fullscreenElement))
      .toBe(true);
  });
test("Táctil", async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  await p.goto("/play");
  await p.getByText("Crear local").tap();
  await p.getByText(/Iniciar partida/).tap();
  await p.locator(".hp .number").first().tap();
  await p.locator(".hp").first().getByText("+1", { exact: true }).tap();
  await p.getByText("Apply & Close").tap();
  await expect(p.locator(".hp span").first()).toHaveText("41");
  await p.close();
});
test("Escenarios, opciones de movimiento y regreso", async ({ page: p }) => {
  await p.goto("/play");
  await p
    .getByRole("combobox", { name: "Escenario local" })
    .selectOption("ruins");
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  const url = p.url();
  await expect(p.locator(".land")).toHaveClass(/ruins/);
  await p.getByLabel("Escenario y ajustes").click();
  for (const scene of ["forest", "waste", "inferno", "water"]) {
    await p
      .getByRole("combobox", { name: "Escenario local" })
      .selectOption(scene);
    await expect(p.locator(".land")).toHaveClass(new RegExp(scene));
    await p.evaluate(async (scene) => {
      const img = new Image();
      img.src = "/scenes/" + scene + ".webp";
      await img.decode();
    }, scene);
  }
  await p.getByRole("combobox", { name: "Calidad" }).selectOption("Low");
  await expect(p.locator(".land canvas")).toHaveAttribute("data-count", "6");
  await p.getByRole("combobox", { name: "Animaciones" }).selectOption("Off");
  await expect(p.locator(".land canvas")).toHaveCount(0);
  await p.keyboard.press("Escape");
  await p.getByRole("link", { name: "Dashboard" }).click();
  await p.getByRole("link", { name: "Play", exact: true }).click();
  await p.getByText("Volver a la mesa").click();
  await expect(p).toHaveURL(url);
  await expect(p.locator(".land")).toHaveClass(/water/);
});
for (const mobile of [false, true])
  test(
    "Retrato " + (mobile ? "móvil" : "escritorio"),
    async ({ browser, baseURL }) => {
      const page = await browser.newPage({
        baseURL,
        isMobile: mobile,
        hasTouch: mobile,
        viewport: { width: mobile ? 375 : 1366, height: 820 },
      });
      await page.goto("/profile");
      await expect(page.locator(".faces button")).toHaveCount(18);
      await page.getByLabel("Mimic", { exact: true }).click();
      const save = page.getByText("Guardar", { exact: true }),
        avatar = page.locator("header .portrait");
      await save.click();
      await expect(avatar).toHaveCSS("background-image", /mimic.webp/);
      await page
        .locator(".faces")
        .screenshot({ path: "/private/tmp/faces" + Number(mobile) + ".png" });
      await page.getByText("Custom Image").click();
      await page
        .locator(".crop input[type=file]")
        .first()
        .setInputFiles("public/scenes/forest.webp");
      await page.getByLabel("Zoom").press("End");
      await page.getByLabel("Horizontal").press("Home");
      await page.screenshot({
        path: "/private/tmp/crop" + Number(mobile) + ".png",
        fullPage: true,
      });
      await page.getByText("Confirmar recorte").click();
      await save.click();
      await expect(avatar).toHaveCSS("background-image", /data:image/);
      await page.reload();
      await expect(avatar).toHaveCSS("background-image", /data:image/);
      const info = await avatar.evaluate(async (el) => {
        const image = new Image();
        image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
        await image.decode();
        return [
          image.width,
          image.height,
          atob(image.src.split(",")[1]).length,
        ];
      });
      expect(info.slice(0, 2)).toEqual([256, 256]);
      expect(info[2]).toBeLessThan(60000);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(mobile ? 375 : 1366);
      await page
        .locator(".crop input[type=file]")
        .first()
        .setInputFiles({
          name: "fake.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("not jpeg"),
        });
      await expect(page.getByRole("alert")).toContainText("Formato no válido");
      await expect(page.locator("canvas")).toHaveCount(0);
      await page.getByText("Eliminar foto").click();
      await save.click();
      await expect(avatar).toHaveCSS("background-image", /owl.webp/);
      await page.close();
    },
  );
test("Borrador agrupado, cancelación, secuencia y compensación", async ({
  page: p,
}) => {
  await p.goto("/play");
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  const seat = p.locator(".seat").first(),
    hp = seat.locator(".hp span"),
    modal = p.locator("dialog");
  await seat.locator(".hp").hover();
  await seat.getByText("-1", { exact: true }).click();
  await modal.getByText("Reset Changes").click();
  await expect(modal.getByLabel("Editar Vida")).toHaveText("40");
  await modal.getByLabel("Añadir Veneno").click();
  await p.keyboard.press("Escape");
  await expect(seat.locator(".badges button")).toHaveCount(0);
  await expect(modal).toHaveCount(0);
  await seat.locator(".medallion").hover();
  await seat.locator(".add").click();
  for (let j = 0; j < 5; j++) await modal.getByLabel("Restar Vida").click();
  for (const k of ["Veneno", "Radiación"])
    await modal.getByLabel("Añadir " + k).click();
  await expect(hp).toHaveText("40");
  await expect(p.locator(".burst")).toHaveCount(0);
  await p.screenshot({ path: "/private/tmp/editor.png" });
  await modal.getByText("Apply & Close").click();
  await expect(hp).toHaveText("35");
  await expect(modal).toHaveCount(0);
  for (const text of ["-5 HP", "POISON +1", "RADIATION +1"])
    await expect(seat.locator(".burst em")).toHaveText(text);
  await p.getByText("Deshacer contador").click();
  await expect(hp).toHaveText("40");
  await expect(seat.locator(".badges button")).toHaveCount(0);
});
test("Dos pestañas, borrador relativo y conflicto absoluto", async ({
  page: p,
}) => {
  await p.goto("/play");
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  const other = await p.context().newPage();
  await other.goto(p.url());
  const step = async (page: typeof p) => {
    await page.locator(".hp").first().hover();
    await page.locator(".hp").first().getByText("+1", { exact: true }).click();
  };
  await step(p);
  await step(other);
  await other.keyboard.press("Enter");
  await expect(p.locator("dialog").getByLabel("Editar Vida")).toHaveText("42");
  await expect(p.locator(".hp span").first()).toHaveText("41");
  p.once("dialog", (d) => d.accept("32"));
  await p.locator("dialog").getByLabel("Editar Vida").click();
  await step(other);
  await other.getByText("Apply & Close").click();
  await expect(p.locator(".hp span").first()).toHaveText("42");
  p.once("dialog", (d) => d.dismiss());
  await p.getByText("Apply & Close").click();
  await expect(p.locator("dialog")).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await p.getByText("Apply & Close").click();
  await expect(other.locator(".hp span").first()).toHaveText("32");
  await other.close();
});
test("Arte, escenarios y perfil guardado", async ({ page: p }) => {
  await p.goto("/profile");
  await p.getByText("Classic Characters").click();
  await expect(p.locator(".faces button")).toHaveCount(16);
  await p.getByLabel("Corsaria").click();
  await p.getByText("Guardar", { exact: true }).click();
  await expect(p.locator("header .portrait")).toHaveCSS(
    "background-image",
    /pirate.webp/,
  );
  await p.reload();
  await expect(p.locator("header .portrait")).toHaveCSS(
    "background-image",
    /pirate.webp/,
  );
  await p.goto("/decks");
  await p.getByPlaceholder("Nombre del mazo").fill("Test strategy");
  await p.getByText("Crear mazo").click();
  const leader = p.getByLabel("Comandantes", { exact: true });
  await leader.fill("The Wise Mothman");
  await leader.blur();
  await expect(p.getByText(/Radiation · Mill/)).toBeVisible();
  await p.getByLabel("Corregir temas").selectOption("Elves");
  await p.waitForFunction(
    () =>
      document
        .querySelector("select[multiple]")
        ?.querySelector("option:checked")?.textContent === "Elves",
  );
  await p.reload();
  await p
    .getByText(/Test strategy ·/)
    .first()
    .click();
  await expect(p.getByLabel("Corregir temas")).toHaveValues(["Elves"]);
  await p.goto("/play");
  await p.getByLabel("Mi mazo").selectOption({ label: "Test strategy" });
  await p.getByText("Galería de escenarios").click();
  await expect(p.locator(".battlefields img")).toHaveCount(16);
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  await expect(p.locator(".land")).toHaveClass(/grove/);
  await p.getByLabel("Escenario y ajustes").click();
  for (const scene of [
    "forest",
    "ruins",
    "waste",
    "inferno",
    "water",
    "grove",
    "sanctum",
    "abyss",
    "blood",
    "void",
    "necropolis",
    "kingdom",
    "archives",
    "workshop",
    "storm",
    "forge",
  ]) {
    await p
      .getByRole("combobox", { name: "Escenario local" })
      .selectOption(scene);
    await expect(p.locator(".vista")).toHaveCSS(
      "background-image",
      new RegExp(scene + ".webp"),
    );
  }
  await p.keyboard.press("Escape");
  await p.screenshot({ path: "/private/tmp/forge.png" });
});
test("Sorteo estable y fondo de reserva sin recurso", async ({ page: p }) => {
  await p.route("**/scenes/*.webp", (r) => r.abort());
  await p.goto("/play");
  await p
    .getByRole("combobox", { name: "Selección de escenario" })
    .selectOption("Random");
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  await p.getByText("Pasar turno").waitFor();
  const scene = await p.locator(".land").getAttribute("class");
  await expect(p.locator(".vista")).toHaveCount(0);
  await p.reload();
  await p.getByText("Pasar turno").waitFor();
  await expect(p.locator(".land")).toHaveClass(scene!);
  await p.getByText("Pasar turno").click();
});
