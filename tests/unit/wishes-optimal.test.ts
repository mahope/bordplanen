// Løseren mod udtømmende søgning på små problemer: gyldig plan, korrekt optælling
// og det maksimale antal opfyldte ønsker (også når bordene er fulde og et bedre
// resultat kræver flere samtidige byt).
import { test, expect } from 'vitest';
import { solve, checkPlan, type Problem } from '../../src/tool/bordplan';

function lcg(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    return a / 0x7fffffff;
  };
}

/** Bedste antal opfyldte ønsker over alle gyldige planer, eller -1 hvis ingen plan findes. */
function bruteBest(p: Problem): number {
  const a: Record<string, string> = {};
  const count = new Map<string, number>();
  let best = -1;
  const rec = (i: number): void => {
    if (i === p.guests.length) {
      if (checkPlan(p, a).length === 0) {
        const met = (p.wishes ?? []).filter(([x, y]) => a[x] === a[y]).length;
        if (met > best) best = met;
      }
      return;
    }
    const id = p.guests[i]!.id;
    for (const t of p.tables) {
      const c = count.get(t.id) ?? 0;
      if (c >= t.seats) continue;
      a[id] = t.id;
      count.set(t.id, c + 1);
      rec(i + 1);
      count.set(t.id, c);
    }
    delete a[id];
  };
  rec(0);
  return best;
}

function randomProblem(seed: number): Problem {
  const R = lcg(seed);
  const n = 2 + Math.floor(R() * 6);
  const T = 1 + Math.floor(R() * 3);
  const guests = Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}` }));
  const tables = Array.from({ length: T }, (_, i) => ({ id: `t${i}`, shape: 'round' as const, seats: 1 + Math.floor(R() * 4) }));
  const pair = () => {
    const x = Math.floor(R() * n);
    const y = (x + 1 + Math.floor(R() * (n - 1))) % n;
    return [`g${x}`, `g${y}`] as const;
  };
  const together = Array.from({ length: Math.floor(R() * 3) }, pair);
  const apart = Array.from({ length: Math.floor(R() * 4) }, pair);
  const wishes = Array.from({ length: Math.floor(R() * 3) }, pair);
  const locked: Record<string, string> = {};
  if (R() < 0.4) locked[`g${Math.floor(R() * n)}`] = `t${Math.floor(R() * T)}`;
  return { guests, tables, together, apart, wishes, locked, seed };
}

test('ønsker: fulde borde, hvor en gruppe på to skal bytte med to enkeltgæster', () => {
  const p: Problem = {
    guests: ['g0', 'g1', 'g2', 'g3', 'g4'].map((id) => ({ id, name: id })),
    tables: [
      { id: 't0', shape: 'round', seats: 2 },
      { id: 't1', shape: 'round', seats: 3 },
    ],
    together: [['g4', 'g0']],
    apart: [],
    wishes: [['g2', 'g0']],
    seed: 1813,
  };
  const r = solve(p);
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.wishesMet).toBe(1);
});

test('løseren matcher udtømmende søgning på små problemer', () => {
  const bad: number[] = [];
  for (let seed = 1; seed <= 1500; seed++) {
    const p = randomProblem(seed);
    const r = solve(p);
    const best = bruteBest(p);
    if (r.ok !== best >= 0) bad.push(seed);
    else if (r.ok) {
      const met = (p.wishes ?? []).filter(([x, y]) => r.assignment[x] === r.assignment[y]).length;
      if (checkPlan(p, r.assignment).length > 0 || Object.keys(r.assignment).length !== p.guests.length) bad.push(seed);
      else if (r.wishesMet !== met || met !== best) bad.push(seed);
    }
  }
  expect(bad).toEqual([]);
}, 60_000);
