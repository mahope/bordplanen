// Kører løseren i en Web Worker fra egen origin. Falder tilbage til hovedtråden, hvis workeren ikke kan startes.
import SolverWorker from './solver.worker.ts?worker';
import solverWorkerUrl from './solver.worker.ts?worker&url';
import { solve, type Problem, type SolveResult } from './bordplan';

interface TrustedTypesLike {
  createPolicy: (name: string, rules: { createScriptURL: (s: string) => string }) => { createScriptURL: (s: string) => unknown };
}

let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const pending = new Map<number, { problem: Problem; resolve: (r: SolveResult) => void }>();

// Under `require-trusted-types-for 'script'` får Worker-konstruktøren en almindelig URL; en
// default-policy lader kun præcis løserens egen worker-URL (samme fil, som Vite bygger) slippe igennem.
function installWorkerPolicy(): void {
  const tt = (globalThis as unknown as { trustedTypes?: TrustedTypesLike }).trustedTypes;
  if (!tt || typeof tt.createPolicy !== 'function') return;
  try {
    tt.createPolicy('default', {
      createScriptURL: (s) => {
        const loc = globalThis.location;
        if (!loc) throw new TypeError('Ugyldig worker-URL');
        const u = new URL(s, loc.href);
        const allowed = new URL(solverWorkerUrl, loc.href);
        // Kun http(s) fra egen origin og kun den ene, kendte worker-fil; alt andet afvises.
        if (
          (u.protocol !== 'https:' && u.protocol !== 'http:') ||
          u.origin !== loc.origin ||
          allowed.origin !== loc.origin ||
          u.href !== allowed.href
        ) {
          throw new TypeError('Ugyldig worker-URL');
        }
        return u.href;
      },
    });
  } catch {
    // En default-policy findes allerede; så afgør den.
  }
}

/** Løs på hovedtråden; en fejl i løseren bliver til en forklaring i stedet for et hængende løfte. */
function solveSafe(problem: Problem): SolveResult {
  try {
    return solve(problem);
  } catch {
    return { ok: false, conflicts: [{ kind: 'unsatisfiable', guests: [], message: 'Løseren fejlede.' }] };
  }
}

function failAll(): void {
  broken = true;
  worker?.terminate();
  worker = null;
  for (const [id, p] of pending) {
    pending.delete(id);
    p.resolve(solveSafe(p.problem));
  }
}

function getWorker(): Worker | null {
  if (broken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    installWorkerPolicy();
    worker = new SolverWorker({ name: 'bordplan' });
    worker.onmessage = (e: MessageEvent<unknown>) => {
      // Kun svar fra egen origin med den forventede form behandles.
      if (e.origin && e.origin !== globalThis.location?.origin) return;
      const data = e.data as { id?: unknown; result?: unknown } | null;
      // Et svar uden kendt id kan ikke kobles til en forespørgsel: opgiv workeren, så intet løfte hænger.
      if (!data || typeof data !== 'object' || typeof data.id !== 'number') {
        failAll();
        return;
      }
      const p = pending.get(data.id);
      // Et svar på en ukendt forespørgsel betyder, at workeren er ude af trit: opgiv den, så intet løfte hænger.
      if (!p) {
        failAll();
        return;
      }
      pending.delete(data.id);
      // Et svar i forkert form løses i stedet på hovedtråden.
      if (!data.result || typeof data.result !== 'object') p.resolve(solveSafe(p.problem));
      else p.resolve(data.result as SolveResult);
    };
    worker.onerror = () => failAll();
    worker.onmessageerror = () => failAll();
  } catch {
    broken = true;
    worker = null;
  }
  return worker;
}

/** Start workeren i forvejen, så første løsning ikke venter på opstart. */
export function warmUp(): void {
  getWorker();
}

export function solveAsync(problem: Problem): Promise<SolveResult> {
  const w = getWorker();
  if (!w) return Promise.resolve(solveSafe(problem));
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, { problem, resolve });
    w.postMessage({ id, problem });
  });
}
