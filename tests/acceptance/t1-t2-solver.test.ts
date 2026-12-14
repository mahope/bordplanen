// T1- og T2-acceptancetests (Vitest) for løseren. Springes over, hvis feature-flaget er slået fra.
import { describe, expect, it } from 'vitest';
import { solve, type Problem } from '../../src/tool/bordplan';
import { FLAGS } from '../../src/tool/flags';
import { checkAssignment, feasibleProblem, guests, tables } from './fixtures';

describe('feature-flag', () => {
  it('FLAGS har præcis de fem flag fra SPEC.md, alle som booleans', () => {
    expect(Object.keys(FLAGS).sort()).toEqual(['dragDrop', 'export', 'lockReroll', 'undoRedo', 'wishes']);
    for (const v of Object.values(FLAGS)) expect(typeof v).toBe('boolean');
  });
});

describe.skipIf(!FLAGS.lockReroll)('T1-2: låste gæster', () => {
  it('T1-2: en låst gæst sidder ved sit låste bord, og sammen-partneren følger med', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([2, 2]),
      together: [['g1', 'g2']],
      apart: [],
      locked: { g1: 't2' },
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    checkAssignment(p, r.assignment);
    expect(r.assignment.g1).toBe('t2');
    expect(r.assignment.g2).toBe('t2');
  });

  it('T1-2: to låste gæster, der skal sammen, men er låst til hvert sit bord, er en konflikt', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([2, 2]),
      together: [['g1', 'g2']],
      apart: [],
      locked: { g1: 't1', g2: 't2' },
    };
    const r = solve(p);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const g = new Set(r.conflicts.flatMap((c) => c.guests));
    expect(g.has('g1') && g.has('g2')).toBe(true);
  });

  it('T1-2: ny plan med andet seed holder låsene og alle krav', () => {
    const base = feasibleProblem({ seed: 11, seatsPerTable: 9, together: 15, apart: 20, tight: false });
    const first = solve({ ...base, seed: 1 });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const locked = { g1: first.assignment.g1!, g2: first.assignment.g2!, g3: first.assignment.g3! };
    for (const seed of [2, 3, 4]) {
      const p: Problem = { ...base, locked, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (r.ok) checkAssignment(p, r.assignment);
    }
  });
});

describe.skipIf(!FLAGS.wishes)('T2-1: ønsker', () => {
  it('T2-1: alle ønsker opfyldes, når det kan lade sig gøre', () => {
    const p: Problem = {
      guests: guests(6),
      tables: tables([3, 3]),
      together: [],
      apart: [],
      wishes: [['g1', 'g2'], ['g2', 'g3'], ['g4', 'g5'], ['g5', 'g6']],
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.wishesTotal).toBe(4);
    expect(r.wishesMet).toBe(4);
  });

  it('T2-1: hårde krav går forud for ønsker, og tallet passer med planen', () => {
    const p: Problem = {
      guests: guests(4),
      tables: tables([2, 2]),
      together: [],
      apart: [['g1', 'g2']],
      wishes: [['g1', 'g2'], ['g1', 'g3'], ['g2', 'g4']],
    };
    const r = solve(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    checkAssignment(p, r.assignment);
    expect(r.wishesTotal).toBe(3);
    // g1+g3 og g2+g4 er den eneste plan, der opfylder to ønsker; g1+g2 er forbudt.
    expect(r.wishesMet).toBe(2);
    const met = p.wishes!.filter(([x, y]) => r.assignment[x] === r.assignment[y]).length;
    expect(met).toBe(r.wishesMet);
  });

  it('T2-1: uden ønsker er tallet 0 af 0', () => {
    const r = solve({ guests: guests(2), tables: tables([2]), together: [], apart: [] });
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.wishesMet, r.wishesTotal]).toEqual([0, 0]);
  });
});
