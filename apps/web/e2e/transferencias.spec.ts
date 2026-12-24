import { expect, test } from '@playwright/test';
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

// Van en Demo Sur, como las compras y los ajustes.

test('pasa un lote a otro almacén con la propuesta de lotes y lo ve en el destino', async ({
  page,
}) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');

  // Un segundo almacén, de destino.
  const tienda = `Tienda E2E ${unico()}`;
  await abrir(page, '/empresa/almacenes');
  const nuevo = page.getByRole('form', { name: 'Nuevo almacén' });
  await nuevo.getByLabel('Nombre').fill(tienda);
  await nuevo.getByRole('button', { name: 'Crear almacén' }).click();
  await expect(avisoBreve(page, `Almacén creado: ${tienda}`)).toBeVisible();

  // 1,000 g del lote T-1 en el almacén principal.
  const producto = `Activo TR ${unico()}`;
  await crearProductoEnGramos(page, producto);
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill('1000');
  await page.getByLabel('Lote', { exact: true }).fill('t-1');
  await page.getByLabel('Costo S/ por g').fill('2');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();

  // Pasan 400 g a la tienda: propone el lote T-1.
  await menu(page).getByRole('link', { name: 'Transferencias' }).click();
  await page.getByRole('link', { name: 'Nueva transferencia' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nueva transferencia' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('combobox', { name: 'Desde' }).click();
  await page.getByRole('option', { name: 'Almacén principal', exact: true }).click();
  await page.getByRole('combobox', { name: 'Hacia' }).click();
  await page.getByRole('option', { name: tienda, exact: true }).click();
  const nota = `Reposición ${unico()}`;
  await page.getByLabel('Nota (opcional)').fill(nota);
  await elegir(page, 'Agregar producto', producto);
  await expect(page.getByText('1,000 g', { exact: true })).toBeVisible();
  await page.getByLabel('Cantidad que sale (g)').fill('400');
  await expect(page.getByLabel('Sale del lote T-1')).toHaveValue('400');
  await page.getByRole('button', { name: 'Registrar transferencia' }).click();
  const confirmar = page.getByRole('alertdialog');
  await expect(confirmar).toContainText(`1 lote pasa de Almacén principal a ${tienda}`);
  await confirmar.getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Transferencia registrada: TR-\d{8}$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Transferencia TR-/ })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(producto) })).toContainText('400 g');

  // En la tienda ya hay 400 g del lote T-1: no deja pasar más de vuelta.
  await abrir(page, '/transferencias/nueva');
  await page.getByRole('combobox', { name: 'Desde' }).click();
  await page.getByRole('option', { name: tienda, exact: true }).click();
  await page.getByRole('combobox', { name: 'Hacia' }).click();
  await page.getByRole('option', { name: 'Almacén principal', exact: true }).click();
  await elegir(page, 'Agregar producto', producto);
  await expect(page.getByText('400 g', { exact: true })).toBeVisible();
  await page.getByLabel('Cantidad que sale (g)').fill('500');
  await expect(page.getByText(`Solo hay 400 g sin vencer en ${tienda}.`)).toBeVisible();

  await menu(page).getByRole('link', { name: 'Transferencias' }).click();
  const fila = page.getByRole('row', { name: new RegExp(nota) });
  await expect(fila).toContainText('Almacén principal');
  await expect(fila).toContainText(tienda);
});

test('un vendedor ve las transferencias, pero no transfiere', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Transferencias' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Transferencias' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nueva transferencia' })).toHaveCount(0);
  await abrir(page, '/transferencias/nueva');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
