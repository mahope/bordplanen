// T1- og T2-acceptancetests (Playwright). Hver test springes over, hvis dens feature-flag
// ikke står i data-flags på [data-bordplan] (se SPEC.md, "Feature-flag").
import { expect, test, type Page } from '@playwright/test';
import { addRule, addTable, dragGuestTo, emptySeatAt, flags, open, pasteGuests, seating, solve } from './helpers';

/** Anna+Bo skal sammen, Carl+Ditte skal sammen, to runde borde med 3 pladser: én tom plads ved hvert bord. */
async function twoPairs(page: Page): Promise<Record<string, string>> {
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte']);
  await addTable(page, 'round', 3);
  await addTable(page, 'round', 3);
  await addRule(page, 'Anna', 'Bo', 'together');
  await addRule(page, 'Carl', 'Ditte', 'together');
  expect(await solve(page)).toBe('ok');
  const at = await seating(page);
  expect(at.Anna).toBe(at.Bo);
  expect(at.Carl).toBe(at.Ditte);
  expect(at.Anna).not.toBe(at.Carl);
  return at;
}

test('T1-1: træk en gæst til en anden plads og se med det samme, at et krav brydes', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('dragDrop'), 'flag dragDrop er slået fra');
  const before = await twoPairs(page);
  await expect(page.locator('[data-violation]')).toHaveCount(0);

  const other = before.Carl!;
  await dragGuestTo(page, 'Anna', emptySeatAt(page, other));

  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(other);
  const after = await seating(page);
  expect(after.Bo).toBe(before.Bo);
  expect(after.Carl).toBe(other);
  const broken = page.locator('[data-violation]').filter({ hasText: 'Anna' }).filter({ hasText: 'Bo' });
  await expect(broken.first()).toBeVisible({ timeout: 1000 });
  await expect(broken.first()).toHaveAttribute('data-kind', 'together');
});

test('T1-1: at trække på en optaget plads bytter de to gæster', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('dragDrop'), 'flag dragDrop er slået fra');
  const before = await twoPairs(page);
  const carlSeat = page.locator('[data-seat]').filter({ has: page.locator('[data-seat-name]', { hasText: /^\s*Carl\s*$/ }) });
  await dragGuestTo(page, 'Anna', carlSeat);
  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(before.Carl);
  const after = await seating(page);
  expect(after.Carl).toBe(before.Anna);
  expect(Object.keys(after)).toHaveLength(4);
  await expect(page.locator('[data-violation]').filter({ hasText: 'Carl' }).filter({ hasText: 'Ditte' }).first()).toBeVisible();
});

test('T1-2: en låst gæst bliver ved sit bord, når man beder om en ny plan', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('lockReroll'), 'flag lockReroll er slået fra');
  const names = ['Anna', 'Bo', 'Carl', 'Ditte', 'Erik', 'Frida'];
  await pasteGuests(page, names);
  await addTable(page, 'round', 2);
  await addTable(page, 'round', 2);
  await addTable(page, 'long', 2);
  await addRule(page, 'Bo', 'Carl', 'apart');
  expect(await solve(page)).toBe('ok');
  const first = await seating(page);
  const lock = page.getByRole('button', { name: 'Lås Anna', exact: true });
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-seat][data-locked]')).toHaveCount(1);
  for (let run = 2; run <= 5; run++) {
    await page.getByRole('button', { name: 'Ny plan', exact: true }).click();
    await expect(page.locator('[data-plan-status]')).toHaveAttribute('data-run', String(run), { timeout: 10_000 });
    await expect(page.locator('[data-plan-status]')).toHaveAttribute('data-state', 'ok');
    const at = await seating(page);
    expect(Object.keys(at).sort()).toEqual([...names].sort());
    expect(at.Anna).toBe(first.Anna);
    expect(at.Bo).not.toBe(at.Carl);
  }
  // Låsen kan slås fra igen.
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-seat][data-locked]')).toHaveCount(0);
});

