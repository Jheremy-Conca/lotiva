import { expect, test } from '@playwright/test';
import { diaEnLima, sumarDias } from '@lotiva/shared';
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
const producto = `Extracto ST ${unico()}`;

test('muestra el stock con su costo y los lotes por vencer', async ({ page }) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  await crearProductoEnGramos(page, producto);

  // Lote V-1 de 500 g a S/ 3 que vence en 10 días.
  const vence = sumarDias(diaEnLima(new Date()), 10);
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill('500');
  await page.getByLabel('Lote', { exact: true }).fill('v-1');
  await page.getByLabel('Vence (opcional)').fill(vence);
  await page.getByLabel('Costo S/ por g').fill('3');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();

  await menu(page).getByRole('link', { name: 'Stock', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Stock' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Buscar' }).fill(producto);
  await page.getByRole('button', { name: 'Buscar' }).click();
  const fila = page.getByRole('row', { name: new RegExp(producto) });
  await expect(fila).toContainText('500 g');
  await expect(fila).toContainText('Almacén principal: 500 g');
  await expect(fila).toContainText('S/ 3.00 / g');
  await expect(fila).toContainText('S/ 1,500.00');

  await menu(page).getByRole('link', { name: 'Lotes y vencimientos' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lotes y vencimientos' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Buscar' }).fill(producto);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForURL(/busqueda=/);
  await page.waitForLoadState('networkidle');
  const lote = page.getByRole('row', { name: new RegExp(producto) });
  await expect(lote).toContainText('V-1');
  await expect(lote).toContainText('Vence en 10 días');
  await expect(lote).toContainText(vence.split('-').reverse().join('/'));

  // Con el filtro de vencidos no aparece.
  await page.getByRole('combobox', { name: 'Vencimiento' }).click();
  await page.getByRole('option', { name: 'Vencidos' }).click();
  await expect(page.getByText('Ningún lote coincide')).toBeVisible();
});

test('un vendedor ve el stock, pero no los costos', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Stock', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Stock' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Stock', exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Costo promedio' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Valor' })).toHaveCount(0);
});
