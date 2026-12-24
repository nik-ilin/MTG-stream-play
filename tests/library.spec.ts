import { test, expect } from "@playwright/test";
test("5000 fichas, 800 impresiones, galería y caché", async ({ page: p }) => {
  test.setTimeout(150000);
  p.on("dialog", (d) => d.accept());
  const requests: number[] = [];
  let images = 0;
  await p.route("https://api.scryfall.com/**", (r) => {
    const ids = r.request().postDataJSON().identifiers;
    requests.push(ids.length);
    return r.fulfill({
      json: {
        data: ids.map(
          ({ collector_number: n }: { collector_number: string }) => ({
            id: "12345678-1111-2222-3333-" + n.padStart(12, "0"),
            name: "Test " + n,
            set: "tst",
            collector_number: n,
            set_name: "Test",
            lang: "en",
            finishes: ["nonfoil", "foil"],
            rarity: "rare",
            color_identity: ["W"],
            type_line: "Legendary Creature",
            cmc: 2,
            prices: { eur: "1", eur_foil: "2" },
            card_faces: ["Front", "Back"].map((side) => ({
              name: side,
              image_uris: {
                normal: "https://cards.scryfall.io/" + side + n,
                large: "https://cards.scryfall.io/large/" + side + n,
              },
            })),
          }),
        ),
      },
    });
  });
  await p.route("https://cards.scryfall.io/**", (r) => {
    images++;
    return r.fulfill({
      path: "public/portraits.webp",
      contentType: "image/webp",
    });
  });
  await p.goto("/collection?import=1");
  const rows = Array.from(
    { length: 5000 },
    (_, i) =>
      "Test " +
      (i % 800) +
      ",1,tst," +
      (i % 800) +
      "," +
      (i === 800 ? "foil" : "nonfoil") +
      ",Box " +
      i,
  );
  await p.locator("[type=file]").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Name,Quantity,Set,Collector number,Finish,Location\n" + rows.join("\n"),
    ),
  });
  await p.getByLabel(/Completar en segundo/).check();
  await p.getByText("Confirmar importación").click();
  await p.getByText(/Completado/).waitFor({ timeout: 80000 });
  await p.getByText("Cerrar", { exact: true }).click();
  await p.getByText(/5000 fichas completadas/).waitFor({ timeout: 80000 });
  expect(requests).toEqual([...Array(10).fill(75), 50]);
  expect(images).toBeLessThan(800);
  for (let i = 0; i < 2; i++) {
    await p.reload();
    await p.locator(".gallery .print").first().waitFor();
    await expect(p.locator(".gallery img").first()).toHaveAttribute(
      "src",
      /Front/,
    );
  }
  expect(requests).toHaveLength(11);
  await expect(p.getByText("foil", { exact: true }).first()).toBeVisible();
  await p
    .locator('.print[data-finish="nonfoil"]')
    .getByRole("button", { name: "Ampliar Test 0", exact: true })
    .first()
    .click();
  await expect(p.locator("dialog")).toContainText("6 copias");
  await p.getByText("Girar carta").click();
  await expect(p.locator("dialog img")).toHaveAttribute("src", /large\/Back/);
  await p.keyboard.press("Escape");
  await p.getByText("Añadir carta").click();
  await p.getByPlaceholder("Lightning Bolt").fill("Test 0");
  await p.getByText("Selecciona la edición exacta").waitFor();
  expect(requests).toHaveLength(11);
  console.log({ requests, images });
});
test("Pausa tras 429", async ({ page: p }) => {
  let calls = 0;
  await p.route("https://api.scryfall.com/**", (r) => {
    calls++;
    return r.fulfill({ status: 429 });
  });
  await p.goto("/collection");
  await p.getByText("Añadir carta").click();
  await p.getByPlaceholder("Lightning Bolt").fill("Test 1");
  await p.getByText(/Scryfall 429/).waitFor();
  await p.getByPlaceholder("Lightning Bolt").fill("Otro nombre");
  await p.getByText(/Scryfall en pausa/).waitFor();
  expect(calls).toBe(1);
});
