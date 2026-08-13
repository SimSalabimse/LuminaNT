import { useEffect, useRef } from "react";
import { appliedGoldIntensity } from "@/lib/goldTheme";
import { palette } from "@/lib/palette";
import { useAppStore } from "@/stores/app-store";

type Dot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hot: boolean;
  baseAlpha: number;
};

const LINK_DIST = 72;
const MAX_LINKS = 120;
const FREEZE_BELOW = 20;
const STEP_BUDGET_MS = 6;
const ROLLING_N = 30;
const CELL = 72;
const DPR_CAP = 2;

function hexRgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function readApplied(): number {
  const s = useAppStore.getState().settings;
  return appliedGoldIntensity(s.goldIntensity, s.goldTheme);
}

function targetCount(
  innerWidth: number,
  innerHeight: number,
  applied: number,
  degraded: boolean
): number {
  if (degraded || innerWidth < 1280) return 40;
  // 1440p (2560×1440) and below stay at 80; 140 is taller / 4K only
  if (innerWidth >= 1600 && innerHeight > 1440 && applied >= 70) return 140;
  return 80;
}

function makeDot(w: number, h: number): Dot {
  const speed = 4 + Math.random() * 8;
  const ang = Math.random() * Math.PI * 2;
  return {
    x: Math.random() * Math.max(w, 1),
    y: Math.random() * Math.max(h, 1),
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    r: 1 + Math.random() * 0.8,
    hot: Math.random() < 0.35,
    baseAlpha: 0.12 + Math.random() * 0.28,
  };
}

/**
 * Page-level gold dust. Freeze (pause rAF, do not unmount) when hidden,
 * reduced-motion, or appliedGoldIntensity < 20. Not AmbientOrbs.
 */
export function GoldParticleLayer() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let w = 1;
    let h = 1;
    let dots: Dot[] = [];
    let raf = 0;
    let last = performance.now();
    let degraded = false;
    let running = false;
    let hasPainted = false;
    const stepSamples: number[] = [];
    let frames = 0;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const seed = (count: number) => {
      if (dots.length === count) return;
      if (dots.length > count) {
        dots = dots.slice(0, count);
        return;
      }
      while (dots.length < count) dots.push(makeDot(w, h));
    };

    const resize = () => {
      const root = document.getElementById("root");
      const rect = (root ?? wrap).getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(targetCount(window.innerWidth, window.innerHeight, readApplied(), degraded));
    };

    const draw = (dt: number, move: boolean) => {
      const applied = readApplied();
      const scale = applied / 100;
      const t0 = performance.now();
      ctx.clearRect(0, 0, w, h);

      if (move) {
        for (const d of dots) {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.x < 0) d.x += w;
          else if (d.x >= w) d.x -= w;
          if (d.y < 0) d.y += h;
          else if (d.y >= h) d.y -= h;
        }
      }

      if (!degraded) {
        const cols = Math.max(1, Math.ceil(w / CELL));
        const rows = Math.max(1, Math.ceil(h / CELL));
        const buckets: number[][] = new Array(cols * rows);
        for (let i = 0; i < buckets.length; i++) buckets[i] = [];
        for (let i = 0; i < dots.length; i++) {
          const cx = Math.min(cols - 1, Math.max(0, Math.floor(dots[i].x / CELL)));
          const cy = Math.min(rows - 1, Math.max(0, Math.floor(dots[i].y / CELL)));
          buckets[cy * cols + cx].push(i);
        }

        ctx.lineWidth = 0.5;
        let links = 0;
        outer: for (let i = 0; i < dots.length; i++) {
          const a = dots[i];
          const cx = Math.min(cols - 1, Math.max(0, Math.floor(a.x / CELL)));
          const cy = Math.min(rows - 1, Math.max(0, Math.floor(a.y / CELL)));
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const nx = cx + ox;
              const ny = cy + oy;
              if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
              const bucket = buckets[ny * cols + nx];
              for (let k = 0; k < bucket.length; k++) {
                const j = bucket[k];
                if (j <= i) continue;
                const b = dots[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const dist = Math.hypot(dx, dy);
                if (dist >= LINK_DIST || dist <= 0) continue;
                const alpha = (1 - dist / LINK_DIST) * 0.22 * scale;
                ctx.strokeStyle = hexRgba(palette.goldBright, alpha);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
                links += 1;
                if (links >= MAX_LINKS) break outer;
              }
            }
          }
        }
      }

      for (const d of dots) {
        ctx.fillStyle = hexRgba(
          d.hot ? palette.goldHot : palette.goldBright,
          d.baseAlpha * scale
        );
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      hasPainted = true;
      const stepMs = performance.now() - t0;
      stepSamples.push(stepMs);
      if (stepSamples.length > ROLLING_N) stepSamples.shift();
      if (!degraded && stepSamples.length === ROLLING_N) {
        const avg = stepSamples.reduce((s, v) => s + v, 0) / stepSamples.length;
        if (avg > STEP_BUDGET_MS) {
          degraded = true;
          seed(40);
        }
      }

      frames += 1;
      if (
        frames % 60 === 0 &&
        stepSamples.length &&
        typeof localStorage !== "undefined" &&
        localStorage.getItem("luminantDebugGold") === "1"
      ) {
        const avg =
          stepSamples.reduce((s, v) => s + v, 0) / stepSamples.length;
        console.debug("[GoldParticleLayer]", {
          avgMs: Number(avg.toFixed(2)),
          dots: dots.length,
          links: degraded ? 0 : MAX_LINKS,
        });
      }
    };

    const stopRaf = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const loop = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(dt, true);
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };

    const shouldFreeze = () =>
      document.hidden || mq.matches || readApplied() < FREEZE_BELOW;

    const sync = () => {
      const applied = readApplied();
      seed(targetCount(window.innerWidth, window.innerHeight, applied, degraded));
      if (shouldFreeze()) {
        if (running) stopRaf();
        else if (!hasPainted && applied >= FREEZE_BELOW) draw(0, false);
        return;
      }
      start();
    };

    resize();
    sync();

    const ro = new ResizeObserver(() => {
      resize();
      if (!running && hasPainted) draw(0, false);
    });
    ro.observe(document.getElementById("root") ?? wrap);

    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    mq.addEventListener("change", onVis);
    const unsub = useAppStore.subscribe(() => sync());

    return () => {
      stopRaf();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onVis);
      unsub();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="pointer-events-none fixed inset-0 z-0"
      aria-hidden
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
