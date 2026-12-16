// Ren logik for bordplanen: parser, løser og tjek. Ingen DOM, ingen React.
// Løseren kører i en Web Worker i browseren (solver.worker.ts) og direkte i Vitest.

export type Shape = 'round' | 'long';
export interface Guest {
  id: string;
  name: string;
}
export interface Table {
  id: string;
  shape: Shape;
  seats: number;
}
export type Pair = readonly [string, string];
export interface Problem {
  guests: Guest[];
  tables: Table[];
  together: Pair[];
  apart: Pair[];
  wishes?: Pair[];
  locked?: Record<string, string>;
  seed?: number;
  timeLimitMs?: number;
}
export type Assignment = Record<string, string>;
export interface Conflict {
  kind: 'capacity' | 'group-too-large' | 'together-apart' | 'locked' | 'unsatisfiable';
  guests: string[];
  message: string;
}
export type SolveResult =
  | { ok: true; assignment: Assignment; wishesMet: number; wishesTotal: number }
  | { ok: false; conflicts: Conflict[] };
export interface Violation {
  kind: 'together' | 'apart' | 'capacity' | 'locked';
  guests: string[];
  tableId?: string;
}

const DEFAULT_TIME_LIMIT_MS = 1500;
/**
 * Øvre grænse for den eksakte ønske-søgning efter den lokale søgning, talt i knuder og ikke i tid, så søgningen
 * ender det samme sted hver gang. Tidsgrænsen er kun en nødbremse for meget langsomme maskiner.
 */
const EXACT_WISHES_NODES = 3_000_000;
/**
 * Med mere end så mange grupper at placere er en udtømmende søgning urealistisk: 3 mio. knuder nåede ikke i mål og
 * fandt ikke flere ønsker end 300.000 knuder på 53 problemer med 100 til 300 gæster (og kostede 0,5 s ekstra),
 * så loftet er lavere.
 */
const EXACT_WISHES_LARGE_GROUPS = 100;
const EXACT_WISHES_LARGE_NODES = 300_000;

export function parseGuestList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** Lille, deterministisk PRNG (mulberry32). */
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

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---------------------------------------------------------------------------
// checkPlan

