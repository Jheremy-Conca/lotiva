import { expect, test } from '@playwright/test';
import { ADMIN_SUR, entrar, menu } from './ayudas';

test('el modo oscuro se mantiene al recargar y al cambiar de pantalla', async ({ page }) => {
  await entrar(page, ADMIN_SUR);
  const html = page.locator('html');

  await page.getByRole('button', { name: 'Cambiar a modo oscuro' }).click();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
  await menu(page).getByRole('link', { name: 'Usuarios' }).click();
  await expect(page).toHaveURL(/\/usuarios/);
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Cambiar a modo claro' }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);
});

test.describe('en celular', () => {
  // Pantalla de un celular común (390 × 844), con toque.
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('el menú se abre, lleva a otra pantalla y se cierra', async ({ page }) => {
    await entrar(page, ADMIN_SUR);
    await expect(menu(page)).toBeHidden();

    await page.getByRole('button', { name: 'Abrir o cerrar el menú' }).click();
    await menu(page).getByRole('link', { name: 'Roles' }).click();
    await expect(page).toHaveURL(/\/roles/);
    await expect(page.getByRole('heading', { level: 1, name: 'Roles y permisos' })).toBeVisible();
    await expect(menu(page)).toBeHidden();
  });
});
