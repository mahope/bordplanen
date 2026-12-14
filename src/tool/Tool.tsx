// Bordplanen, der løser sig selv. Alt bor i hukommelsen; løseren kører i en Web Worker.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useLang } from '../shipbymorning/Frame';
import { checkPlan, parseGuestList, type Assignment, type Conflict, type Guest, type Pair, type Problem, type Shape, type SolveResult, type Table } from './bordplan';
import { FLAGS } from './flags';
import { SEAT_H, SEAT_W, columnLayout, tableLayout, type TableLayout } from './layout';
import { downloadPng, drawPlan } from './png';
import { solveAsync, warmUp } from './solverClient';
import './print.css';

type RuleKind = 'together' | 'apart' | 'wish';
interface Rule {
  id: string;
  kind: RuleKind;
  a: string;
  b: string;
}
type Plan = Record<string, (string | null)[]>;
interface Doc {
  plan: Plan | null;
  locked: string[];
  past: { plan: Plan | null; locked: string[] }[];
  future: { plan: Plan | null; locked: string[] }[];
}
interface Status {
  state: 'solving' | 'ok' | 'infeasible' | 'stale';
  run: number;
  conflicts: Conflict[];
  nGuests: number;
  nSeats: number;
}

const text = {
  da: {
    guestsTitle: 'Gæster',
    guest: 'Gæst',
    addGuest: 'Tilføj gæst',
    list: 'Gæsteliste',
    listHint: 'Én gæst pr. linje. Ctrl+Enter tilføjer listen.',
    addList: 'Tilføj listen',
    noGuests: 'Ingen gæster endnu.',
    guestsAdded: (k: number, n: number) => `${k} ${k === 1 ? 'gæst' : 'gæster'} tilføjet. ${n} i alt.`,
    remove: (n: string) => `Fjern ${n}`,
    tablesTitle: 'Borde',
    shape: 'Form',
    round: 'Rundt',
    long: 'Langt',
    seats: 'Pladser',
    addTable: 'Tilføj bord',
    seatsError: 'Angiv et antal pladser fra 1 til 60.',
    rulesTitle: 'Krav',
    a: 'Gæst A',
    b: 'Gæst B',
    kind: 'Krav',
    together: 'Skal sidde sammen',
    apart: 'Må ikke sidde sammen',
    wish: 'Sidder gerne sammen',
    addRule: 'Tilføj krav',
    removeRule: (t: string) => `Fjern krav: ${t}`,
    sameGuest: 'Vælg to forskellige gæster.',
    duplicate: 'Kravet findes allerede.',
    noRules: 'Ingen krav endnu.',
    ruleText: { together: 'skal sidde sammen med', apart: 'må ikke sidde sammen med', wish: 'sidder gerne sammen med' },
    solve: 'Find bordplan',
    reroll: 'Ny plan',
    undo: 'Fortryd',
    redo: 'Gentag',
    print: 'Print',
    png: 'Hent PNG',
    planTitle: 'Bordplan',
    table: (n: number) => `Bord ${n}`,
    shapeName: { round: 'rundt', long: 'langt' },
    seatsN: (n: number) => (n === 1 ? '1 plads' : `${n} pladser`),
    removeTable: (n: number) => `Fjern bord ${n}`,
    noTables: 'Opret et bord for at se planen.',
    solving: 'Finder en bordplan …',
    stale: 'Gæster, borde eller krav er ændret. Find en ny plan.',
    ok: 'Bordplanen holder alle krav.',
    changed: 'Planen er ændret og holder ikke længere alle krav.',
    solverFailed: 'Løseren fejlede. Prøv igen.',
    infeasible: 'Kravene kan ikke opfyldes samtidig:',
    capacity: (g: number, s: number) => `${g} gæster, men kun ${s} pladser.`,
    kindLabel: {
      capacity: 'For få pladser',
      'group-too-large': 'Gruppen er for stor',
      'together-apart': 'Modstridende krav',
      locked: 'Låste pladser i strid',
      unsatisfiable: 'Kan ikke opfyldes samtidig',
    } as Record<Conflict['kind'], string>,
    wishes: (m: number, t: number) => `${m} af ${t} ønsker opfyldt`,
    violationsTitle: 'Planen bryder disse krav:',
    vTogether: (a: string, b: string) => `${a} og ${b} skal sidde sammen`,
    vApart: (a: string, b: string) => `${a} og ${b} må ikke sidde sammen`,
    vLocked: (a: string) => `${a} er låst til et andet bord`,
    lock: (n: string) => `Lås ${n}`,
    emptySeat: (n: number, k: number) => `Tom plads ${k} ved bord ${n}`,
    free: 'ledig',
    unplaced: 'Ikke placeret:',
    moveHint: 'Træk et navn til en anden plads, eller tryk på et navn og derefter på en plads. En optaget plads bytter.',
    selected: (n: string) => `${n} er valgt. Tryk på en plads for at flytte, eller tryk Escape for at fortryde valget.`,
    pngFile: 'bordplan.png',
    seatCount: (g: number, n: number) => `${g} ${g === 1 ? 'gæst' : 'gæster'} og ${n} ${n === 1 ? 'plads' : 'pladser'} i alt.`,
    seatShort: (k: number) => `Der mangler ${k} ${k === 1 ? 'plads' : 'pladser'}.`,
  },
  en: {
    guestsTitle: 'Guests',
    guest: 'Guest',
    addGuest: 'Add guest',
    list: 'Guest list',
    listHint: 'One guest per line. Ctrl+Enter adds the list.',
    addList: 'Add the list',
    noGuests: 'No guests yet.',
    guestsAdded: (k: number, n: number) => `${k} ${k === 1 ? 'guest' : 'guests'} added. ${n} in total.`,
    remove: (n: string) => `Remove ${n}`,
    tablesTitle: 'Tables',
    shape: 'Shape',
    round: 'Round',
    long: 'Long',
    seats: 'Seats',
    addTable: 'Add table',
    seatsError: 'Enter a number of seats from 1 to 60.',
    rulesTitle: 'Rules',
    a: 'Guest A',
    b: 'Guest B',
    kind: 'Rule',
    together: 'Must sit together',
    apart: 'Must not sit together',
    wish: 'Would like to sit together',
    addRule: 'Add rule',
    removeRule: (t: string) => `Remove rule: ${t}`,
    sameGuest: 'Pick two different guests.',
    duplicate: 'That rule already exists.',
    noRules: 'No rules yet.',
    ruleText: { together: 'must sit with', apart: 'must not sit with', wish: 'would like to sit with' },
    solve: 'Find seating plan',
    reroll: 'New plan',
    undo: 'Undo',
    redo: 'Redo',
    print: 'Print',
    png: 'Download PNG',
    planTitle: 'Seating plan',
    table: (n: number) => `Table ${n}`,
    shapeName: { round: 'round', long: 'long' },
    seatsN: (n: number) => (n === 1 ? '1 seat' : `${n} seats`),
    removeTable: (n: number) => `Remove table ${n}`,
    noTables: 'Add a table to see the plan.',
    solving: 'Finding a seating plan …',
    stale: 'Guests, tables or rules have changed. Find a new plan.',
    ok: 'The plan keeps every rule.',
    changed: 'The plan has changed and no longer keeps every rule.',
    solverFailed: 'The solver failed. Try again.',
    infeasible: 'These rules cannot all hold at once:',
    capacity: (g: number, s: number) => `${g} guests, but only ${s} seats.`,
    kindLabel: {
      capacity: 'Not enough seats',
      'group-too-large': 'Group too large',
      'together-apart': 'Contradicting rules',
      locked: 'Locked seats conflict',
      unsatisfiable: 'Cannot hold at once',
    } as Record<Conflict['kind'], string>,
    wishes: (m: number, t: number) => `${m} of ${t} wishes met`,
    violationsTitle: 'The plan breaks these rules:',
    vTogether: (a: string, b: string) => `${a} and ${b} must sit together`,
    vApart: (a: string, b: string) => `${a} and ${b} must not sit together`,
    vLocked: (a: string) => `${a} is locked to another table`,
    lock: (n: string) => `Lock ${n}`,
    emptySeat: (n: number, k: number) => `Empty seat ${k} at table ${n}`,
    free: 'free',
    unplaced: 'Not seated:',
    moveHint: 'Drag a name to another seat, or tap a name and then a seat. An occupied seat swaps.',
    selected: (n: string) => `${n} is selected. Tap a seat to move, or press Escape to cancel.`,
    pngFile: 'seating-plan.png',
    seatCount: (g: number, n: number) => `${g} ${g === 1 ? 'guest' : 'guests'} and ${n} ${n === 1 ? 'seat' : 'seats'} in total.`,
    seatShort: (k: number) => `${k} more ${k === 1 ? 'seat is' : 'seats are'} needed.`,
  },
};

