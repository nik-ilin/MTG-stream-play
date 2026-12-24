import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  await p.goto((process.env.APP_URL || "http://127.0.0.1:5173") + "/play");
  await p.getByRole("combobox", { name: "Jugadores" }).selectOption("4");
  await p.getByRole("combobox", { name: "Calidad" }).selectOption("High");
  await p.getByText("Crear local").click();
  await p.getByText(/Iniciar partida/).click();
  await p.getByText("Pasar turno").waitFor();
  const stats = await p.evaluate(async () => {
    const sample = [],
      buttons = [...document.querySelectorAll(".hp .steps button")];
    let previous = await new Promise(requestAnimationFrame);
    for (let i = 0; i < 180; i++) {
      if (i % 15 === 0) buttons[((i / 15) % 4) * 4 + 2].click();
      if (i % 15 === 1) document.querySelector(".confirmEdit .gold")?.click();
      const now = await new Promise(requestAnimationFrame);
      sample.push(now - previous);
      previous = now;
    }
    return {
      frames: sample.length,
      meanHz: 180000 / sample.reduce((s, n) => s + n),
      p95ms: sample.sort((a, b) => a - b)[170],
      life: [...document.querySelectorAll(".hp span")].map(
        (e) => e.textContent,
      ),
    };
  });
  console.log("Headless Chromium requestAnimationFrame sampling", stats);
} finally {
  await browser.close();
}
