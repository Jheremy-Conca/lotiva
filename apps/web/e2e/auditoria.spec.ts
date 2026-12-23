import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, avisoBreve, entrar, unico, usarEmpresa } from './ayudas';

test('registra un cambio y lo encuentra con los filtros', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');

  // Generar un cambio propio: renombrar y volver al nombre original.
  await abrir(page, '/empresa');
  const nombre = page.getByLabel('Nombre comercial');
  const original = await nombre.inputValue();
  const temporal = `Demo Norte ${unico()}`;
  await nombre.fill(temporal);
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(avisoBreve(page, /guardad/i)).toBeVisible();
  await nombre.fill(original);
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByRole('button', { name: 'Guardar datos' })).toBeDisabled();

  await abrir(page, '/auditoria');
  await page.getByLabel('Tipo').click();
  await page.getByRole('option', { name: 'Datos de la empresa' }).click();
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page).toHaveURL(/tipo=editar_empresa/);

  const filas = page.getByRole('row').filter({ has: page.getByRole('cell') });
  await expect(filas.filter({ hasText: temporal }).first()).toBeVisible();
  for (const fila of await filas.all()) {
    await expect(fila).toContainText('Datos de la empresa');
  }

  // Otro tipo no muestra ese cambio
  await page.getByLabel('Tipo').click();
  await page.getByRole('option', { name: 'Logo' }).click();
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page).toHaveURL(/tipo=cambiar_logo/);
  await expect(page.getByText(temporal)).toHaveCount(0);

  await page.getByRole('button', { name: 'Limpiar' }).click();
  await expect(page).toHaveURL(/\/auditoria$/);
});
