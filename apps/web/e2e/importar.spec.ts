import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/node';
import { abrir, ADMIN_NORTE, avisoBreve, entrar, rucFicticio, unico, usarEmpresa } from './ayudas';

async function excel(filas: (string | number | null)[][]): Promise<Buffer> {
  return writeXlsxFile(filas).toBuffer();
}

async function subir(page: Page, nombre: string, datos: Buffer) {
  await page.getByLabel('Archivo de Excel').setInputFiles({
    name: nombre,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: datos,
  });
  await page.getByRole('button', { name: 'Revisar archivo' }).click();
}

test('importa clientes: muestra los errores, no guarda nada hasta corregirlos y no repite el archivo', async ({
  page,
}) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  const marca = unico();
  const ruc = rucFicticio();
  const nombre = `Laboratorio Importado ${marca}`;
  const titulos = ['Tipo de documento', 'Número de documento', 'Nombre o razón social', 'Contacto'];

  await abrir(page, '/clientes');
  await page.getByRole('link', { name: 'Importar desde Excel' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Importar clientes desde Excel' }),
  ).toBeVisible();

  // La plantilla se descarga y es un Excel.
  const descarga = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Plantilla de clientes' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe('plantilla-clientes.xlsx');
  expect((await readFile(await archivo.path())).subarray(0, 2).toString()).toBe('PK');

  // Con una fila con error: se ve el motivo y no se puede importar.
  await subir(
    page,
    'con-error.xlsx',
    await excel([titulos, ['RUC', ruc, nombre, 'Ana Ficticia'], ['RUC', '123', 'Otro', null]]),
  );
  const revision = page.getByRole('heading', { name: '3. Revisa y confirma' });
  await expect(revision).toBeVisible();
  await expect(page.getByRole('button', { name: 'Errores: 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('cell', { name: 'El RUC tiene 11 dígitos' })).toBeVisible();
  await expect(page.getByText('Hay 1 fila con errores')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Importar/ })).toHaveCount(0);

  // Corregido: se confirma y queda guardado.
  const corregido = await excel([titulos, ['RUC', ruc, nombre, 'Ana Ficticia']]);
  await subir(page, 'corregido.xlsx', corregido);
  await expect(page.getByRole('button', { name: 'Nuevos: 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Importar 1 fila' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Clientes: 1 nuevo y 0 actualizados');
  await page.getByRole('button', { name: 'Sí, importar' }).click();
  await expect(avisoBreve(page, 'Importación lista: 1 nuevo y 0 actualizados')).toBeVisible();

  await page.getByRole('link', { name: 'Ver clientes' }).click();
  await page.getByRole('textbox', { name: 'Buscar' }).fill(ruc);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('link', { name: nombre })).toBeVisible();

  // El mismo archivo no se importa dos veces.
  await abrir(page, '/clientes/importar');
  await subir(page, 'corregido.xlsx', corregido);
  await expect(page.getByText(/Este archivo ya se importó el/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Importar/ })).toHaveCount(0);
});

test('importa productos con presentaciones; avisa nombres parecidos y la categoría nueva', async ({
  page,
}) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  const marca = unico();
  const nombre = `Glicerina importada ${marca}`;
  const categoria = `Importados ${marca}`;

  await abrir(page, '/productos');
  await page.getByRole('link', { name: 'Importar desde Excel' }).click();
  await subir(
    page,
    'productos.xlsx',
    await excel([
      ['Código', 'Nombre', 'Categoría', 'Unidad base', 'Presentaciones'],
      [null, nombre, categoria, 'L', 'Frasco: 250 ml; Galonera: 4 L'],
      [null, nombre.toUpperCase(), categoria, 'L', null],
    ]),
  );
  await expect(page.getByRole('button', { name: 'Nuevos: 2' })).toBeVisible();
  await expect(page.getByText(`Se creará la categoría ${categoria}`).first()).toBeVisible();
  await expect(page.getByText('Se parece al producto de la fila 2')).toBeVisible();

  await page.getByRole('button', { name: 'Importar 2 filas' }).click();
  await page.getByRole('button', { name: 'Sí, importar' }).click();
  await expect(avisoBreve(page, 'Importación lista: 2 nuevos y 0 actualizados')).toBeVisible();

  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}`);
  const fila = page.getByRole('row').filter({ hasText: nombre }).first();
  await expect(fila).toContainText(categoria);
  await fila.getByRole('link', { name: nombre }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await expect(
    page.getByRole('listitem', { name: 'Presentación 2' }).getByLabel('Nombre'),
  ).toHaveValue('Galonera');
});

test('Vendedor no puede importar', async ({ page }) => {
  // En Demo Sur, Admin Demo Norte es Vendedor.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  for (const lista of ['/clientes', '/productos']) {
    await abrir(page, lista);
    await expect(page.getByRole('link', { name: 'Importar desde Excel' })).toHaveCount(0);
    await abrir(page, `${lista}/importar`);
    await expect(
      page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
    ).toBeVisible();
  }
  const plantilla = await page.request.get('/plantillas/clientes');
  expect(plantilla.status()).toBe(403);
});
