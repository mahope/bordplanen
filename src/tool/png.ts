// Tegner planen på et canvas (navne med fillText, aldrig som markup) og henter den som PNG.
import type { Table } from './bordplan';
import { SEAT_H, SEAT_W, tableLayout } from './layout';

export interface PngTable {
  table: Table;
  title: string;
  seats: (string | null)[]; // navne pr. plads
}

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, sans-serif";

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export function drawPlan(title: string, tables: PngTable[]): HTMLCanvasElement {
  const pad = 24;
  const gap = 24;
  const headH = 28;
  const maxW = 1100;
  // Flow-layout: borde i rækker.
  const boxes: { x: number; y: number; t: PngTable }[] = [];
  let x = pad;
  let y = pad + 44;
  let rowH = 0;
  let width = 0;
  for (const t of tables) {
    const l = tableLayout(t.table.shape, t.table.seats);
    const w = l.width + 24;
    const h = l.height + headH + 24;
    if (x > pad && x + w > maxW) {
      x = pad;
      y += rowH + gap;
      rowH = 0;
    }
    boxes.push({ x, y, t });
    x += w + gap;
    rowH = Math.max(rowH, h);
    width = Math.max(width, x - gap + pad);
  }
  const height = y + rowH + pad;
  width = Math.max(width, 480);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1b2440';
  ctx.font = `600 22px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(fit(ctx, title, width - pad * 2), pad, pad + 14);

  for (const { x: bx, y: by, t } of boxes) {
    const l = tableLayout(t.table.shape, t.table.seats);
    ctx.fillStyle = '#1b2440';
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(t.title, bx + 12, by + 14);
    const ox = bx + 12;
    const oy = by + headH + 12;
    ctx.fillStyle = '#dfe5ee';
    ctx.strokeStyle = '#9aa6bb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (l.table.kind === 'circle') ctx.arc(ox + l.table.cx, oy + l.table.cy, l.table.r, 0, Math.PI * 2);
    else ctx.roundRect(ox + l.table.x, oy + l.table.y, l.table.w, l.table.h, 8);
    ctx.fill();
    ctx.stroke();
    l.seats.forEach((p, i) => {
      const name = t.seats[i] ?? null;
      const sx = ox + p.x - SEAT_W / 2;
      const sy = oy + p.y - SEAT_H / 2;
      ctx.beginPath();
      ctx.roundRect(sx, sy, SEAT_W, SEAT_H, 8);
      ctx.fillStyle = name ? '#f7f9fc' : '#ffffff';
      ctx.fill();
      ctx.setLineDash(name ? [] : [4, 3]);
      ctx.strokeStyle = name ? '#5b6782' : '#b5bfd0';
      ctx.stroke();
      ctx.setLineDash([]);
      if (name) {
        ctx.fillStyle = '#1b2440';
        ctx.font = `500 13px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(fit(ctx, name, SEAT_W - 12), sx + SEAT_W / 2, sy + SEAT_H / 2);
      }
    });
  }
  return canvas;
}

export function downloadPng(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, 'image/png');
}
