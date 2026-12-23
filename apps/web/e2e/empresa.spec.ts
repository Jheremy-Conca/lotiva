import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  avisoBreve,
  empresaActiva,
  entrar,
  unico,
  usarEmpresa,
} from './ayudas';

const archivo = (nombre: string) => fileURLToPath(new URL(`archivos/${nombre}`, import.meta.url));

test('edita los datos de la empresa; el RUC no se puede cambiar', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/empresa');

  await expect(page.getByLabel('RUC (no se puede cambiar)')).toBeDisabled();
  await expect(page.getByLabel('RUC (no se puede cambiar)')).toHaveValue('20000000001');

  const guardar = page.getByRole('button', { name: 'Guardar datos' });
  await expect(guardar).toBeDisabled();

  const nombre = page.getByLabel('Nombre comercial');
  const original = await nombre.inputValue();
  const temporal = `Demo Norte ${unico()}`;
  await nombre.fill(temporal);
  await guardar.click();
  await expect(avisoBreve(page, /guardad/i)).toBeVisible();
  await expect(empresaActiva(page)).toHaveText(temporal);

  // Dejarlo como estaba
  await nombre.fill(original);
  await guardar.click();
  await expect(empresaActiva(page)).not.toHaveText(temporal);
  await expect(guardar).toBeDisabled();
});

test('sube y quita el logo; rechaza un archivo que no es imagen', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/empresa');

  const selector = page.getByLabel(/Subir logo|Cambiar logo/);
  const guardarLogo = page.getByRole('button', { name: 'Guardar logo' });
  await expect(guardarLogo).toBeDisabled();

  // Texto con extensión .png: no es una imagen de verdad.
  await selector.setInputFiles(archivo('falso.png'));
  await guardarLogo.click();
  await expect(page.locator('[data-slot=alert]')).toBeVisible();

  await selector.setInputFiles(archivo('logo.png'));
  await guardarLogo.click();
  await expect(page.getByRole('button', { name: 'Quitar logo' })).toBeVisible();
  await expect(page.locator('[data-slot=sidebar] img')).toBeVisible();

  await page.getByRole('button', { name: 'Quitar logo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, quitar' }).click();
  await expect(page.getByText('La empresa todavía no tiene logo.')).toBeVisible();
  await expect(page.locator('[data-slot=sidebar] img')).toHaveCount(0);
});
