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
