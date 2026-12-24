import { chromium } from "@playwright/test";
import { preview } from "vite";
import { appendFileSync } from "node:fs";
const server = await preview({
  preview: { host: "127.0.0.1", port: 5197, strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
});
try {
  for (const [n, q, rate, width, seconds, variant] of [
    [2, "Low", 1, 390, 5],
    [3, "Medium", 1, 1366, 5],
    [4, "High", 1, 1366, 6],
    [4, "High", 4, 1366, 6],
    [4, "High", 1, 1366, 6, "flat"],
    [4, "Auto", 4, 390, 8],
    [4, "Auto", 1, 1366, 90, "long"],
  ]) {
    if (process.env.STRESS && (variant || n !== 4 || rate !== 1)) continue;
    if (process.env.LONG && variant !== "long") continue;
    const p = await browser.newPage({ viewport: { width, height: 820 } });
    p.setDefaultTimeout(6000);
    p.on("pageerror", console.error);
    console.log(n, q);
    await p.goto("http://127.0.0.1:5197/play");
    await p
      .getByRole("combobox", { name: "Jugadores" })
      .selectOption(String(n));
    const fallback =
      q === "Auto" && !(await p.getByText("Auto", { exact: true }).count());
    await p
      .getByRole("combobox", { name: "Calidad" })
      .selectOption(fallback ? "Medium" : q);
    await p
      .getByLabel("Escenario local")
      .selectOption(process.env.ARENA || "forest");
    await p.getByText("Crear local").click();
    await p.getByText(/Iniciar partida/).click();
    await p.getByText("Pasar turno").waitFor();
    if (variant === "flat")
      await p.addStyleTag({
        content:
          "*{filter:none!important;box-shadow:none!important;text-shadow:none!important;backdrop-filter:none!important}",
      });
    const c = await p.context().newCDPSession(p);
    await c.send("Emulation.setCPUThrottlingRate", { rate });
    await c.send("Performance.enable");
    const metrics = async () =>
      Object.fromEntries(
        (await c.send("Performance.getMetrics")).metrics.map((x) => [
          x.name,
          x.value,
        ]),
      );
    const events = {};
    c.on("Tracing.dataCollected", ({ value }) => {
      for (const e of value)
        if (
          /^(Paint|RasterTask|CompositeLayers|DrawFrame|DroppedFrame|UpdateLayer|Layout|Commit)$/.test(
            e.name,
          )
        ) {
          const a = (events[e.name] ??= { count: 0, ms: 0 });
          a.count++;
          a.ms += (e.dur || 0) / 1000;
        }
    });
    const end = new Promise((r) => c.once("Tracing.tracingComplete", r));
    await c.send("Tracing.start", {
      categories:
        "devtools.timeline,disabled-by-default-devtools.timeline.frame,cc",
      transferMode: "ReportEvents",
    });
    const start = await metrics();
    const result = await p.evaluate(
      async ({ seconds, stress }) => {
        let simultaneous = 0,
          applied = 0;
        const observer = new MutationObserver((records) => {
          for (const r of records)
            for (const el of r.addedNodes)
              if (el instanceof HTMLElement && el.classList.contains("burst"))
                applied++;
          simultaneous = Math.max(
            simultaneous,
            document.querySelectorAll(".burst").length,
          );
        });
        observer.observe(document.body, { childList: true, subtree: true });
        let long = 0,
          miss = 0;
        const obs = new PerformanceObserver(
          (l) => (long += l.getEntries().length),
        );
        obs.observe({ type: "longtask" });
        const times = [],
          begin = performance.now(),
          animated = document.getAnimations().length;
        let last = begin,
          next = 500,
          i = 0;
        while (last - begin < seconds * 1000) {
          const now = await new Promise(requestAnimationFrame);
          if (now > last) {
            times.push(now - last);
            miss += Math.max(0, Math.round((now - last) / 16.667) - 1);
          }
          last = now;
          if (now - begin > next) {
            next += stress ? 400 : 1700;
            document
              .querySelectorAll(".hp .steps")
              [
                i++ % document.querySelectorAll(".seat").length
              ].children[2].click();
            setTimeout(
              () => document.querySelector(".confirmEdit .gold")?.click(),
              150,
            );
          }
        }
        obs.disconnect();
        times.sort((a, b) => a - b);
        return {
          fps: (times.length * 1000) / (last - begin),
          p95: times[Math.floor(times.length * 0.95)],
          p99: times[Math.floor(times.length * 0.99)],
          miss,
          long,
          animated,
          simultaneous,
          applied,
          level: document.querySelector("canvas")?.dataset.level,
        };
      },
      {
        seconds: process.env.STRESS ? 30 : seconds,
        stress: !!process.env.STRESS,
      },
    );
    const after = await metrics();
    await c.send("Tracing.end");
    await end;
    const row = {
      n,
      q: fallback ? "Medium" : q,
      rate,
      width,
      seconds: process.env.STRESS ? 30 : seconds,
      scene: process.env.ARENA || "forest",
      variant,
      ...result,
      heapMB: after.JSHeapUsedSize / 1e6,
      initialMB: start.JSHeapUsedSize / 1e6,
      events,
    };
    for (const k of [
      "TaskDuration",
      "ScriptDuration",
      "LayoutCount",
      "RecalcStyleCount",
      "LayoutDuration",
      "RecalcStyleDuration",
    ])
      row[k] = after[k] - start[k];
    appendFileSync(
      process.argv[2],
      JSON.stringify(row, (_, v) =>
        typeof v === "number" ? +v.toFixed(3) : v,
      ) + "\n",
    );
    await p.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
