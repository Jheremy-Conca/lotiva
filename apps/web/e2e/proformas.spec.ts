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

// Las proformas de estas pruebas van en Demo Sur: la prueba de configuración de
// Demo Norte cambia el siguiente número y lo deja como estaba.

async function crearCliente(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const nombre = `Cliente Proforma ${ruc}`;
  await abrir(page, '/clientes/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(avisoBreve(page, `Cliente registrado: ${nombre}`)).toBeVisible();
  return nombre;
}

async function crearProducto(
  page: Page,
  nombre: string,
  unidad: 'kg (kilogramo)' | 'g (gramo)',
  precioLista?: string,
) {
  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: unidad }).click();
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  if (precioLista) {
    await page.waitForLoadState('networkidle');
    await page.getByLabel(/^Precio por .*, sin IGV/).fill(precioLista);
    await page.getByRole('button', { name: 'Guardar precio' }).click();
    await expect(avisoBreve(page, /^Precio de lista guardado/)).toBeVisible();
  }
}

/** Busca en un buscador de la proforma y elige con el teclado. */
async function elegir(page: Page, buscador: string, texto: string, opcion: string | RegExp) {
  const campo = page.getByRole('combobox', { name: buscador });
  await campo.fill(texto);
  await expect(page.getByRole('option', { name: opcion })).toBeVisible();
  await campo.press('Enter');
}

test('crea una proforma con el teclado, calcula los totales y la edita', async ({ page }) => {
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const marca = unico();
  const cliente = await crearCliente(page);
  const saco = `Goma ficticia ${marca}`;
  const gramos = `Esencia ficticia ${marca}`;
  await crearProducto(page, saco, 'kg (kilogramo)', '42');
  await crearProducto(page, gramos, 'g (gramo)');

  await menu(page).getByRole('link', { name: 'Proformas' }).click();
  await page.getByRole('link', { name: 'Nueva proforma' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nueva proforma' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // Sin cliente no se pueden agregar productos; guardar vacío muestra los errores.
  await expect(page.getByRole('combobox', { name: 'Agregar producto' })).toBeDisabled();
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByText('Elige un cliente')).toBeVisible();

  // Cliente: escribir y Enter. El foco pasa a "Agregar producto".
  await elegir(page, 'Cliente', cliente.slice(-11), cliente);
  await expect(page.locator('output')).toContainText(cliente);
  await expect(page.getByRole('combobox', { name: 'Agregar producto' })).toBeFocused();

  // Producto por kg: propone el precio de lista. Cantidad, Enter, precio, Enter.
  await elegir(page, 'Agregar producto', saco, new RegExp(saco));
  const cantidadSaco = page.getByLabel(new RegExp(`Cantidad de .*${saco} en kg`));
  await expect(cantidadSaco).toBeFocused();
  await expect(page.getByText('Precio de lista')).toBeVisible();
  const precioSaco = page.getByLabel(new RegExp(`Valor unitario sin IGV de .*${saco}`));
  await expect(precioSaco).toHaveValue('42');
  await cantidadSaco.fill('15');
  await cantidadSaco.press('Enter');
  await expect(precioSaco).toBeFocused();
  await precioSaco.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Agregar producto' })).toBeFocused();

  // Producto por gramos, sin precio anterior.
  await elegir(page, 'Agregar producto', gramos, new RegExp(gramos));
  await expect(page.getByText('Sin precio anterior: escríbelo')).toBeVisible();
  const cantidadGramos = page.getByLabel(new RegExp(`Cantidad de .*${gramos} en g`));
  await expect(cantidadGramos).toBeFocused();
  await cantidadGramos.fill('400');
  await cantidadGramos.press('Enter');
  const precioGramos = page.getByLabel(new RegExp(`Valor unitario sin IGV de .*${gramos}`));
  await expect(precioGramos).toBeFocused();
  await page.keyboard.type('2,8');

  // 15 kg × 42 = 630.00 y 400 g × 2.80 = 1,120.00
  await expect(page.getByLabel('Totales')).toContainText('S/ 1,750.00');
  await expect(page.getByLabel('Totales')).toContainText('S/ 315.00');
  await expect(page.getByLabel('Totales')).toContainText('S/ 2,065.00');

  await page.getByLabel('Condición de pago').fill('Contado');
  // Ctrl+Enter guarda.
  await page.getByLabel('Condición de pago').press('Control+Enter');
  await expect(avisoBreve(page, /^Proforma guardada: [A-Z0-9]{4}-\d{8}$/)).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: /^Proforma [A-Z0-9]{4}-\d{8}$/ }),
  ).toBeVisible();
  await expect(page.getByText('Borrador')).toBeVisible();
  await expect(page.getByText('Contado')).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(saco) })).toContainText('S/ 630.00');
  await expect(page.getByRole('row', { name: /^Total/ })).toContainText('S/ 2,065.00');

  // Editar: quitar el producto por gramos.
  await page.getByRole('link', { name: 'Editar' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: new RegExp(`Quitar .*${gramos}`) }).click();
  await expect(page.getByLabel('Totales')).toContainText('S/ 743.40');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(avisoBreve(page, /^Cambios guardados: /)).toBeVisible();
  await expect(page.getByRole('row', { name: /^Total/ })).toContainText('S/ 743.40');

  // Aparece en el listado y se encuentra por el cliente.
  await menu(page).getByRole('link', { name: 'Proformas' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Proformas' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Buscar' }).fill(cliente);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('row').nth(1)).toContainText('S/ 743.40');
  await expect(page.getByRole('row').nth(1)).toContainText('Borrador');
});

