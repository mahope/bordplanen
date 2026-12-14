import { describe, expect, it } from 'vitest';
import { solve, type Problem } from '../../src/tool/bordplan';

const g = (...ids: string[]) => ids.map((id) => ({ id, name: id.toUpperCase() }));

function conflictsOf(p: Problem) {
  const r = solve(p);
  expect(r.ok).toBe(false);
  return r.ok ? [] : r.conflicts;
}

describe('solve: forklarede konflikter', () => {
  it('sammen-kæde med et "ikke sammen" inde i gruppen giver together-apart med stien', () => {
    const c = conflictsOf({
      guests: g('a', 'b', 'c', 'd'),
      tables: [
        { id: 't1', shape: 'round', seats: 4 },
        { id: 't2', shape: 'round', seats: 4 },
      ],
      together: [
        ['a', 'b'],
        ['b', 'c'],
      ],
      apart: [['a', 'c']],
    });
    const ta = c.find((x) => x.kind === 'together-apart');
    expect(ta).toBeDefined();
    expect(ta!.guests).toEqual(['a', 'b', 'c']);
    expect(ta!.message).toContain('A og B skal sidde sammen');
    expect(ta!.message).toContain('A og C må ikke sidde sammen');
  });

  it('en sammen-gruppe større end det største bord giver group-too-large', () => {
    const c = conflictsOf({
      guests: g('a', 'b', 'c', 'd'),
      tables: [
        { id: 't1', shape: 'long', seats: 2 },
        { id: 't2', shape: 'long', seats: 2 },
      ],
      together: [
        ['a', 'b'],
        ['b', 'c'],
      ],
      apart: [],
    });
    const big = c.find((x) => x.kind === 'group-too-large');
    expect(big).toBeDefined();
    expect([...big!.guests].sort()).toEqual(['a', 'b', 'c']);
    expect(big!.message).toContain('3 gæster');
    expect(big!.message).toContain('2 pladser');
  });

  it('to gæster, der skal sidde sammen, men er låst til hver sit bord, giver locked', () => {
    const c = conflictsOf({
      guests: g('a', 'b'),
      tables: [
        { id: 't1', shape: 'round', seats: 4 },
        { id: 't2', shape: 'round', seats: 4 },
      ],
      together: [['a', 'b']],
      apart: [],
      locked: { a: 't1', b: 't2' },
    });
    const l = c.find((x) => x.kind === 'locked');
    expect(l).toBeDefined();
    expect(l!.message).toContain('bord 1');
    expect(l!.message).toContain('bord 2');
  });

  it('en låst gruppe, der er for stor til sit bord, giver locked', () => {
    const c = conflictsOf({
      guests: g('a', 'b', 'c'),
      tables: [
        { id: 't1', shape: 'round', seats: 2 },
        { id: 't2', shape: 'round', seats: 4 },
      ],
      together: [
        ['a', 'b'],
        ['b', 'c'],
      ],
      apart: [],
      locked: { a: 't1' },
    });
    const l = c.find((x) => x.kind === 'locked');
    expect(l).toBeDefined();
    expect([...l!.guests].sort()).toEqual(['a', 'b', 'c']);
    expect(l!.message).toContain('kun 2 pladser');
  });

  it('for mange "ikke sammen" i forhold til antallet af borde giver unsatisfiable med de involverede gæster', () => {
    // Tre gæster, der parvis ikke må sidde sammen, men kun to borde.
    const c = conflictsOf({
      guests: g('a', 'b', 'c'),
      tables: [
        { id: 't1', shape: 'round', seats: 4 },
        { id: 't2', shape: 'round', seats: 4 },
      ],
      together: [],
      apart: [
        ['a', 'b'],
        ['b', 'c'],
        ['a', 'c'],
      ],
    });
    expect(c).toHaveLength(1);
    expect(c[0]!.kind).toBe('unsatisfiable');
    expect([...c[0]!.guests].sort()).toEqual(['a', 'b', 'c']);
    expect(c[0]!.message).toContain('kan ikke opfyldes samtidig');
  });

  it('ingen borde giver en kapacitetskonflikt, der siger det direkte', () => {
    const c = conflictsOf({ guests: g('a'), tables: [], together: [], apart: [] });
    expect(c[0]!.kind).toBe('capacity');
    expect(c[0]!.message).toContain('ingen borde');
  });

  it('navne med HTML bevares som ren tekst i beskeden', () => {
    const c = conflictsOf({
      guests: [
        { id: 'a', name: '<b>Ane</b>' },
        { id: 'b', name: 'Bo' },
      ],
      tables: [{ id: 't1', shape: 'round', seats: 4 }],
      together: [['a', 'b']],
      apart: [['a', 'b']],
    });
    expect(c.some((x) => x.message.includes('<b>Ane</b>'))).toBe(true);
  });
});
