import { expect, test } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  elegir,
  entrar,
  menu,
  unico,
  usarEmpresa,
} from './ayudas';

// Van en Demo Sur, como el resto del inventario.

test('fracciona un saco de 25 kg en 24 bolsas de 1 kg con 0.8 kg de merma (ejemplo 5)', async ({
  page,
}) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');

  // Producto en kg con la presentación "Bolsa 1 kg".
  const producto = `Polvo FR ${unico()}`;
  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(producto);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'kg (kilogramo)' }).click();
  await page.getByRole('button', { name: 'Agregar presentación' }).click();
  const bolsa = page.getByRole('listitem', { name: 'Presentación 1' });
  await bolsa.getByLabel('Nombre').fill('Bolsa 1 kg');
  await bolsa.getByLabel('Cantidad').fill('1');
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: producto })).toBeVisible();

  // Lote C: un saco de 25 kg a S/ 20 el kg.
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (kg)').fill('25');
  await page.getByLabel('Lote', { exact: true }).fill('c');
  await page.getByLabel('Costo S/ por kg').fill('20');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();

  await menu(page).getByRole('link', { name: 'Fraccionamiento' }).click();
  await page.getByRole('link', { name: 'Nuevo fraccionamiento' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Nuevo fraccionamiento' }),
  ).toBeVisible();
  await page.waitForLoadState('networkidle');
  await elegir(page, 'Producto', producto);
  await expect(page.getByRole('combobox', { name: 'Lote' })).toContainText('C: 25 kg');
  await expect(page.getByRole('combobox', { name: 'Presentación' })).toContainText('Bolsa 1 kg');

  // Más de lo que hay: avisa y no deja registrar.
  await page.getByLabel('Envases armados').fill('25');
  await page.getByLabel('Merma (kg)').fill('0.8');
  await expect(page.getByRole('status')).toHaveText(
    'No alcanza: envases y merma suman 25.8 kg y el lote C tiene 25 kg.',
  );
  await expect(page.getByRole('button', { name: 'Registrar fraccionamiento' })).toBeDisabled();

  await page.getByLabel('Envases armados').fill('24');
  await expect(page.getByRole('status')).toHaveText(
    'El lote C queda con 24.2 kg: 24 kg en envases y 0.2 kg a granel.',
  );
  await page.getByRole('button', { name: 'Registrar fraccionamiento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Fraccionamiento registrado: FR-\d{8}$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Fraccionamiento FR-/ })).toBeVisible();
  await expect(page.getByText('24 Bolsa 1 kg de 1 kg = 24 kg')).toBeVisible();
  await expect(page.getByText('0.8 kg (S/ 16.00 al costo promedio)')).toBeVisible();
  await expect(page.getByText('25 kg → 24.2 kg')).toBeVisible();

  await abrir(page, `/fraccionamientos?busqueda=${encodeURIComponent(producto)}`);
  await expect(page.getByRole('row', { name: new RegExp(producto) })).toContainText('0.8 kg');
});

test('un vendedor ve el fraccionamiento, pero no fracciona', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Fraccionamiento' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fraccionamiento' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nuevo fraccionamiento' })).toHaveCount(0);
  await abrir(page, '/fraccionamientos/nuevo');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