test('T1-2: en gæst, der er flyttet og låst, bliver på den nye plads ved ny plan', async ({ page }) => {
  await open(page);
  const f = await flags(page);
  test.skip(!f.includes('lockReroll') || !f.includes('dragDrop'), 'kræver lockReroll og dragDrop');
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte', 'Erik', 'Frida']);
  await addTable(page, 'round', 3);
  await addTable(page, 'round', 3);
  await addTable(page, 'round', 3);
  expect(await solve(page)).toBe('ok');
  const before = await seating(page);
  const target = ['1', '2', '3'].find((t) => t !== before.Anna && Object.values(before).filter((x) => x === t).length < 3)!;
  await dragGuestTo(page, 'Anna', emptySeatAt(page, target));
  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(target);
  await page.getByRole('button', { name: 'Lås Anna', exact: true }).click();
  await page.getByRole('button', { name: 'Ny plan', exact: true }).click();
  await expect(page.locator('[data-plan-status]')).toHaveAttribute('data-run', '2', { timeout: 10_000 });
  expect((await seating(page)).Anna).toBe(target);
});

test('T1-3: planen kan hentes som PNG', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('export'), 'flag export er slået fra');
  await pasteGuests(page, ['Anna', 'Bo', 'Carl']);
  await addTable(page, 'round', 4);
  expect(await solve(page)).toBe('ok');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Hent PNG', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.png$/i);
  const chunks: Uint8Array[] = [];
  for await (const c of await download.createReadStream()) chunks.push(c as Uint8Array);
  const bytes = chunks.flatMap((c) => Array.from(c));
  expect(bytes.slice(0, 8)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(bytes.length).toBeGreaterThan(1000);
});

test('T1-3: printvisningen viser kun planen', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('export'), 'flag export er slået fra');
  await pasteGuests(page, ['Anna', 'Bo', 'Carl']);
  await addTable(page, 'round', 4);
  await addTable(page, 'long', 4);
  expect(await solve(page)).toBe('ok');
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-table]')).toHaveCount(2);
  await expect(page.locator('[data-table]').first()).toBeVisible();
  for (const n of ['Anna', 'Bo', 'Carl']) {
    await expect(page.locator('[data-seat-name]').filter({ hasText: new RegExp(`^\\s*${n}\\s*$`) })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Find bordplan', exact: true })).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Gæsteliste', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeHidden();
});

test('T2-1: ønsker er bløde krav, og planen viser hvor mange der er opfyldt', async ({ page }) => {
  await open(page);
  test.skip(!(await flags(page)).includes('wishes'), 'flag wishes er slået fra');
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte']);
  await addTable(page, 'round', 2);
  await addTable(page, 'round', 2);
  await addRule(page, 'Anna', 'Bo', 'wish');
  await addRule(page, 'Carl', 'Ditte', 'wish');
  await addRule(page, 'Anna', 'Carl', 'wish');
  await expect(page.locator('[data-rule][data-kind="wish"]')).toHaveCount(3);
  expect(await solve(page)).toBe('ok');
  // Højst to af de tre ønsker kan opfyldes (to borde med to pladser).
  await expect(page.locator('[data-wishes]')).toHaveAttribute('data-met', '2');
  await expect(page.locator('[data-wishes]')).toHaveAttribute('data-total', '3');
  await expect(page.locator('[data-wishes]')).toContainText('2 af 3');
});

test('T2-2: fortryd og gentag en flytning', async ({ page }) => {
  await open(page);
  const f = await flags(page);
  test.skip(!f.includes('undoRedo') || !f.includes('dragDrop'), 'kræver undoRedo og dragDrop');
  const before = await twoPairs(page);
  const other = before.Carl!;
  await dragGuestTo(page, 'Anna', emptySeatAt(page, other));
  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(other);
  await page.getByRole('button', { name: 'Fortryd', exact: true }).click();
  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(before.Anna);
  await expect(page.locator('[data-violation]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gentag', exact: true }).click();
  await expect.poll(async () => (await seating(page)).Anna, { timeout: 1000 }).toBe(other);
});
