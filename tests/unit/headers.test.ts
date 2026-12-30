import { expect, test } from 'vitest';
import headers from '../../public/_headers?raw';

// Reglen rammer også svar på filer, der mangler, og et forkert svar blev liggende i browseren.
test('_headers sætter ikke langtidscache', () => {
  expect(headers).toContain('Content-Security-Policy');
  expect(headers).not.toMatch(/^\s*Cache-Control:/im);
});
