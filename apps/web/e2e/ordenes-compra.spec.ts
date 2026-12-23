import { expect, test, type Page } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  entrar,
  menu,
  rucFicticio,
  unico,
  usarEmpresa,
} from './ayudas';

// Van en Demo Sur, como las proformas: allí el IGV queda en 18 %.

async function crearProveedor(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const nombre = `Proveedor OC ${ruc}`;
  await abrir(page, '/proveedores/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar proveedor' }).click();
  await expect(avisoBreve(page, `Proveedor registrado: ${nombre}`)).toBeVisible();
  return nombre;
}

async function crearProductoEnGramos(page: Page, nombre: string) {
  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'g (gramo)' }).click();
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
}

async function elegir(page: Page, buscador: string, texto: string) {
  const campo = page.getByRole('combobox', { name: buscador });
  await campo.fill(texto);
  await expect(page.getByRole('option', { name: new RegExp(texto) })).toBeVisible();
  await campo.press('Enter');
}

test('crea, emite y anula una orden de compra comprando en kg un producto en g', async ({
  page,
}) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const proveedor = await crearProveedor(page);
  const producto = `Ácido OC ${unico()}`;
  await crearProductoEnGramos(page, producto);

  await menu(page).getByRole('link', { name: 'Órdenes de compra' }).click();
  await page.getByRole('link', { name: 'Nueva orden' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Nueva orden de compra' }),
  ).toBeVisible();
  await page.waitForLoadState('networkidle');

  await elegir(page, 'Proveedor', proveedor);
  await expect(page.getByRole('combobox', { name: 'Agregar producto' })).toBeFocused();
  await elegir(page, 'Agregar producto', producto);

  // Ejemplo 4 aprobado: 2 kg a S/ 3,100 el kg.
  const fila = page.getByRole('row', { name: new RegExp(producto) });
  await fila.getByRole('combobox', { name: /^Unidad de compra/ }).click();
  await page.getByRole('option', { name: 'kg', exact: true }).click();
  await fila.getByLabel(/^Cantidad de/).fill('2');
  await fila.getByLabel(/^Costo unitario/).fill('3100');
  await expect(fila).toContainText('S/ 6,200.00');
  await expect(page.getByLabel('Totales')).toContainText('S/ 1,116.00');
  await expect(page.getByLabel('Totales')).toContainText('S/ 7,316.00');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();

  await expect(avisoBreve(page, /^Orden de compra guardada: OC-\d{8}$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Orden de compra OC-/ })).toBeVisible();
  await expect(page.getByText('Borrador', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(producto) })).toContainText('2 kg');
  await expect(page.getByRole('row', { name: /^Total/ })).toContainText('S/ 7,316.00');

  await page.getByRole('button', { name: 'Emitir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
  await expect(avisoBreve(page, /^Orden emitida: OC-/)).toBeVisible();
  await expect(page.getByText(/Emitida por Admin Demo Sur/)).toBeVisible();

  await page.getByRole('button', { name: 'Anular' }).click();
  const dialogo = page.getByRole('alertdialog');
  await dialogo.getByLabel('Motivo').fill('El proveedor no tiene stock');
  await dialogo.getByRole('button', { name: 'Sí, anular' }).click();
  await expect(avisoBreve(page, /^Orden anulada: OC-/)).toBeVisible();
  await expect(
    page.getByText(/Anulada por Admin Demo Sur .* Motivo: El proveedor no tiene stock/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);

  // Aparece en la lista, buscándola por el proveedor.
  await abrir(page, `/ordenes-compra?busqueda=${encodeURIComponent(proveedor)}`);
  await expect(page.getByRole('row', { name: new RegExp(proveedor) })).toContainText('Anulada');
});

test('un vendedor no ve órdenes de compra', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await expect(menu(page).getByRole('link', { name: 'Órdenes de compra' })).toHaveCount(0);
  await abrir(page, '/ordenes-compra');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