test('un vendedor ve las proformas de otros pero no las edita', async ({ page }) => {
  // Proforma de Admin Sur en Demo Sur.
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const marca = unico();
  const cliente = await crearCliente(page);
  const producto = `Aceite ficticio ${marca}`;
  await crearProducto(page, producto, 'kg (kilogramo)', '10');
  await abrir(page, '/proformas/nueva');
  await elegir(page, 'Cliente', cliente.slice(-11), cliente);
  await elegir(page, 'Agregar producto', producto, new RegExp(producto));
  await expect(page.getByLabel(/^Cantidad de /)).toBeFocused();
  await page.keyboard.type('2');
  // Espera el precio de lista propuesto antes de guardar.
  await expect(page.getByLabel(/^Valor unitario sin IGV de /)).toHaveValue('10');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(avisoBreve(page, /^Proforma guardada/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Proforma / })).toBeVisible();
  const ficha = page.url();
  // Nadie aprueba su propia proforma: Admin Sur la envía pero no ve "Aprobar".
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
  await expect(avisoBreve(page, /^Enviada a aprobación/)).toBeVisible();
  await expect(page.getByText('Por aprobar', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
  await page.context().clearCookies();

  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await abrir(page, ficha);
  await expect(page.getByRole('heading', { level: 1, name: /^Proforma / })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  await abrir(page, `${ficha}/editar`);
  await expect(page.getByText('Esta proforma no se puede editar')).toBeVisible();

  // Sí puede crear las suyas.
  await abrir(page, '/proformas');
  await expect(page.getByRole('link', { name: 'Nueva proforma' })).toBeVisible();

  // Desde Demo Norte, la proforma de Demo Sur no existe.
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, ficha);
  await expect(page.getByText('Esa proforma no existe en esta empresa')).toBeVisible();
});

test('el vendedor envía, otra persona aprueba, descarga el PDF y luego la anula con motivo', async ({
  page,
}) => {
  // Admin Sur prepara cliente y producto (el vendedor no crea productos).
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const cliente = await crearCliente(page);
  const producto = `Alcohol ficticio ${unico()}`;
  await crearProducto(page, producto, 'kg (kilogramo)', '12');
  await page.context().clearCookies();

  // admin.norte es Vendedor en Demo Sur: crea y envía a aprobación.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await abrir(page, '/proformas/nueva');
  await elegir(page, 'Cliente', cliente.slice(-11), cliente);
  await elegir(page, 'Agregar producto', producto, new RegExp(producto));
  await expect(page.getByLabel(/^Cantidad de /)).toBeFocused();
  await page.keyboard.type('5');
  await expect(page.getByLabel(/^Valor unitario sin IGV de /)).toHaveValue('12');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Proforma / })).toBeVisible();
  const ficha = page.url();
  // Antes de aprobarla solo hay vista previa (con marca de agua).
  await expect(page.getByRole('link', { name: 'Vista previa PDF' })).toBeVisible();
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
  await expect(page.getByText('Enviada a aprobación. La aprueba otra persona')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
  await page.context().clearCookies();

  // Admin Sur la aprueba (confirmando) y después la anula.
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  await abrir(page, ficha);
  await page.getByRole('button', { name: 'Aprobar' }).click();
  // 5 kg × 12 = 60.00 + IGV 10.80
  await expect(page.getByRole('alertdialog')).toContainText('S/ 70.80');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, aprobar' }).click();
  await expect(avisoBreve(page, /^Proforma aprobada/)).toBeVisible();
  await expect(page.getByText('Aprobada por Admin Demo Sur')).toBeVisible();

  // Aprobada: el PDF se abre en otra pestaña.
  const enlacePdf = page.getByRole('link', { name: 'PDF', exact: true });
  await expect(enlacePdf).toHaveAttribute('target', '_blank');
  const pdf = await page.request.get((await enlacePdf.getAttribute('href')) ?? '');
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect(pdf.headers()['content-disposition']).toMatch(/filename="[A-Z0-9]+-\d{8}\.pdf"/);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('button', { name: 'Anular' }).click();
  const dialogo = page.getByRole('alertdialog');
  await dialogo.getByRole('button', { name: 'Sí, anular' }).click();
  await expect(dialogo.getByText('Escribe el motivo')).toBeVisible();
  await dialogo.getByLabel('Motivo').fill('El cliente compró en otro lugar');
  await dialogo.getByRole('button', { name: 'Sí, anular' }).click();
  await expect(avisoBreve(page, /^Proforma anulada/)).toBeVisible();
  await expect(
    page.getByText(/Anulada por Admin Demo Sur .* Motivo: El cliente compró en otro lugar/),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
});