export function checkPlan(problem: Problem, a: Assignment): Violation[] {
  const out: Violation[] = [];
  for (const [x, y] of problem.together) {
    if (a[x] === undefined || a[y] === undefined || a[x] !== a[y]) out.push({ kind: 'together', guests: [x, y] });
  }
  for (const [x, y] of problem.apart) {
    if (a[x] !== undefined && a[x] === a[y]) out.push({ kind: 'apart', guests: [x, y], tableId: a[x] });
  }
  for (const t of problem.tables) {
    const at = problem.guests.filter((g) => a[g.id] === t.id).map((g) => g.id);
    if (at.length > t.seats) out.push({ kind: 'capacity', guests: at, tableId: t.id });
  }
  for (const [g, t] of Object.entries(problem.locked ?? {})) {
    if (a[g] !== t) out.push({ kind: 'locked', guests: [g], tableId: t });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Modellen: grupper (union-find over "sammen") tildeles borde.

type Constraint =
  | { type: 'together'; a: string; b: string }
  | { type: 'apart'; a: string; b: string }
  | { type: 'lock'; g: string; t: string };

interface Model {
  guestIds: string[];
  gIndex: Map<string, number>;
  tables: Table[];
  tIndex: Map<string, number>;
  together: [number, number][];
  apart: [number, number][];
  locks: [number, number][]; // guest -> table
}

function buildModel(p: Problem, cons: Constraint[]): Model {
  const guestIds = p.guests.map((g) => g.id);
  const gIndex = new Map<string, number>();
  guestIds.forEach((id, i) => gIndex.set(id, i));
  const tIndex = new Map<string, number>();
  p.tables.forEach((t, i) => tIndex.set(t.id, i));
  const m: Model = { guestIds, gIndex, tables: p.tables, tIndex, together: [], apart: [], locks: [] };
  for (const c of cons) {
    if (c.type === 'lock') {
      const g = gIndex.get(c.g);
      const t = tIndex.get(c.t);
      if (g !== undefined && t !== undefined) m.locks.push([g, t]);
    } else {
      const a = gIndex.get(c.a);
      const b = gIndex.get(c.b);
      if (a === undefined || b === undefined || a === b) continue;
      (c.type === 'together' ? m.together : m.apart).push([a, b]);
    }
  }
  return m;
}

function constraintsOf(p: Problem): Constraint[] {
  const out: Constraint[] = [];
  for (const [a, b] of p.together) out.push({ type: 'together', a, b });
  for (const [a, b] of p.apart) out.push({ type: 'apart', a, b });
  for (const [g, t] of Object.entries(p.locked ?? {})) out.push({ type: 'lock', g, t });
  return out;
}

class UnionFind {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r]!;
    let c = x;
    while (this.parent[c] !== r) {
      const n = this.parent[c]!;
      this.parent[c] = r;
      c = n;
    }
    return r;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

interface Groups {
  groupOf: number[]; // guest -> group
  members: number[][]; // group -> guests
}

function makeGroups(m: Model): Groups {
  const n = m.guestIds.length;
  const uf = new UnionFind(n);
  for (const [a, b] of m.together) uf.union(a, b);
  const rootToGroup = new Map<number, number>();
  const groupOf: number[] = new Array<number>(n).fill(0);
  const members: number[][] = [];
  for (let i = 0; i < n; i++) {
    const r = uf.find(i);
    let g = rootToGroup.get(r);
    if (g === undefined) {
      g = members.length;
      rootToGroup.set(r, g);
      members.push([]);
    }
    groupOf[i] = g;
    members[g]!.push(i);
  }
  return { groupOf, members };
}

/** Korteste vej mellem a og b i "sammen"-grafen (inklusive a og b). */
function togetherPath(m: Model, a: number, b: number): number[] {
  const adj = new Map<number, number[]>();
  for (const [x, y] of m.together) {
    if (!adj.has(x)) adj.set(x, []);
    if (!adj.has(y)) adj.set(y, []);
    adj.get(x)!.push(y);
    adj.get(y)!.push(x);
  }
  const prev = new Map<number, number>([[a, a]]);
  const queue = [a];
  while (queue.length) {
    const x = queue.shift()!;
    if (x === b) break;
    for (const y of adj.get(x) ?? []) {
      if (!prev.has(y)) {
        prev.set(y, x);
        queue.push(y);
      }
    }
  }
  if (!prev.has(b)) return [a, b];
  const path = [b];
  let c = b;
  while (c !== a) {
    c = prev.get(c)!;
    path.push(c);
  }
  return path.reverse();
}

// ---------------------------------------------------------------------------
// Søgning: backtracking over grupper med MRV, forward checking og genstarter.

type SearchOutcome = { status: 'ok'; tableOfGroup: number[] } | { status: 'infeasible' } | { status: 'unknown' };

interface GroupProblem {
  G: number;
  T: number;
  size: number[];
  conflicts: number[][]; // group -> conflicting groups
  lock: number[]; // group -> table or -1
  seats: number[];
}

/** Bygger gruppeproblemet. Returnerer null, hvis det er åbenlyst umuligt (apart i gruppe, låse i strid). */
function groupProblem(m: Model, gr: Groups): GroupProblem | null {
  const G = gr.members.length;
  const T = m.tables.length;
  const size = gr.members.map((x) => x.length);
  const conflictSets: Set<number>[] = Array.from({ length: G }, () => new Set<number>());
  for (const [a, b] of m.apart) {
    const ga = gr.groupOf[a]!;
    const gb = gr.groupOf[b]!;
    if (ga === gb) return null;
    conflictSets[ga]!.add(gb);
    conflictSets[gb]!.add(ga);
  }
  const lock = new Array<number>(G).fill(-1);
  for (const [g, t] of m.locks) {
    const grp = gr.groupOf[g]!;
    if (lock[grp] !== -1 && lock[grp] !== t) return null;
    lock[grp] = t;
  }
  return { G, T, size, conflicts: conflictSets.map((s) => [...s]), lock, seats: m.tables.map((t) => t.seats) };
}

function search(gp: GroupProblem, deadline: number, seed: number): SearchOutcome {
  const { G, T, size, conflicts, lock, seats } = gp;
  const total = size.reduce((s, x) => s + x, 0);
  if (total > seats.reduce((s, x) => s + x, 0)) return { status: 'infeasible' };
  for (let g = 0; g < G; g++) {
    if (lock[g]! >= 0) {
      if (size[g]! > seats[lock[g]!]!) return { status: 'infeasible' };
    } else if (!seats.some((s) => s >= size[g]!)) return { status: 'infeasible' };
  }

  const random = rng(seed);
  let attempt = 0;
  let limit = 400;
  for (;;) {
    if (now() > deadline) return { status: 'unknown' };
    const res = dfsRun(gp, deadline, limit, random, attempt % 2 === 1);
    if (res.status === 'ok' || res.status === 'infeasible') return res;
    if (res.status === 'timeout') return { status: 'unknown' };
    attempt++;
    limit = Math.min(limit * 2, 2_000_000);
  }

  function dfsRun(
    p: GroupProblem,
    dl: number,
    nodeLimit: number,
    rand: () => number,
    bestFit: boolean,
  ): { status: 'ok'; tableOfGroup: number[] } | { status: 'infeasible' } | { status: 'limit' } | { status: 'timeout' } {
    void p;
    const cap = seats.slice();
    const used = new Array<number>(T).fill(0); // antal grupper ved bordet
    const tableOf = new Array<number>(G).fill(-1);
    const cnt = new Int32Array(T * G); // cnt[t*G+g] = antal grupper ved t i konflikt med g
    const prio = Array.from({ length: T }, () => rand());
    const tie = Array.from({ length: G }, () => rand());
    let nodes = 0;
    let hitLimit = false;
    let timedOut = false;

    const place = (g: number, t: number) => {
      tableOf[g] = t;
      cap[t]! -= size[g]!;
      used[t]!++;
      for (const h of conflicts[g]!) cnt[t * G + h]!++;
    };
    const unplace = (g: number, t: number) => {
      tableOf[g] = -1;
      cap[t]! += size[g]!;
      used[t]!--;
      for (const h of conflicts[g]!) cnt[t * G + h]!--;
    };
    const ok = (g: number, t: number) =>
      cap[t]! >= size[g]! && cnt[t * G + g] === 0 && (lock[g] === -1 || lock[g] === t);

    // Låste grupper først.
    for (let g = 0; g < G; g++) {
      if (lock[g]! >= 0) {
        if (!ok(g, lock[g]!)) return { status: 'infeasible' };
        place(g, lock[g]!);
      }
    }
    let remaining = 0;
    for (let g = 0; g < G; g++) if (tableOf[g] === -1) remaining++;

    const rec = (left: number): boolean => {
      if (left === 0) return true;
      if (++nodes > nodeLimit) {
        hitLimit = true;
        return false;
      }
      if ((nodes & 1023) === 0 && now() > dl) {
        timedOut = true;
        return false;
      }
      // Spild-grænse: pladser, som ingen tilbageværende gruppe kan bruge.
      let minSize = Infinity;
      let need = 0;
      for (let g = 0; g < G; g++) {
        if (tableOf[g] === -1) {
          need += size[g]!;
          if (size[g]! < minSize) minSize = size[g]!;
        }
      }
      let usable = 0;
      for (let t = 0; t < T; t++) if (cap[t]! >= minSize) usable += cap[t]!;
      if (usable < need) return false;

      // MRV: gruppen med færrest mulige borde.
      let best = -1;
      let bestCount = Infinity;
      for (let g = 0; g < G; g++) {
        if (tableOf[g] !== -1) continue;
        let c = 0;
        for (let t = 0; t < T; t++) if (ok(g, t)) c++;
        if (c === 0) return false;
        if (
          best === -1 ||
          c < bestCount ||
          (c === bestCount &&
            (size[g]! > size[best]! ||
              (size[g] === size[best] &&
                (conflicts[g]!.length > conflicts[best]!.length ||
                  (conflicts[g]!.length === conflicts[best]!.length && tie[g]! < tie[best]!)))))
        ) {
          best = g;
          bestCount = c;
        }
      }
      const g = best;
      const options: number[] = [];
      const seenEmpty = new Set<number>();
      for (let t = 0; t < T; t++) {
        if (!ok(g, t)) continue;
        if (used[t] === 0) {
          // Tomme borde med samme antal pladser er ens: prøv kun ét.
          if (seenEmpty.has(cap[t]!)) continue;
          seenEmpty.add(cap[t]!);
        }
        options.push(t);
      }
      if (bestFit) options.sort((a, b) => cap[a]! - cap[b]! || prio[a]! - prio[b]!);
      else options.sort((a, b) => prio[a]! - prio[b]!);
      for (const t of options) {
        place(g, t);
        if (rec(left - 1)) return true;
        unplace(g, t);
        if (hitLimit || timedOut) return false;
      }
      return false;
    };

    if (rec(remaining)) return { status: 'ok', tableOfGroup: tableOf.slice() };
    if (timedOut) return { status: 'timeout' };
    if (hitLimit) return { status: 'limit' };
    return { status: 'infeasible' };
  }
}

type Feasibility = { status: 'ok'; m: Model; gr: Groups; gp: GroupProblem; tableOfGroup: number[] } | { status: 'infeasible' } | { status: 'unknown' };

function feasible(p: Problem, cons: Constraint[], deadline: number, seed: number): Feasibility {
  const m = buildModel(p, cons);
  const gr = makeGroups(m);
  const gp = groupProblem(m, gr);
  if (!gp) return { status: 'infeasible' };
  const r = search(gp, deadline, seed);
  if (r.status === 'ok') return { status: 'ok', m, gr, gp, tableOfGroup: r.tableOfGroup };
  return r;
}

// ---------------------------------------------------------------------------
// Ønsker: lokal søgning (simulated annealing) over flyt og byt af grupper.

type WishWeights = Map<number, Map<number, number>>;

/** Vægte mellem grupper: antal ønsker mellem to grupper, og det største antal ønsker, en plan kan opfylde. */
function wishWeights(gr: Groups, wishes: [number, number][]): { w: WishWeights; maxScore: number } {
  const w: WishWeights = new Map();
  let maxScore = 0;
  const addW = (a: number, b: number) => {
    if (!w.has(a)) w.set(a, new Map());
    w.get(a)!.set(b, (w.get(a)!.get(b) ?? 0) + 1);
  };
  for (const [x, y] of wishes) {
    const a = gr.groupOf[x]!;
    const b = gr.groupOf[y]!;
    if (a !== b) {
      addW(a, b);
      addW(b, a);
      maxScore++;
    }
  }
  return { w, maxScore };
}

function improveWishes(
  gp: GroupProblem,
  gr: Groups,
  m: Model,
  wishes: [number, number][],
  tableOf: number[],
  deadline: number,
  seed: number,
): number[] {
  const { G, T, size, conflicts, lock, seats } = gp;
  const { w, maxScore } = wishWeights(gr, wishes);
  if (maxScore === 0) return tableOf;
  void m;
  const cur = tableOf.slice();
  const cap = seats.slice();
  for (let g = 0; g < G; g++) cap[cur[g]!]! -= size[g]!;
  const cnt = new Int32Array(T * G);
  for (let g = 0; g < G; g++) for (const h of conflicts[g]!) cnt[cur[g]! * G + h]!++;
  const wishAt = (g: number, t: number, exclude = -1): number => {
    let s = 0;
    const mg = w.get(g);
    if (!mg) return 0;
    for (const [h, k] of mg) if (h !== exclude && cur[h] === t) s += k;
    return s;
  };
  let score = 0;
  for (let g = 0; g < G; g++) score += wishAt(g, cur[g]!);
  score /= 2;
  let best = cur.slice();
  let bestScore = score;
  if (score === maxScore) return best;

  const movable: number[] = [];
  for (let g = 0; g < G; g++) if (lock[g] === -1) movable.push(g);
  if (movable.length === 0) return best;
  const random = rng(seed ^ 0x9e3779b9);
  const conflictsWith = (g: number, t: number, ignore: number): boolean => {
    // ignorer konflikt fra gruppen `ignore` (som byttes væk)
    let c = cnt[t * G + g]!;
    if (ignore >= 0 && cur[ignore] === t && conflicts[ignore]!.includes(g)) c--;
    return c > 0;
  };
  const move = (g: number, t: number) => {
    const f = cur[g]!;
    for (const h of conflicts[g]!) {
      cnt[f * G + h]!--;
      cnt[t * G + h]!++;
    }
    cap[f]! += size[g]!;
    cap[t]! -= size[g]!;
    cur[g] = t;
  };

  // Sekventiel flytning med delta: wishAt beregnes før flytningen, så summen er korrekt.
  const moveD = (g: number, t: number): number => {
    const d = wishAt(g, t) - wishAt(g, cur[g]!);
    move(g, t);
    return d;
  };
  /**
   * Sammensat træk: g flyttes til `to`, og nok af grupperne ved `to` flyttes tilbage til g's bord,
   * så begge borde holder. Dækker fx en gruppe på to, der bytter med to enkeltgæster ved fulde borde.
   */
  const compound = (g: number, to: number, temp: number): void => {
    const from = cur[g]!;
    const there: number[] = [];
    for (const h of movable) if (h !== g && cur[h] === to) there.push(h);
    for (let i = there.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [there[i], there[j]] = [there[j]!, there[i]!];
    }
    const evict: number[] = [];
    let free = cap[to]!;
    for (const h of there) {
      if (free >= size[g]!) break;
      evict.push(h);
      free += size[h]!;
    }
    if (free < size[g]!) return;
    const done: [number, number][] = [];
    let delta = 0;
    done.push([g, from]);
    delta += moveD(g, to);
    for (const h of evict) {
      done.push([h, to]);
      delta += moveD(h, from);
    }
    let valid = cap[to]! >= 0 && cap[from]! >= 0 && cnt[to * G + g] === 0;
    for (const h of evict) if (cnt[from * G + h] !== 0) valid = false;
    if (valid && (delta >= 0 || random() < Math.exp(delta / temp))) {
      score += delta;
      return;
    }
    for (let i = done.length - 1; i >= 0; i--) move(done[i]![0], done[i]![1]);
  };

  const iterations = 60_000;
  let temp = 1.0;
  for (let it = 0; it < iterations; it++) {
    if ((it & 1023) === 0) {
      if (now() > deadline) break;
      temp = Math.max(0.02, 1.0 * (1 - it / iterations));
    }
    const g = movable[Math.floor(random() * movable.length)]!;
    const from = cur[g]!;
    const kind = random();
    if (kind < 0.3) {
      const t = Math.floor(random() * T);
      if (t !== from) compound(g, t, temp);
    } else if (kind < 0.65) {
      const t = Math.floor(random() * T);
      if (t === from || cap[t]! < size[g]! || cnt[t * G + g]! > 0) continue;
      const delta = wishAt(g, t) - wishAt(g, from);
      if (delta >= 0 || random() < Math.exp(delta / temp)) {
        move(g, t);
        score += delta;
      }
    } else {
      const h = movable[Math.floor(random() * movable.length)]!;
      const to = cur[h]!;
      if (to === from) continue;
      if (cap[to]! + size[h]! < size[g]! || cap[from]! + size[g]! < size[h]!) continue;
      if (conflictsWith(g, to, h) || conflictsWith(h, from, g)) continue;
      const wgh = w.get(g)?.get(h) ?? 0;
      const delta = wishAt(g, to, h) - wishAt(g, from, h) + wishAt(h, from, g) - wishAt(h, to, g);
      if (delta >= 0 || random() < Math.exp(delta / temp)) {
        move(g, to);
        move(h, from);
        score += delta;
        void wgh;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = cur.slice();
      if (bestScore === maxScore) break;
    }
  }
  if (bestScore === maxScore) return best;
  return exactWishes(gp, w, maxScore, best, bestScore, deadline);
}

/**
 * Branch and bound over grupperne med SA-resultatet som udgangspunkt. Lokal søgning kan sidde fast,
 * når bordene er fulde, og en bedre plan kræver flere samtidige byt. Begrænset af tid og antal knuder;
 * for små og mellemstore problemer giver den det optimale antal opfyldte ønsker.
 *
 * Med `even` søges i stedet blandt planer med mindst lige så mange opfyldte ønsker som udgangspunktet efter den
 * jævneste fordeling (ønsker først, så jævnhed).
 */
function exactWishes(
  gp: GroupProblem,
  w: Map<number, Map<number, number>>,
  maxScore: number,
  incumbent: number[],
  incumbentScore: number,
  deadline: number,
  even?: { guests: number; totalSeats: number },
): number[] {
  const { G, T, size, conflicts, lock, seats } = gp;
  let best = incumbent;
  let bestScore = incumbentScore;
  const tab = new Array<number>(G).fill(-1);
  const cap = seats.slice();
  const cnt = new Int32Array(T * G);
  const used = new Array<number>(T).fill(0);
  // Ledige pladser i alt, holdt ved lige i place/unplace, så kapacitetsgrænsen ikke skal summere borde pr. knude.
  let free = 0;
  for (let t = 0; t < T; t++) free += cap[t]!;
  // Jævnheden måles først i bladene (belægning = pladser - ledige pladser), så vejen uden `even` koster det samme
  // som før jævnheden kom til.
  let bestEven: Unevenness = [0, 0, 0, 0];
  const evenAt = (load: number[]) => unevenness(load, seats, even!.guests, even!.totalSeats);
  if (even) {
    const loadOf = new Array<number>(T).fill(0);
    for (let g = 0; g < G; g++) loadOf[incumbent[g]!]! += size[g]!;
    bestEven = evenAt(loadOf);
  }
  const place = (g: number, t: number) => {
    tab[g] = t;
    cap[t]! -= size[g]!;
    free -= size[g]!;
    used[t]!++;
    for (const h of conflicts[g]!) cnt[t * G + h]!++;
  };
  const unplace = (g: number, t: number) => {
    tab[g] = -1;
    cap[t]! += size[g]!;
    free += size[g]!;
    used[t]!--;
    for (const h of conflicts[g]!) cnt[t * G + h]!--;
  };
  const gainAt = (g: number, t: number): number => {
    let s = 0;
    const mg = w.get(g);
    if (mg) for (const [h, k] of mg) if (tab[h] === t) s += k;
    return s;
  };

  let score = 0;
  for (let g = 0; g < G; g++) {
    if (lock[g]! >= 0) {
      score += gainAt(g, lock[g]!);
      place(g, lock[g]!);
    }
  }
  const order: number[] = [];
  for (let g = 0; g < G; g++) if (lock[g] === -1) order.push(g);
  const deg = (g: number) => {
    let s = 0;
    for (const k of w.get(g)?.values() ?? []) s += k;
    return s;
  };
  order.sort((a, b) => deg(b) - deg(a) || size[b]! - size[a]! || a - b);
  // rest[i] = vægt af ønsker, hvis sidste gruppe i rækkefølgen er på position >= i.
  const pos = new Array<number>(G).fill(-1);
  order.forEach((g, i) => (pos[g] = i));
  const rest = new Array<number>(order.length + 1).fill(0);
  for (const [a, mg] of w) {
    for (const [b, k] of mg) {
      if (a >= b) continue;
      const last = Math.max(pos[a]!, pos[b]!);
      if (last >= 0) rest[last]! += k;
    }
  }
  for (let i = order.length - 1; i >= 0; i--) rest[i]! += rest[i + 1]!;
  // needFrom[i] = pladser, de sidste grupper i rækkefølgen (position >= i) skal bruge.
  const needFrom = new Array<number>(order.length + 1).fill(0);
  for (let i = order.length - 1; i >= 0; i--) needFrom[i] = needFrom[i + 1]! + size[order[i]!]!;
  // Med jævnhed må en gren gerne ende på samme antal ønsker som den bedste, for den kan være jævnere.
  const slack = even ? 1 : 0;
  const nodeLimit = even ? BALANCE_EXACT_NODES : order.length > EXACT_WISHES_LARGE_GROUPS ? EXACT_WISHES_LARGE_NODES : EXACT_WISHES_NODES;
  // Uden jævnhed sorteres kun på ønsker (som før); med jævnhed prøves derefter det mindst fyldte bord først, så de
  // første planer allerede er jævne. Sammenligningen vælges én gang, ikke pr. knude.
  const byGain = (a: number[], b: number[]) => b[1]! - a[1]! || a[0]! - b[0]!;
  const byGainThenFill = (a: number[], b: number[]) => b[1]! - a[1]! || a[2]! - b[2]! || a[0]! - b[0]!;
  const compare = even ? byGainThenFill : byGain;
  const load = new Array<number>(T).fill(0);

  let nodes = 0;
  let stop = false;
  const rec = (i: number): void => {
    if (stop) return;
    // Tæl hvert kald (også blade og afskårne grene), så knudegrænsen faktisk holder. Tidsgrænsen er kun en nødbremse.
    if ((++nodes & 255) === 0 && (nodes > nodeLimit || now() > deadline)) {
      stop = true;
      return;
    }
    if (i === order.length) {
      if (even) {
        for (let t = 0; t < T; t++) load[t] = seats[t]! - cap[t]!;
        const e = evenAt(load);
        if (score > bestScore || (score === bestScore && evener(e, bestEven))) {
          bestScore = score;
          best = tab.slice();
          bestEven = e;
          // Med jævnhed er søgningen først færdig, når fordelingen ikke kan blive jævnere.
          if (bestScore === maxScore && perfectlyEven(e)) stop = true;
        }
      } else if (score > bestScore) {
        bestScore = score;
        best = tab.slice();
        if (bestScore === maxScore) stop = true;
      }
      return;
    }
    if (score + rest[i]! + slack <= bestScore) return;
    // Kapacitetsgrænse: de resterende grupper skal kunne være der.
    if (free < needFrom[i]!) return;

    const g = order[i]!;
    const opts: number[][] = [];
    const seenEmpty = new Set<number>();
    for (let t = 0; t < T; t++) {
      if (cap[t]! < size[g]! || cnt[t * G + g] !== 0) continue;
      if (used[t] === 0) {
        if (seenEmpty.has(cap[t]!)) continue;
        seenEmpty.add(cap[t]!);
      }
      if (even) opts.push([t, gainAt(g, t), (seats[t]! - cap[t]! + size[g]!) / seats[t]!]);
      else opts.push([t, gainAt(g, t)]);
    }
    opts.sort(compare);
    for (const [t, gain] of opts as [number, number][]) {
      place(g, t);
      score += gain;
      rec(i + 1);
      score -= gain;
      unplace(g, t);
      if (stop) return;
    }
  };
  rec(0);
  return best;
}

// ---------------------------------------------------------------------------
// Jævn fordeling: gæsterne fordeles i forhold til bordenes pladser.

/** Tid, der holdes tilbage til jævningen, når ønskesøgningen ellers ville bruge hele tidsgrænsen. */
const BALANCE_RESERVE_MS = 100;
/**
 * Lofter for jævningen. De tæller arbejde (forsøg på flyt og bytte, knuder) og ikke tid, så jævningen ender det
 * samme sted hver gang. Tidsgrænsen er kun en nødbremse for meget langsomme maskiner: lofterne rammes efter
 * under en halv sekund, også ved 150 gæster og 200 ønsker.
 * - BALANCE_CLIMB_WORK: den første jævning (flyt og bytte, så længe det hjælper).
 * - BALANCE_SHAKES og BALANCE_WORK: når den sidder fast i en plan, der ikke er fuldt jævn, rystes planen højst så
 *   mange gange og med højst så mange forsøg i alt.
 * - BALANCE_EXACT_GROUPS og BALANCE_EXACT_NODES: op til så mange grupper afsluttes med en udtømmende søgning.
 */
const BALANCE_CLIMB_WORK = 500_000;
const BALANCE_SHAKES = 200;
const BALANCE_WORK = 60_000;
const BALANCE_EXACT_GROUPS = 12;
const BALANCE_EXACT_NODES = 50_000;
const EVEN_EPS = 1e-9;

/**
 * Hvor ujævn en fordeling er (lavere er jævnere). Tuplerne sammenlignes leksikografisk:
 * 1. antal borde med præcis én gæst. En gæst alene ved et bord er dårligt, så det vejer tungere end et underbesat
 *    bord: med få gæster pr. bord er tomme borde i orden, og gæsterne samles to og to hellere end at sidde alene,
 * 2. antal underbesatte borde: under halvdelen af den jævne andel (gæster x pladser / pladser i alt). Et bord
 *    tæller kun med, når dets jævne andel er mindst 2 gæster,
 * 3. forskellen mellem den højeste og den laveste belægning (gæster / pladser),
 * 4. kvadratisk afvigelse fra den jævne andel, vægtet med pladser; afgør, hvilken af to lige store forskelle der er jævnest.
 */
type Unevenness = [lone: number, starved: number, spread: number, deviation: number];

function unevenness(load: number[], seats: number[], guests: number, totalSeats: number): Unevenness {
  let lone = 0;
  let starved = 0;
  let lo = Infinity;
  let hi = -Infinity;
  let deviation = 0;
  for (let t = 0; t < seats.length; t++) {
    const s = seats[t]!;
    if (s <= 0) continue;
    const l = load[t]!;
    if (l === 1) lone++;
    if (guests * s >= 2 * totalSeats && 2 * l * totalSeats < guests * s) starved++;
    const ratio = l / s;
    if (ratio < lo) lo = ratio;
    if (ratio > hi) hi = ratio;
    const d = l - (guests * s) / totalSeats;
    deviation += (d * d) / s;
  }
  return [lone, starved, hi > lo ? hi - lo : 0, deviation];
}

function evener(a: Unevenness, b: Unevenness): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  if (a[1] !== b[1]) return a[1] < b[1];
  if (Math.abs(a[2] - b[2]) > EVEN_EPS) return a[2] < b[2];
  return a[3] < b[3] - EVEN_EPS;
}

/** Ingen kan blive jævnere: ingen enlige gæster, ingen underbesatte borde og samme belægning ved alle borde. */
const perfectlyEven = (e: Unevenness): boolean => e[0] === 0 && e[1] === 0 && e[2] <= EVEN_EPS;

/**
 * Jævner fordelingen af gæster på bordene ud fra en gyldig plan. Der flyttes og byttes enheder, så længe det gør
 * fordelingen jævnere: en enkelt gruppe, eller grupper, der hænger sammen i opfyldte ønsker og flyttes samlet,
 * så et ønske ikke brydes undervejs. Hårde krav og pladser holder i hvert skridt, og et skridt må aldrig koste
 * opfyldte ønsker; ønsker går forud for jævnheden (et skridt, der opfylder flere ønsker, tages altid).
 * Når søgningen sidder fast, rystes planen med et par tilfældige skridt (uden at koste ønsker) og jævnes igen;
 * den bedste plan beholdes.
 *
 * Arbejdet er begrænset af antal forsøg (BALANCE_CLIMB_WORK, BALANCE_SHAKES, BALANCE_WORK) og ikke af tid, så
 * resultatet er det samme for samme seed. Tidsgrænsen (`deadline`) er kun en nødbremse: rammes den, afhænger
 * resultatet af maskinens fart.
 */
function balanceTables(gp: GroupProblem, w: WishWeights, tableOf: number[], deadline: number, seed: number): number[] {
  const { G, T, size, conflicts, lock, seats } = gp;
  const cur = tableOf.slice();
  const cap = seats.slice();
  const load = new Array<number>(T).fill(0);
  const cnt = new Int32Array(T * G); // cnt[t*G+g] = antal grupper ved t i konflikt med g
  /** Genopbygger pladser, belægning og konflikttal ud fra `cur`. */
  const rebuild = () => {
    for (let t = 0; t < T; t++) {
      cap[t] = seats[t]!;
      load[t] = 0;
    }
    cnt.fill(0);
    for (let g = 0; g < G; g++) {
      cap[cur[g]!]! -= size[g]!;
      load[cur[g]!]! += size[g]!;
      for (const h of conflicts[g]!) cnt[cur[g]! * G + h]!++;
    }
  };
  rebuild();
  const guests = size.reduce((s, x) => s + x, 0);
  const totalSeats = seats.reduce((s, x) => s + Math.max(0, x), 0);
  const movable: number[] = [];
  for (let g = 0; g < G; g++) if (lock[g] === -1) movable.push(g);
  if (T < 2 || guests === 0 || totalSeats === 0 || movable.length === 0) return cur;

  const random = rng(seed ^ 0x85ebca6b);
  for (let i = movable.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [movable[i], movable[j]] = [movable[j]!, movable[i]!];
  }

  // mark[g] = 1 for enheden, der flyttes (eller byttes væk fra sit bord), 2 for enheden, den byttes med.
  const mark = new Uint8Array(G);
  /** Vægten af ønsker mellem g og grupperne ved t, undtagen dem i enheden `skip` (0 = ingen). */
  const wishAt = (g: number, t: number, skip: number): number => {
    let s = 0;
    const mg = w.get(g);
    if (!mg) return 0;
    for (const [h, k] of mg) if (cur[h] === t && (skip === 0 || mark[h] !== skip)) s += k;
    return s;
  };
  const sizeOf = (u: number[]) => u.reduce((s, g) => s + size[g]!, 0);
  /** Enhedens bord, eller -1 hvis enhedens grupper ikke længere sidder samlet. */
  const tableOfUnit = (u: number[]): number => {
    const t = cur[u[0]!]!;
    return u.every((g) => cur[g] === t) ? t : -1;
  };
  const move = (g: number, t: number) => {
    const f = cur[g]!;
    for (const h of conflicts[g]!) {
      cnt[f * G + h]!--;
      cnt[t * G + h]!++;
    }
    cap[f]! += size[g]!;
    cap[t]! -= size[g]!;
    load[f]! -= size[g]!;
    load[t]! += size[g]!;
    cur[g] = t;
  };
  /** Enheder: hver flytbar gruppe for sig, og grupper, der hænger sammen i opfyldte ønsker (uden låste grupper). */
  const unitsNow = (): number[][] => {
    const uf = new UnionFind(G);
    for (const [g, mg] of w) for (const h of mg.keys()) if (cur[g] === cur[h]) uf.union(g, h);
    const byRoot = new Map<number, number[]>();
    for (let g = 0; g < G; g++) {
      const r = uf.find(g);
      if (!byRoot.has(r)) byRoot.set(r, []);
      byRoot.get(r)!.push(g);
    }
    const out: number[][] = movable.map((g) => [g]);
    for (const comp of byRoot.values()) if (comp.length > 1 && comp.every((g) => lock[g] === -1)) out.push(comp);
    return out;
  };

  let even = unevenness(load, seats, guests, totalSeats);
  /** Opfyldte ønsker, vundet siden start. */
  let gain = 0;
  /** Antal forsøg på flyt og bytte indtil nu. */
  let work = 0;
  const withLoad = (a: number, da: number, b: number, db: number): Unevenness => {
    load[a]! += da;
    load[b]! += db;
    const next = unevenness(load, seats, guests, totalSeats);
    load[a]! -= da;
    load[b]! -= db;
    return next;
  };

  /** Flytter enheden u til bord t, hvis det koster ingen ønsker og (medmindre `force`) gør fordelingen jævnere. */
  const tryMove = (u: number[], t: number, force: boolean): boolean => {
    work++;
    const a = tableOfUnit(u);
    const sz = sizeOf(u);
    if (a < 0 || a === t || cap[t]! < sz) return false;
    for (const g of u) if (cnt[t * G + g]! > 0) return false;
    for (const g of u) mark[g] = 1;
    let dWish = 0;
    for (const g of u) dWish += wishAt(g, t, 0) - wishAt(g, a, 1);
    for (const g of u) mark[g] = 0;
    if (dWish < 0) return false;
    const next = withLoad(a, -sz, t, sz);
    if (dWish === 0 && !force && !evener(next, even)) return false;
    for (const g of u) move(g, t);
    even = next;
    gain += dWish;
    return true;
  };

  /** Bytter enhederne u og v, med samme vilkår som `tryMove`. */
  const trySwap = (u: number[], v: number[], force: boolean): boolean => {
    work++;
    const a = tableOfUnit(u);
    const b = tableOfUnit(v);
    if (a < 0 || b < 0 || a === b) return false;
    const su = sizeOf(u);
    const sv = sizeOf(v);
    if (cap[b]! + sv < su || cap[a]! + su < sv) return false;
    // Konflikter ved det nye bord, når den anden enhed forlader det.
    for (const g of u) {
      let c = cnt[b * G + g]!;
      for (const h of v) if (conflicts[h]!.includes(g)) c--;
      if (c > 0) return false;
    }
    for (const h of v) {
      let c = cnt[a * G + h]!;
      for (const g of u) if (conflicts[g]!.includes(h)) c--;
      if (c > 0) return false;
    }
    for (const g of u) mark[g] = 1;
    for (const h of v) mark[h] = 2;
    let dWish = 0;
    for (const g of u) dWish += wishAt(g, b, 2) - wishAt(g, a, 1);
    for (const h of v) dWish += wishAt(h, a, 1) - wishAt(h, b, 2);
    for (const g of u) mark[g] = 0;
    for (const h of v) mark[h] = 0;
    if (dWish < 0) return false;
    const next = withLoad(a, sv - su, b, su - sv);
    if (dWish === 0 && !force && !evener(next, even)) return false;
    for (const g of u) move(g, b);
    for (const h of v) move(h, a);
    even = next;
    gain += dWish;
    return true;
  };

  /**
   * Flytter enhederne u og v begge til det tomme bord t. En enkelt gæst ved et tomt bord sidder alene, så et tomt
   * bord kan kun tages i brug af to enheder på én gang; det kan hverken `tryMove` eller `trySwap`.
   */
  const tryPair = (u: number[], v: number[], t: number): boolean => {
    const a = tableOfUnit(u);
    const b = tableOfUnit(v);
    if (a < 0 || b < 0 || a === t || b === t) return false;
    const su = sizeOf(u);
    const sv = sizeOf(v);
    if (cap[t]! < su + sv) return false;
    // Et kildebord, der ellers ville ende med præcis én gæst, giver en ny enlig gæst.
    const la = load[a]! - su - (a === b ? sv : 0);
    const lb = a === b ? la : load[b]! - sv;
    if (la === 1 || lb === 1) return false;
    for (const g of u) mark[g] = 1;
    let overlap = false;
    for (const h of v) {
      if (mark[h] === 1) overlap = true;
      mark[h] = 1;
    }
    let dWish = 0;
    if (!overlap) {
      // Ved det tomme bord vindes kun ønsker mellem u og v (og kun hvis de ikke sad sammen i forvejen); tabt er
      // ønsker til grupper uden for u og v.
      if (a !== b) {
        for (const g of u) {
          const mg = w.get(g);
          if (mg) for (const h of v) dWish += mg.get(h) ?? 0;
        }
      }
      for (const g of u) dWish -= wishAt(g, a, 1);
      for (const h of v) dWish -= wishAt(h, b, 1);
    }
    for (const g of u) mark[g] = 0;
    for (const h of v) mark[h] = 0;
    if (overlap || dWish < 0) return false;
    for (const g of u) for (const h of v) if (conflicts[g]!.includes(h)) return false;
    work++;
    load[a]! -= su;
    load[b]! -= sv;
    load[t]! += su + sv;
    const next = unevenness(load, seats, guests, totalSeats);
    load[a]! += su;
    load[b]! += sv;
    load[t]! -= su + sv;
    if (dWish === 0 && !evener(next, even)) return false;
    for (const g of u) move(g, t);
    for (const h of v) move(h, t);
    even = next;
    gain += dWish;
    return true;
  };

  /** Jævner, indtil intet skridt forbedrer planen mere eller arbejdet er brugt (tid er kun nødbremse). */
  const climb = (workEnd: number): void => {
    for (let pass = 0; pass < 10_000; pass++) {
      let changed = false;
      const units = unitsNow();
      for (let i = 0; i < units.length; i++) {
        const u = units[i]!;
        if (work > workEnd || now() > deadline) return;
        for (let t = 0; t < T; t++) if (tryMove(u, t, false)) changed = true;
        for (const v of units) {
          // Uden ønsker ændrer et bytte mellem lige store enheder intet.
          if (v === u || (w.size === 0 && sizeOf(v) === sizeOf(u))) continue;
          if (trySwap(u, v, false)) changed = true;
        }
        // Tomme borde (ét af hver størrelse) tages i brug af to enheder på én gang.
        const seen = new Set<number>();
        for (let t = 0; t < T; t++) {
          if (load[t] !== 0 || seen.has(seats[t]!)) continue;
          seen.add(seats[t]!);
          for (let j = i + 1; j < units.length; j++) {
            if (work > workEnd) return;
            if (tryPair(u, units[j]!, t)) {
              changed = true;
              break;
            }
          }
        }
      }
      if (!changed) return;
    }
  };

  climb(BALANCE_CLIMB_WORK);
  let best = cur.slice();
  let bestGain = gain;
  let bestEven = even;
  const shakeWorkEnd = work + BALANCE_WORK;
  for (let round = 0; round < BALANCE_SHAKES && work < shakeWorkEnd && now() < deadline; round++) {
    if (perfectlyEven(bestEven)) break;
    const units = unitsNow();
    const steps = 1 + Math.floor(random() * 2);
    for (let s = 0; s < steps; s++) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const u = units[Math.floor(random() * units.length)]!;
        const done =
          random() < 0.5
            ? tryMove(u, Math.floor(random() * T), true)
            : trySwap(u, units[Math.floor(random() * units.length)]!, true);
        if (done) break;
      }
    }
    climb(shakeWorkEnd);
    if (gain > bestGain || (gain === bestGain && !evener(bestEven, even))) {
      best = cur.slice();
      bestGain = gain;
      bestEven = even;
    } else {
      for (let g = 0; g < G; g++) cur[g] = best[g]!;
      rebuild();
      gain = bestGain;
      even = bestEven;
    }
  }
  return best;
}

