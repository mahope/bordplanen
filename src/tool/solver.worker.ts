// Web Worker: modtager et Problem, kører solve og sender resultatet tilbage. Intet netværk.
import { solve, type Problem, type SolveResult } from './bordplan';

interface Request {
  id: number;
  problem: Problem;
}

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, problem } = e.data;
  let result: SolveResult;
  try {
    result = solve(problem);
  } catch {
    result = { ok: false, conflicts: [{ kind: 'unsatisfiable', guests: [], message: 'Løseren fejlede.' }] };
  }
  (self as unknown as { postMessage: (m: unknown) => void }).postMessage({ id, result });
};
