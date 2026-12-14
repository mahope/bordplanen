import { describe, expect, it } from 'vitest';
import { checkPlan, parseGuestList, solve, type Problem } from '../../src/tool/bordplan';

const guests = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const tables = [
  { id: 't1', shape: 'round' as const, seats: 2 },
  { id: 't2', shape: 'long' as const, seats: 2 },
];

describe('checkPlan', () => {
  it('tom liste, når planen holder', () => {
    const p: Problem = { guests, tables, together: [['a', 'b']], apart: [['a', 'c']] };
    expect(checkPlan(p, { a: 't1', b: 't1', c: 't2', d: 't2' })).toEqual([]);
  });

  it('ét brud pr. brudt par, overfyldt bord og brudt lås', () => {
    const p: Problem = {
      guests,
      tables,
      together: [['a', 'b']],
      apart: [['c', 'd']],
      locked: { a: 't2' },
    };
    const v = checkPlan(p, { a: 't1', b: 't2', c: 't2', d: 't2' });
    expect(v).toContainEqual({ kind: 'together', guests: ['a', 'b'] });
    expect(v).toContainEqual({ kind: 'apart', guests: ['c', 'd'], tableId: 't2' });
    expect(v).toContainEqual({ kind: 'capacity', guests: ['b', 'c', 'd'], tableId: 't2' });
    expect(v).toContainEqual({ kind: 'locked', guests: ['a'], tableId: 't2' });
    expect(v).toHaveLength(4);
  });

  it('en uplaceret gæst bryder et sammen-par', () => {
    const p: Problem = { guests, tables, together: [['a', 'b']], apart: [] };
    expect(checkPlan(p, { a: 't1' })).toEqual([{ kind: 'together', guests: ['a', 'b'] }]);
  });
});

describe('parseGuestList', () => {
  it('bevarer ens navne og rører ikke markup', () => {
    expect(parseGuestList('Anna\nAnna\r\n<b>x</b>\n\t \n')).toEqual(['Anna', 'Anna', '<b>x</b>']);
  });

  it('tom tekst giver ingen gæster', () => {
    expect(parseGuestList('')).toEqual([]);
    expect(parseGuestList('\n\r\n   ')).toEqual([]);
  });
});

describe('solve', () => {
  const p: Problem = {
    guests: Array.from({ length: 12 }, (_, i) => ({ id: `g${i}`, name: `G${i}` })),
    tables: [
      { id: 'x', shape: 'round', seats: 6 },
      { id: 'y', shape: 'long', seats: 6 },
      { id: 'z', shape: 'round', seats: 4 },
    ],
    together: [['g0', 'g1'], ['g2', 'g3']],
    apart: [['g0', 'g2']],
    wishes: [['g4', 'g5']],
  };

  it('er deterministisk for samme seed', () => {
    expect(solve({ ...p, seed: 7 })).toEqual(solve({ ...p, seed: 7 }));
  });

  it('holder alle krav og tæller ønsker', () => {
    const r = solve({ ...p, seed: 3 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(checkPlan(p, r.assignment)).toEqual([]);
    expect(Object.keys(r.assignment)).toHaveLength(12);
    expect(r.wishesTotal).toBe(1);
    expect(r.wishesMet).toBe(r.assignment.g4 === r.assignment.g5 ? 1 : 0);
  });

  it('uden borde og med gæster er det en kapacitetskonflikt', () => {
    const r = solve({ guests: guests.slice(0, 1), tables: [], together: [], apart: [] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.conflicts[0]?.kind).toBe('capacity');
    expect(r.conflicts[0]?.message.length).toBeGreaterThan(0);
  });

  it('uden gæster gives en tom, gyldig plan', () => {
    const r = solve({ guests: [], tables, together: [], apart: [] });
    expect(r).toEqual({ ok: true, assignment: {}, wishesMet: 0, wishesTotal: 0 });
  });
});