/**
 * Jævner en gyldig plan uden at koste opfyldte ønsker: lokal søgning, og for få grupper en udtømmende søgning
 * bagefter, som også finder de planer, hvor intet enkelt flyt eller bytte er muligt (fulde borde og
 * "ikke sammen"-krav). Resultatet er det jævneste, der er fundet blandt planer med mindst lige så mange ønsker.
 */
function balancePlan(gp: GroupProblem, gr: Groups, wishes: [number, number][], tableOf: number[], deadline: number, seed: number): number[] {
  const { w, maxScore } = wishWeights(gr, wishes);
  let plan = balanceTables(gp, w, tableOf, deadline, seed);
  const guests = gp.size.reduce((s, x) => s + x, 0);
  const totalSeats = gp.seats.reduce((s, x) => s + Math.max(0, x), 0);
  if (gp.G > BALANCE_EXACT_GROUPS || gp.T < 2 || guests === 0 || totalSeats === 0) return plan;
  const load = new Array<number>(gp.T).fill(0);
  for (let g = 0; g < gp.G; g++) load[plan[g]!]! += gp.size[g]!;
  if (perfectlyEven(unevenness(load, gp.seats, guests, totalSeats))) return plan;
  let score = 0;
  for (const [g, mg] of w) for (const [h, k] of mg) if (g < h && plan[g] === plan[h]) score += k;
  plan = exactWishes(gp, w, maxScore, plan, score, deadline, { guests, totalSeats });
  return plan;
}

