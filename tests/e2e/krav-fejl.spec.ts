// En fejl ved Tilføj krav forsvinder, når brugeren ændrer sit valg, så den ikke står forældet tilbage.
import { expect, test } from '@playwright/test';

test('krav-fejlen ryddes, når gæst eller krav ændres', async ({ page }) => {
  await page.goto('/');
  const guest = page.getByRole('textbox', { name: 'Gæst', exact: true });
  for (const n of ['Anna', 'Bo', 'Carl']) {
    await guest.fill(n);
    await guest.press('Enter');
  }
  const a = page.getByRole('combobox', { name: 'Gæst A', exact: true });
  const b = page.getByRole('combobox', { name: 'Gæst B', exact: true });
  const kind = page.getByRole('combobox', { name: 'Krav', exact: true });
  const add = page.getByRole('button', { name: 'Tilføj krav', exact: true });

  await a.selectOption({ label: 'Bo' });
  await b.selectOption({ label: 'Bo' });
  await add.click();
  await expect(page.getByRole('alert')).toHaveText('Vælg to forskellige gæster.');
  await b.selectOption({ label: 'Carl' });
  await expect(page.getByRole('alert')).toHaveCount(0);

  await add.click();
  await expect(page.locator('[data-rule]')).toHaveCount(1);
  await add.click();
  await expect(page.getByRole('alert')).toHaveText('Kravet findes allerede.');
  await kind.selectOption('apart');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await add.click();
  await expect(page.locator('[data-rule]')).toHaveCount(2);
});
