import { expect, test } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  avisoBreve,
  entrar,
  errorDelCampo,
  menu,
  rucFicticio,
  unico,
  usarEmpresa,
} from './ayudas';

test('el administrador crea, edita y desactiva un almacén', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await menu(page).getByRole('link', { name: 'Empresa' }).click();
  await page.getByRole('link', { name: 'Ver almacenes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Almacenes' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  const nuevo = page.getByRole('form', { name: 'Nuevo almacén' });
  await nuevo.getByRole('button', { name: 'Crear almacén' }).click();
  await expect(nuevo.getByText('Escribe el nombre del almacén')).toBeVisible();

  const nombre = `Almacén E2E ${unico()}`;
  await nuevo.getByLabel('Nombre').fill(nombre);
  await nuevo.getByLabel('Dirección (opcional)').fill('Av. Ficticia 321');
  await nuevo.getByRole('button', { name: 'Crear almacén' }).click();
  await expect(avisoBreve(page, `Almacén creado: ${nombre}`)).toBeVisible();

  // El mismo nombre en mayúsculas: no se repite.
  await nuevo.getByLabel('Nombre').fill(nombre.toUpperCase());
  await nuevo.getByRole('button', { name: 'Crear almacén' }).click();
  await expect(nuevo.getByText('Ya hay un almacén con ese nombre')).toBeVisible();

  const fila = page.getByRole('listitem', { name: nombre });
  await fila.getByRole('button', { name: 'Editar' }).click();
  await fila.getByLabel('Dirección (opcional)').fill('Av. Ficticia 654');
  await fila.getByRole('button', { name: 'Guardar' }).click();
  await expect(avisoBreve(page, `Almacén guardado: ${nombre}`)).toBeVisible();
  await expect(page.getByRole('listitem', { name: nombre })).toContainText('Av. Ficticia 654');

  await page
    .getByRole('listitem', { name: nombre })
    .getByRole('button', { name: 'Desactivar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, desactivar' }).click();
  await expect(avisoBreve(page, `Almacén desactivado: ${nombre}`)).toBeVisible();
  await expect(page.getByRole('listitem', { name: nombre })).toContainText('Desactivado');
});

test('registra un proveedor, avisa si el RUC ya existe y lo encuentra en la lista', async ({
  page,
}) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await menu(page).getByRole('link', { name: 'Proveedores' }).click();
  await page.getByRole('link', { name: 'Nuevo proveedor' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nuevo proveedor' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  await page.getByLabel('Número de RUC').fill('20600000006');
  await page.getByRole('button', { name: 'Registrar proveedor' }).click();
  await expect(await errorDelCampo(page.getByLabel('Número de RUC'))).toHaveText(
    'RUC no válido: revisa los dígitos',
  );

  const ruc = rucFicticio();
  const nombre = `Proveedor E2E ${ruc}`;
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByLabel('Contacto (opcional)').fill('Luis Ventas');
  await page.getByLabel('Teléfono (opcional)').fill('+51 900 000 002');
  await page.getByRole('button', { name: 'Registrar proveedor' }).click();
  await expect(avisoBreve(page, `Proveedor registrado: ${nombre}`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();

  await abrir(page, `/proveedores?busqueda=${ruc}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('Activo');

  await abrir(page, '/proveedores/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill('Copia');
  await page.getByRole('button', { name: 'Registrar proveedor' }).click();
  await expect(page.locator('[data-slot=alert]')).toContainText(
    'Ya hay un proveedor con ese documento',
  );
  await page.getByRole('link', { name: 'Abrir el proveedor que ya existe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
});

test('un vendedor no ve proveedores', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await expect(menu(page).getByRole('link', { name: 'Proveedores' })).toHaveCount(0);
  await abrir(page, '/proveedores');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esto' }),
  ).toBeVisible();
});
