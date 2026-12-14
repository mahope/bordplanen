// Geometri for et bord: hvor pladserne står. Bruges af både HTML-tegningen og PNG-eksporten.
import type { Shape } from './bordplan';

export const SEAT_W = 128;
export const SEAT_H = 40;
const GAP = 6;

export interface TableLayout {
  width: number;
  height: number;
  seats: { x: number; y: number }[]; // centrum for hver plads
  table: { kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'rect'; x: number; y: number; w: number; h: number };
}

const cache = new Map<string, TableLayout>();

export function tableLayout(shape: Shape, n: number): TableLayout {
  const key = `${shape}:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const l = shape === 'round' ? roundLayout(n) : longLayout(n);
  cache.set(key, l);
  return l;
}

/** Smal tegning til meget smalle skærme: alle pladser i én søjle til venstre for bordet. */
export function columnLayout(n: number): TableLayout {
  const key = `column:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const rows = Math.max(1, n);
  const tableW = 24;
  const rowH = SEAT_H + 8;
  const width = SEAT_W + GAP + tableW;
  const height = rows * rowH;
  const seats = Array.from({ length: n }, (_, i) => ({ x: SEAT_W / 2, y: i * rowH + rowH / 2 }));
  const l: TableLayout = { width, height, seats, table: { kind: 'rect', x: SEAT_W + GAP, y: 4, w: tableW, h: height - 8 } };
  cache.set(key, l);
  return l;
}

function longLayout(n: number): TableLayout {
  const rows = Math.max(1, Math.ceil(n / 2));
  const tableW = 40;
  const rowH = SEAT_H + 8;
  const width = SEAT_W * 2 + GAP * 2 + tableW;
  const height = rows * rowH;
  const seats: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 2);
    const left = i % 2 === 0;
    seats.push({ x: left ? SEAT_W / 2 : width - SEAT_W / 2, y: row * rowH + rowH / 2 });
  }
  return { width, height, seats, table: { kind: 'rect', x: SEAT_W + GAP, y: 4, w: tableW, h: height - 8 } };
}

function roundLayout(n: number): TableLayout {
  const angles = Array.from({ length: n }, (_, i) => -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, n));
  const minR = 26;
  let best: { rx: number; ry: number; r: number; cost: number } | null = null;
  for (let rx = SEAT_W / 2 + minR; rx <= 700; rx += 4) {
    for (let ry = SEAT_H / 2 + minR; ry <= 700; ry += 4) {
      const width = 2 * rx + SEAT_W;
      const height = 2 * ry + SEAT_H;
      const cost = width * height + (width > 320 ? (width - 320) * 4000 : 0) + Math.abs(width - height) * 10;
      if (best && cost >= best.cost) continue;
      const pts = angles.map((a) => ({ x: Math.cos(a) * rx, y: Math.sin(a) * ry }));
      let ok = true;
      for (let i = 0; i < n && ok; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = Math.abs(pts[i]!.x - pts[j]!.x);
          const dy = Math.abs(pts[i]!.y - pts[j]!.y);
          if (dx < SEAT_W + GAP && dy < SEAT_H + GAP) {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;
      let r = Infinity;
      for (const p of pts) {
        const nx = Math.max(0, Math.abs(p.x) - SEAT_W / 2);
        const ny = Math.max(0, Math.abs(p.y) - SEAT_H / 2);
        r = Math.min(r, Math.hypot(nx, ny) - GAP);
      }
      if (n === 0) r = minR;
      if (r < minR) continue;
      best = { rx, ry, r, cost };
    }
  }
  // Ingen ellipse inden for søgefeltet: brug en cirkel, hvor nabopladser står mindst en pladsdiagonal fra
  // hinanden. Så kan to pladsbokse aldrig overlappe, og navnene forbliver læsbare.
  const fallback = (): { rx: number; ry: number; r: number; cost: number } => {
    const step = Math.hypot(SEAT_W + GAP, SEAT_H + GAP);
    const R = Math.max(SEAT_W / 2 + minR, step / (2 * Math.sin(Math.PI / Math.max(2, n))));
    return { rx: R, ry: R, r: Math.max(minR, R - Math.hypot(SEAT_W / 2, SEAT_H / 2) - GAP), cost: 0 };
  };
  const b = best ?? fallback();
  const width = 2 * b.rx + SEAT_W;
  const height = 2 * b.ry + SEAT_H;
  const cx = width / 2;
  const cy = height / 2;
  return {
    width,
    height,
    seats: angles.map((a) => ({ x: cx + Math.cos(a) * b.rx, y: cy + Math.sin(a) * b.ry })),
    table: { kind: 'circle', cx, cy, r: Math.min(b.r, 140) },
  };
}
