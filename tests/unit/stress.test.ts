import { describe, expect, it } from 'vitest';
import { checkPlan, solve } from '../../src/tool/bordplan';
import { feasibleProblem } from '../acceptance/fixtures';

describe('stress', () => {
  it('mange tilfældige løsbare problemer løses hurtigt og gyldigt', () => {
    let worst = 0;
    for (let seed = 100; seed < 160; seed++) {
      for (const tight of [true, false]) {
        const p = feasibleProblem({ seed, seatsPerTable: tight ? 8 : 9, together: 20 + (seed % 6), apart: 20 + (seed % 21), tight });
        const t0 = performance.now();
        const r = solve({ ...p, seed });
        const ms = performance.now() - t0;
        worst = Math.max(worst, ms);
        expect(r.ok, `seed ${seed} tight ${tight}`).toBe(true);
        if (r.ok) expect(checkPlan(p, r.assignment)).toEqual([]);
        expect(ms).toBeLessThan(2000);
      }
    }
    console.log('worst ms', worst.toFixed(1));
  });
  it('ønsker i stort problem holder hårde krav', () => {
    const p = feasibleProblem({ seed: 9, seatsPerTable: 9, together: 20, apart: 30, tight: false });
    const wishes = Array.from({ length: 30 }, (_, i) => [`g${i + 1}`, `g${80 - i}`] as const);
    const t0 = performance.now();
    const r = solve({ ...p, wishes });
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(checkPlan(p, r.assignment)).toEqual([]);
      console.log('wishes', r.wishesMet, r.wishesTotal);
    }
  });
});