const field =
  'block w-full rounded-md border border-line bg-field px-3 py-2 text-base text-ink focus-visible:border-ink min-h-11';
const btn =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';
const btnPrimary =
  'inline-flex min-h-11 items-center justify-center rounded-md bg-ink px-5 text-sm font-semibold text-paper hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const smallBtn = 'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-muted hover:text-ink';

/**
 * Når en fjern-knap forsvinder, flyttes fokus til næste (ellers forrige) elements fjern-knap eller til et
 * felt, der bliver stående, så tastatur- og skærmlæserbrugere ikke mister deres plads (WCAG 2.4.3).
 */
function focusAfterRemove(btn: HTMLElement, item: string, fallbackId: string) {
  const own = btn.closest(item);
  const sib = own?.nextElementSibling ?? own?.previousElementSibling ?? null;
  const next = sib?.querySelector<HTMLElement>('[data-remove]') ?? document.getElementById(fallbackId);
  next?.focus();
}

function placements(plan: Plan | null): Map<string, { tid: string; idx: number }> {
  const m = new Map<string, { tid: string; idx: number }>();
  if (!plan) return m;
  for (const [tid, seats] of Object.entries(plan)) seats.forEach((g, idx) => g && m.set(g, { tid, idx }));
  return m;
}

const CONFLICT_KINDS: readonly string[] = ['capacity', 'group-too-large', 'together-apart', 'locked', 'unsatisfiable'];

