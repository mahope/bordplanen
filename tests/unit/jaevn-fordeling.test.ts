// Fordelingen af gæster på borde: jævn i forhold til bordenes pladser, når krav og ønsker ikke kræver andet.
// Rettelse af fundet 14/12-2026: 10 gæster ved to borde à 8 pladser gav 8 og 2 i stedet for 5 og 5.
import { describe, expect, it } from 'vitest';
import { checkPlan, solve, type Assignment, type Guest, type Pair, type Problem, type Table } from '../../src/tool/bordplan';

const EPS = 1e-9;

function guestsOf(n: number): Guest[] {
  return Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `Gæst ${i}` }));
}

function tablesOf(seats: number[]): Table[] {
  return seats.map((s, i) => ({ id: `t${i}`, shape: i % 2 === 0 ? 'round' : 'long', seats: s }));
}

/** Antal gæster ved hvert bord, i bordenes rækkefølge. */
function loadsOf(p: Problem, a: Assignment): number[] {
  return p.tables.map((t) => p.guests.filter((g) => a[g.id] === t.id).length);
}

/** Forskellen mellem den højeste og den laveste belægning (gæster / pladser). */
function spreadOf(seats: number[], loads: number[]): number {
  const ratios = loads.map((l, i) => l / seats[i]!);
  return Math.max(...ratios) - Math.min(...ratios);
}

/**
 * Antal borde med under halvdelen af den jævne andel (gæster × pladser / pladser i alt). Et bord tæller kun med,
 * når dets jævne andel er mindst 2 gæster: med færre gæster pr. bord er et tomt bord helt i orden.
 */
function starvedOf(seats: number[], loads: number[]): number {
  const total = seats.reduce((s, x) => s + x, 0);
  const n = loads.reduce((s, x) => s + x, 0);
  return loads.filter((l, i) => n * seats[i]! >= 2 * total && 2 * l * total < n * seats[i]!).length;
}

/** Antal borde med præcis én gæst. */
function loneOf(loads: number[]): number {
  return loads.filter((l) => l === 1).length;
}

/**
 * Hvor ujævn en fordeling er: borde med én gæst, sultne borde, forskel på belægning. Lavere er jævnere.
 * En enlig gæst vejer tungere end et underbesat bord.
 */
type Rank = [lone: number, starved: number, spread: number];

function rankOf(seats: number[], loads: number[]): Rank {
  return [loneOf(loads), starvedOf(seats, loads), spreadOf(seats, loads)];
}

/** a er strengt jævnere end b (sammenlignet leksikografisk). */
function evenerRank(a: Rank, b: Rank): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  if (a[1] !== b[1]) return a[1] < b[1];
  return a[2] < b[2] - EPS;
}

/** Alle fordelinger af n gæster på T lige store borde med s pladser (uden hensyn til rækkefølgen), jævneste først. */
function bestRankEqual(T: number, s: number, n: number): Rank {
  const seats = Array.from({ length: T }, () => s);
  let best: Rank | null = null;
  const cur: number[] = [];
  const rec = (i: number, left: number, max: number): void => {
    if (i === T) {
      if (left === 0) {
        const r = rankOf(seats, cur);
        if (!best || evenerRank(r, best)) best = r;
      }
      return;
    }
    for (let k = Math.min(max, left); k >= 0; k--) {
      cur[i] = k;
      rec(i + 1, left - k, k);
    }
  };
  rec(0, n, s);
  return best!;
}

/** Alle fordelinger af n gæster på bordene uden at overskride pladserne. */
function loadVectors(seats: number[], n: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (i: number, left: number): void => {
    if (i === seats.length) {
      if (left === 0) out.push(cur.slice());
      return;
    }
    for (let k = 0; k <= Math.min(seats[i]!, left); k++) {
      cur[i] = k;
      rec(i + 1, left - k);
    }
  };
  rec(0, n);
  return out;
}

function minSpread(seats: number[], n: number): number {
  return Math.min(...loadVectors(seats, n).map((v) => spreadOf(seats, v)));
}

/** Den jævneste fordeling af n gæster på bordene, hvis der ingen krav er. */
function bestRank(seats: number[], n: number): Rank {
  let best: Rank | null = null;
  for (const v of loadVectors(seats, n)) {
    const r = rankOf(seats, v);
    if (!best || evenerRank(r, best)) best = r;
  }
  return best!;
}

