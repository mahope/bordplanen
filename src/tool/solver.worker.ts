// Web Worker: modtager et Problem, kører solve og sender resultatet tilbage. Intet netværk.
import { solve, type Problem, type SolveResult } from './bordplan';

interface Request {
  id: number;
  problem: Problem;
}

self.onmessage = (e: MessageEvent<unknown>) => {
  // Kun beskeder fra egen origin med den forventede form behandles.
  if (e.origin && e.origin !== self.location.origin) return;
  const data = e.data as Partial<Request> | null;
  if (!data || typeof data !== 'object' || typeof data.id !== 'number' || !data.problem || typeof data.problem !== 'object') return;
  const { id, problem } = data as Request;
  let result: SolveResult;
  try {
    result = solve(problem);
  } catch {
    result = { ok: false, conflicts: [{ kind: 'unsatisfiable', guests: [], message: 'Løseren fejlede.' }] };
  }
  (self as unknown as { postMessage: (m: unknown) => void }).postMessage({ id, result });
};