/** Et svar fra workeren bruges kun, hvis det har den forventede form; ellers vises en fejl i stedet for et nedbrud. */
function isValidResult(r: unknown, problem: Problem): r is SolveResult {
  const { guests, tables } = problem;
  if (!r || typeof r !== 'object') return false;
  const o = r as { ok?: unknown; assignment?: unknown; conflicts?: unknown };
  if (o.ok === true) {
    const a = o.assignment;
    if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
    // Hver gæst skal have et eksisterende bord, og intet bord må få flere gæster end pladser.
    const used = new Map<string, number>(tables.map((t) => [t.id, 0]));
    for (const g of guests) {
      const tid: unknown = Object.hasOwn(a, g.id) ? (a as Record<string, unknown>)[g.id] : undefined;
      if (typeof tid !== 'string' || !used.has(tid)) return false;
      used.set(tid, used.get(tid)! + 1);
    }
    if (!tables.every((t) => used.get(t.id)! <= t.seats)) return false;
    // Et svar, der bryder et krav, vises ikke som en gyldig plan.
    const at = a as Record<string, unknown>;
    const known = (x: string) => Object.hasOwn(at, x);
    if (problem.together.some(([x, y]) => known(x) && known(y) && at[x] !== at[y])) return false;
    if (problem.apart.some(([x, y]) => known(x) && known(y) && at[x] === at[y])) return false;
    return Object.entries(problem.locked ?? {}).every(([g, tid]) => !known(g) || at[g] === tid);
  }
  if (o.ok !== false || !Array.isArray(o.conflicts)) return false;
  return o.conflicts.every((c: unknown) => {
    const k = c as { kind?: unknown; guests?: unknown; message?: unknown } | null;
    return (
      !!k &&
      typeof k.kind === 'string' &&
      CONFLICT_KINDS.includes(k.kind) &&
      typeof k.message === 'string' &&
      Array.isArray(k.guests) &&
      k.guests.every((g) => typeof g === 'string')
    );
  });
}