function solved(p: Problem): Assignment {
  const r = solve(p);
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error('forventede en plan');
  expect(checkPlan(p, r.assignment)).toEqual([]);
  expect(Object.keys(r.assignment)).toHaveLength(p.guests.length);
  return r.assignment;
}

describe('jævn fordeling uden ønsker', () => {
  it('10 gæster ved 2 borde à 8 pladser sidder 5 og 5', () => {
    for (const seed of [undefined, 1, 2, 3, 7, 42, 99, 12345]) {
      const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], seed };
      expect(loadsOf(p, solved(p))).toEqual([5, 5]);
    }
  });

  it('gæster fordeles lige på flere lige store borde', () => {
    const cases: [number, number[], number[]][] = [
      [12, [8, 8, 8], [4, 4, 4]],
      [9, [4, 4, 4], [3, 3, 3]],
      [20, [10, 10, 10, 10], [5, 5, 5, 5]],
      [7, [6, 6], [4, 3]],
    ];
    for (const [n, seats, expected] of cases) {
      const p: Problem = { guests: guestsOf(n), tables: tablesOf(seats), together: [], apart: [] };
      expect(loadsOf(p, solved(p)).sort((a, b) => b - a)).toEqual(expected);
    }
  });

  it('ulige borde (6 og 10 pladser): 8 gæster giver samme belægning ved begge borde', () => {
    const p: Problem = { guests: guestsOf(8), tables: tablesOf([6, 10]), together: [], apart: [] };
    expect(loadsOf(p, solved(p))).toEqual([3, 5]);
  });

  it('ulige borde (6 og 10 pladser): 12 gæster fordeles så jævnt som pladserne tillader', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const p: Problem = { guests: guestsOf(12), tables: tablesOf([6, 10]), together: [], apart: [], seed };
      const loads = loadsOf(p, solved(p));
      expect(loads[0]).toBeGreaterThanOrEqual(4);
      expect(loads[0]).toBeLessThanOrEqual(5);
      expect(loads[1]).toBeGreaterThanOrEqual(7);
      expect(loads[1]).toBeLessThanOrEqual(8);
      expect(spreadOf([6, 10], loads)).toBeLessThan(minSpread([6, 10], 12) + EPS);
    }
  });

  it('forskellen mellem bordenes belægning er den mindst mulige, og intet bord overfyldes', () => {
    const layouts = [[6, 10], [4, 8, 12], [2, 3, 5], [5, 5, 9], [8, 8], [1, 7, 7], [3, 4, 5, 6]];
    for (const seats of layouts) {
      const total = seats.reduce((s, x) => s + x, 0);
      for (let n = 1; n <= total; n++) {
        const p: Problem = { guests: guestsOf(n), tables: tablesOf(seats), together: [], apart: [] };
        const loads = loadsOf(p, solved(p));
        loads.forEach((l, i) => expect(l, `bord ${i + 1} ved ${n} gæster, pladser ${seats}`).toBeLessThanOrEqual(seats[i]!));
        // Borde med én gæst, så sultne borde, så forskellen: ingen fordeling er jævnere.
        const got = rankOf(seats, loads);
        const best = bestRank(seats, n);
        const label = `${n} gæster, pladser ${seats}: ${loads}`;
        expect(got[0], label).toBe(best[0]);
        expect(got[1], label).toBe(best[1]);
        expect(got[2], label).toBeLessThan(best[2] + EPS);
      }
    }
  });

  it('intet bord får under halvdelen af den jævne andel, når andelen er mindst 2 gæster', () => {
    const seats = [4, 8, 12];
    const total = 24;
    // Fra 12 gæster er alle bordenes jævne andel mindst 2.
    for (let n = 12; n <= 24; n++) {
      const p: Problem = { guests: guestsOf(n), tables: tablesOf(seats), together: [], apart: [] };
      const loads = loadsOf(p, solved(p));
      loads.forEach((l, i) => expect(2 * l * total, `bord ${i + 1} ved ${n} gæster`).toBeGreaterThanOrEqual(n * seats[i]!));
    }
  });

  it('2 gæster ved borde med 6, 1 og 1 pladser sidder sammen, ikke alene ved enkeltpladserne', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const p: Problem = { guests: guestsOf(2), tables: tablesOf([6, 1, 1]), together: [], apart: [], seed };
      expect(loadsOf(p, solved(p))).toEqual([2, 0, 0]);
    }
  });

  it('et bord får ikke præcis én gæst, når det kan undgås', () => {
    // Med 1 gæst, eller når kravene tvinger det, er en enlig gæst uundgåelig; ellers sidder ingen alene.
    const layouts = [[6, 1, 1], [10, 1, 1, 1], [8, 2, 2], [4, 1, 4], [12, 3, 1], [6, 6, 1]];
    for (const seats of layouts) {
      const total = seats.reduce((s, x) => s + x, 0);
      for (let n = 2; n <= total; n++) {
        const p: Problem = { guests: guestsOf(n), tables: tablesOf(seats), together: [], apart: [] };
        const loads = loadsOf(p, solved(p));
        const label = `${n} gæster, pladser ${seats}: ${loads}`;
        expect(loneOf(loads), label).toBe(bestRank(seats, n)[0]);
      }
    }
  });

  it('få gæster ved mange borde: ingen sidder alene, og tomme borde er i orden', () => {
    // Bordene sættes ofte op, mens gæstelisten stadig tastes ind. Her sad næsten alle alene (3 ved 3x8: 1/1/1).
    const cases: [number, number, number][] = [
      [2, 2, 8],
      [3, 3, 8],
      [4, 3, 8],
      [5, 5, 8],
      [6, 5, 8],
      [7, 5, 8],
      [10, 10, 8],
      [12, 10, 8],
      [15, 10, 8],
      [16, 10, 8],
      [20, 10, 10],
      [25, 10, 10],
      [30, 10, 10],
    ];
    for (const [n, T, s] of cases) {
      for (const seed of [1, 2, 3]) {
        const p: Problem = { guests: guestsOf(n), tables: tablesOf(Array.from({ length: T }, () => s)), together: [], apart: [], seed };
        const loads = loadsOf(p, solved(p));
        const label = `${n} gæster ved ${T}x${s}, seed ${seed}: ${loads}`;
        expect(loneOf(loads), label).toBe(0);
        // Og planen er den jævneste blandt planer uden enlige gæster.
        const got = rankOf(p.tables.map((t) => t.seats), loads);
        const best = bestRankEqual(T, s, n);
        expect(got[1], label).toBe(best[1]);
        expect(got[2], label).toBeLessThan(best[2] + EPS);
      }
    }
  });

  it('10 gæster ved 10 borde à 8 pladser: mindst 2 ved hvert bord, der bruges', () => {
    const p: Problem = { guests: guestsOf(10), tables: tablesOf(Array.from({ length: 10 }, () => 8)), together: [], apart: [] };
    const loads = loadsOf(p, solved(p));
    for (const l of loads) expect(l === 0 || l >= 2, `${loads}`).toBe(true);
  });

  it('en enkelt gæst sidder alene, for der er ingen anden mulighed', () => {
    const p: Problem = { guests: guestsOf(1), tables: tablesOf([8, 8, 8]), together: [], apart: [] };
    expect(loneOf(loadsOf(p, solved(p)))).toBe(1);
  });

  it('en gæst alene fylder ikke et helt bord op', () => {
    const p: Problem = { guests: guestsOf(1), tables: tablesOf([8, 8]), together: [], apart: [] };
    expect(loadsOf(p, solved(p)).sort()).toEqual([0, 1]);
  });
});

