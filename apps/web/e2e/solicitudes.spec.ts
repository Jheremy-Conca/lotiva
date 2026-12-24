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

// Etapa 3a, en Demo Sur: ahí Admin Sur es administrador (ve todas las solicitudes) y Admin
// Norte es vendedor (ve solo las suyas). No se envía ningún mensaje: solo se copia.
const producto = `Glicerina SL ${unico()}`;

async function crearCliente(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const nombre = `Cliente Solicitud ${ruc}`;
  await abrir(page, '/clientes/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  await expect(avisoBreve(page, `Cliente registrado: ${nombre}`)).toBeVisible();
  return nombre;
}

/** Solo con el teclado: cliente, Enter, mensaje, Ctrl+Enter. */
async function registrarSolicitud(page: Page, cliente: string, mensaje: string) {
  await abrir(page, '/solicitudes');
  await elegir(page, 'Cliente', cliente.slice(-11));
  await expect(page.getByLabel('Qué pidió')).toBeFocused();
  await page.keyboard.type(mensaje);
  await page.keyboard.press('Control+Enter');
  await expect(avisoBreve(page, `Solicitud registrada: ${cliente}`)).toBeVisible();
}

const tarjeta = (page: Page, cliente: string) =>
  page.getByRole('listitem', { name: `Solicitud de ${cliente}` });

test.describe.serial('solicitudes y seguimiento', () => {
  let cliente = '';

  test('se registra con cliente y mensaje y queda para hoy en la bandeja', async ({ page }) => {
    await entrar(page, ADMIN_SUR);
    await usarEmpresa(page, 'Demo Sur');
    await expect(menu(page).getByRole('link', { name: 'Solicitudes' })).toBeVisible();
    cliente = await crearCliente(page);
    await registrarSolicitud(page, cliente, 'Necesito 2 kg de glicerina, ¿precio?');

    const s = tarjeta(page, cliente);
    await expect(s).toContainText('Necesito 2 kg de glicerina, ¿precio?');
    await expect(s).toContainText('Cotizar');
    await expect(s).toContainText('Hoy');
    await expect(page.getByRole('link', { name: /Por seguir hoy/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('un vendedor no ve las solicitudes de otro', async ({ page }) => {
    await entrar(page, ADMIN_NORTE);
    await usarEmpresa(page, 'Demo Sur');
    await abrir(page, `/solicitudes?vista=por_cotizar&busqueda=${encodeURIComponent(cliente)}`);
    await expect(page.getByText('Ninguna solicitud coincide')).toBeVisible();
    await expect(page.getByLabel('Vendedor')).toHaveCount(0);
  });

  test('duplicar copia la proforma, muestra el stock y deja la original igual', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await entrar(page, ADMIN_SUR);
    await usarEmpresa(page, 'Demo Sur');
    await crearProductoEnGramos(page, producto);

    // Cotizar desde la solicitud: el cliente ya viene elegido.
    await abrir(page, '/solicitudes?vista=por_cotizar');
    await tarjeta(page, cliente).getByRole('link', { name: 'Cotizar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nueva proforma' })).toBeVisible();
    await expect(page.getByText(cliente, { exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await elegir(page, 'Agregar producto', producto);
    await expect(page.getByText('Disponible: 0 g')).toBeVisible();
    await page.getByLabel(/^Cantidad de /).fill('2000');
    await expect(page.getByText('Disponible: 0 g · no alcanza')).toBeVisible();
    await page.getByLabel(/^Valor unitario sin IGV de /).fill('0.05');
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await expect(avisoBreve(page, /^Proforma guardada/)).toBeVisible();
    await page.getByRole('button', { name: 'Emitir' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
    await expect(avisoBreve(page, /^Proforma emitida/)).toBeVisible();
    const titulo = page.getByRole('heading', { level: 1, name: /^Proforma / });
    const numero = ((await titulo.textContent()) ?? '').replace('Proforma ', '');
    const original = page.url();

    // Mensaje para WhatsApp: se copia, no se envía.
    await page.getByRole('button', { name: 'Copiar mensaje' }).click();
    await expect(avisoBreve(page, /^Mensaje copiado/)).toBeVisible();
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiado).toContain(`Le envío la proforma ${numero}`);
    expect(copiado).toContain('S/ 118.00');

    await page.getByRole('button', { name: 'Duplicar' }).click();
    await expect(avisoBreve(page, /^Copia guardada como borrador/)).toBeVisible();
    await expect(page).toHaveURL(/\/proformas\/[0-9a-f-]+\/editar$/);
    await expect(page.getByLabel(/^Valor unitario sin IGV de /)).toHaveValue('0.05');
    await expect(page.getByText('Disponible: 0 g · no alcanza')).toBeVisible();

    await abrir(page, original);
    await expect(titulo).toHaveText(`Proforma ${numero}`);
    await expect(page.getByText('Emitida', { exact: true })).toBeVisible();
  });

  test.describe('desde el celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('marcar enviada, reprogramar y perder con motivo', async ({ page }) => {
      // La empresa activa (Demo Sur) quedó guardada en la prueba anterior; en el celular el
      // selector de empresa está dentro del menú.
      await entrar(page, ADMIN_SUR);
      await abrir(page, '/solicitudes?vista=por_cotizar');
      const s = tarjeta(page, cliente);

      await s.getByRole('button', { name: 'Enviada' }).tap();
      const dialogo = page.getByRole('alertdialog');
      await expect(dialogo.getByRole('radio')).toBeChecked();
      await dialogo.getByRole('button', { name: 'Marcar enviada' }).tap();
      await expect(avisoBreve(page, /^Proforma marcada como enviada/)).toBeVisible();

      await abrir(page, '/solicitudes?vista=enviadas');
      await expect(s).toContainText('Preguntar si acepta la proforma');

      await s.getByRole('button', { name: 'Reprogramar' }).tap();
      await dialogo.getByLabel('Acción', { exact: true }).fill('Llamar al jefe de compras');
      await dialogo.getByRole('button', { name: 'Mañana' }).tap();
      await dialogo.getByRole('button', { name: 'Guardar' }).tap();
      await expect(avisoBreve(page, /^Próxima acción guardada/)).toBeVisible();
      await expect(s).toContainText('Llamar al jefe de compras');

      await s.getByRole('button', { name: 'Perdida' }).tap();
      await dialogo.getByRole('button', { name: 'Sí, marcar perdida' }).tap();
      await expect(dialogo.getByText('Escribe el motivo')).toBeVisible();
      await dialogo.getByLabel('Motivo').fill('Compró a otro proveedor');
      await dialogo.getByRole('button', { name: 'Sí, marcar perdida' }).tap();
      await expect(avisoBreve(page, /^Solicitud perdida/)).toBeVisible();

      await abrir(page, '/solicitudes?vista=perdidas');
      await expect(s).toContainText('Compró a otro proveedor');
      // En el celular la página no se desborda a lo ancho.
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(390);
    });
  });
});
