import { expect, test, type Page } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  crearProductoEnGramos,
  elegir,
  entrar,
  menu,
  unico,
  usarEmpresa,
} from './ayudas';

// Van en Demo Sur, como el resto del inventario.
const producto = `Esencia KX ${unico()}`;

async function inventarioInicial(page: Page) {
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill('500');
  await page.getByLabel('Lote', { exact: true }).fill('k-1');
  await page.getByLabel('Costo S/ por g').fill('2');
  await registrar(page);
}

async function merma(page: Page) {
  await abrir(page, '/ajustes/nuevo');
  await page.getByRole('combobox', { name: 'Tipo de ajuste' }).click();
  await page.getByRole('option', { name: 'Merma', exact: true }).click();
  await page.getByLabel('Motivo').fill('Envase roto');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad que sale (g)').fill('30');
  await expect(page.getByLabel('Sale del lote K-1')).toHaveValue('30');
  await registrar(page);
}

async function registrar(page: Page) {
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();
}

test('el kardex muestra cada movimiento con su saldo y filtra por tipo', async ({ page }) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  await crearProductoEnGramos(page, producto);
  await inventarioInicial(page);
  await merma(page);

  // Desde el stock, el código del producto abre su kardex.
  await menu(page).getByRole('link', { name: 'Stock', exact: true }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Buscar' }).fill(producto);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForURL(/busqueda=/);
  await page.getByRole('link', { name: /^Kardex de P-/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Kardex' })).toBeVisible();
  await expect(page.getByText(new RegExp(`${producto} \\(g\\)`))).toBeVisible();
  const filas = page.getByRole('row');
  // Encabezado + 2 movimientos, el más reciente primero.
  await expect(filas).toHaveCount(3);
  await expect(filas.nth(1)).toContainText('Merma');
  await expect(filas.nth(1)).toContainText('−30 g');
  await expect(filas.nth(1)).toContainText('470 g');
  await expect(filas.nth(1)).toContainText('−S/ 60.00');
  await expect(filas.nth(2)).toContainText('Inventario inicial');
  await expect(filas.nth(2)).toContainText('+500 g');
  await expect(filas.nth(2)).toContainText('+S/ 1,000.00');

  await page.waitForLoadState('networkidle');
  await page.getByRole('combobox', { name: 'Movimiento' }).click();
  await page.getByRole('option', { name: 'Inventario inicial' }).click();
  await page.waitForURL(/tipo=inventario_inicial/);
  await expect(filas).toHaveCount(2);
  await expect(filas.nth(1)).toContainText('Inventario inicial');

  // El documento abre el ajuste que lo originó.
  await filas
    .nth(1)
    .getByRole('link', { name: /^AJ-\d{8}$/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: /^Ajuste AJ-\d{8}$/ })).toBeVisible();
});

test('un vendedor ve el kardex sin costos', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Kardex' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Kardex' })).toBeVisible();
  // El producto del test anterior (corren en orden).
  await elegir(page, 'Producto', producto);
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('columnheader', { name: 'Saldo total' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Costo unitario' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Promedio' })).toHaveCount(0);
});
