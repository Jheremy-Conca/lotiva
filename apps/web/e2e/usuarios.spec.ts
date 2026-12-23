import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, avisoBreve, entrar, unico, usarEmpresa } from './ayudas';

test('el administrador invita, cambia el rol y desactiva con confirmación', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/usuarios');

  const correo = `e2e-${unico()}@demo.test`;
  const invitacion = page.locator('form', {
    has: page.getByRole('button', { name: 'Enviar invitación' }),
  });
  await invitacion.getByLabel('Nombre').fill('Persona de Prueba');
  await invitacion.getByLabel('Correo').fill(correo);
  await invitacion.getByLabel('Rol').click();
  await page.getByRole('option', { name: 'Solo lectura' }).click();
  await invitacion.getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(avisoBreve(page, correo)).toBeVisible();
  await expect(invitacion.getByLabel('Correo')).toHaveValue('');

  await page.getByLabel('Buscar por nombre o correo').fill(correo);
  await page.getByRole('button', { name: 'Buscar' }).click();
  const fila = page.getByRole('row', { name: new RegExp(correo) });
  await expect(fila).toContainText('Activo');

  // Cambiar el rol
  await fila.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Vendedor' }).click();
  await fila.getByRole('button', { name: 'Guardar' }).click();
  await expect(avisoBreve(page, /rol/i)).toBeVisible();
  await expect(fila.getByRole('button', { name: 'Guardar' })).toHaveCount(0);

  // Desactivar: cancelar no cambia nada
  await fila.getByRole('button', { name: 'Desactivar' }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText('¿Desactivar a Persona de Prueba?');
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(fila).toContainText('Activo');

  // Confirmar sí desactiva
  await fila.getByRole('button', { name: 'Desactivar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, desactivar' }).click();
  await expect(fila).toContainText('Desactivado');
  await expect(fila.getByRole('button', { name: 'Reactivar' })).toBeVisible();
});
