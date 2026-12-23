import { expect, test } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  entrar,
  errorDelCampo,
  menu,
  unico,
  usarEmpresa,
} from './ayudas';

test('crea una categoría y un producto con presentaciones; el código es automático', async ({
  page,
}) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  const marca = unico();
  const categoria = `Ceras ${marca}`;
  const nombre = `Cera ficticia ${marca}`;

  // Categoría
  await menu(page).getByRole('link', { name: 'Productos' }).click();
  await page.getByRole('link', { name: 'Categorías' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Nueva categoría').fill(categoria);
  await page.getByRole('button', { name: 'Crear categoría' }).click();
  await expect(avisoBreve(page, `Categoría creada: ${categoria}`)).toBeVisible();
  await page.getByLabel('Nueva categoría').fill(categoria.toUpperCase());
  await page.getByRole('button', { name: 'Crear categoría' }).click();
  await expect(await errorDelCampo(page.getByLabel('Nueva categoría'))).toHaveText(
    'Ya hay una categoría con ese nombre',
  );

  // Producto: errores junto al campo
  await abrir(page, '/productos/nuevo');
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(await errorDelCampo(page.getByLabel('Nombre'))).toBeVisible();
  await expect(await errorDelCampo(page.getByLabel('Unidad base'))).toHaveText('Elige una unidad');

  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Categoría').click();
  await page.getByRole('option', { name: categoria }).click();
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'kg (kilogramo)' }).click();

  // Presentaciones: balde de 20 kg y sobre de 70 g (= 0.07 kg)
  await page.getByRole('button', { name: 'Agregar presentación' }).click();
  const balde = page.getByRole('listitem', { name: 'Presentación 1' });
  await balde.getByLabel('Nombre').fill('Balde 20 kg');
  await balde.getByLabel('Cantidad').fill('20');
  await page.getByRole('button', { name: 'Agregar presentación' }).click();
  const sobre = page.getByRole('listitem', { name: 'Presentación 2' });
  await sobre.getByLabel('Nombre').fill('Sobre 70 g');
  await sobre.getByLabel('Cantidad').fill('70');
  await sobre.getByLabel('Unidad').click();
  // Solo se ofrecen unidades de peso
  await expect(page.getByRole('option')).toHaveText(['g', 'kg']);
  await page.getByRole('option', { name: 'g', exact: true }).click();
  await expect(sobre).toContainText('= 0.07 kg');

  await page.getByRole('button', { name: 'Registrar producto' }).click();
  const aviso = avisoBreve(page, /^Producto registrado: P-\d{5} /);
  await expect(aviso).toBeVisible();
  const codigo = /P-\d{5}/.exec(await aviso.innerText())?.[0] ?? '';
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await expect(page.getByText(`Código ${codigo}`)).toBeVisible();

  // En la lista, filtrando por la categoría y buscando por código
  await abrir(page, '/productos/categorias');
  await page.getByRole('link', { name: categoria }).click();
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText(codigo);
  await abrir(page, `/productos?busqueda=${codigo}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('kg');
});

test('edita, desactiva con confirmación y no mezcla volumen con peso', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  const nombre = `Alcohol ficticio ${unico()}`;

  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'L (litro)' }).click();
  await page.getByRole('button', { name: 'Agregar presentación' }).click();
  const frasco = page.getByRole('listitem', { name: 'Presentación 1' });
  await frasco.getByLabel('Nombre').fill('Frasco 250 ml');
  await frasco.getByLabel('Cantidad').fill('250');
  await frasco.getByLabel('Unidad').click();
  await page.getByRole('option', { name: 'ml', exact: true }).click();
  await expect(frasco).toContainText('= 0.25 L');
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // Cambiar la unidad base a kg deja el frasco en ml: no se puede guardar
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'kg (kilogramo)' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(
    await errorDelCampo(
      page.getByRole('listitem', { name: 'Presentación 1' }).getByLabel('Unidad'),
    ),
  ).toHaveText('No se puede usar ml en un producto en kg');

  // Volver a L y guardar otro nombre
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'L (litro)' }).click();
  await page.getByLabel('Nombre', { exact: true }).first().fill(`${nombre} editado`);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(avisoBreve(page, /Cambios guardados: P-\d{5} /)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: `${nombre} editado` })).toBeVisible();

  // Desactivar pide confirmación
  await page.getByRole('button', { name: 'Desactivar producto' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Desactivado', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desactivar producto' }).click();
  await page.getByRole('button', { name: 'Sí, desactivar' }).click();
  await expect(avisoBreve(page, /Producto desactivado/)).toBeVisible();
  await expect(page.getByText('Desactivado', { exact: true })).toBeVisible();

  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}`);
  await expect(page.getByText('Ningún producto coincide con la búsqueda')).toBeVisible();
  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}&estado=desactivados`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toBeVisible();
});

test('Vendedor ve productos sin editarlos, y otra empresa no los ve', async ({ page }) => {
  // En Demo Sur, Admin Demo Norte es Vendedor.
  await entrar(page, ADMIN_SUR);
  await usarEmpresa(page, 'Demo Sur');
  const nombre = `Lanolina de Sur ${unico()}`;
  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'g (gramo)' }).click();
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  const enlace = page.url();
  await page.context().clearCookies();

  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await abrir(page, '/productos');
  await expect(page.getByRole('link', { name: 'Nuevo producto' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Buscar' }).fill(nombre);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('link', { name: nombre }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Desactivar producto' })).toHaveCount(0);
  await expect(page.getByText('Sin precio de lista')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar precio' })).toHaveCount(0);

  // Desde Demo Norte, ni en la lista ni por el enlace directo
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}&estado=todos`);
  await expect(page.getByText('Ningún producto coincide con la búsqueda')).toBeVisible();
  await abrir(page, enlace);
  await expect(page.getByText('Ese producto no existe en esta empresa')).toBeVisible();
});

