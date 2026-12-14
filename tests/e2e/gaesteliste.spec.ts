// Ctrl/Cmd+Enter i gæstelisten tilføjer listen; almindelig Enter giver en ny linje.
import { expect, test } from '@playwright/test';

test('Ctrl+Enter i gæstelisten tilføjer alle gæster og tømmer feltet', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('textbox', { name: 'Gæsteliste', exact: true });
  await list.fill('Anna');
  await list.press('Enter');
  await list.pressSequentially('Bo');
  await expect(list).toHaveValue('Anna\nBo');
  await expect(page.locator('[data-guest]')).toHaveCount(0);

  await list.press('Control+Enter');
  await expect(page.locator('[data-guest-name]')).toHaveText(['Anna', 'Bo']);
  await expect(list).toHaveValue('');
});

test('tilføjede gæster meldes høfligt til skærmlæsere med antal i alt', async ({ page }) => {
  await page.goto('/');
  const live = page.locator('[data-guests-added]');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await page.getByRole('textbox', { name: 'Gæsteliste', exact: true }).fill('Anna\nBo');
  await page.getByRole('button', { name: 'Tilføj listen' }).click();
  await expect(live).toHaveText('2 gæster tilføjet. 2 i alt.');
  const one = page.getByRole('textbox', { name: 'Gæst', exact: true });
  await one.fill('Carl');
  await one.press('Enter');
  await expect(live).toHaveText('1 gæst tilføjet. 3 i alt.');
});
