import { expect, test, type Page } from '@playwright/test';
import {
  abrir,
  ADMIN_NORTE,
  ADMIN_SUR,
  avisoBreve,
  entrar,
  rucFicticio,
  unico,
  usarEmpresa,
} from './ayudas';

// Etapa 3b (decisión 0016). En Demo Sur, ADMIN_NORTE es Vendedor: da un descuento sobre el
// tope (5 %); el Administrador (ADMIN_SUR) lo ve en sus avisos y lo aprueba desde el
// celular; después el vendedor emite.

/** Busca en un buscador de la proforma y elige con el teclado. */
async function elegir(page: Page, buscador: string, texto: string, opcion: string | RegExp) {
  const campo = page.getByRole('combobox', { name: buscador });
  await campo.fill(texto);
  await expect(page.getByRole('option', { name: opcion })).toBeVisible();
  await campo.press('Enter');
}

test.describe.serial('descuento sobre el tope', () => {
  const marca = unico();
  const cliente = `Cliente Descuento ${marca}`;
  const producto = `Resina ficticia ${marca}`;
  let numero = '';

  test('el Administrador registra cliente y producto', async ({ page }) => {
    await entrar(page, ADMIN_SUR);
    await usarEmpresa(page, 'Demo Sur');
    await abrir(page, '/clientes/nuevo');
    await page.getByLabel('Número de RUC').fill(rucFicticio());
    await page.getByLabel('Razón social').fill(cliente);
    await page.getByRole('button', { name: 'Registrar cliente' }).click();
    await expect(avisoBreve(page, `Cliente registrado: ${cliente}`)).toBeVisible();

    await abrir(page, '/productos/nuevo');
    await page.getByLabel('Nombre').fill(producto);
    await page.getByLabel('Unidad base').click();
    await page.getByRole('option', { name: 'kg (kilogramo)' }).click();
    await page.getByRole('button', { name: 'Registrar producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: producto })).toBeVisible();
  });

  test('el vendedor da 10 % con motivo y no puede emitir', async ({ page }) => {
    await entrar(page, ADMIN_NORTE);
    await usarEmpresa(page, 'Demo Sur');
    await abrir(page, '/proformas/nueva');
    await elegir(page, 'Cliente', marca, cliente);
    await elegir(page, 'Agregar producto', producto, new RegExp(producto));

    const cantidad = page.getByLabel(new RegExp(`Cantidad de .*${producto} en kg`));
    await cantidad.fill('10');
    await cantidad.press('Enter');
    await expect(
      page.getByLabel(new RegExp(`Valor unitario sin IGV de .*${producto}`)),
    ).toBeFocused();
    await page.keyboard.type('100');
    // El descuento es opcional: Tab desde el precio. Enter pasa al motivo.
    await page.keyboard.press('Tab');
    const descuento = page.getByLabel(new RegExp(`Descuento en porcentaje de .*${producto}`));
    await expect(descuento).toBeFocused();
    await descuento.fill('10');
    await descuento.press('Enter');
    const motivo = page.getByLabel(new RegExp(`Motivo del descuento de .*${producto}`));
    await expect(motivo).toBeFocused();

    // Sin motivo no se guarda.
    await motivo.fill('');
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await expect(page.getByText('Escribe el motivo del descuento')).toBeVisible();
    await motivo.fill('Compra por volumen');

    // 10 kg × 100 = 1,000.00 − 100.00 = 900.00; IGV 162.00; total 1,062.00.
    const totales = page.getByLabel('Totales');
    await expect(totales).toContainText('−S/ 100.00');
    await expect(totales).toContainText('S/ 900.00');
    await expect(totales).toContainText('S/ 162.00');
    await expect(totales).toContainText('S/ 1,062.00');
    await expect(page.getByText(/supera el tope de 5 %/)).toBeVisible();

    await motivo.press('Control+Enter');
    await expect(avisoBreve(page, /^Proforma guardada: /)).toBeVisible();
    const titulo = page.getByRole('heading', { level: 1, name: /^Proforma [A-Z0-9]{4}-\d{8}$/ });
    numero = (await titulo.innerText()).replace('Proforma ', '');
    await expect(page.getByRole('alert').filter({ hasText: 'supera el tope' })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(producto) })).toContainText(
      'Compra por volumen',
    );
    await expect(page.getByRole('button', { name: 'Emitir' })).toBeDisabled();
    // El vendedor no ve el botón de aprobar.
    await expect(page.getByRole('button', { name: 'Aprobar descuento' })).toHaveCount(0);
  });

  test.describe('desde el celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('el Administrador lo ve en sus avisos y lo aprueba', async ({ page }) => {
      // Demo Sur quedó como empresa activa en la primera prueba.
      await entrar(page, ADMIN_SUR);
      await expect(page.locator('[data-prueba=campana-avisos]')).toHaveAttribute(
        'aria-label',
        /Avisos: \d+ pendientes/,
      );
      await page.locator('[data-prueba=campana-avisos]').tap();
      await expect(page.getByRole('heading', { level: 1, name: 'Avisos' })).toBeVisible();
      const aviso = page.getByRole('listitem', { name: `Descuento por aprobar: ${cliente}` });
      await expect(aviso).toContainText(numero);
      // En el celular la lista no se desborda a lo ancho.
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(390);

      await aviso.getByRole('link', { name: 'Revisar descuento' }).tap();
      await expect(
        page.getByRole('heading', { level: 1, name: `Proforma ${numero}` }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Aprobar descuento' }).tap();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, aprobar' }).tap();
      await expect(avisoBreve(page, `Descuento aprobado: ${numero}`)).toBeVisible();
      await expect(page.getByText(/^Descuento aprobado por /)).toBeVisible();

      await abrir(page, '/avisos');
      await expect(
        page.getByRole('listitem', { name: `Descuento por aprobar: ${cliente}` }),
      ).toHaveCount(0);
    });
  });

  test('con la aprobación, el vendedor emite', async ({ page }) => {
    await entrar(page, ADMIN_NORTE);
    await usarEmpresa(page, 'Demo Sur');
    await abrir(page, '/proformas');
    await page.getByRole('textbox', { name: 'Buscar' }).fill(numero);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('link', { name: numero }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Proforma ${numero}` })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Emitir' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, emitir' }).click();
    await expect(avisoBreve(page, `Proforma emitida: ${numero}`)).toBeVisible();
  });
});