describe('krav og ønsker har forrang for jævnheden', () => {
  it('en sammen-gruppe på 8 tvinger 8 og 2, og kravet holder', () => {
    const together: Pair[] = [];
    for (let i = 0; i < 7; i++) together.push([`g${i}`, `g${i + 1}`]);
    const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together, apart: [] };
    expect(loadsOf(p, solved(p)).sort()).toEqual([2, 8]);
  });

  it('en kæde af ønsker, der kun kan opfyldes ved et skævt bord, holder ønskerne frem for 5 og 5', () => {
    const wishes: Pair[] = [];
    for (let i = 0; i < 7; i++) wishes.push([`g${i}`, `g${i + 1}`]);
    for (const seed of [1, 2, 3]) {
      const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], wishes, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.wishesMet).toBe(7);
      expect(loadsOf(p, r.assignment).sort()).toEqual([2, 8]);
    }
  });

  it('ønskerne holdes, og resten fordeles så jævnt som muligt', () => {
    // g0..g5 hænger sammen i en kæde (5 ønsker). De fire øvrige gæster er uden ønsker.
    // 5 og 5 koster et ønske; 6 og 4 holder alle ønsker og er den jævneste fordeling, der gør det.
    const wishes: Pair[] = [];
    for (let i = 0; i < 5; i++) wishes.push([`g${i}`, `g${i + 1}`]);
    for (const seed of [1, 2, 3, 4]) {
      const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], wishes, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.wishesMet).toBe(5);
      expect(loadsOf(p, r.assignment).sort()).toEqual([4, 6]);
    }
  });

  it('ønsker, der ikke kræver skævhed, giver både alle ønsker og en jævn fordeling', () => {
    // Fire par og to enkeltgæster: to par og en enkeltgæst ved hvert bord holder alle ønsker og giver 5 og 5.
    const wishes: Pair[] = [['g0', 'g1'], ['g2', 'g3'], ['g4', 'g5'], ['g6', 'g7']];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], wishes, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.wishesMet).toBe(4);
      expect(loadsOf(p, r.assignment)).toEqual([5, 5]);
    }
  });

  it('fem par med ønsker og ingen enkeltgæster: ønskerne holdes, og 4 og 6 er det jævneste, der går', () => {
    const wishes: Pair[] = [['g0', 'g1'], ['g2', 'g3'], ['g4', 'g5'], ['g6', 'g7'], ['g8', 'g9']];
    for (const seed of [1, 2, 3]) {
      const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], wishes, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.wishesMet).toBe(5);
      expect(loadsOf(p, r.assignment).sort()).toEqual([4, 6]);
    }
  });

  it('en lås, der tvinger skævhed, overholdes, og resten fordeles jævnest muligt', () => {
    const locked: Record<string, string> = {};
    for (let i = 0; i < 6; i++) locked[`g${i}`] = 't0';
    const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], locked };
    const a = solved(p);
    for (let i = 0; i < 6; i++) expect(a[`g${i}`]).toBe('t0');
    expect(loadsOf(p, a)).toEqual([6, 4]);
  });

  it('"ikke sammen"-krav, der tvinger to gæster hver for sig, er vigtigere end at undgå enlige gæster', () => {
    const p: Problem = { guests: guestsOf(2), tables: tablesOf([6, 1, 1]), together: [], apart: [['g0', 'g1']] };
    const a = solved(p);
    expect(a.g0).not.toBe(a.g1);
    expect(loneOf(loadsOf(p, a))).toBe(2);
  });

  it('en lås, der sætter en gæst alene, overholdes', () => {
    const p: Problem = { guests: guestsOf(3), tables: tablesOf([6, 1, 1]), together: [], apart: [], locked: { g0: 't1' } };
    const a = solved(p);
    expect(a.g0).toBe('t1');
    // De to andre sidder sammen ved det store bord, så der kun er den ene enlige gæst.
    expect(loadsOf(p, a)).toEqual([2, 1, 0]);
  });

  it('ønsker går forud for at undgå en enlig gæst', () => {
    // g0-g3 hænger sammen i en kæde af tre ønsker og fylder et helt bord; g4 bliver alene ved det andet.
    // En plan uden enlig gæst (3 og 2) ville bryde et ønske.
    const wishes: Pair[] = [['g0', 'g1'], ['g1', 'g2'], ['g2', 'g3']];
    for (const seed of [1, 2, 3]) {
      const p: Problem = { guests: guestsOf(5), tables: tablesOf([4, 4]), together: [], apart: [], wishes, seed };
      const r = solve(p);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.wishesMet).toBe(3);
      expect(loadsOf(p, r.assignment).sort()).toEqual([1, 4]);
    }
  });

  it('"ikke sammen"-krav og kapacitet overholdes, også når fordelingen jævnes', () => {
    const apart: Pair[] = [['g0', 'g1'], ['g2', 'g3'], ['g4', 'g5']];
    const p: Problem = { guests: guestsOf(11), tables: tablesOf([6, 10]), together: [['g6', 'g7']], apart };
    const loads = loadsOf(p, solved(p));
    expect(loads[0]).toBeLessThanOrEqual(6);
    expect(loads[1]).toBeLessThanOrEqual(10);
    expect(spreadOf([6, 10], loads)).toBeLessThan(minSpread([6, 10], 11) + EPS);
  });
});

