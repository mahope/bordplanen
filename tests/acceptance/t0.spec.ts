// T0-acceptancetests (Playwright). Kontrakten står i SPEC.md. Kører i projekterne desktop og mobile.
import { expect, test } from '@playwright/test';
import { addGuest, addRule, addTable, open, pasteGuests, seating, solve } from './helpers';

test('T0-1: gæster indtastes en ad gangen eller indsættes som liste med én pr. linje', async ({ page }) => {
  await open(page);
  await addGuest(page, 'Anna');
  await expect(page.getByRole('textbox', { name: 'Gæst', exact: true })).toHaveValue('');
  // Enter i feltet tilføjer også.
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).fill('Bo');
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).press('Enter');
  // Et felt med kun mellemrum tilføjer ingen gæst.
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).fill('   ');
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).press('Enter');
  await pasteGuests(page, '  Carl  \n\nDitte\r\n\n  \nErik Ørsted\n');
  await expect(page.locator('[data-guest] [data-guest-name]')).toHaveText(['Anna', 'Bo', 'Carl', 'Ditte', 'Erik Ørsted']);
});

test('T0-1: navne vises som tekst, aldrig som HTML', async ({ page }) => {
  await open(page);
  const evil = '<img src=x onerror="window.__xss=1"><b>Fed</b>';
  await addGuest(page, evil);
  await pasteGuests(page, ['<script>window.__xss=2</script>']);
  await expect(page.locator('[data-guest] [data-guest-name]')).toHaveText([evil, '<script>window.__xss=2</script>']);
  await addTable(page, 'round', 4);
  expect(await solve(page)).toBe('ok');
  const where = await seating(page);
  expect(Object.keys(where).sort()).toEqual(['<script>window.__xss=2</script>', evil].sort());
  await expect(page.locator('[data-bordplan] img[src="x"]')).toHaveCount(0);
  await expect(page.locator('[data-bordplan] b', { hasText: /^Fed$/ })).toHaveCount(0);
  await expect(page.locator('[data-bordplan] script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test('T0-2: borde oprettes med form (rundt eller langt) og antal pladser', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-table]')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Form', exact: true }).locator('option')).toHaveText(['Rundt', 'Langt']);
  await addTable(page, 'round', 8);
  await addTable(page, 'long', 10);
  await addTable(page, 'round', 3);
  const tables = page.locator('[data-table]');
  await expect(tables).toHaveCount(3);
  await expect(tables.nth(0)).toHaveAttribute('data-table', '1');
  await expect(tables.nth(0)).toHaveAttribute('data-shape', 'round');
  await expect(tables.nth(0).locator('[data-seat]')).toHaveCount(8);
  await expect(tables.nth(1)).toHaveAttribute('data-table', '2');
  await expect(tables.nth(1)).toHaveAttribute('data-shape', 'long');
  await expect(tables.nth(1).locator('[data-seat]')).toHaveCount(10);
  await expect(tables.nth(2)).toHaveAttribute('data-shape', 'round');
  await expect(tables.nth(2).locator('[data-seat]')).toHaveCount(3);
  // Nye borde er tomme.
  await expect(page.locator('[data-seat][data-empty]')).toHaveCount(21);
});

test('T0-3: par, der skal sidde sammen, og par, der ikke må, overholdes i planen', async ({ page }) => {
  await open(page);
  const names = ['Anna', 'Bo', 'Carl', 'Ditte', 'Erik', 'Frida', 'Gorm', 'Hanne', 'Ib'];
  await pasteGuests(page, names);
  await addTable(page, 'round', 3);
  await addTable(page, 'round', 3);
  await addTable(page, 'long', 4);
  await addRule(page, 'Anna', 'Bo', 'together');
  await addRule(page, 'Bo', 'Carl', 'together');
  await addRule(page, 'Ditte', 'Erik', 'together');
  await addRule(page, 'Ditte', 'Frida', 'apart');
  await addRule(page, 'Erik', 'Gorm', 'apart');
  await addRule(page, 'Frida', 'Gorm', 'apart');
  const rules = page.locator('[data-rule]');
  await expect(rules).toHaveCount(6);
  await expect(rules.nth(0)).toHaveAttribute('data-kind', 'together');
  await expect(rules.nth(0)).toContainText('Anna');
  await expect(rules.nth(0)).toContainText('Bo');
  await expect(rules.nth(3)).toHaveAttribute('data-kind', 'apart');
  await expect(rules.nth(3)).toContainText('Ditte');
  await expect(rules.nth(3)).toContainText('Frida');

  expect(await solve(page)).toBe('ok');
  const at = await seating(page);
  expect(Object.keys(at).sort()).toEqual([...names].sort());
  expect(at.Anna).toBe(at.Bo);
  expect(at.Bo).toBe(at.Carl);
  expect(at.Ditte).toBe(at.Erik);
  expect(at.Ditte).not.toBe(at.Frida);
  expect(at.Erik).not.toBe(at.Gorm);
  expect(at.Frida).not.toBe(at.Gorm);
  await expect(page.locator('[data-conflict]')).toHaveCount(0);
});

test('T0-4: modstridende sammen/ikke-sammen-krav vises med navnene', async ({ page }) => {
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte']);
  await addTable(page, 'round', 4);
  await addTable(page, 'round', 4);
  await addRule(page, 'Anna', 'Bo', 'together');
  await addRule(page, 'Bo', 'Carl', 'together');
  await addRule(page, 'Anna', 'Carl', 'apart');
  expect(await solve(page)).toBe('infeasible');
  const conflicts = page.locator('[data-conflict]');
  expect(await conflicts.count()).toBeGreaterThan(0);
  const named = conflicts.filter({ hasText: 'Anna' }).filter({ hasText: 'Bo' }).filter({ hasText: 'Carl' });
  await expect(named.first()).toBeVisible();
  await expect(named.first()).not.toContainText('Ditte');
});

test('T0-4: for få pladser vises tydeligt', async ({ page }) => {
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte', 'Erik']);
  await addTable(page, 'long', 4);
  expect(await solve(page)).toBe('infeasible');
  const conflict = page.locator('[data-conflict]').first();
  await expect(conflict).toBeVisible();
  await expect(conflict).toHaveAttribute('data-kind', 'capacity');
  await expect(conflict).toContainText('5');
  await expect(conflict).toContainText('4');
});

test('T0-4: en gruppe, der er større end alle borde, vises med navnene', async ({ page }) => {
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl', 'Ditte']);
  await addTable(page, 'round', 2);
  await addTable(page, 'round', 2);
  await addRule(page, 'Anna', 'Bo', 'together');
  await addRule(page, 'Bo', 'Carl', 'together');
  expect(await solve(page)).toBe('infeasible');
  const named = page.locator('[data-conflict]').filter({ hasText: 'Anna' }).filter({ hasText: 'Bo' }).filter({ hasText: 'Carl' });
  await expect(named.first()).toBeVisible();
});

test('T0-4: en løsbar plan efter en umulig viser ingen konflikter', async ({ page }) => {
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl']);
  await addTable(page, 'round', 2);
  expect(await solve(page, 1)).toBe('infeasible');
  await addTable(page, 'long', 2);
  expect(await solve(page, 2)).toBe('ok');
  await expect(page.locator('[data-conflict]')).toHaveCount(0);
  expect(Object.keys(await seating(page)).sort()).toEqual(['Anna', 'Bo', 'Carl']);
});

test('T0-5: bordene tegnes med navnene ved pladserne, læsbart', async ({ page }) => {
  await open(page);
  const names = ['Margrethe', 'Frederik', 'Benedikte', 'Joachim', 'Isabella', 'Vincent', 'Josephine', 'Christian', 'Marie', 'Henrik', 'Athena', 'Felix'];
  await pasteGuests(page, names);
  await addTable(page, 'round', 6);
  await addTable(page, 'long', 6);
  await addTable(page, 'round', 4);
  expect(await solve(page)).toBe('ok');
  const at = await seating(page);
  expect(Object.keys(at).sort()).toEqual([...names].sort());

  const viewport = page.viewportSize();
  if (!viewport) throw new Error('ingen viewport');
  // Ingen vandret rulning af siden.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

  for (const table of await page.locator('[data-table]').all()) {
    const boxes: { name: string; x: number; y: number; w: number; h: number }[] = [];
    for (const el of await table.locator('[data-seat-name]').all()) {
      const name = ((await el.textContent()) ?? '').trim();
      if (!name) continue;
      await el.scrollIntoViewIfNeeded();
      await expect(el).toBeVisible();
      const b = await el.boundingBox();
      if (!b) throw new Error(`${name} har ingen boks`);
      expect(b.height, `${name} er høj nok til at læse`).toBeGreaterThanOrEqual(10);
      expect(b.x, `${name} starter inde i skærmen`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${name} slutter inde i skærmen`).toBeLessThanOrEqual(viewport.width + 1);
      const fontSize = await el.evaluate((n) => parseFloat(getComputedStyle(n).fontSize));
      expect(fontSize, `${name} har mindst 12px skrift`).toBeGreaterThanOrEqual(12);
      boxes.push({ name, x: b.x, y: b.y, w: b.width, h: b.height });
    }
    // Navne ved samme bord overlapper ikke hinanden (1px tolerance).
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]!;
        const q = boxes[j]!;
        const overlapX = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
        const overlapY = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
        expect(overlapX <= 1 || overlapY <= 1, `${p.name} og ${q.name} overlapper`).toBe(true);
      }
    }
  }
});

test('T0-6: 80 gæster og 10 borde løses på under to sekunder', async ({ page }) => {
  await open(page);
  const names = Array.from({ length: 80 }, (_, i) => `Gæst ${String(i + 1).padStart(2, '0')}`);
  await pasteGuests(page, names);
  for (let t = 0; t < 10; t++) await addTable(page, t % 2 === 0 ? 'round' : 'long', 8);
  // Fem grupper på tre og nogle ikke-sammen-krav. Løsbart: grupperne fylder 3 af 8 pladser ved hvert sit bord.
  for (let g = 0; g < 5; g++) {
    const a = names[g * 3]!;
    const b = names[g * 3 + 1]!;
    const c = names[g * 3 + 2]!;
    await addRule(page, a, b, 'together');
    await addRule(page, b, c, 'together');
  }
  await addRule(page, names[0]!, names[3]!, 'apart');
  await addRule(page, names[3]!, names[6]!, 'apart');
  await addRule(page, names[20]!, names[21]!, 'apart');
  await addRule(page, names[40]!, names[0]!, 'apart');

  const start = Date.now();
  await page.getByRole('button', { name: 'Find bordplan', exact: true }).click();
  await expect(page.locator('[data-plan-status]')).toHaveAttribute('data-state', 'ok', { timeout: 10_000 });
  const elapsed = Date.now() - start;
  expect(elapsed, `løsningen tog ${elapsed} ms`).toBeLessThan(2000);

  const at = await seating(page);
  expect(Object.keys(at)).toHaveLength(80);
  for (let g = 0; g < 5; g++) {
    expect(at[names[g * 3]!]).toBe(at[names[g * 3 + 1]!]);
    expect(at[names[g * 3 + 1]!]).toBe(at[names[g * 3 + 2]!]);
  }
  expect(at[names[0]!]).not.toBe(at[names[3]!]);
  expect(at[names[3]!]).not.toBe(at[names[6]!]);
  expect(at[names[20]!]).not.toBe(at[names[21]!]);
  expect(at[names[40]!]).not.toBe(at[names[0]!]);
  const perTable: Record<string, number> = {};
  for (const t of Object.values(at)) perTable[t] = (perTable[t] ?? 0) + 1;
  expect(Object.keys(perTable)).toHaveLength(10);
  for (const n of Object.values(perTable)) expect(n).toBe(8);
});

test('forbud: ingen netværkskald ud af huset, ingen cookies og ingen lagring', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1').origin;
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (new URL(u).origin !== origin) foreign.push(u);
  });
  await open(page);
  await pasteGuests(page, ['Anna', 'Bo', 'Carl']);
  await addTable(page, 'round', 4);
  await addRule(page, 'Anna', 'Bo', 'together');
  expect(await solve(page)).toBe('ok');
  expect(foreign).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
