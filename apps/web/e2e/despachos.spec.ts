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
  rucFicticio,
  unico,
  usarEmpresa,
} from './ayudas';

// Van en Demo Sur. Ejemplo 4 en gramos: L1 (10 g, vence 31/03/2099) ingresó antes que L2
// (15 g, vence 31/01/2099); L0 (5 g) ya venció. Un pedido de 20 g se despacha en dos partes,
// cada una en dos pasos: preparar (se puede corregir o anular) y despachar (sale del stock).
const producto = `Pigmento DS ${unico()}`;

async function ingreso(page: Page, lote: string, cantidad: string, vence: string) {
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill(cantidad);
  await page.getByLabel('Lote', { exact: true }).fill(lote);
  await page.getByLabel('Vence (opcional)').fill(vence);
  await page.getByLabel('Costo S/ por g').fill('2');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();
}

/** Cliente, proforma emitida de 20 g, pedido creado y aprobado. Devuelve la ruta del pedido. */
async function pedidoAprobado(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const cliente = `Cliente Despacho ${ruc}`;
  await abrir(page, '/clientes/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(cliente);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(avisoBreve(page, `Cliente registrado: ${cliente}`)).toBeVisible();

  await abrir(page, '/proformas/nueva');
  await elegir(page, 'Cliente', ruc);
  await elegir(page, 'Agregar producto', producto);
  await expect(page.getByLabel(/^Cantidad de /)).toBeFocused();
  await page.keyboard.type('20');
  await page.getByLabel(/^Valor unitario sin IGV de /).fill('3');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(avisoBreve(page, /^Proforma guardada/)).toBeVisible();
  await page.getByRole('button', { name: 'Emitir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
  await expect(avisoBreve(page, /^Proforma emitida/)).toBeVisible();

  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, crear pedido' }).click();
  await expect(avisoBreve(page, /^Pedido creado: PE-\d{8}$/)).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar y reservar stock' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, aprobar' }).click();
  await expect(
    avisoBreve(page, /^Pedido aprobado: PE-\d{8}\. Su stock quedó reservado\.$/),
  ).toBeVisible();
  return new URL(page.url()).pathname;
}

async function guardarPreparacion(page: Page, boton = 'Guardar preparación') {
  await page.getByRole('button', { name: boton }).click();
  await expect(avisoBreve(page, /^Despacho (preparado|corregido): DE-\d{8}$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Despacho DE-\d{8}$/ })).toBeVisible();
  await expect(page.getByText(/^Preparado: los lotes están elegidos/)).toBeVisible();
}

async function despachar(page: Page) {
  await page.getByRole('button', { name: 'Despachar (sale del stock)' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, despachar' }).click();
  await expect(avisoBreve(page, /^Despachado: DE-\d{8}\. Salió del almacén\.$/)).toBeVisible();
  await expect(page.getByText(/^Salió del almacén: despachado por/)).toBeVisible();
}

test('prepara, corrige y despacha por lotes, primero el que vence antes (ejemplo 4)', async ({
  page,
}) => {
  // Recorre producto, tres ingresos, cliente, proforma, pedido y tres despachos.
  test.slow();
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  await crearProductoEnGramos(page, producto);
  await ingreso(page, 'L0', '5', '2020-11-30');
  await ingreso(page, 'L1', '10', '2099-03-31');
  await ingreso(page, 'L2', '15', '2099-01-31');
  const rutaPedido = await pedidoAprobado(page);

  // Preparar: propone L2 15 y L1 5; el vencido se ve, pero no se puede elegir.
  await page.getByRole('link', { name: 'Preparar despacho' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /^Preparar despacho de PE-\d{8}$/ }),
  ).toBeVisible();
  await expect(page.getByLabel('Sale del lote L2 (g)')).toHaveValue('15');
  await expect(page.getByLabel('Sale del lote L1 (g)')).toHaveValue('5');
  const vencido = page.getByRole('row', { name: /L0/ });
  await expect(vencido).toContainText('Vencido');
  await expect(vencido).toContainText('Solo por ajuste');
  await expect(page.getByLabel('Sale del lote L0 (g)')).toHaveCount(0);
  await guardarPreparacion(page);

  // Preparado no sale del stock: el pedido sigue con todo pendiente.
  await abrir(page, rutaPedido);
  const linea = page.getByRole('row', { name: new RegExp(producto) });
  await expect(linea).toContainText('20 g');
  await page.getByRole('link', { name: /^DE-\d{8}$/ }).click();

  // Corregir: solo 12 g de L2 (despacho parcial).
  await page.getByRole('link', { name: 'Corregir' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Corregir DE-\d{8}$/ })).toBeVisible();
  await expect(page.getByLabel('Sale del lote L2 (g)')).toHaveValue('15');
  await page.getByLabel('Sale del lote L2 (g)').fill('12');
  await page.getByLabel('Sale del lote L1 (g)').fill('');
  await expect(page.getByText('Sale 12 de 20 g')).toBeVisible();
  await guardarPreparacion(page, 'Guardar corrección');
  await expect(page.getByRole('row', { name: /L2/ })).toContainText('12 g');
  await despachar(page);

  // El pedido sigue aprobado: salió 12 y faltan 8, que siguen reservados.
  await abrir(page, rutaPedido);
  await expect(page.getByText(/Despacho parcial: lo que falta sigue reservado/)).toBeVisible();
  await expect(linea).toContainText('12 g');
  await expect(linea).toContainText('8 g');

  // Un preparado se anula con motivo.
  await page.getByRole('link', { name: 'Preparar despacho' }).click();
  await guardarPreparacion(page);
  await page.getByRole('button', { name: 'Anular' }).click();
  await page.getByRole('alertdialog').getByLabel('Motivo').fill('Se armó con el lote equivocado');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, anular' }).click();
  await expect(avisoBreve(page, /^Despacho anulado: DE-\d{8}$/)).toBeVisible();
  await expect(page.getByText(/Motivo: Se armó con el lote equivocado$/)).toBeVisible();

  // El último: propone L2 3 y L1 5, se despacha y el pedido queda despachado.
  await abrir(page, rutaPedido);
  await page.getByRole('link', { name: 'Preparar despacho' }).click();
  await expect(page.getByLabel('Sale del lote L2 (g)')).toHaveValue('3');
  await expect(page.getByLabel('Sale del lote L1 (g)')).toHaveValue('5');
  await guardarPreparacion(page);
  await despachar(page);
  await abrir(page, rutaPedido);
  await expect(page.getByText(/^Despachado completo desde Almacén principal/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Preparar despacho' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^DE-\d{8}$/ })).toHaveCount(3);

  // Cada salida está en el kardex, con su despacho; el anulado no.
  await menu(page).getByRole('link', { name: 'Stock', exact: true }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Buscar' }).fill(producto);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForURL(/busqueda=/);
  await page.getByRole('link', { name: /^Kardex de P-/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Kardex' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Salida por despacho/ })).toHaveCount(3);
  await expect(page.getByRole('link', { name: /^DE-\d{8}$/ })).toHaveCount(3);
});

test('un vendedor ve el pedido, pero no lo despacha', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur; usa el pedido del test anterior (corren en orden).
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Pedidos' }).click();
  await page
    .getByRole('link', { name: /^PE-\d{8}$/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: /^Pedido PE-\d{8}$/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Preparar despacho' })).toHaveCount(0);
  const ruta = `${new URL(page.url()).pathname}/despachar`;
  await abrir(page, ruta);
  await expect(page.getByText(/permiso/i).first()).toBeVisible();
});
