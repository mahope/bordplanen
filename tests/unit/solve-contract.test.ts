import { describe, expect, it } from 'vitest';
import { checkPlan, parseGuestList, solve, type Pair, type Problem } from '../../src/tool/bordplan';

describe('parseGuestList: linjeskift og mellemrum', () => {
  it('splitter på \\n og \\r\\n, trimmer og dropper tomme linjer', () => {
    expect(parseGuestList('  Anna \r\nBo\n\n   \r\n\tCecilie\t\n')).toEqual(['Anna', 'Bo', 'Cecilie']);
  });
});

describe('solve: kontrakten', () => {
  it('kapacitetskonflikten nævner både antal gæster og antal pladser', () => {
    const guests = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id }));
    const r = solve({ guests, tables: [{ id: 't', shape: 'round', seats: 4 }], together: [], apart: [] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const c = r.conflicts.find((x) => x.kind === 'capacity');
    expect(c).toBeDefined();
    expect(c?.message).toMatch(/5/);
    expect(c?.message).toMatch(/4/);
  });

  it('låste gæster bliver ved deres bord, også med nyt seed', () => {
    const guests = Array.from({ length: 12 }, (_, i) => ({ id: `g${i}`, name: `G${i}` }));
    const tables = [0, 1, 2].map((i) => ({ id: `t${i}`, shape: 'round' as const, seats: 4 }));
    const locked = { g0: 't2', g5: 't0', g7: 't2' };
    for (const seed of [1, 2, 3, 99]) {
      const p: Problem = { guests, tables, together: [['g1', 'g2']], apart: [['g0', 'g3']], locked, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.assignment.g0).toBe('t2');
      expect(r.assignment.g5).toBe('t0');
      expect(r.assignment.g7).toBe('t2');
      expect(checkPlan(p, r.assignment)).toEqual([]);
    }
  });

  it('wishesTotal er antallet af ønsker, og wishesMet passer med planen', () => {
    const guests = Array.from({ length: 8 }, (_, i) => ({ id: `g${i}`, name: `G${i}` }));
    const tables = [{ id: 'a', shape: 'long' as const, seats: 4 }, { id: 'b', shape: 'long' as const, seats: 4 }];
    const wishes: Pair[] = [['g0', 'g1'], ['g2', 'g3'], ['g0', 'g4'], ['g5', 'g6']];
    const r = solve({ guests, tables, together: [], apart: [['g0', 'g2']], wishes });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.wishesTotal).toBe(wishes.length);
    const met = wishes.filter(([x, y]) => r.assignment[x] === r.assignment[y]).length;
    expect(r.wishesMet).toBe(met);
    expect(r.wishesMet).toBe(wishes.length);
  });

  it('80 gæster og 10 borde med krav og ønsker løses på under to sekunder', () => {
    const guests = Array.from({ length: 80 }, (_, i) => ({ id: `g${i}`, name: `Gæst ${i}` }));
    const tables = Array.from({ length: 10 }, (_, i) => ({
      id: `t${i}`,
      shape: (i % 2 ? 'long' : 'round') as 'long' | 'round',
      seats: 8,
    }));
    const together: Pair[] = [];
    const apart: Pair[] = [];
    const wishes: Pair[] = [];
    for (let i = 0; i < 80; i += 4) together.push([`g${i}`, `g${i + 1}`]);
    for (let i = 0; i < 70; i += 7) apart.push([`g${i}`, `g${i + 2}`]);
    for (let i = 0; i < 78; i += 3) wishes.push([`g${i}`, `g${i + 2}`]);
    const p: Problem = { guests, tables, together, apart, wishes, seed: 7 };
    const t0 = performance.now();
    const r = solve(p);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(2000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.assignment)).toHaveLength(80);
    expect(checkPlan(p, r.assignment)).toEqual([]);
  });
});
