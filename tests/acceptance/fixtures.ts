// Fælles data og tjek til Vitest-acceptancetestene.
import { expect } from 'vitest';
import type { Assignment, Guest, Pair, Problem, Table } from '../../src/tool/bordplan';

export function guests(n: number): Guest[] {
  return Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, name: `Gæst ${i + 1}` }));
}

export function tables(seats: number[]): Table[] {
  return seats.map((s, i) => ({ id: `t${i + 1}`, shape: i % 2 === 0 ? 'round' : 'long', seats: s }));
}

/** Lille, deterministisk PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 80 gæster og 10 borde. Bygget ud fra en skjult plan, så der altid findes en løsning:
 * "sammen"-par trækkes inden for samme skjulte bord, "ikke sammen"-par mellem forskellige.
 * tight: 8 gæster ved hvert bord (fuldt hus), ellers fyldes de skjulte borde ujævnt op til seatsPerTable.
 */
export function feasibleProblem(o: { seed: number; seatsPerTable: number; together: number; apart: number; tight: boolean }): Problem {
  const rnd = mulberry32(o.seed);
  const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const gs = guests(80);
  const ts = tables(Array.from({ length: 10 }, () => o.seatsPerTable));
  const order = gs.map((g) => g.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const hidden: Record<string, string> = {};
  const members: string[][] = ts.map(() => []);
  if (o.tight) {
    order.forEach((g, i) => {
      const t = Math.floor(i / 8);
      hidden[g] = ts[t]!.id;
      members[t]!.push(g);
    });
  } else {
    for (const g of order) {
      const open = members.map((m, i) => (m.length < o.seatsPerTable ? i : -1)).filter((i) => i >= 0);
      const t = pick(open);
      hidden[g] = ts[t]!.id;
      members[t]!.push(g);
    }
  }
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const used = new Set<string>();
  const together: Pair[] = [];
  while (together.length < o.together) {
    const m = pick(members.filter((x) => x.length >= 2));
    const a = pick(m);
    const b = pick(m);
    if (a === b || used.has(key(a, b))) continue;
    used.add(key(a, b));
    together.push([a, b]);
  }
  const apart: Pair[] = [];
  while (apart.length < o.apart) {
    const a = pick(order);
    const b = pick(order);
    if (hidden[a] === hidden[b] || used.has(key(a, b))) continue;
    used.add(key(a, b));
    apart.push([a, b]);
  }
  return { guests: gs, tables: ts, together, apart };
}

/** Tjekker alle hårde krav i en tildeling direkte, uafhængigt af løserens egen checkPlan. */
export function checkAssignment(p: Problem, a: Assignment): void {
  const tableIds = new Set(p.tables.map((t) => t.id));
  expect(Object.keys(a).sort()).toEqual(p.guests.map((g) => g.id).sort());
  for (const g of p.guests) expect(tableIds.has(a[g.id]!), `${g.id} har et gyldigt bord`).toBe(true);
  for (const t of p.tables) {
    const n = p.guests.filter((g) => a[g.id] === t.id).length;
    expect(n, `${t.id} har højst ${t.seats} gæster`).toBeLessThanOrEqual(t.seats);
  }
  for (const [x, y] of p.together) expect(a[x], `${x} og ${y} sidder sammen`).toBe(a[y]);
  for (const [x, y] of p.apart) expect(a[x], `${x} og ${y} sidder ikke sammen`).not.toBe(a[y]);
  for (const [g, t] of Object.entries(p.locked ?? {})) expect(a[g], `${g} er låst til ${t}`).toBe(t);
}