describe('deterministisk', () => {
  const problems: Problem[] = [
    { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [], seed: 5 },
    { guests: guestsOf(12), tables: tablesOf([6, 10]), together: [['g0', 'g1']], apart: [['g2', 'g3']], wishes: [['g4', 'g5'], ['g6', 'g7']], seed: 9 },
    { guests: guestsOf(14), tables: tablesOf([4, 6, 8]), together: [['g0', 'g1'], ['g1', 'g2']], apart: [['g3', 'g4']], wishes: [['g5', 'g6']], locked: { g9: 't2' }, seed: 3 },
  ];

  it('samme problem og samme seed giver samme plan hver gang', () => {
    for (const p of problems) {
      const first = solve(p);
      expect(first.ok).toBe(true);
      for (let i = 0; i < 3; i++) expect(solve(p)).toEqual(first);
    }
  });

  it('et nyt seed giver stadig en gyldig og lige så jævn plan', () => {
    const p: Problem = { guests: guestsOf(10), tables: tablesOf([8, 8]), together: [], apart: [] };
    const plans = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const a = solved({ ...p, seed });
      expect(loadsOf(p, a)).toEqual([5, 5]);
      plans.add(JSON.stringify(a));
    }
    // "Ny plan" skal kunne give en anden plan; ikke alle seeds må ende i den samme.
    expect(plans.size).toBeGreaterThan(1);
  });
});

