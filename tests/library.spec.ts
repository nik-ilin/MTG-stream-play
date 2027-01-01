import { test, expect } from "@playwright/test";
import type { Card } from "../src/model";
import { scan } from "./scryfall-fixture";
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

test("Enriquecimiento de JSON localizado conserva fichas y variantes", async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route("https://cards.scryfall.io/**", (r) =>
    r.fulfill({ path: "public/portraits.webp", contentType: "image/webp" }),
  );
  await page.route("https://api.scryfall.com/**", async (r) => {
    const path = new URL(r.request().url()).pathname;
    calls.push(path);
    if (path === "/cards/collection") {
      const ids = r.request().postDataJSON().identifiers;
      return r.fulfill({
        json: {
          data: ids
            .filter(({ collector_number }: { collector_number: string }) =>
              ["7", "9", "10"].includes(collector_number),
            )
            .map(({ collector_number }: { collector_number: string }) =>
              scan(collector_number, "en"),
            ),
        },
      });
    }
    const [, , , number, lang] = path.split("/");
    if (number === "9") return r.fulfill({ status: 404 });
    return r.fulfill({
      json: scan(number, lang, {
        printed_name: number === "7" ? "Carta de prueba" : undefined,
        image_status:
          (number === "7" && lang === "es") || number === "10"
            ? "placeholder"
            : "highres_scan",
        variation: number === "7a",
        ...(number === "10" ? { illustration_id: "different-art" } : {}),
      }),
    });
  });
  const fixtures = [
    {
      name: "Carta de prueba",
      set: "tst",
      number: "7",
      lang: "es",
      qty: 3,
      finish: "foil",
      price: "4.20",
      source: "Manual",
      notes: "Conservar",
      location: "Álbum A",
    },
    {
      name: "Carta de prueba",
      set: "tst",
      number: "7",
      lang: "es",
      qty: 2,
      finish: "foil",
      location: "Álbum B",
    },
    {
      name: "Test card",
      set: "tst",
      number: "7a",
      lang: "ja",
      qty: 1,
      finish: "etched",
    },
    { name: "Test card", set: "tst", number: "7", lang: "zht", qty: 1 },
    { name: "Test card", set: "tst", number: "9", lang: "ja", qty: 1 },
    { name: "Test card", set: "tst", number: "10", lang: "es", qty: 1 },
  ];
  page.on("dialog", (d) => d.accept());
  await page.goto("/collection?import=1");
  await page.locator("[type=file]").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixtures)),
  });
  await page.getByText("Confirmar importación").click();
  await page.getByText(/Completado/).waitFor();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.reload();
  const saved = () =>
    page.evaluate(async () => {
      const { guestRows } = await import("/src/store.ts");
      return await guestRows("collection");
    }) as Promise<Card[]>;
  const before = await saved();
  expect(before).toHaveLength(6);
  await page.getByRole("button", { name: /Completar con Scryfall/ }).click();
  await expect(page.getByRole("status")).toContainText(
    /5 fichas completadas · 1 pendientes.*alternativa inglesa compatible/,
  );
  const after = await saved();
  expect(after.map((c) => c.id).sort()).toEqual(before.map((c) => c.id).sort());
  expect(calls.filter((x) => x === "/cards/tst/7/es")).toHaveLength(1);
  expect(calls).toContain("/cards/tst/7a/ja");
  expect(calls).toContain("/cards/tst/7/zht");

  const spanish = after.find((c) => c.location === "Álbum A")!;
  expect(spanish).toMatchObject({
    ...fixtures[0],
    scryfall: scan("7", "es").id,
    image: scan("7", "en").image_uris.normal,
  });
  expect(JSON.parse(spanish.metadata)).toMatchObject({
    id: scan("7", "es").id,
    imageSource: { id: scan("7", "en").id, lang: "en" },
  });
  expect(after.find((c) => c.number === "7a")).toMatchObject({
    lang: "ja",
    finish: "etched",
    scryfall: scan("7a", "ja").id,
    image: scan("7a", "ja").image_uris.normal,
  });
  expect(after.find((c) => c.lang === "zht")).toMatchObject({
    scryfall: scan("7", "zht").id,
    image: scan("7", "zht").image_uris.normal,
  });
  expect(after.find((c) => c.number === "9")).toMatchObject({
    lang: "ja",
    scryfall: "",
    image: scan("9", "en").image_uris.normal,
  });
  expect(after.find((c) => c.number === "10")).toMatchObject({
    scryfall: "",
    image: "",
  });
  await expect(
    page.locator(".print").filter({ hasText: "Carta de prueba" }),
  ).toContainText(/TST #7 · ES · foil.*2,00.*4,20/);
  const totalCalls = calls.length;
  await page.getByRole("button", { name: /Completar con Scryfall/ }).click();
  await expect(page.getByRole("status")).toContainText(
    "0 fichas completadas · 1 pendientes",
  );
  expect(calls).toHaveLength(totalCalls);
});

test("Fallo de Scryfall deja la ficha pendiente y permite reintentar", async ({
  page,
}) => {
  let fail = true;
  await page.route("https://api.scryfall.com/cards/collection", (r) =>
    r.fulfill({ json: { data: [] } }),
  );
  await page.route("https://api.scryfall.com/cards/tst/7/es", (r) =>
    fail ? r.fulfill({ status: 503 }) : r.fulfill({ json: scan("7", "es") }),
  );
  page.on("dialog", (d) => d.accept());
  await page.goto("/collection?import=1");
  await page.locator("[type=file]").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        { name: "Test card", set: "tst", number: "7", lang: "es", qty: 1 },
      ]),
    ),
  });
  await page.getByText("Confirmar importación").click();
  await page.getByText(/Completado/).waitFor();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  const complete = page.getByRole("button", { name: /Completar con Scryfall/ });
  await complete.click();
  await expect(page.getByRole("status")).toContainText(
    "0 fichas completadas · 1 pendientes · Scryfall 503",
  );
  fail = false;
  await complete.click();
  await expect(page.getByRole("status")).toContainText(
    "1 fichas completadas · 0 pendientes",
  );
  await expect(page.locator(".print")).toHaveCount(1);
});

