import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, ADMIN_SUR, avisoBreve, entrar, unico, usarEmpresa } from './ayudas';

test('una empresa no ve los datos de otra en las pantallas', async ({ page }) => {
  // En Demo Norte se invita a una persona.
  const norte = page;
  await entrar(norte, ADMIN_NORTE);
  await usarEmpresa(norte, 'Demo Norte');
  await abrir(norte, '/usuarios');
  const nombre = `Solo Norte ${unico()}`;
  const correo = `e2e-norte-${unico()}@demo.test`;
  const invitacion = norte.locator('form', {
    has: norte.getByRole('button', { name: 'Enviar invitación' }),
  });
  await invitacion.getByLabel('Nombre').fill(nombre);
  await invitacion.getByLabel('Correo').fill(correo);
  await invitacion.getByLabel('Rol').click();
  await norte.getByRole('option', { name: 'Solo lectura' }).click();
  await invitacion.getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(avisoBreve(norte, correo)).toBeVisible();

  // El administrador de Demo Sur no la ve: ni en usuarios ni en auditoría.
  await page.context().clearCookies();
  const sur = page;
  await entrar(sur, ADMIN_SUR);
  await expect(sur.locator('[data-prueba=selector-empresa]')).toHaveCount(0);

  await abrir(sur, `/usuarios?busqueda=${encodeURIComponent(correo)}`);
  await expect(sur.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
  await expect(sur.getByText(correo)).toHaveCount(0);

  await abrir(sur, '/auditoria');
  await expect(sur.getByRole('heading', { level: 1, name: 'Auditoría' })).toBeVisible();
  await expect(sur.getByText(nombre)).toHaveCount(0);

  // Y sus datos de empresa son los de Demo Sur.
  await abrir(sur, '/empresa');
  await expect(sur.getByLabel('RUC (no se puede cambiar)')).toHaveValue('20000000002');
});
