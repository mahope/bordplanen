// T0-acceptancetests (Vitest) for den rene logik i src/tool/bordplan.ts. Kontrakten står i SPEC.md.
import { describe, expect, it } from 'vitest';
import { checkPlan, parseGuestList, solve, type Assignment, type Problem } from '../../src/tool/bordplan';
import { checkAssignment, feasibleProblem, guests, mulberry32, tables } from './fixtures';

describe('T0-1: gæsteliste', () => {
  it('T0-1: én gæst pr. linje, trimmet, tomme linjer springes over', () => {
    expect(parseGuestList('  Anna  \n\nBo\r\n   \n\tCarl Ørsted\n')).toEqual(['Anna', 'Bo', 'Carl Ørsted']);
  });
  it('T0-1: tom tekst giver ingen gæster, og ens navne bevares (to gæster kan hedde det samme)', () => {
    expect(parseGuestList('')).toEqual([]);
    expect(parseGuestList('\n \n')).toEqual([]);
    expect(parseGuestList('Ole\nOle')).toEqual(['Ole', 'Ole']);
  });
  it('T0-1: navne med HTML er bare tekst', () => {
    expect(parseGuestList('<b>Fed</b>\n<img src=x>')).toEqual(['<b>Fed</b>', '<img src=x>']);
  });
});

