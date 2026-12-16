// Gæsterne fordeles jævnt på bordene, når krav og ønsker ikke kræver andet (fundet 14/12-2026:
// 10 gæster ved to borde à 8 pladser endte som 8 og 2).
import { expect, test } from '@playwright/test';
import { addTable, open, pasteGuests, seating, solve } from '../acceptance/helpers';

/** Antal gæster ved hvert bord i den viste plan, i bordenes rækkefølge. */
async function perTable(page: Parameters<typeof seating>[0], tables: number): Promise<number[]> {
  const where = await seating(page);
  const counts = new Array<number>(tables).fill(0);
  for (const table of Object.values(where)) counts[Number(table) - 1]!++;
  return counts;
}

test('10 gæster ved to borde à 8 pladser sidder 5 og 5, også ved ny plan', async ({ page }) => {
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte', 'Erik', 'Frida', 'Gorm', 'Hanne', 'Ib', 'Jonas']);
  await addTable(page, 'round', 8);
  await addTable(page, 'round', 8);
  expect(await solve(page)).toBe('ok');
  expect(await perTable(page, 2)).toEqual([5, 5]);
  for (const run of [2, 3]) {
    await page.getByRole('button', { name: 'Ny plan', exact: true }).click();
    await expect(page.locator('[data-plan-status]')).toHaveAttribute('data-run', String(run), { timeout: 10_000 });
    expect(await perTable(page, 2)).toEqual([5, 5]);
  }
});

test('ulige borde (6 og 10 pladser) fyldes i forhold til pladserne', async ({ page }) => {
  await open(page);
  await pasteGuests(page, Array.from({ length: 12 }, (_, i) => `Gæst ${i + 1}`));
  await addTable(page, 'round', 6);
  await addTable(page, 'long', 10);
  expect(await solve(page)).toBe('ok');
  const [small, large] = await perTable(page, 2);
  expect(small! + large!).toBe(12);
  expect([4, 5]).toContain(small);
  expect([7, 8]).toContain(large);
});