describe('mod udtømmende søgning', () => {
  function lcg(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a * 1103515245 + 12345) & 0x7fffffff;
      return a / 0x7fffffff;
    };
  }

  function randomProblem(seed: number): Problem {
    const R = lcg(seed);
    const n = 2 + Math.floor(R() * 6);
    const T = 2 + Math.floor(R() * 2);
    const guests = guestsOf(n);
    const tables = tablesOf(Array.from({ length: T }, () => 2 + Math.floor(R() * 4)));
    const pair = (): Pair => {
      const x = Math.floor(R() * n);
      const y = (x + 1 + Math.floor(R() * (n - 1))) % n;
      return [`g${x}`, `g${y}`];
    };
    const together = Array.from({ length: Math.floor(R() * 3) }, pair);
    const apart = Array.from({ length: Math.floor(R() * 3) }, pair);
    const wishes = Array.from({ length: Math.floor(R() * 4) }, pair);
    const locked: Record<string, string> = {};
    if (R() < 0.3) locked[`g${Math.floor(R() * n)}`] = `t${Math.floor(R() * T)}`;
    return { guests, tables, together, apart, wishes, locked, seed };
  }

  /** Bedste (flest ønsker, så færrest borde med én gæst, så færrest sultne borde, så mindste forskel) over alle gyldige planer. */
  function bruteBest(p: Problem): { wishes: number; rank: Rank } | null {
    const seats = p.tables.map((t) => t.seats);
    const a: Assignment = {};
    const count = new Array<number>(p.tables.length).fill(0);
    let best: { wishes: number; rank: Rank } | null = null;
    const rec = (i: number): void => {
      if (i === p.guests.length) {
        if (checkPlan(p, a).length > 0) return;
        const wishes = (p.wishes ?? []).filter(([x, y]) => a[x] === a[y]).length;
        const rank = rankOf(seats, count);
        if (!best || wishes > best.wishes || (wishes === best.wishes && evenerRank(rank, best.rank))) best = { wishes, rank };
        return;
      }
      const id = p.guests[i]!.id;
      p.tables.forEach((t, ti) => {
        if (count[ti]! >= t.seats) return;
        a[id] = t.id;
        count[ti]!++;
        rec(i + 1);
        count[ti]!--;
      });
      delete a[id];
    };
    rec(0);
    return best;
  }

  it('flest ønsker først, og derefter den jævneste fordeling, på 1000 små tilfældige problemer', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 1000; seed++) {
      const p = randomProblem(seed);
      const best = bruteBest(p);
      const r = solve(p);
      if (r.ok !== (best !== null)) {
        bad.push(`${seed}: ok=${r.ok}`);
        continue;
      }
      if (!r.ok || !best) continue;
      const seats = p.tables.map((t) => t.seats);
      const loads = loadsOf(p, r.assignment);
      const met = (p.wishes ?? []).filter(([x, y]) => r.assignment[x] === r.assignment[y]).length;
      const rank = rankOf(seats, loads);
      if (checkPlan(p, r.assignment).length > 0) bad.push(`${seed}: bryder krav`);
      else if (met !== best.wishes) bad.push(`${seed}: ${met} ønsker, bedst ${best.wishes}`);
      else if (evenerRank(best.rank, rank)) bad.push(`${seed}: ${loads} (${rank.map((x) => x.toFixed(2))}), bedst ${best.rank.map((x) => x.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
});

// Større problemer, fundet af et uafhængigt review. Tidsgrænsen er sat højt, så testene ikke afhænger af, hvor
// hurtig maskinen er: søgningens lofter tæller arbejde, og tiden er kun en nødbremse.
describe('store problemer: ingen tabte ønsker og samme plan hver gang', () => {
  function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** n gæster, tilfældige krav og ønsker (sammen: n/8, ikke sammen: n/4), uden låse. */
  function randomPairs(n: number, r: () => number, k: number): Pair[] {
    const out: Pair[] = [];
    for (let i = 0; i < k; i++) {
      const a = `g${Math.floor(r() * n)}`;
      const b = `g${Math.floor(r() * n)}`;
      if (a !== b) out.push([a, b]);
    }
    return out;
  }

  it('86 gæster, 10 borde og 19 ønsker: mindst de 17 ønsker, som hovedgrenen når', () => {
    // Fuzz-tilfælde 37 fra reviewet. Hovedgrenen (6765fcd) afslutter den eksakte ønskesøgning på 2,3 mio. knuder og
    // opfylder 17 af 19. Jævningen må hverken gøre søgningen langsommere eller koste ønsker.
    const r = rng(37 * 31337);
    const T = 2 + Math.floor(r() * 12);
    const seats = Array.from({ length: T }, () => 4 + Math.floor(r() * 9));
    const total = seats.reduce((a, b) => a + b, 0);
    const n = Math.max(1, Math.floor(total * (0.5 + r() * 0.5)));
    const together = randomPairs(n, r, Math.floor(n / 8));
    const apart = randomPairs(n, r, Math.floor(n / 4));
    const wishes = randomPairs(n, r, Math.floor(n * r() * 1.5));
    const locked: Record<string, string> = {};
    for (let i = 0; i < 2; i++) locked[`g${Math.floor(r() * n)}`] = `t${Math.floor(r() * T)}`;
    const p: Problem = { guests: guestsOf(n), tables: tablesOf(seats), together, apart, wishes, locked, seed: 37, timeLimitMs: 30_000 };
    expect([n, T, wishes.length]).toEqual([86, 10, 19]);
    for (let run = 0; run < 3; run++) {
      const res = solve(p);
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(checkPlan(p, res.assignment)).toEqual([]);
      expect(res.wishesMet).toBeGreaterThanOrEqual(17);
    }
  }, 60_000);

  it('150 gæster, 20 borde og 200 ønsker: samme seed giver samme plan hver gang', () => {
    const r = rng(1);
    const n = 150;
    const p: Problem = {
      guests: guestsOf(n),
      tables: tablesOf(Array.from({ length: 20 }, () => 10)),
      together: [],
      apart: randomPairs(n, r, 50),
      wishes: randomPairs(n, r, 200),
      seed: 7,
      timeLimitMs: 30_000,
    };
    const first = solve(p);
    expect(first.ok).toBe(true);
    if (first.ok) expect(checkPlan(p, first.assignment)).toEqual([]);
    for (let run = 0; run < 2; run++) expect(solve(p)).toEqual(first);
  }, 60_000);
});
