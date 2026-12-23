import { expect, test } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  entrar,
  errorDelCampo,
  menu,
  rucFicticio,
  usarEmpresa,
} from './ayudas';

test('registra un cliente con un contacto y avisa si el RUC ya existe', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await menu(page).getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('link', { name: 'Nuevo cliente' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nuevo cliente' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // Errores junto al campo
  await page.getByLabel('Número de RUC').fill('20600000006');
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(await errorDelCampo(page.getByLabel('Número de RUC'))).toHaveText(
    'RUC no válido: revisa los dígitos',
  );
  await expect(await errorDelCampo(page.getByLabel('Razón social'))).toBeVisible();

  const ruc = rucFicticio();
  const nombre = `Cliente E2E ${ruc}`;
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByLabel('Dirección (opcional)').fill('Av. Ficticia 789, Lima');
  await page.getByLabel('Vendedor asignado').click();
  await page.getByRole('option', { name: 'Admin Demo Norte' }).click();
  await page.getByRole('button', { name: 'Agregar contacto' }).click();
  const contacto = page.getByRole('listitem', { name: 'Contacto 1' });
  await contacto.getByLabel('Nombre').fill('Ana Compras');
  await contacto.getByLabel('Teléfono o WhatsApp').fill('+51 900 000 001');
  await page.getByRole('button', { name: 'Registrar cliente' }).click();

  await expect(avisoBreve(page, `Cliente registrado: ${nombre}`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Contacto 1' }).getByLabel('Nombre')).toHaveValue(
    'Ana Compras',
  );

  // Aparece en la lista, y se encuentra por el RUC
  await abrir(page, `/clientes?busqueda=${ruc}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText(
    'Admin Demo Norte',
  );

  // El mismo RUC otra vez: avisa y lleva al que ya existe
  await abrir(page, '/clientes/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill('Copia');
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(page.locator('[data-slot=alert]')).toContainText(
    'Ya hay un cliente con ese documento en esta empresa',
  );
  await page.getByRole('link', { name: 'Abrir el cliente que ya existe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
});

test('edita y desactiva un cliente con confirmación', async ({ page }) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/clientes/nuevo');
  const ruc = rucFicticio();
  const nombre = `Para Desactivar ${ruc}`;
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await page.waitForLoadState('networkidle');

  const guardar = page.getByRole('button', { name: 'Guardar cambios' });
  await expect(guardar).toBeDisabled();
  await page.getByLabel('Notas (opcional)').fill('Paga a 30 días');
  await guardar.click();
  await expect(avisoBreve(page, `Cambios guardados: ${nombre}`)).toBeVisible();
  await expect(guardar).toBeDisabled();

  await page.getByRole('button', { name: 'Desactivar cliente' }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText(`¿Desactivar a ${nombre}?`);
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Desactivar cliente' })).toBeVisible();

  await page.getByRole('button', { name: 'Desactivar cliente' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, desactivar' }).click();
  await expect(page.getByRole('button', { name: 'Reactivar cliente' })).toBeVisible();

  // Ya no sale entre los activos, sí entre los desactivados
  await abrir(page, `/clientes?busqueda=${ruc}`);
  await expect(page.getByText('Ningún cliente coincide con la búsqueda')).toBeVisible();
  await abrir(page, `/clientes?busqueda=${ruc}&estado=desactivados`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toContainText('Desactivado');
});

test('un vendedor registra clientes; otra empresa no los ve', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');
  await abrir(page, '/clientes/nuevo');
  const ruc = rucFicticio();
  const nombre = `De Vendedor ${ruc}`;
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  const direccion = page.url();
  await abrir(page, '/');
  await usarEmpresa(page, 'Demo Norte');

  // Demo Norte no lo ve: ni en la lista ni abriendo su dirección
  await abrir(page, `/clientes?busqueda=${ruc}&estado=todos`);
  await expect(page.getByText('Ningún cliente coincide con la búsqueda')).toBeVisible();
  await abrir(page, new URL(direccion).pathname);
  await expect(page.getByText('Ese cliente no existe en esta empresa')).toBeVisible();

  // Demo Sur sí, y su administradora también
  await page.context().clearCookies();
  await entrar(page, ADMIN_SUR);
  await abrir(page, `/clientes?busqueda=${ruc}`);
  await expect(page.getByRole('row', { name: new RegExp(nombre) })).toBeVisible();
});
