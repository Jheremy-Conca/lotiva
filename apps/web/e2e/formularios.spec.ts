import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, entrar, errorDelCampo, usarEmpresa } from './ayudas';

test('los formularios marcan el campo con error y no envían', async ({ page }) => {
  // Inicio de sesión
  await abrir(page, '/iniciar-sesion');
  await page.getByLabel('Correo').fill('no-es-un-correo');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(await errorDelCampo(page.getByLabel('Correo'))).toBeVisible();
  await expect(await errorDelCampo(page.getByLabel('Contraseña'))).toHaveText(
    'Escribe tu contraseña',
  );
  await expect(page).toHaveURL(/\/iniciar-sesion/);

  // Invitación vacía
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/usuarios');
  const invitacion = page.locator('form', {
    has: page.getByRole('button', { name: 'Enviar invitación' }),
  });
  await invitacion.getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(await errorDelCampo(invitacion.getByLabel('Nombre'))).toBeVisible();
  await expect(await errorDelCampo(invitacion.getByLabel('Correo'))).toBeVisible();

  // Auditoría: fechas al revés
  await abrir(page, '/auditoria');
  await page.getByLabel('Desde').fill('2026-12-20');
  await page.getByLabel('Hasta').fill('2026-12-01');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(await errorDelCampo(page.getByLabel('Hasta'))).toHaveText(
    'La fecha inicial no puede ser posterior a la final',
  );
  await expect(page).toHaveURL(/\/auditoria$/);

  // Crear contraseña (con sesión): no coinciden
  await abrir(page, '/crear-contrasena');
  await page.getByLabel('Contraseña nueva').fill('Clave12345678');
  await page.getByLabel('Repetir contraseña').fill('Otra12345678');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(await errorDelCampo(page.getByLabel('Repetir contraseña'))).toHaveText(
    'Las contraseñas no coinciden',
  );
});
