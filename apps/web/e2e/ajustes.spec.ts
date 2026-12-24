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

// Van en Demo Sur, como las compras.

async function entradaDeLote(
  page: Page,
  tipo: 'Inventario inicial' | 'Entrada',
  producto: string,
  lote: { cantidad: string; codigo: string; costo: string },
) {
  await abrir(page, '/ajustes/nuevo');
  await page.getByRole('combobox', { name: 'Tipo de ajuste' }).click();
  await page.getByRole('option', { name: tipo, exact: true }).click();
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill(lote.cantidad);
  await page.getByLabel('Lote', { exact: true }).fill(lote.codigo);
  await page.getByLabel('Costo S/ por g').fill(lote.costo);
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();
}

test('inventario inicial y merma con la propuesta de lotes (primero en entrar)', async ({
  page,
}) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const producto = `Activo AJ ${unico()}`;
  await crearProductoEnGramos(page, producto);

  await entradaDeLote(page, 'Inventario inicial', producto, {
    cantidad: '1000',
    codigo: 'a-1',
    costo: '3.1',
  });
  await expect(page.getByRole('heading', { level: 1, name: /^Ajuste AJ-/ })).toBeVisible();
  const entrada = page.getByRole('row', { name: new RegExp(producto) });
  await expect(entrada).toContainText('A-1');
  await expect(entrada).toContainText('+1,000 g');
  await expect(entrada).toContainText('S/ 3,100.00');

  await entradaDeLote(page, 'Entrada', producto, { cantidad: '500', codigo: 'b-2', costo: '3.4' });

  // Merma de 1,200 g: propone 1,000 del lote A (entró primero) y 200 del B.
  await abrir(page, '/ajustes/nuevo');
  await page.getByRole('combobox', { name: 'Tipo de ajuste' }).click();
  await page.getByRole('option', { name: 'Merma', exact: true }).click();
  const motivo = `Envase roto ${unico()}`;
  await page.getByLabel('Motivo').fill(motivo);
  await elegir(page, 'Agregar producto', producto);
  await expect(page.getByText('1,000 g', { exact: true })).toBeVisible();
  await page.getByLabel('Cantidad que sale (g)').fill('1200');
  await expect(page.getByLabel('Sale del lote A-1')).toHaveValue('1000');
  await expect(page.getByLabel('Sale del lote B-2')).toHaveValue('200');

  // Si se pide más de lo que hay, la API lo rechaza con lo que hay.
  await page.getByLabel('Sale del lote B-2').fill('600');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(page.getByRole('form').getByRole('alert')).toContainText(
    'Línea 2: solo hay 500 g del lote B-2',
  );

  await page.getByLabel('Sale del lote B-2').fill('200');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();
  const salida = page.getByRole('row', { name: /B-2/ });
  await expect(salida).toContainText('−200 g');
  // Promedio: (3,100 + 1,700) / 1,500 g = S/ 3.20 el g.
  await expect(salida).toContainText('S/ 3.20 / g');

  await menu(page).getByRole('link', { name: 'Ajustes de stock' }).click();
  await expect(page.getByRole('row', { name: new RegExp(motivo) })).toContainText('Merma');
});

test('un vendedor ve los ajustes, pero no ajusta', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Ajustes de stock' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes de stock' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nuevo ajuste' })).toHaveCount(0);
  await abrir(page, '/ajustes/nuevo');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
