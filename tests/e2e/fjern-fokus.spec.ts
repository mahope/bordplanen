// Når man fjerner en gæst, et krav eller et bord, lander fokus et forudsigeligt sted (WCAG 2.4.3).
import { expect, test } from '@playwright/test';

test('fokus flytter til næste fjern-knap eller et felt, når noget fjernes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Gæsteliste', exact: true }).fill('Anna\nBo\nCarl');
  await page.getByRole('button', { name: 'Tilføj listen', exact: true }).click();

  // Gæster: næste, så forrige, så gæstefeltet.
  await page.getByRole('button', { name: 'Fjern Bo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fjern Carl', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Fjern Carl', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fjern Anna', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Fjern Anna', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Gæst', exact: true })).toBeFocused();

  // Krav: det sidste krav sender fokus til "Gæst A".
  await page.getByRole('textbox', { name: 'Gæsteliste', exact: true }).fill('Dina\nEsben');
  await page.getByRole('button', { name: 'Tilføj listen', exact: true }).click();
  await page.getByRole('button', { name: 'Tilføj krav', exact: true }).click();
  await page.getByRole('button', { name: /^Fjern krav:/ }).click();
  await expect(page.getByRole('combobox', { name: 'Gæst A', exact: true })).toBeFocused();

  // Borde: næste bord, så feltet for pladser.
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
  await page.getByRole('button', { name: 'Tilføj bord', exact: true }).click();
  await page.getByRole('button', { name: 'Fjern bord 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fjern bord 1', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Fjern bord 1', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Pladser', exact: true })).toBeFocused();
});
