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

// Van en Demo Sur. Ejemplo aprobado 3 con 500 g: el pedido A reserva 300 g y el B (300 g)
// ya no alcanza; anulado A, B sí se puede aprobar.
const producto = `Resina PD ${unico()}`;

async function crearCliente(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const nombre = `Cliente Pedido ${ruc}`;
  await abrir(page, '/clientes/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(avisoBreve(page, `Cliente registrado: ${nombre}`)).toBeVisible();
  return nombre;
}

async function inventarioInicial(page: Page) {
  await abrir(page, '/ajustes/nuevo');
  await page.getByLabel('Motivo').fill('Conteo de inicio');
  await elegir(page, 'Agregar producto', producto);
  await page.getByLabel('Cantidad (g)').fill('500');
  await page.getByLabel('Lote', { exact: true }).fill('r-1');
  await page.getByLabel('Costo S/ por g').fill('2');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, registrar' }).click();
  await expect(avisoBreve(page, /^Ajuste registrado: AJ-\d{8}$/)).toBeVisible();
}

/** Proforma emitida de 300 g a S/ 3 el g; devuelve su número. */
async function proformaEmitida(page: Page, cliente: string): Promise<string> {
  await abrir(page, '/proformas/nueva');
  await elegir(page, 'Cliente', cliente.slice(-11));
  await elegir(page, 'Agregar producto', producto);
  await expect(page.getByLabel(/^Cantidad de /)).toBeFocused();
  await page.keyboard.type('300');
  await page.getByLabel(/^Valor unitario sin IGV de /).fill('3');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(avisoBreve(page, /^Proforma guardada/)).toBeVisible();
  const titulo = page.getByRole('heading', { level: 1, name: /^Proforma / });
  await expect(titulo).toBeVisible();
  await page.getByRole('button', { name: 'Emitir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
  await expect(avisoBreve(page, /^Proforma emitida/)).toBeVisible();
  return ((await titulo.textContent()) ?? '').replace('Proforma ', '');
}

async function crearPedido(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo.getByRole('combobox', { name: 'Almacén del que saldrá' })).toContainText(
    'Almacén principal',
  );
  await dialogo.getByRole('button', { name: 'Sí, crear pedido' }).click();
  await expect(avisoBreve(page, /^Pedido creado: PE-\d{8}$/)).toBeVisible();
  const titulo = page.getByRole('heading', { level: 1, name: /^Pedido PE-\d{8}$/ });
  await expect(titulo).toBeVisible();
  return page.url();
}

test('crea pedidos desde la proforma, aprueba uno y reserva su stock (ejemplo 3)', async ({
  page,
}) => {
  // Recorre producto, stock, cliente, dos proformas y dos pedidos: necesita más de 30 s.
  test.slow();
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  await crearProductoEnGramos(page, producto);
  await inventarioInicial(page);
  const cliente = await crearCliente(page);

  // Pedido A: 300 g de 500 disponibles.
  const proformaA = await proformaEmitida(page, cliente);
  const pedidoA = await crearPedido(page);
  const linea = page.getByRole('row', { name: new RegExp(producto) });
  await expect(linea).toContainText('300 g');
  await expect(linea).toContainText('500 g');
  await expect(page.getByRole('link', { name: proformaA })).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar y reservar stock' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, aprobar' }).click();
  await expect(
    avisoBreve(page, /^Pedido aprobado: PE-\d{8}\. Su stock quedó reservado\.$/),
  ).toBeVisible();
  await expect(page.getByText(/^Aprobado por Admin/)).toBeVisible();

  // La proforma queda aceptada y lleva a su pedido.
  await page.getByRole('link', { name: proformaA }).click();
  await expect(page.getByText('Aceptada', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver pedido' })).toBeVisible();

  // Pedido B: solo quedan 200 g libres.
  await proformaEmitida(page, cliente);
  const pedidoB = await crearPedido(page);
  await expect(linea).toContainText('200 g · no alcanza');
  await expect(page.getByRole('button', { name: 'Aprobar y reservar stock' })).toBeDisabled();

  // Anulado A, B puede aprobarse.
  await abrir(page, pedidoA);
  await page.getByRole('button', { name: 'Anular' }).click();
  await page.getByRole('alertdialog').getByLabel('Motivo').fill('El cliente desistió');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, anular' }).click();
  await expect(avisoBreve(page, /^Pedido anulado: PE-\d{8}$/)).toBeVisible();
  await expect(page.getByText(/^Anulado por Admin .* Motivo: El cliente desistió$/)).toBeVisible();

  await abrir(page, pedidoB);
  await expect(linea).toContainText('500 g');
  await expect(page.getByRole('button', { name: 'Aprobar y reservar stock' })).toBeEnabled();

  // En la lista, por estado.
  await menu(page).getByRole('link', { name: 'Pedidos' }).click();
  await page.getByRole('textbox', { name: 'Buscar' }).fill(cliente);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForURL(/busqueda=/);
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('row').nth(1)).toContainText('Por aprobar');
  await expect(page.getByRole('row').nth(2)).toContainText('Anulado');
});

test('un vendedor ve los pedidos, pero no los aprueba ni los anula', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur; usa el pedido del test anterior (corren en orden).
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await menu(page).getByRole('link', { name: 'Pedidos' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
  await page
    .getByRole('link', { name: /^PE-\d{8}$/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: /^Pedido PE-/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprobar y reservar stock' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
});
