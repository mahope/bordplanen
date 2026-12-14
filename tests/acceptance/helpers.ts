// Fælles hjælpere til Playwright-acceptancetestene. Importerer kun @playwright/test.
// UI-kontrakten (labels, data-attributter) står i SPEC.md, afsnit "UI-kontrakt".
import { expect, type Page } from '@playwright/test';

export type Shape = 'round' | 'long';

export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-bordplan]')).toBeVisible();
}

/** Flag fra data-flags på værktøjets rod, fx ["dragDrop","lockReroll"]. */
export async function flags(page: Page): Promise<string[]> {
  const raw = (await page.locator('[data-bordplan]').getAttribute('data-flags')) ?? '';
  return raw.split(/\s+/).filter(Boolean);
}

export async function addGuest(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Tilføj gæst', exact: true }).click();
}

export async function pasteGuests(page: Page, names: string[] | string): Promise<void> {
  const text = Array.isArray(names) ? names.join('\n') : names;
  await page.getByRole('textbox', { name: 'Gæsteliste', exact: true }).fill(text);
  await page.getByRole('button', { name: 'Tilføj listen', exact: true }).click();
}

export async function addTable(page: Page, shape: Shape, seats: number): Promise<void> {
  await page.getByRole('combobox', { name: 'Form', exact: true }).selectOption(shape);
  await page.getByRole('spinbutton', { name: 'Pladser', exact: true }).fill(String(seats));
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
}

export type Kind = 'together' | 'apart' | 'wish';

export async function addRule(page: Page, a: string, b: string, kind: Kind): Promise<void> {
  await page.getByRole('combobox', { name: 'Gæst A', exact: true }).selectOption({ label: a });
  await page.getByRole('combobox', { name: 'Gæst B', exact: true }).selectOption({ label: b });
  await page.getByRole('combobox', { name: 'Krav', exact: true }).selectOption(kind);
  await page.getByRole('button', { name: 'Tilføj krav', exact: true }).click();
}

/** Klikker "Find bordplan" og venter, til kørsel nr. `run` er færdig. */
export async function solve(page: Page, run = 1): Promise<string> {
  await page.getByRole('button', { name: 'Find bordplan', exact: true }).click();
  const status = page.locator('[data-plan-status]');
  await expect(status).toHaveAttribute('data-run', String(run), { timeout: 10_000 });
  return (await status.getAttribute('data-state')) ?? '';
}

/** Hvem sidder ved hvilket bord: navn -> data-table. Fejler, hvis et navn står to steder. */
export async function seating(page: Page): Promise<Record<string, string>> {
  const pairs = await page.evaluate(() => {
    const out: [string, string][] = [];
    document.querySelectorAll('[data-table]').forEach((t) => {
      t.querySelectorAll('[data-seat] [data-seat-name]').forEach((n) => {
        const name = (n.textContent ?? '').trim();
        if (name) out.push([name, t.getAttribute('data-table') ?? '']);
      });
    });
    return out;
  });
  const map: Record<string, string> = {};
  for (const [name, table] of pairs) {
    expect(map[name], `${name} står kun ét sted i planen`).toBeUndefined();
    map[name] = table;
  }
  return map;
}

/** Trækker gæsten `name` hen på `target` med musen i små skridt (virker med pointer- og HTML5-dnd). */
export async function dragGuestTo(page: Page, name: string, target: ReturnType<Page['locator']>): Promise<void> {
  const source = page.locator('[data-seat-name]').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });
  await source.hover();
  const from = await source.boundingBox();
  if (!from) throw new Error(`kan ikke finde ${name}`);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 6, from.y + from.height / 2 + 6, { steps: 4 });
  await page.mouse.move(from.x + from.width / 2 + 14, from.y + from.height / 2 + 14, { steps: 4 });
  await target.hover();
  const to = await target.boundingBox();
  if (!to) throw new Error('kan ikke finde målet');
  await page.mouse.move(to.x + to.width / 2 + 2, to.y + to.height / 2 + 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
}

/** En tom plads ved bordet `table`. */
export function emptySeatAt(page: Page, table: string) {
  return page.locator(`[data-table="${table}"] [data-seat][data-empty]`).first();
}
