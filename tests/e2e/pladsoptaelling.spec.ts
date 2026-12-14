// Bord-sektionen viser antal gæster mod antal pladser, så man ser manglende pladser før løsningen.
import { expect, test } from '@playwright/test';

test('optællingen viser gæster, pladser og hvor mange pladser der mangler', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-seat-count]')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Gæsteliste', exact: true }).fill('Anna\nBo\nCarl');
  await page.getByRole('button', { name: 'Tilføj listen', exact: true }).click();
  const seats = page.getByRole('spinbutton', { name: 'Pladser', exact: true });
  await seats.fill('2');
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
  const count = page.locator('[data-seat-count]');
  await expect(count).toHaveText('3 gæster og 2 pladser i alt. Der mangler 1 plads.');
  await seats.fill('1');
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
  await expect(count).toHaveText('3 gæster og 3 pladser i alt.');
});