describe('T0-2: borde med form og pladser', () => {
  it('T0-2: ingen bord får flere gæster end det har pladser, uanset form', () => {
    const p: Problem = {
      guests: guests(9),
      tables: [
        { id: 'r', shape: 'round', seats: 4 },
        { id: 'l', shape: 'long', seats: 5 },
      ],
      together: [],
      apart: [],
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    checkAssignment(p, r.assignment);
    const count = (t: string) => Object.values(r.assignment).filter((x) => x === t).length;
    expect(count('r')).toBe(4);
    expect(count('l')).toBe(5);
  });
});

describe('T0-3: sammen og ikke sammen', () => {
  it('T0-3: par, der skal sidde sammen, sidder ved samme bord; par, der ikke må, gør ikke', () => {
    const p: Problem = {
      guests: guests(9),
      tables: tables([3, 3, 4]),
      together: [
        ['g1', 'g2'],
        ['g2', 'g3'],
        ['g4', 'g5'],
      ],
      apart: [
        ['g4', 'g6'],
        ['g5', 'g7'],
        ['g6', 'g7'],
      ],
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    checkAssignment(p, r.assignment);
    const a = r.assignment;
    expect(a.g1).toBe(a.g2);
    expect(a.g2).toBe(a.g3);
    expect(a.g4).toBe(a.g5);
    expect(a.g4).not.toBe(a.g6);
    expect(a.g5).not.toBe(a.g7);
    expect(a.g6).not.toBe(a.g7);
  });

  it('T0-3: finder en plan, hvor en grådig placering ville gå i stå', () => {
    // Grupper på 4, 3, 3 og 2 ved to borde à 6: kun {4,2} + {3,3} går op.
    const p: Problem = {
      guests: guests(12),
      tables: tables([6, 6]),
      together: [
        ['g1', 'g2'], ['g2', 'g3'], ['g3', 'g4'],
        ['g5', 'g6'], ['g6', 'g7'],
        ['g8', 'g9'], ['g9', 'g10'],
        ['g11', 'g12'],
      ],
      apart: [],
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    checkAssignment(p, r.assignment);
    expect(r.assignment.g1).toBe(r.assignment.g11);
    expect(r.assignment.g5).toBe(r.assignment.g8);
  });

  it('T0-3: checkPlan finder brudte sammen- og ikke-sammen-krav', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([4, 4]),
      together: [['g1', 'g2']],
      apart: [['g3', 'g4']],
    };
    const good: Assignment = { g1: 't1', g2: 't1', g3: 't1', g4: 't2' };
    expect(checkPlan(p, good)).toEqual([]);
    const bad: Assignment = { g1: 't1', g2: 't2', g3: 't2', g4: 't2' };
    const v = checkPlan(p, bad);
    expect(v).toHaveLength(2);
    const together = v.find((x) => x.kind === 'together');
    const apart = v.find((x) => x.kind === 'apart');
    expect([...(together?.guests ?? [])].sort()).toEqual(['g1', 'g2']);
    expect([...(apart?.guests ?? [])].sort()).toEqual(['g3', 'g4']);
  });
});

describe('T0-4: umulige krav forklares', () => {
  const conflictGuests = (r: ReturnType<typeof solve>): Set<string> => {
    if (r.ok) throw new Error('forventede ingen løsning');
    return new Set(r.conflicts.flatMap((c) => c.guests));
  };

  it('T0-4: A og B skal sammen, B og C skal sammen, men A og C må ikke', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([4, 4]),
      together: [['g1', 'g2'], ['g2', 'g3']],
      apart: [['g1', 'g3']],
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    const g = conflictGuests(r);
    expect(g.has('g1') && g.has('g2') && g.has('g3')).toBe(true);
    expect(g.has('g4')).toBe(false);
    if (!r.ok) for (const c of r.conflicts) expect(c.message.length).toBeGreaterThan(0);
  });

  it('T0-4: for få pladser i alt', () => {
    const r = solve({ guests: guests(5), tables: tables([2, 2]), together: [], apart: [] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.conflicts.length).toBeGreaterThan(0);
    expect(r.conflicts.some((c) => c.kind === 'capacity')).toBe(true);
  });

  it('T0-4: en sammen-gruppe, der er større end det største bord', () => {
    const p: Problem = {
      guests: guests(6),
      tables: tables([3, 3]),
      together: [['g1', 'g2'], ['g2', 'g3'], ['g3', 'g4']],
      apart: [],
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    const g = conflictGuests(r);
    for (const id of ['g1', 'g2', 'g3', 'g4']) expect(g.has(id)).toBe(true);
    expect(g.has('g5') || g.has('g6')).toBe(false);
  });

  it('T0-4: tre gæster, der alle må holdes adskilt, men kun to borde', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([5, 5]),
      together: [],
      apart: [['g1', 'g2'], ['g2', 'g3'], ['g1', 'g3']],
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    const g = conflictGuests(r);
    expect(g.has('g1') && g.has('g2') && g.has('g3')).toBe(true);
    expect(g.has('g4')).toBe(false);
  });

  it('T0-4: grupper, der ikke kan pakkes ved bordene, selv om der er pladser nok', () => {
    // Tre grupper på 3 og borde på 4, 4 og 1: 9 pladser til 9 gæster, men ingen plan.
    const p: Problem = {
      guests: guests(9),
      tables: tables([4, 4, 1]),
      together: [
        ['g1', 'g2'], ['g2', 'g3'],
        ['g4', 'g5'], ['g5', 'g6'],
        ['g7', 'g8'], ['g8', 'g9'],
      ],
      apart: [],
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.conflicts.length).toBeGreaterThan(0);
  });

  it('T0-4: et ikke-sammen-krav inde i en sammen-gruppe nævner kun de involverede', () => {
    const p: Problem = {
      guests: guests(8),
      tables: tables([4, 4]),
      together: [['g1', 'g2'], ['g5', 'g6']],
      apart: [['g1', 'g2'], ['g3', 'g7']],
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    const g = conflictGuests(r);
    expect([...g].sort()).toEqual(['g1', 'g2']);
  });
});

describe('T0-6: ydelse', () => {
  it('T0-6: 80 gæster ved 10 borde à 8 (fuldt hus) med grupper og ikke-sammen-krav på under 2 s', () => {
    const p = feasibleProblem({ seed: 1, seatsPerTable: 8, together: 20, apart: 20, tight: true });
    const t0 = performance.now();
    const r = solve(p);
    const ms = performance.now() - t0;
    expect(r.ok).toBe(true);
    expect(ms).toBeLessThan(2000);
    if (r.ok) checkAssignment(p, r.assignment);
  });

  for (const seed of [2, 3, 4, 5, 6]) {
    it(`T0-6: tilfældig løsbar plan med 80 gæster og 10 borde (seed ${seed}) på under 2 s`, () => {
      const p = feasibleProblem({ seed, seatsPerTable: 9, together: 25, apart: 40, tight: false });
      const t0 = performance.now();
      const r = solve(p);
      const ms = performance.now() - t0;
      expect(r.ok).toBe(true);
      expect(ms).toBeLessThan(2000);
      if (r.ok) checkAssignment(p, r.assignment);
    });
  }

  it('T0-6: en umulig plan med 80 gæster svarer også på under 2 s', () => {
    const p = feasibleProblem({ seed: 7, seatsPerTable: 9, together: 25, apart: 40, tight: false });
    // Tilføj en modstrid: g1 og g2 skal sammen, g2 og g3 skal sammen, g1 og g3 må ikke.
    p.together.push(['g1', 'g2'], ['g2', 'g3']);
    p.apart.push(['g1', 'g3']);
    const t0 = performance.now();
    const r = solve(p);
    const ms = performance.now() - t0;
    expect(r.ok).toBe(false);
    expect(ms).toBeLessThan(2000);
  });

  it('T0-6: generatoren er deterministisk', () => {
    expect(mulberry32(42)()).toBe(mulberry32(42)());
  });
});
