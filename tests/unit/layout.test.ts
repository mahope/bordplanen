// Geometrien bag tegningen (T0-5): pladsboksene må aldrig overlappe hinanden, skal ligge
// inden for tegningens ramme, og der skal være præcis én plads pr. stol.
import { describe, test, expect } from 'vitest';
import { tableLayout, columnLayout, SEAT_W, SEAT_H, type TableLayout } from '../../src/tool/layout';

function assertSane(l: TableLayout, n: number): void {
  expect(l.seats).toHaveLength(n);
  expect(l.width).toBeGreaterThan(0);
  expect(l.height).toBeGreaterThan(0);
  for (const s of l.seats) {
    expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
    expect(s.x - SEAT_W / 2).toBeGreaterThanOrEqual(-1e-6);
    expect(s.y - SEAT_H / 2).toBeGreaterThanOrEqual(-1e-6);
    expect(s.x + SEAT_W / 2).toBeLessThanOrEqual(l.width + 1e-6);
    expect(s.y + SEAT_H / 2).toBeLessThanOrEqual(l.height + 1e-6);
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = l.seats[i]!;
      const b = l.seats[j]!;
      const overlap = Math.abs(a.x - b.x) < SEAT_W && Math.abs(a.y - b.y) < SEAT_H;
      expect(overlap, `plads ${i} og ${j} overlapper`).toBe(false);
    }
  }
}

describe('tableLayout', () => {
  test.each(Array.from({ length: 24 }, (_, i) => i + 1))('rundt bord med %i pladser', (n) => {
    const l = tableLayout('round', n);
    assertSane(l, n);
    expect(l.table.kind).toBe('circle');
  });

  test.each(Array.from({ length: 24 }, (_, i) => i + 1))('langt bord med %i pladser', (n) => {
    const l = tableLayout('long', n);
    assertSane(l, n);
    expect(l.table.kind).toBe('rect');
  });

  test.each(Array.from({ length: 24 }, (_, i) => i + 1))('smal søjle med %i pladser', (n) => {
    assertSane(columnLayout(n), n);
  });

  test('samme form og antal giver samme tegning', () => {
    expect(tableLayout('round', 8)).toBe(tableLayout('round', 8));
    expect(tableLayout('long', 8)).not.toBe(tableLayout('round', 8));
  });
});
