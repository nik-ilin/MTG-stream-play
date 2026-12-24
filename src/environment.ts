import { Adaptive, profiles } from "./quality";
function sprite(color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!,
    light = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  light.addColorStop(0, color);
  light.addColorStop(0.4, color + "63");
  light.addColorStop(1, color + "00");
  g.fillStyle = light;
  g.fillRect(0, 0, 96, 96);
  return c;
}
export function environment(
  canvas: HTMLCanvasElement,
  quality: string,
  color: string,
  effects: string[],
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const g = ctx,
    glow = sprite(color),
    fog = sprite("#b6c8c8"),
    auto = new Adaptive(navigator.hardwareConcurrency <= 4 ? 0 : 1);
  const pool = Array.from({ length: 44 }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 0.008 + Math.random() * 0.035,
    size: 1.4 + Math.random() * 4.5,
  }));
  const fixed = profiles.findIndex((p) => p.name === quality);
  let level = -1,
    w = 0,
    h = 0,
    count = 0,
    frame = 0,
    last = 0,
    drawn = 0,
    time = 0;
  function resize() {
    level = fixed < 0 ? auto.level : fixed;
    const p = profiles[level],
      scale = Math.min(
        devicePixelRatio,
        1.3,
        p.width / Math.max(innerWidth, innerHeight),
      );
    w = canvas.width = Math.ceil(innerWidth * scale);
    h = canvas.height = Math.ceil(innerHeight * scale);
    count = innerWidth < 700 ? Math.ceil(p.count * 0.6) : p.count;
    canvas.dataset.level = p.name;
    canvas.dataset.count = String(count);
  }
  function tick(now: number) {
    const elapsed = last ? now - last : 16;
    last = now;
    if (fixed < 0 && auto.observe(elapsed) !== level) resize();
    const interval = 1000 / profiles[level].fps;
    if (now - drawn >= interval - 0.6) {
      const dt = Math.min(0.12, (now - drawn) / 1000);
      drawn = now;
      time += dt;
      const t = time,
        s = Math.sin;
      g.clearRect(0, 0, w, h);
      g.globalAlpha = 0.06 + level * 0.03 + 0.025 * s(t);
      g.drawImage(glow, w * (0.25 + 0.04 * s(t * 0.2)), 0, w * 0.7, h);
      if (level) {
        g.globalAlpha = 0.085;
        g.drawImage(
          fog,
          w * (-0.4 + 0.24 * s(t * 0.21)),
          h * 0.54,
          w * 1.6,
          h * 0.5,
        );
        drawDetails(g, w, h, t, level, effects, color, glow);
      }
      for (let i = 0; i < count; i++) {
        const a = pool[i];
        a.y -= dt * a.speed;
        if (a.y < 0) {
          a.y = 1;
          a.x = Math.random();
        }
        const x = w * a.x + 14 * s(t * a.speed * 30 + i);
        if (x < -10 || x > w + 10) continue;
        g.globalAlpha = 0.43 + 0.32 * s(t + i);
        g.drawImage(glow, x, a.y * h, a.size, a.size);
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    cancelAnimationFrame(frame);
    last = drawn = 0;
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  resize();
  pause();
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", pause);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", pause);
    canvas.width = canvas.height = 1;
  };
}
function drawDetails(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  level: number,
  effects: string[],
  color: string,
  glow: HTMLCanvasElement,
) {
  g.fillStyle = g.strokeStyle = color;
  for (let j = 0; j < Math.min(effects.length, level); j++) {
    const effect = effects[j],
      s = Math.sin;
    g.save();
    g.translate(Math.sin(t * 0.28 + j) * w * 0.009 * (j + 1), 0);
    g.globalAlpha = 0.11;
    if (effect === "rays") {
      g.translate(w * (0.63 + 0.04 * s(t * 0.22)), 0);
      g.transform(1, 0, -0.32, 1, 0, 0);
      for (let i = 0; i < 5; i++) {
        g.globalAlpha = 0.036 + 0.02 * s(t * 0.45 + i);
        g.fillRect(i * w * 0.052, 0, w * (0.006 + i * 0.004), h * 0.79);
      }
    } else if (effect === "water" || effect === "lava") {
      for (let i = 0; i < 22; i++) {
        const x = w * (0.5 + 0.43 * s(i * 173)),
          y = h * (0.75 + 0.23 * s(i * 37) + 0.009 * s(t + i));
        g.globalAlpha = 0.08 + 0.07 * s(i + t * 2);
        g.drawImage(
          glow,
          x - w * 0.09,
          y,
          w * 0.18,
          effect === "water" ? 4 : 20,
        );
      }
    } else if (effect === "torch" || effect === "heat") {
      for (let i = 0; i < 4; i++) {
        g.globalAlpha = 0.21 + 0.055 * s(t * 9 + i) + 0.03 * s(t * 17);
        g.drawImage(
          glow,
          (i * 0.31 - 0.12) * w,
          (0.5 + 0.021 * s(t * 4 + i)) * h,
          w * 0.32,
          h * (0.45 + 0.06 * s(t * 5 + i)),
        );
      }
    } else if (effect === "bolt") {
      const pulse = Math.pow(Math.max(0, s(t * 0.69)), 90);
      if (pulse > 0.01) {
        g.globalAlpha = pulse * 0.32;
        g.drawImage(glow, 0.3 * w, -h * 0.35, w, h);
        g.beginPath();
        g.moveTo(0.73 * w, 0);
        g.lineTo(0.64 * w, h * 0.16);
        g.lineTo(0.68 * w, h * 0.14);
        g.lineTo(0.6 * w, 0.35 * h);
        g.stroke();
      }
    } else if (effect === "leaves" || effect === "fish") {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = effect === "fish" ? "#06151e" : color;
        g.globalAlpha = 0.36;
        g.beginPath();
        g.ellipse(
          ((t * 0.032 + i * 0.17) % 1) * w,
          h * (0.35 + 0.2 * s(i * 7) + 0.035 * s(t + i)),
          effect === "fish" ? 10 : 5,
          2,
          s(t + i) * 0.45,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    } else if (effect === "banner") {
      for (let i = 0; i < 3; i++) {
        const x = w * (0.12 + i * 0.38);
        g.globalAlpha = 0.22;
        g.fillStyle = "#8d2716";
        g.beginPath();
        g.moveTo(x, h * 0.34);
        g.quadraticCurveTo(
          x + w * 0.04,
          h * (0.36 + 0.015 * s(t * 2)),
          x + w * 0.07,
          h * (0.38 + 0.021 * s(2 * t + i)),
        );
        g.lineTo(x + w * 0.055, h * (0.42 + 0.018 * s(2 * t + i)));
        g.lineTo(x, h * 0.4);
        g.fill();
      }
    } else if (effect === "ring") {
      for (let i = 0; i < 4; i++) {
        const d = (t * 0.24 + i * 0.25) % 1;
        g.globalAlpha = 0.29 * (1 - d);
        g.beginPath();
        g.ellipse(
          w * 0.5,
          h * 0.82,
          w * 0.28 * d,
          h * 0.06 * d,
          0,
          0,
          Math.PI * 2,
        );
        g.stroke();
      }
    } else if (effect === "cloud") {
      g.drawImage(
        glow,
        w * (-0.45 + 0.23 * s(t * 0.17)),
        0.03 * h,
        w * 1.6,
        h * 0.38,
      );
    } else if (effect === "portal") {
      g.translate(w * 0.5, h * 0.43);
      for (let i = 0; i < 5; i++) {
        const phase = (i * 0.2 + t * 0.12) % 1;
        g.globalAlpha = 0.25 * Math.sin(phase * Math.PI);
        g.rotate(t * 0.04 + i);
        g.beginPath();
        g.ellipse(
          0,
          0,
          h * (0.15 + 0.09 * phase),
          h * (0.12 + 0.09 * phase),
          0,
          0,
          Math.PI * 1.6,
        );
        g.stroke();
      }
    } else if (effect === "gear") {
      for (let i = 0; i < 2; i++) {
        g.save();
        const r = h * (i ? 0.067 : 0.1);
        g.translate(w * 0.5 + (i ? 0.173 : 0) * h, h * 0.39);
        g.rotate((i ? -1.5 : 1) * t * 0.16);
        g.globalAlpha = 0.25;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
        const teeth = i ? 12 : 18;
        for (let k = 0; k < teeth; k++) {
          g.rotate((2 * Math.PI) / teeth);
          g.fillRect(-2, r, 4, h * 0.012);
          if (k % 3 === 0) g.fillRect(-1, 0, 2, r);
        }
        g.restore();
      }
    } else if (effect === "runes") {
      g.translate(w * 0.5, h * 0.23);
      g.rotate(t * 0.09);
      for (let i = 0; i < 12; i++) {
        g.rotate(Math.PI / 6);
        g.globalAlpha = 0.26 + 0.15 * s(t * 1.3 + i);
        g.beginPath();
        g.moveTo(-4, h * 0.14);
        g.lineTo(0, h * 0.14 - 8);
        g.lineTo(4, h * 0.14);
        g.moveTo(0, h * 0.14 - 5);
        g.lineTo(i % 2 ? -4 : 4, h * 0.14 + 4);
        g.stroke();
      }
    }
    g.restore();
  }
}
