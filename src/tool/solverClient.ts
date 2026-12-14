// Kører løseren i en Web Worker fra egen origin. Falder tilbage til hovedtråden, hvis workeren ikke kan startes.
import workerUrl from './solver.worker.ts?worker&url';
import { solve, type Problem, type SolveResult } from './bordplan';

interface TrustedTypesLike {
  createPolicy: (name: string, rules: { createScriptURL: (s: string) => string }) => { createScriptURL: (s: string) => unknown };
}

let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const pending = new Map<number, { problem: Problem; resolve: (r: SolveResult) => void }>();

function scriptUrl(url: string): string {
  const tt = (globalThis as unknown as { trustedTypes?: TrustedTypesLike }).trustedTypes;
  if (tt && typeof tt.createPolicy === 'function') {
    // Kun præcis workerens egen URL fra egen origin slipper igennem policyen.
    const expected = new URL(url, globalThis.location?.href).href;
    const policy = tt.createPolicy('bordplan-worker', {
      createScriptURL: (s) => {
        const u = new URL(s, globalThis.location?.href);
        if (u.href !== expected || u.origin !== globalThis.location?.origin) {
          throw new TypeError('Ugyldig worker-URL');
        }
        return u.href;
      },
    });
    return policy.createScriptURL(url) as string;
  }
  return url;
}

function failAll(): void {
  broken = true;
  worker?.terminate();
  worker = null;
  for (const [id, p] of pending) {
    pending.delete(id);
    p.resolve(solve(p.problem));
  }
}

function getWorker(): Worker | null {
  if (broken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(scriptUrl(workerUrl), { type: 'module', name: 'bordplan' });
    worker.onmessage = (e: MessageEvent<unknown>) => {
      // Kun svar fra egen origin med den forventede form behandles.
      if (e.origin && e.origin !== globalThis.location?.origin) return;
      const data = e.data as { id?: unknown; result?: unknown } | null;
      if (!data || typeof data !== 'object' || typeof data.id !== 'number' || !data.result || typeof data.result !== 'object') return;
      const p = pending.get(data.id);
      if (!p) return;
      pending.delete(data.id);
      p.resolve(data.result as SolveResult);
    };
    worker.onerror = () => failAll();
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
  if (!w) return Promise.resolve(solve(problem));
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, { problem, resolve });
    w.postMessage({ id, problem });
  });
}
