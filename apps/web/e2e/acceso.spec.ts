import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, entrar, iniciarSesion } from './ayudas';

test('con una contraseña incorrecta no entra y avisa', async ({ page }) => {
  await iniciarSesion(page, ADMIN_NORTE, 'ClaveIncorrecta123');
  await expect(page.locator('[data-slot=alert]')).toBeVisible();
  await expect(page).toHaveURL(/\/iniciar-sesion/);
});

test('entra con la contraseña correcta y cierra sesión', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await expect(page).toHaveURL('/');

  await page.getByRole('button', { name: 'Mi cuenta' }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/iniciar-sesion/);

  // Sin sesión, las pantallas internas llevan de vuelta al inicio de sesión.
  await abrir(page, '/usuarios');
  await expect(page).toHaveURL(/\/iniciar-sesion/);
});