test('pone, cambia y quita el precio de lista; cambiar la unidad lo quita', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  const nombre = `Ácido ficticio ${unico()}`;

  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'kg (kilogramo)' }).click();
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // Error junto al campo
  const precio = page.getByLabel('Precio por kg, sin IGV (vacío = sin precio)');
  await precio.fill('2.12345');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(await errorDelCampo(precio)).toHaveText(
    'Usa solo números en el precio, con hasta 4 decimales',
  );

  // Precio en soles: se ve en la lista
  await precio.fill('42');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(avisoBreve(page, /^Precio de lista guardado: P-\d{5} /)).toBeVisible();
  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('S/ 42.00');

  // Cambiar a dólares
  await page.getByRole('link', { name: nombre }).click();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Moneda').click();
  await page.getByRole('option', { name: 'Dólares (US$)' }).click();
  await precio.fill('11.5');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(avisoBreve(page, /^Precio de lista guardado/)).toBeVisible();
  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('US$ 11.50');

  // Cambiar la unidad base avisa y quita el precio
  await page.getByRole('link', { name: nombre }).click();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'g (gramo)' }).click();
  await expect(
    page.getByText('El precio de lista es por kg: al guardar con otra unidad, se quitará.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(avisoBreve(page, /Cambios guardados/)).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Precio por g, sin IGV (vacío = sin precio)')).toHaveValue('');

  // Ponerlo por gramo y luego quitarlo dejando el campo vacío
  const porGramo = page.getByLabel('Precio por g, sin IGV (vacío = sin precio)');
  await porGramo.fill('2.8');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(avisoBreve(page, /^Precio de lista guardado/)).toBeVisible();
  await porGramo.fill('');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(avisoBreve(page, /^Precio de lista quitado/)).toBeVisible();
  await abrir(page, `/productos?busqueda=${encodeURIComponent(nombre)}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).not.toContainText('S/');
});