function LockIcon({ closed }: { closed: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill={closed ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" />
      <path d={closed ? 'M5 7V5a3 3 0 0 1 6 0v2' : 'M5 7V5a3 3 0 0 1 5.8-1'} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

// Mindste skalering af en bordtegning; 13 px navne bliver ikke mindre end ca. 12 px.
const MIN_SCALE = 0.9;

/**
 * Tegner et bord, så det passer i bredden (fx på mobil), uden at navnene bliver ulæselige: tegningen skaleres
 * højst ned til MIN_SCALE, og et rundt bord, der stadig ikke kan være der, tegnes i to søjler som et langt bord.
 */
function FitBox({ shape, seats, children }: { shape: Shape; seats: number; children: (l: TableLayout) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Mål bredden i rækken af borde (minus bordkortets egen kant og luft), ikke tegningens egen bredde,
    // så valget af tegning ikke låser sig fast, når skærmen bliver bredere igen.
    const card = el.closest('.bp-table');
    const host = card?.parentElement ?? null;
    const measure = () => setAvail(host && card instanceof HTMLElement ? host.clientWidth - (card.offsetWidth - el.clientWidth) : el.clientWidth);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (host) ro.observe(host);
    return () => ro.disconnect();
  }, []);
  const full = tableLayout(shape, seats);
  const fits = (t: TableLayout) => avail === null || avail <= 0 || avail >= t.width * MIN_SCALE;
  // Rundt → langt → én søjle, indtil tegningen kan være der uden vandret rulning og med læsbare navne.
  const long = tableLayout('long', seats);
  const l = fits(full) ? full : fits(long) ? long : columnLayout(seats);
  const { width, height } = l;
  const k = avail !== null && avail > 0 && avail < width ? Math.max(MIN_SCALE, avail / width) : 1;
  return (
    <div ref={ref} className="max-w-full overflow-x-auto print:overflow-visible">
      <div className="mx-auto" style={{ width: width * k, height: height * k }}>
        <div className="relative origin-top-left" style={{ width, height, transform: k < 1 ? `scale(${k})` : undefined }}>
          {children(l)}
        </div>
      </div>
    </div>
  );
}

export function Tool() {
  const { lang } = useLang();
  const s = text[lang];
  const uid = useId();

  const [guests, setGuests] = useState<Guest[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [doc, setDoc] = useState<Doc>({ plan: null, locked: [], past: [], future: [] });
  const [status, setStatus] = useState<Status | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ guest: string; x: number; y: number } | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestList, setGuestList] = useState('');
  const [shape, setShape] = useState<Shape>('round');
  const [seats, setSeats] = useState('8');
  const [ruleA, setRuleA] = useState('');
  const [ruleB, setRuleB] = useState('');
  const [ruleKind, setRuleKind] = useState<RuleKind>('together');
  const [ruleError, setRuleError] = useState('');
  const [seatsError, setSeatsError] = useState(false);
  // Antal tilføjet og i alt, til en høflig skærmlæser-besked (WCAG 4.1.3).
  const [added, setAdded] = useState<{ k: number; n: number } | null>(null);

  const counter = useRef(0);
  const nextId = (p: string) => `${p}${++counter.current}`;
  const request = useRef(0);
  const seedRef = useRef(0);
  const dragRef = useRef<{ guest: string; x0: number; y0: number; active: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => warmUp(), []);
  // Ændres gæster, borde eller krav under en løsning, kasseres det forældede svar.
  useEffect(() => {
    request.current++;
    // Tælleren for kørsler bevares; en igangværende eller umulig løsning markeres som forældet.
    setStatus((st) => (st && (st.state === 'solving' || st.state === 'infeasible') ? { ...st, state: 'stale', conflicts: [] } : st));
  }, [guests, tables, rules]);

  const nameById = useMemo(() => new Map(guests.map((g) => [g.id, g.name])), [guests]);
  const name = useCallback((id: string) => nameById.get(id) ?? '?', [nameById]);
  const where = useMemo(() => placements(doc.plan), [doc.plan]);
  const lockedSet = useMemo(() => new Set(doc.locked), [doc.locked]);

  // ---------- gæster
  const addGuests = (names: string[]) => {
    if (!names.length) return;
    setGuests((gs) => [...gs, ...names.map((n) => ({ id: nextId('g'), name: n }))]);
    setAdded({ k: names.length, n: guests.length + names.length });
  };
  const addOne = () => {
    const n = guestName.trim();
    if (!n) return;
    addGuests([n]);
    setGuestName('');
  };
  const addList = () => {
    addGuests(parseGuestList(guestList));
    setGuestList('');
  };
  const removeGuest = (id: string) => {
    setGuests((gs) => gs.filter((g) => g.id !== id));
    setRules((rs) => rs.filter((r) => r.a !== id && r.b !== id));
    // Også fortryd-historikken, så en fortrudt plan ikke bringer en slettet gæst tilbage.
    const strip = (x: { plan: Plan | null; locked: string[] }) => ({
      plan: x.plan ? Object.fromEntries(Object.entries(x.plan).map(([t, xs]) => [t, xs.map((g) => (g === id ? null : g))])) : null,
      locked: x.locked.filter((g) => g !== id),
    });
    setDoc((d) => ({ ...strip(d), past: d.past.map(strip), future: d.future.map(strip) }));
    if (selected === id) setSelected(null);
  };

  // ---------- borde
  const addTable = () => {
    const n = Math.round(Number(seats));
    if (seats.trim() === '' || !Number.isFinite(n) || n < 1) {
      setSeatsError(true);
      return;
    }
    setSeatsError(false);
    const count = Math.min(n, 60);
    setTables((ts) => [...ts, { id: nextId('t'), shape, seats: count }]);
  };
  const removeTable = (id: string) => {
    setTables((ts) => ts.filter((t) => t.id !== id));
    // Også fortryd-historikken, så en fortrudt plan ikke peger på et slettet bord.
    const strip = (x: { plan: Plan | null; locked: string[] }) => {
      if (!x.plan) return x;
      const plan = { ...x.plan };
      const gone = new Set(plan[id] ?? []);
      delete plan[id];
      return { plan, locked: x.locked.filter((g) => !gone.has(g)) };
    };
    setDoc((d) => ({ ...strip(d), past: d.past.map(strip), future: d.future.map(strip) }));
  };

  // ---------- krav
  const effA = guests.some((g) => g.id === ruleA) ? ruleA : (guests[0]?.id ?? '');
  const effB = guests.some((g) => g.id === ruleB) ? ruleB : (guests[1]?.id ?? guests[0]?.id ?? '');
  // Et nyt valg gør en gammel fejlmeddelelse forældet.
  const pickRule = (set: () => void) => {
    set();
    setRuleError('');
  };
  const addRule = () => {
    if (!effA || !effB) return;
    if (effA === effB) {
      setRuleError(s.sameGuest);
      return;
    }
    const kind: RuleKind = ruleKind === 'wish' && !FLAGS.wishes ? 'together' : ruleKind;
    const dup = rules.some((r) => r.kind === kind && ((r.a === effA && r.b === effB) || (r.a === effB && r.b === effA)));
    if (dup) {
      setRuleError(s.duplicate);
      return;
    }
    setRuleError('');
    setRules((rs) => [...rs, { id: nextId('r'), kind, a: effA, b: effB }]);
  };

  // ---------- problem og tjek
  const pairs = (k: RuleKind): Pair[] => rules.filter((r) => r.kind === k).map((r) => [r.a, r.b] as const);
  const together = pairs('together');
  const apart = pairs('apart');
  const wishes = FLAGS.wishes ? pairs('wish') : [];

  const assignment: Assignment = useMemo(() => {
    const a: Assignment = {};
    for (const [g, p] of where) if (nameById.has(g)) a[g] = p.tid;
    return a;
  }, [where, nameById]);

  const hasPlan = doc.plan !== null && Object.keys(assignment).length > 0;
  const violations = doc.plan !== null
    ? checkPlan({ guests, tables, together, apart }, assignment).filter((v) => v.kind === 'together' || v.kind === 'apart' || v.kind === 'locked')
    : [];
  const wishesMet = wishes.filter(([x, y]) => assignment[x] !== undefined && assignment[x] === assignment[y]).length;

  // ---------- plan-ændringer med fortryd
  const commit = useCallback((f: (d: Doc) => { plan: Plan | null; locked: string[] } | null) => {
    setDoc((d) => {
      const next = f(d);
      if (!next) return d;
      return { plan: next.plan, locked: next.locked, past: [...d.past, { plan: d.plan, locked: d.locked }].slice(-100), future: [] };
    });
  }, []);

  const moveGuest = useCallback(
    (guest: string, tid: string, idx: number) => {
      commit((d) => {
        // Kun en eksisterende plads ved et eksisterende bord; et bord tilføjet efter løsningen får en tom række.
        const table = tables.find((t) => t.id === tid);
        if (!d.plan || !table || !Number.isInteger(idx) || idx < 0 || idx >= table.seats) return null;
        if (d.locked.includes(guest)) return null;
        const target = d.plan[tid]?.[idx] ?? null;
        if (target === guest) return null;
        if (target && d.locked.includes(target)) return null;
        const plan: Plan = Object.fromEntries(Object.entries(d.plan).map(([t, xs]) => [t, xs.slice()]));
        let from: { tid: string; idx: number } | null = null;
        for (const [t, xs] of Object.entries(plan)) {
          const i = xs.indexOf(guest);
          if (i >= 0) from = { tid: t, idx: i };
        }
        const row = plan[tid] ?? (plan[tid] = []);
        while (row.length <= idx) row.push(null);
        row[idx] = guest;
        const fromRow = from ? plan[from.tid] : undefined;
        if (from && fromRow) fromRow[from.idx] = target;
        else if (target) {
          // Gæsten kom fra "Ikke placeret": den fortrængte gæst får den første ledige plads, ellers afvises flytningen.
          let placed = false;
          for (const t of tables) {
            const xs = plan[t.id] ?? (plan[t.id] = []);
            for (let k = 0; k < t.seats && !placed; k++) {
              if (k === idx && t.id === tid) continue;
              if (xs[k] === null || xs[k] === undefined) {
                while (xs.length <= k) xs.push(null);
                xs[k] = target;
                placed = true;
              }
            }
            if (placed) break;
          }
          if (!placed) return null;
        }
        return { plan, locked: d.locked };
      });
    },
    [commit, tables],
  );

  const toggleLock = (guest: string) => {
    commit((d) => ({ plan: d.plan, locked: d.locked.includes(guest) ? d.locked.filter((g) => g !== guest) : [...d.locked, guest] }));
  };

  const undo = useCallback(() => {
    setDoc((d) => {
      const prev = d.past[d.past.length - 1];
      if (!prev) return d;
      return { plan: prev.plan, locked: prev.locked, past: d.past.slice(0, -1), future: [{ plan: d.plan, locked: d.locked }, ...d.future] };
    });
  }, []);
  const redo = useCallback(() => {
    setDoc((d) => {
      const next = d.future[0];
      if (!next) return d;
      return { plan: next.plan, locked: next.locked, past: [...d.past, { plan: d.plan, locked: d.locked }], future: d.future.slice(1) };
    });
  }, []);

  useEffect(() => {
    if (!FLAGS.undoRedo) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // Escape afbryder et træk eller et valg af gæst (tastatur og skærmlæser).
  useEffect(() => {
    if (!FLAGS.dragDrop) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || (!dragRef.current && selected === null)) return;
      dragRef.current = null;
      setDrag(null);
      setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  // ---------- løs
  const runSolve = async () => {
    const id = ++request.current;
    const seed = ++seedRef.current;
    const locked: Record<string, string> = {};
    if (FLAGS.lockReroll) {
      for (const g of doc.locked) {
        const p = where.get(g);
        if (p && nameById.has(g) && tables.some((t) => t.id === p.tid)) locked[g] = p.tid;
      }
    }
    const problem: Problem = { guests, tables, together, apart, wishes, locked, seed };
    const nSeats = tables.reduce((a, t) => a + t.seats, 0);
    setStatus((st) => ({ state: 'solving', run: st?.run ?? 0, conflicts: st?.conflicts ?? [], nGuests: guests.length, nSeats }));
    let result: SolveResult;
    try {
      result = await solveAsync(problem);
    } catch {
      result = { ok: false, conflicts: [{ kind: 'unsatisfiable', guests: [], message: s.solverFailed }] };
    }
    if (id !== request.current) return;
    if (!isValidResult(result, problem)) result = { ok: false, conflicts: [{ kind: 'unsatisfiable', guests: [], message: s.solverFailed }] };
    if (result.ok) {
      commit((d) => {
        const prevPos = placements(d.plan);
        const keep = d.locked.filter((g) => locked[g] !== undefined);
        // Sammen-grupper og ønsker sidder side om side: sorter efter komponent.
        const comp = new Map<string, number>();
        const parent = new Map<string, string>();
        const find = (x: string): string => {
          let r = x;
          while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
          return r;
        };
        for (const [x, y] of [...together, ...wishes]) {
          const rx = find(x);
          const ry = find(y);
          if (rx !== ry) parent.set(ry, rx);
        }
        guests.forEach((g, i) => {
          const r = find(g.id);
          if (!comp.has(r)) comp.set(r, i);
        });
        const plan: Plan = {};
        for (const t of tables) {
          const row: (string | null)[] = new Array<string | null>(t.seats).fill(null);
          const here = guests.filter((g) => result.assignment[g.id] === t.id);
          for (const g of here) {
            const p = prevPos.get(g.id);
            if (keep.includes(g.id) && p && p.tid === t.id && p.idx < t.seats && row[p.idx] === null) row[p.idx] = g.id;
          }
          const rest = here
            .filter((g) => !row.includes(g.id))
            .map((g, i) => ({ g, k: comp.get(find(g.id)) ?? 0, i }))
            .sort((a, b) => a.k - b.k || a.i - b.i);
          let j = 0;
          for (const { g } of rest) {
            while (j < row.length && row[j] !== null) j++;
            if (j >= row.length) break;
            row[j] = g.id;
          }
          plan[t.id] = row;
        }
        return { plan, locked: keep };
      });
    }
    setStatus((st) => ({
      state: result.ok ? 'ok' : 'infeasible',
      run: (st?.run ?? 0) + 1,
      conflicts: result.ok ? [] : result.conflicts,
      nGuests: guests.length,
      nSeats,
    }));
    setSelected(null);
  };

  // ---------- træk og slip (pointer events: mus, touch og pen)
  useEffect(() => {
    if (!FLAGS.dragDrop) return;
    const onMove = (e: globalThis.PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.active && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.active = true;
      if (d.active) {
        e.preventDefault();
        setDrag({ guest: d.guest, x: e.clientX, y: e.clientY });
      }
    };
    const onUp = (e: globalThis.PointerEvent) => {
      const d = dragRef.current;
      dragRef.current = null;
      if (!d) return;
      if (d.active) {
        setDrag(null);
        suppressClick.current = true;
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-seat]');
        const tid = el?.getAttribute('data-tid');
        const idx = Number(el?.getAttribute('data-idx'));
        if (tid && Number.isInteger(idx)) moveGuest(d.guest, tid, idx);
      }
    };
    const onCancel = () => {
      dragRef.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [moveGuest]);

  const onNameDown = (e: PointerEvent, guest: string) => {
    if (!FLAGS.dragDrop || lockedSet.has(guest)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = { guest, x0: e.clientX, y0: e.clientY, active: false };
  };

  const onNameClick = (guest: string, tid: string, idx: number) => {
    if (suppressClick.current || !FLAGS.dragDrop) return;
    if (selected && selected !== guest) {
      moveGuest(selected, tid, idx);
      setSelected(null);
      return;
    }
    if (lockedSet.has(guest)) return;
    setSelected(selected === guest ? null : guest);
  };

  const onEmptyClick = (tid: string, idx: number) => {
    if (!selected) return;
    moveGuest(selected, tid, idx);
    setSelected(null);
  };

  // ---------- eksport
  const exportPng = () => {
    const canvas = drawPlan(
      s.planTitle,
      tables.map((t, i) => ({
        table: t,
        title: `${s.table(i + 1)} · ${s.shapeName[t.shape]} · ${s.seatsN(t.seats)}`,
        seats: Array.from({ length: t.seats }, (_, k) => {
          const g = doc.plan?.[t.id]?.[k] ?? null;
          return g && nameById.has(g) ? name(g) : null;
        }),
      })),
    );
    downloadPng(canvas, s.pngFile);
  };

  const totalSeats = tables.reduce((n, t) => n + t.seats, 0);
  const unplaced = doc.plan !== null ? guests.filter((g) => !where.has(g.id) || !tables.some((t) => t.id === where.get(g.id)!.tid)) : [];
  const flagNames = (Object.keys(FLAGS) as (keyof typeof FLAGS)[]).filter((k) => FLAGS[k]).join(' ');

  const conflictText = (c: Conflict): string => {
    if (c.kind === 'capacity') return status ? s.capacity(status.nGuests, status.nSeats) : c.message;
    if (lang === 'da') return c.message;
    return `${s.kindLabel[c.kind]}: ${c.guests.map(name).join(', ')}`;
  };

  return (
    <div data-bordplan="" data-flags={flagNames} className="space-y-10">
      {/* Gæster */}
      <section aria-labelledby={`${uid}-guests`} className="space-y-4 print:hidden">
        <h2 id={`${uid}-guests`} className="text-xl font-semibold text-ink">
          {s.guestsTitle}
        </h2>
        <div>
          <label htmlFor={`${uid}-guest`} className="block font-medium text-ink">
            {s.guest}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id={`${uid}-guest`}
              type="text"
              autoComplete="off"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addOne();
                }
              }}
              className={field}
            />
            <button type="button" onClick={addOne} className={`${btn} shrink-0`}>
              {s.addGuest}
            </button>
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-list`} className="block font-medium text-ink">
            {s.list}
          </label>
          <p id={`${uid}-list-hint`} className="text-sm text-muted">
            {s.listHint}
          </p>
          <textarea
            id={`${uid}-list`}
            aria-describedby={`${uid}-list-hint`}
            rows={4}
            value={guestList}
            onChange={(e) => setGuestList(e.target.value)}
            onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
              // Ctrl/Cmd+Enter tilføjer listen; almindelig Enter giver en ny linje.
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                addList();
              }
            }}
            className={`${field} mt-1 resize-y`}
          />
          <button type="button" className={`${btn} mt-2`} onClick={addList}>
            {s.addList}
          </button>
        </div>
        <p data-guests-added="" aria-live="polite" className="sr-only">
          {added ? s.guestsAdded(added.k, added.n) : ''}
        </p>
        {guests.length === 0 ? (
          <p className="text-sm text-muted">{s.noGuests}</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label={s.guestsTitle}>
            {guests.map((g) => (
              <li key={g.id} data-guest="" className="flex max-w-full items-center gap-1 rounded-full border border-line bg-surface py-0.5 pl-3 pr-1 text-sm">
                <span data-guest-name="" className="min-w-0 truncate text-ink">
                  {g.name}
                </span>
                <button
                  type="button"
                  data-remove=""
                  aria-label={s.remove(g.name)}
                  onClick={(e) => {
                    focusAfterRemove(e.currentTarget, 'li', `${uid}-guest`);
                    removeGuest(g.id);
                  }}
                  className={smallBtn}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Borde */}
      <section aria-labelledby={`${uid}-tables`} className="space-y-3 print:hidden">
        <h2 id={`${uid}-tables`} className="text-xl font-semibold text-ink">
          {s.tablesTitle}
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={`${uid}-shape`} className="block font-medium text-ink">
              {s.shape}
            </label>
            <select id={`${uid}-shape`} value={shape} onChange={(e) => setShape(e.target.value as Shape)} className={`${field} mt-1 w-36`}>
              <option value="round">{s.round}</option>
              <option value="long">{s.long}</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-seats`} className="block font-medium text-ink">
              {s.seats}
            </label>
            <input
              id={`${uid}-seats`}
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={seats}
              onChange={(e) => {
                setSeats(e.target.value);
                setSeatsError(false);
              }}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTable();
                }
              }}
              aria-invalid={seatsError || undefined}
              aria-describedby={seatsError ? `${uid}-seats-error` : undefined}
              className={`${field} mt-1 w-28`}
            />
          </div>
          <button type="button" onClick={addTable} className={btn}>
            {s.addTable}
          </button>
        </div>
        {seatsError && (
          <p id={`${uid}-seats-error`} role="alert" data-seats-error="" className="text-sm text-ink">
            {s.seatsError}
          </p>
        )}
        {tables.length > 0 && (
          <p data-seat-count="" className="text-sm text-muted">
            {s.seatCount(guests.length, totalSeats)}
            {guests.length > totalSeats && <> {s.seatShort(guests.length - totalSeats)}</>}
          </p>
        )}
      </section>

      {/* Krav */}
      <section aria-labelledby={`${uid}-rules`} className="space-y-3 print:hidden">
        <h2 id={`${uid}-rules`} className="text-xl font-semibold text-ink">
          {s.rulesTitle}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor={`${uid}-a`} className="block font-medium text-ink">
              {s.a}
            </label>
            <select id={`${uid}-a`} value={effA} onChange={(e) => pickRule(() => setRuleA(e.target.value))} className={`${field} mt-1`}>
              {guests.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-kind`} className="block font-medium text-ink">
              {s.kind}
            </label>
            <select id={`${uid}-kind`} value={ruleKind} onChange={(e) => pickRule(() => setRuleKind(e.target.value as RuleKind))} className={`${field} mt-1`}>
              <option value="together">{s.together}</option>
              <option value="apart">{s.apart}</option>
              {FLAGS.wishes && <option value="wish">{s.wish}</option>}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-b`} className="block font-medium text-ink">
              {s.b}
            </label>
            <select id={`${uid}-b`} value={effB} onChange={(e) => pickRule(() => setRuleB(e.target.value))} className={`${field} mt-1`}>
              {guests.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={addRule} disabled={guests.length < 2} className={btn}>
            {s.addRule}
          </button>
          {ruleError && (
            <p role="alert" className="text-sm text-ink">
              {ruleError}
            </p>
          )}
        </div>
        {rules.length === 0 ? (
          <p className="text-sm text-muted">{s.noRules}</p>
        ) : (
          <ul className="space-y-1">
            {rules.map((r) => (
              <li key={r.id} data-rule="" data-kind={r.kind} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-1 text-sm">
                <span className="min-w-0 break-words text-ink">
                  <strong className="font-semibold">{name(r.a)}</strong> <span className="text-muted">{s.ruleText[r.kind]}</span>{' '}
                  <strong className="font-semibold">{name(r.b)}</strong>
                </span>
                <button
                  type="button"
                  data-remove=""
                  aria-label={s.removeRule(`${name(r.a)} ${s.ruleText[r.kind]} ${name(r.b)}`)}
                  onClick={(e) => {
                    focusAfterRemove(e.currentTarget, 'li', `${uid}-a`);
                    setRules((rs) => rs.filter((x) => x.id !== r.id));
                  }}
                  className={smallBtn}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Handlinger og status */}
      <section className="space-y-4">
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={runSolve} className={btnPrimary}>
            {s.solve}
          </button>
          {FLAGS.lockReroll && hasPlan && (
            <button type="button" onClick={runSolve} className={btn}>
              {s.reroll}
            </button>
          )}
          {FLAGS.undoRedo && (hasPlan || doc.past.length > 0 || doc.future.length > 0) && (
            <>
              <button type="button" onClick={undo} disabled={doc.past.length === 0} className={btn}>
                {s.undo}
              </button>
              <button type="button" onClick={redo} disabled={doc.future.length === 0} className={btn}>
                {s.redo}
              </button>
            </>
          )}
          {FLAGS.export && hasPlan && (
            <>
              <button type="button" onClick={() => window.print()} className={btn}>
                {s.print}
              </button>
              <button type="button" onClick={exportPng} className={btn}>
                {s.png}
              </button>
            </>
          )}
        </div>

        {status && (
          <div data-plan-status="" data-state={status.state} data-run={String(status.run)} role="status" className="space-y-2 print:hidden">
            <p className="font-medium text-ink">{status.state === 'solving' ? s.solving : status.state === 'stale' ? s.stale : status.state === 'ok' ? (violations.length > 0 || unplaced.length > 0 ? s.changed : s.ok) : s.infeasible}</p>
            {status.state === 'infeasible' && (
              <ul className="space-y-2">
                {status.conflicts.map((c, i) => (
                  <li key={i} data-conflict="" data-kind={c.kind} className="rounded-md border-2 border-ink bg-surface px-3 py-2 text-sm text-ink">
                    <span className="font-semibold">{s.kindLabel[c.kind]}: </span>
                    {conflictText(c)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {FLAGS.wishes && status?.state === 'ok' && hasPlan && wishes.length > 0 && (
          <p data-wishes="" data-met={String(wishesMet)} data-total={String(wishes.length)} className="text-sm text-ink">
            {s.wishes(wishesMet, wishes.length)}
          </p>
        )}
        {violations.length > 0 && (
          <div className="rounded-md border-2 border-dashed border-ink px-3 py-2 print:hidden" aria-live="polite">
            <p className="text-sm font-semibold text-ink">{s.violationsTitle}</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-ink">
              {violations.map((v, i) => (
                <li key={i} data-violation="" data-kind={v.kind}>
                  {v.kind === 'together'
                    ? s.vTogether(name(v.guests[0]!), name(v.guests[1]!))
                    : v.kind === 'apart'
                      ? s.vApart(name(v.guests[0]!), name(v.guests[1]!))
                      : s.vLocked(name(v.guests[0]!))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Tegningen */}
      <section aria-labelledby={`${uid}-plan`} className="space-y-3">
        <h2 id={`${uid}-plan`} className="text-xl font-semibold text-ink">
          {s.planTitle}
        </h2>
        {FLAGS.dragDrop && hasPlan && <p className="text-sm text-muted print:hidden">{selected ? s.selected(name(selected)) : s.moveHint}</p>}
        {unplaced.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm print:hidden">
            <span className="text-muted">{s.unplaced}</span>
            {unplaced.map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={selected === g.id}
                onClick={() => setSelected(selected === g.id ? null : g.id)}
                className={`rounded-full border px-3 py-1 text-ink ${selected === g.id ? 'border-ink bg-lamp text-lamp-ink' : 'border-line bg-surface'}`}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}
        {tables.length === 0 ? (
          <p className="text-sm text-muted">{s.noTables}</p>
        ) : (
          <div className="flex flex-wrap justify-center gap-4">
            {tables.map((t, ti) => {
              const row = doc.plan?.[t.id] ?? [];
              return (
                <div key={t.id} data-table={String(ti + 1)} data-shape={t.shape} className="bp-table max-w-full rounded-lg border border-line bg-paper p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink">
                      {s.table(ti + 1)} <span className="font-normal text-muted">· {s.shapeName[t.shape]} · {s.seatsN(t.seats)}</span>
                    </h3>
                    <button
                      type="button"
                      data-remove=""
                      aria-label={s.removeTable(ti + 1)}
                      onClick={(e) => {
                        focusAfterRemove(e.currentTarget, '[data-table]', `${uid}-seats`);
                        removeTable(t.id);
                      }}
                      className={`${smallBtn} print:hidden`}
                    >
                      ×
                    </button>
                  </div>
                  <FitBox shape={t.shape} seats={t.seats}>
                    {(l) => (
                    <>
                      {l.table.kind === 'circle' ? (
                        <div
                          aria-hidden="true"
                          className="absolute rounded-full border border-line bg-surface"
                          style={{ left: l.table.cx - l.table.r, top: l.table.cy - l.table.r, width: l.table.r * 2, height: l.table.r * 2 }}
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className={`absolute ${t.shape === 'round' ? 'rounded-full' : 'rounded-md'} border border-line bg-surface`}
                          style={{ left: l.table.x, top: l.table.y, width: l.table.w, height: l.table.h }}
                        />
                      )}
                      {l.seats.map((p, i) => {
                        const raw = row[i] ?? null;
                        const g = raw && nameById.has(raw) ? raw : null;
                        const isLocked = g !== null && lockedSet.has(g);
                        const isSel = g !== null && selected === g;
                        const pos = { left: p.x - SEAT_W / 2, top: p.y - SEAT_H / 2, width: SEAT_W, height: SEAT_H };
                        return (
                          <div
                            key={i}
                            data-seat=""
                            data-tid={t.id}
                            data-idx={i}
                            data-empty={g ? undefined : ''}
                            data-locked={isLocked ? '' : undefined}
                            className={`absolute flex items-center overflow-hidden rounded-lg border ${
                              g
                                ? isSel
                                  ? 'border-ink bg-lamp text-lamp-ink'
                                  : isLocked
                                    ? 'border-2 border-ink bg-field text-ink'
                                    : 'border-muted bg-field text-ink'
                                : 'border-dashed border-line'
                            } ${drag && !g ? 'bg-surface' : ''}`}
                            style={pos}
                          >
                            {g ? (
                              <>
                                <button
                                  type="button"
                                  data-seat-name=""
                                  title={name(g)}
                                  onPointerDown={(e) => onNameDown(e, g)}
                                  onClick={() => onNameClick(g, t.id, i)}
                                  aria-pressed={FLAGS.dragDrop ? isSel : undefined}
                                  className={`block h-full min-w-0 flex-1 select-none truncate pl-2 pr-1 text-left text-[13px] font-medium leading-[38px] ${
                                    FLAGS.dragDrop && !isLocked ? 'cursor-grab touch-none' : ''
                                  }`}
                                >
                                  {name(g)}
                                </button>
                                {FLAGS.lockReroll && (
                                  <button
                                    type="button"
                                    aria-label={s.lock(name(g))}
                                    aria-pressed={isLocked}
                                    onClick={() => toggleLock(g)}
                                    className={`mr-0.5 flex h-7 w-6 shrink-0 items-center justify-center rounded ${isLocked ? 'text-ink' : 'text-muted'} hover:text-ink ${
                                      isLocked ? '' : 'print:hidden'
                                    }`}
                                  >
                                    <LockIcon closed={isLocked} />
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                aria-label={s.emptySeat(ti + 1, i + 1)}
                                onClick={() => onEmptyClick(t.id, i)}
                                disabled={!FLAGS.dragDrop || !selected}
                                className="h-full w-full text-xs text-muted print:hidden"
                              >
                                {s.free}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </>
                    )}
                  </FitBox>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {drag && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 rounded-lg border border-ink bg-lamp px-3 py-2 text-[13px] font-medium text-lamp-ink shadow-lg"
          style={{ left: drag.x + 8, top: drag.y + 8 }}
        >
          {name(drag.guest)}
        </div>
      )}
    </div>
  );
}
