import { expect, test } from '@playwright/test';
import { abrir, ADMIN_NORTE, entrar, menu, usarEmpresa } from './ayudas';

test('un vendedor solo ve lo que su rol permite', async ({ page }) => {
  // admin.norte es Vendedor en Demo Sur.
  await entrar(page, ADMIN_NORTE);
  await usarEmpresa(page, 'Demo Sur');

  await expect(menu(page).getByRole('link', { name: 'Inicio' })).toBeVisible();
  await expect(menu(page).getByRole('link', { name: 'Empresa' })).toBeVisible();
  for (const oculto of ['Usuarios', 'Roles', 'Auditoría']) {
    await expect(menu(page).getByRole('link', { name: oculto })).toHaveCount(0);
  }

  // Entrar escribiendo la dirección tampoco muestra los datos.
  for (const ruta of ['/usuarios', '/roles', '/auditoria']) {
    await abrir(page, ruta);
    await expect(
      page.getByRole('heading', { level: 1, name: 'No tienes permiso para ver esto' }),
    ).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
  }

  // Como administrador de Demo Norte sí lo ve todo.
  await abrir(page, '/');
  await usarEmpresa(page, 'Demo Norte');
  for (const visible of ['Usuarios', 'Roles', 'Auditoría']) {
    await expect(menu(page).getByRole('link', { name: visible })).toBeVisible();
  }
});
