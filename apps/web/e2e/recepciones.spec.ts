import { expect, test, type Page } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  crearProductoEnGramos,
  crearProveedor,
  elegir,
  entrar,
  menu,
  unico,
  usarEmpresa,
} from './ayudas';

// Van en Demo Sur, como las órdenes de compra.

/** Orden emitida de 2 kg a S/ 3,100 el kg de un producto en g (ejemplo 4 aprobado). */
async function ordenEmitida(page: Page, proveedor: string, producto: string) {
  await abrir(page, '/ordenes-compra/nueva');
  await elegir(page, 'Proveedor', proveedor);
  await elegir(page, 'Agregar producto', producto);
  const fila = page.getByRole('row', { name: new RegExp(producto) });
  await fila.getByRole('combobox', { name: /^Unidad de compra/ }).click();
  await page.getByRole('option', { name: 'kg', exact: true }).click();
  await fila.getByLabel(/^Cantidad de/).fill('2');
  await fila.getByLabel(/^Costo unitario/).fill('3100');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(avisoBreve(page, /^Orden de compra guardada: OC-\d{8}$/)).toBeVisible();
  await page.getByRole('button', { name: 'Emitir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
  await expect(avisoBreve(page, /^Orden emitida: OC-/)).toBeVisible();
}

test('recibe una orden en g comprada en kg y luego anula la recepción', async ({ page }) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const proveedor = await crearProveedor(page);
  const producto = `Activo RC ${unico()}`;
  await crearProductoEnGramos(page, producto);
  await ordenEmitida(page, proveedor, producto);

  await page.getByRole('link', { name: 'Recibir' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Recibir OC-/ })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('falta 2 kg')).toBeVisible();

  // Sin factura ni guía no deja registrar.
  await page.getByLabel('Lote').fill('lt-01');
  await page.getByRole('button', { name: 'Registrar recepción' }).click();
  await expect(page.getByRole('form').getByRole('alert')).toContainText(
    'Escribe la factura o la guía del proveedor',
  );

  await page.getByLabel('Factura').fill('F001-123');
  await page.getByLabel('Vence (opcional)').fill('2027-06-30');
  await page.getByRole('button', { name: 'Registrar recepción' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();

  await expect(avisoBreve(page, /^Recepción registrada: RC-\d{8}$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Recepción RC-/ })).toBeVisible();
  const fila = page.getByRole('row', { name: new RegExp(producto) });
  await expect(fila).toContainText('LT-01');
  await expect(fila).toContainText('30/06/2027');
  await expect(fila).toContainText('2 kg');
  await expect(fila).toContainText('2,000 g');
  await expect(fila).toContainText('S/ 3.10 / g');
  await expect(fila).toContainText('S/ 6,200.00');

  // La orden quedó recibida y lista la recepción.
  await page.getByRole('link', { name: /^OC-\d{8}$/ }).click();
  await expect(page.getByText('Recibida', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recibir' })).toHaveCount(0);
  await page.getByRole('link', { name: /^RC-\d{8}$/ }).click();

  await page.getByRole('button', { name: 'Anular' }).click();
  const dialogo = page.getByRole('alertdialog');
  await dialogo.getByLabel('Motivo').fill('Llegó otro lote');
  await dialogo.getByRole('button', { name: 'Sí, anular' }).click();
  await expect(avisoBreve(page, /^Recepción anulada: RC-/)).toBeVisible();
  await expect(
    page.getByText(/Anulada por Admin Demo Sur .* Motivo: Llegó otro lote/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);

  // La orden vuelve a estar por recibir.
  await page.getByRole('link', { name: /^OC-\d{8}$/ }).click();
  await expect(page.getByRole('link', { name: 'Recibir' })).toBeVisible();
});

test('un vendedor ve las recepciones, pero no recibe', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Recepciones' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recepciones' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recibir compra' })).toHaveCount(0);
  await abrir(page, '/recepciones/nueva');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
