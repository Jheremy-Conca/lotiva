import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, avisoBreve, entrar, usarEmpresa } from './ayudas';

test('cambia permisos de un rol con confirmación; los de administrador no se pueden dar', async ({
  page,
}) => {
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Norte');
  await abrir(page, '/roles');

  const vendedor = page.locator('[data-slot=card]', {
    has: page.getByRole('heading', { name: 'Vendedor', exact: true }),
  });
  const guardar = vendedor.getByRole('button', { name: 'Guardar permisos' });

  await expect(vendedor.getByRole('checkbox', { name: /Ver auditoría/ })).toBeDisabled();
  await expect(guardar).toBeDisabled();

  const casilla = vendedor.getByRole('checkbox', { name: 'Editar datos de la empresa' });
  await expect(casilla).not.toBeChecked();

  // Agregar
  await casilla.click();
  await guardar.click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText('Se agregan:');
  await expect(dialogo).toContainText('Editar datos de la empresa');
  await dialogo.getByRole('button', { name: 'Sí, guardar' }).click();
  await expect(avisoBreve(page, 'Permisos guardados: Vendedor')).toBeVisible();
  await page.reload();
  await expect(casilla).toBeChecked();

  // Quitar (y dejarlo como estaba)
  await casilla.click();
  await guardar.click();
  await expect(page.getByRole('alertdialog')).toContainText('Se quitan:');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, guardar' }).click();
  await expect(guardar).toBeDisabled();
  await page.reload();
  await expect(casilla).not.toBeChecked();
});