// ---------------------------------------------------------------------------
// Forklaring af umulige planer.

function nameOf(p: Problem): (id: string) => string {
  const map = new Map(p.guests.map((g) => [g.id, g.name]));
  return (id) => map.get(id) ?? id;
}

function joinDa(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} og ${xs[xs.length - 1]}`;
}

function describe(p: Problem, c: Constraint): string {
  const n = nameOf(p);
  const tName = (id: string) => {
    const i = p.tables.findIndex((t) => t.id === id);
    return i >= 0 ? `bord ${i + 1}` : id;
  };
  if (c.type === 'together') return `${n(c.a)} og ${n(c.b)} skal sidde sammen`;
  if (c.type === 'apart') return `${n(c.a)} og ${n(c.b)} må ikke sidde sammen`;
  return `${n(c.g)} er låst til ${tName(c.t)}`;
}

function guestsOf(cons: Constraint[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (x: string) => {
    if (!seen.has(x)) {
      seen.add(x);
      out.push(x);
    }
  };
  for (const c of cons) {
    if (c.type === 'lock') add(c.g);
    else {
      add(c.a);
      add(c.b);
    }
  }
  return out;
}

/** Strukturelle konflikter, som kan ses uden søgning. */
function structuralConflicts(p: Problem, cons: Constraint[]): Conflict[] {
  const m = buildModel(p, cons);
  const gr = makeGroups(m);
  const n = nameOf(p);
  const ids = (xs: number[]) => xs.map((i) => m.guestIds[i]!);
  const names = (xs: number[]) => xs.map((i) => n(m.guestIds[i]!));
  const out: Conflict[] = [];
  const maxSeats = Math.max(0, ...m.tables.map((t) => t.seats));

  // "Ikke sammen" inde i en sammen-gruppe.
  for (const [a, b] of m.apart) {
    if (gr.groupOf[a] !== gr.groupOf[b]) continue;
    const path = togetherPath(m, a, b);
    const steps: string[] = [];
    for (let i = 0; i + 1 < path.length; i++) steps.push(`${n(m.guestIds[path[i]!]!)} og ${n(m.guestIds[path[i + 1]!]!)} skal sidde sammen`);
    out.push({
      kind: 'together-apart',
      guests: ids(path),
      message: `${steps.join(', ')}, men ${n(m.guestIds[a]!)} og ${n(m.guestIds[b]!)} må ikke sidde sammen.`,
    });
  }

  // Grupper større end største bord.
  for (const mem of gr.members) {
    if (mem.length > maxSeats && mem.length > 1) {
      out.push({
        kind: 'group-too-large',
        guests: ids(mem),
        message: `${joinDa(names(mem))} skal sidde sammen, men det er ${mem.length} gæster, og det største bord har ${maxSeats} pladser.`,
      });
    }
  }

  // Låse i strid inde i en gruppe, eller låst gruppe for stor til sit bord.
  const tName = (t: number) => `bord ${t + 1}`;
  const lockOfGroup = new Map<number, [number, number]>(); // group -> [guest, table]
  for (const [g, t] of m.locks) {
    const grp = gr.groupOf[g]!;
    const prev = lockOfGroup.get(grp);
    if (prev && prev[1] !== t) {
      const path = togetherPath(m, prev[0], g);
      out.push({
        kind: 'locked',
        guests: ids(path),
        message: `${joinDa(names(path))} skal sidde sammen, men ${n(m.guestIds[prev[0]]!)} er låst til ${tName(prev[1])} og ${n(m.guestIds[g]!)} til ${tName(t)}.`,
      });
    } else if (!prev) lockOfGroup.set(grp, [g, t]);
  }
  for (const [grp, [, t]] of lockOfGroup) {
    const mem = gr.members[grp]!;
    const seats = m.tables[t]!.seats;
    if (mem.length > seats && mem.length <= maxSeats) {
      out.push({
        kind: 'locked',
        guests: ids(mem),
        message: `${joinDa(names(mem))} skal sidde ved ${tName(t)}, men der er kun ${seats} pladser.`,
      });
    }
  }
  return out;
}

/**
 * Deletion filter: fjern krav ét ad gangen, så længe resten stadig er umuligt. Med `strict = false`
 * beholdes et krav kun, hvis en plan kan findes uden det, så også uafklarede tilfælde indsnævres; til sidst
 * kontrolleres, at de tilbageværende krav ikke kan holdes samtidig, så der aldrig vises en forkert delmængde.
 */
function minimalConflict(p: Problem, cons: Constraint[], deadline: number, strict = true): Constraint[] {
  const stillBad = (st: Feasibility['status']) => (strict ? st === 'infeasible' : st !== 'ok');
  let core = cons.slice();
  // Først: hvis alle "ikke sammen"/låse kan fjernes i ét hug, gør det (hurtigt for store problemer).
  for (const type of ['lock', 'apart', 'together'] as const) {
    if (now() > deadline) break;
    const without = core.filter((c) => c.type !== type);
    if (without.length === core.length) continue;
    const step = Math.min(200, Math.max(20, (deadline - now()) / 4));
    if (stillBad(feasible(p, without, Math.min(deadline, now() + step), 1).status)) core = without;
  }
  for (let i = core.length - 1; i >= 0; i--) {
    if (now() > deadline) break;
    const without = core.slice(0, i).concat(core.slice(i + 1));
    const step = Math.min(100, Math.max(10, (deadline - now()) / Math.max(1, i + 1)));
    if (stillBad(feasible(p, without, Math.min(deadline, now() + step), 1).status)) core = without;
  }
  // Uafklaret: korte prøver kan have fjernet de egentlige syndere. Kan en plan findes med de tilbageværende
  // krav, holder de jo samtidig; læg så de fjernede krav tilbage ét ad gangen, indtil der ikke længere findes
  // en plan. Det krav, der vælter planen, hører med til konflikten, så brugeren ser en kort og relevant liste.
  if (!strict && core.length < cons.length && feasible(p, core, now() + 100, 2).status === 'ok') {
    const inCore = new Set(core);
    const grown = core.slice();
    const end = now() + 120;
    for (const c of cons) {
      if (inCore.has(c)) continue;
      if (now() > end) return cons.slice();
      grown.push(c);
      const st = feasible(p, grown, Math.min(end, now() + 40), 2).status;
      if (st !== 'ok') return grown;
    }
    return cons.slice();
  }
  return core;
}

// ---------------------------------------------------------------------------
// solve

export function solve(problem: Problem): SolveResult {
  const start = now();
  const limit = problem.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const deadline = start + limit;
  const seed = problem.seed ?? 1;
  const totalSeats = problem.tables.reduce((s, t) => s + Math.max(0, t.seats), 0);
  const nGuests = problem.guests.length;

  if (nGuests > totalSeats) {
    return {
      ok: false,
      conflicts: [
        {
          kind: 'capacity',
          guests: [],
          message:
            problem.tables.length === 0
              ? `${nGuests} gæster, men ingen borde (0 pladser).`
              : `${nGuests} gæster, men kun ${totalSeats} pladser.`,
        },
      ],
    };
  }

  const cons = constraintsOf(problem);
  const structural = structuralConflicts(problem, cons);
  if (structural.length > 0) return { ok: false, conflicts: structural };

  const searchDeadline = start + limit * 0.6;
  let f = feasible(problem, cons, searchDeadline, seed);
  // Brug resten af tiden på et nyt forsøg, før vi giver op.
  if (f.status === 'unknown') f = feasible(problem, cons, start + limit * 0.85, seed + 1);
  if (f.status === 'ok') {
    const { m, gr, gp } = f;
    let tableOfGroup = f.tableOfGroup;
    const wishes: [number, number][] = [];
    for (const [x, y] of problem.wishes ?? []) {
      const a = m.gIndex.get(x);
      const b = m.gIndex.get(y);
      if (a !== undefined && b !== undefined) wishes.push([a, b]);
    }
    // Ønskesøgningen holder tid tilbage til jævningen af fordelingen.
    const wishDeadline = deadline - Math.min(BALANCE_RESERVE_MS, limit * 0.1);
    if (wishes.length) tableOfGroup = improveWishes(gp, gr, m, wishes, tableOfGroup, wishDeadline, seed);
    tableOfGroup = balancePlan(gp, gr, wishes, tableOfGroup, deadline, seed);
    const assignment: Assignment = {};
    m.guestIds.forEach((id, i) => {
      assignment[id] = m.tables[tableOfGroup[gr.groupOf[i]!]!]!.id;
    });
    const wishesMet = (problem.wishes ?? []).filter(([x, y]) => assignment[x] !== undefined && assignment[x] === assignment[y]).length;
    return { ok: true, assignment, wishesMet, wishesTotal: problem.wishes?.length ?? 0 };
  }

  if (f.status === 'unknown') {
    // Indsnævr til de krav, der ikke kan undværes, før en plan kan findes, så brugeren ser, hvad der skal løsnes.
    const suspect = minimalConflict(problem, cons, deadline, false);
    const shown = suspect.slice(0, 12).map((c) => describe(problem, c));
    const more = suspect.length > shown.length ? ` og ${suspect.length - shown.length} krav mere` : '';
    return {
      ok: false,
      conflicts: [
        {
          kind: suspect.some((c) => c.type === 'lock') ? 'locked' : 'unsatisfiable',
          guests: guestsOf(suspect),
          message: suspect.length
            ? `Der blev ikke fundet en plan inden for tidsgrænsen, der holder disse krav samtidig: ${shown.join('; ')}${more}. Prøv at fjerne et af dem eller tilføje en plads.`
            : 'Der blev ikke fundet en plan inden for tidsgrænsen. Prøv at tilføje en plads.',
        },
      ],
    };
  }

  const core = minimalConflict(problem, cons, deadline);
  const guests = guestsOf(core);
  const text = core.length
    ? `Disse krav kan ikke opfyldes samtidig med bordenes pladser: ${core.map((c) => describe(problem, c)).join('; ')}.`
    : 'Gæsterne kan ikke fordeles på bordene.';
  return { ok: false, conflicts: [{ kind: core.some((c) => c.type === 'lock') ? 'locked' : 'unsatisfiable', guests, message: text }] };
}
