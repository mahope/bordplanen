// Checks the fixed frame. Kept in every tool; the night's own tests go in tests/acceptance/.
import { expect, test } from '@playwright/test';

test('rammen har AI-mærke, skifteseddel, privatliv og misbrugsknap', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-shipbymorning-ai]')).toBeVisible();
  const footer = page.locator('[data-shipbymorning-footer]');
  await expect(footer).toContainText('Bygget af Ship by Morning, en AI-fabrik.');
  await expect(footer).toContainText('julekalender med fire låger');
  await expect(footer.getByRole('link', { name: 'Se koden' })).toHaveAttribute('href', /^https:\/\//);
  await expect(footer.getByRole('link', { name: 'Læs hvordan det blev bygget' })).toHaveAttribute('href', /^https:\/\//);
  const report = page.locator('[data-shipbymorning-report]');
  await expect(report).toHaveAttribute('href', /^mailto:/);
  const privacy = page.locator('[data-shipbymorning-privacy]');
  await privacy.locator('summary').click();
  await expect(privacy).toContainText('Ingen cookies');
});

test('sætter ingen cookies og bruger ingen lagring ved indlæsning', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).fill('Hej med dig');
  await page.getByRole('textbox', { name: 'Gæst', exact: true }).press('Enter');
  await expect(page.locator('[data-guest] [data-guest-name]')).toHaveText(['Hej med dig']);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('sprogskift skifter rammen til engelsk', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Built by Ship by Morning, an AI factory.');
  await expect(page.locator('[data-shipbymorning-footer]')).toContainText('Advent calendar with four doors');
});

test('eksempelværktøjet tæller ord', async ({ page }) => {
  await page.goto('/');
  // Eksempelværktøjet er erstattet af bordplanen; tjekker at værktøjet tager imod input.
  const guest = page.getByRole('textbox', { name: 'Gæst', exact: true });
  for (const name of ['Det', 'er', 'nat.', 'Fabrikken', 'bygger.']) {
    await guest.fill(name);
    await guest.press('Enter');
  }
  await expect(page.locator('[data-guest] [data-guest-name]')).toHaveCount(5);
});
