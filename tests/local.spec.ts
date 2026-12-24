import { test, expect } from "@playwright/test";
import * as x from "xlsx";
for (const width of [375, 1366])
  test("Local " + width, async ({ page: p }) => {
    p.on("pageerror", (e) => console.log(e.message));
    await p.setViewportSize({ width, height: 812 });
    const fit = async () =>
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    p.on("dialog", (d) => d.accept());
    const click = (name: string) =>
      p.getByRole("button", { name, exact: true }).click();
    await p.goto("/");
    await p.getByText("Cartas físicas").waitFor();
    await fit();
    await p.goto("/collection?import=1");
    const wb = x.utils.book_new();
    x.utils.book_append_sheet(
      wb,
      x.utils.aoa_to_sheet([
        ["Nombre", "Cantidad", "Edición", "Número"],
        ["Prueba", 3, "TST", "12"],
      ]),
      "Cartas",
    );
    for (const ext of ["xlsx", "xls", "csv"] as const) {
      await p.locator("[type=file]").setInputFiles({
        name: "test." + ext,
        mimeType: "application/octet-stream",
        buffer: x.write(wb, { type: "buffer", bookType: ext }),
      });
      await expect(p.getByText("Prueba", { exact: true })).toBeVisible();
      await fit();
      await click("Confirmar importación");
      await p.getByText(/Completado/).waitFor();
    }
    await click("Cerrar");
    await p.reload();
    await expect(p.getByText("× 3")).toHaveCount(1);
    await click("+");
    await p.getByText("× 4").waitFor();
    await fit();
    const download = p.waitForEvent("download");
    await click("JSON");
    const file = await download;
    await click("Seleccionar página");
    await click("Eliminar (1)");
    await p.getByText(/No hay cartas/).waitFor();
    await click("Importar");
    await p.locator("[type=file]").setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: await (
        await import("node:fs/promises")
      ).readFile(await file.path()),
    });
    await click("Confirmar importación");
    await p.getByText(/Completado/).waitFor();
    await click("Cerrar");
    await p.getByText("× 4").waitFor();
    await p.goto("/decks");
    await p.getByPlaceholder("Nombre del mazo").fill("Test");
    await click("Crear mazo");
    await p.getByText(/Prueba/).click();
    await p.getByText(/1 × Prueba/).waitFor();
    await p.goto("/play");
    await click("Crear local");
    await click("Iniciar partida · 2/2");
    await p.locator(".hp").first().hover();
    await p.getByText("+5", { exact: true }).first().click();
    await click("Apply & Close");
    await expect(p.locator(".hp span").first()).toHaveText("45");
    await p.reload();
    await expect(p.locator(".hp span").first()).toHaveText("45");
    await click("Deshacer contador");
    await expect(p.getByText("40", { exact: true })).toHaveCount(2);
    await fit();
    await click("Finalizar");
    await p.getByText(/Victoria ·/).waitFor();
    await p.goto("/history");
    await p.getByText(/Victoria · Commander/).waitFor();
    await fit();
  });
