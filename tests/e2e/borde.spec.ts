// Ugyldigt antal pladser giver en synlig, tilgængelig fejl i stedet for at blive ignoreret.
import { expect, test } from '@playwright/test';

test('ugyldigt antal pladser viser en fejl og opretter intet bord', async ({ page }) => {
  await page.goto('/');
  const seats = page.getByRole('spinbutton', { name: 'Pladser', exact: true });
  await seats.fill('0');
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
  const error = page.locator('[data-seats-error]');
  await expect(error).toHaveText('Angiv et antal pladser fra 1 til 60.');
  await expect(error).toHaveAttribute('role', 'alert');
  await expect(seats).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-table]')).toHaveCount(0);

  await seats.fill('6');
  await expect(page.locator('[data-seats-error]')).toHaveCount(0);
  await seats.press('Enter');
  await expect(page.locator('[data-table]')).toHaveCount(1);
  await expect(seats).not.toHaveAttribute('aria-invalid', 'true');
});