test("Muestra una referencia inglesa por impresión y acabado sin guardar precios", async ({
  page,
}) => {
  const calls: string[][] = [];
  await page.route("https://api.scryfall.com/cards/collection", (r) => {
    const ids = r.request().postDataJSON().identifiers as {
      set: string;
      collector_number: string;
    }[];
    calls.push(ids.map((x) => x.collector_number));
    expect(ids.every((x) => x.set === "tst")).toBe(true);
    return r.fulfill({
      json: {
        data: [
          scan("7", "en"),
          scan("7a", "en", { prices: { eur: "8", eur_foil: "9" } }),
          scan("9", "ja", { prices: { eur: "95", eur_foil: "96" } }),
        ],
      },
    });
  });
  const fixtures = [
    { name: "Carta normal", number: "7", finish: "nonfoil" },
    { name: "Carta foil", number: "7", finish: "foil" },
    { name: "Carta etched", number: "7", finish: "etched" },
    { name: "Variante", number: "7a", finish: "nonfoil" },
    { name: "Precio manual", number: "8", finish: "nonfoil", price: "12.00" },
    { name: "Otra lengua devuelta", number: "9", finish: "nonfoil" },
  ].map((c) => ({ set: "tst", lang: "es", qty: 1, ...c }));
  page.on("dialog", (d) => d.accept());
  await page.goto("/collection?import=1");
  await page.locator("[type=file]").setInputFiles({
    name: "references.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixtures)),
  });
  await page.getByText("Confirmar importación").click();
  await page.getByText(/Completado/).waitFor();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  const card = (name: string) =>
    page.locator(".print").filter({ hasText: name });
  await expect(card("Carta normal")).toContainText(/Referencia EN 1,00/);
  await expect(card("Carta foil")).toContainText(/Referencia EN 2,00/);
  await expect(card("Variante")).toContainText(/Referencia EN 8,00/);
  await expect(card("Carta etched")).toContainText("Sin precio");
  await expect(card("Otra lengua devuelta")).toContainText("Sin precio");
  await expect(card("Precio manual")).toContainText("12,00");
  await expect(card("Precio manual")).not.toContainText("Referencia EN");
  expect(calls).toEqual([["7", "7a", "9"]]);
  const rows = await page.evaluate(async () => {
    const { guestRows } = await import("/src/store.ts");
    return ((await guestRows("collection")) as Card[]).map(
      ({ price, lang, rev }) => ({ price, lang, rev }),
    );
  });
  expect(rows.every((c) => c.lang === "es" && c.rev === 1)).toBe(true);
  expect(rows.map((c) => c.price).filter(Boolean)).toEqual(["12.00"]);
  await page.reload();
  await expect(card("Carta normal")).toContainText(/Referencia EN 1,00/);
  expect(calls[1]).toEqual(["9"]);
});

test("Valor estimado incluye referencias EN de toda la colección", async ({
  page,
}) => {
  let requestedLatePrint = false;
  await page.route("https://api.scryfall.com/cards/collection", (r) => {
    const ids = r.request().postDataJSON().identifiers as {
      set: string;
      collector_number: string;
    }[];
    requestedLatePrint ||= ids.some(
      (id) => id.set === "tst" && id.collector_number === "7a",
    );
    expect(ids.every((id) => id.collector_number !== "9")).toBe(true);
    return r.fulfill({
      json: {
        data: [
          scan("7", "en"),
          scan("7a", "en", { prices: { eur: "8", eur_foil: "9" } }),
        ],
      },
    });
  });
  const fixtures = [
    ...Array.from({ length: 36 }, (_, i) => ({
      name: "Carta inglesa " + i,
      lang: "en",
      qty: 1,
    })),
    {
      name: "A referencia normal",
      number: "7",
      set: "tst",
      lang: "es",
      finish: "nonfoil",
      qty: 3,
    },
    {
      name: "Y con precio manual",
      number: "9",
      set: "tst",
      lang: "es",
      price: "4.00",
      qty: 2,
    },
    {
      name: "Z variante foil",
      number: "7a",
      set: "tst",
      lang: "es",
      finish: "foil",
      qty: 2,
    },
  ];
  page.on("dialog", (d) => d.accept());
  await page.goto("/collection?import=1");
  await page.locator("[type=file]").setInputFiles({
    name: "valuation.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixtures)),
  });
  await page.getByText("Confirmar importación").click();
  await page.getByText(/Completado/).waitFor();
  await page.goto("/");
  const metric = page
    .locator(".metrics article")
    .filter({ hasText: "Valor estimado" });
  await expect(metric.locator("b")).toHaveText(/29,00.*€/);
  await expect(metric).toContainText(/Incluye 21,00.*€ de referencias EN/);
  expect(requestedLatePrint).toBe(true);
  await expect(
    page.getByText("36 fichas sin cotización excluidas del valor."),
  ).toBeVisible();
  await expect(
    page
      .locator(".metrics article")
      .filter({ hasText: "Cartas físicas" })
      .locator("b"),
  ).toHaveText("43");
});
