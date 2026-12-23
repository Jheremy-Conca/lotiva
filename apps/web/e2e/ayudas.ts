import { expect, type Locator, type Page } from '@playwright/test';
import { rucValido } from '@lotiva/shared';

/** Usuarios ficticios que crea `pnpm db:seed`. */
export const ADMIN_NORTE = 'admin.norte@demo.test'; // Administrador en Demo Norte, Vendedor en Demo Sur
export const ADMIN_SUR = 'admin.sur@demo.test'; // Administrador en Demo Sur

export function contrasena(): string {
  const valor = process.env['SEED_CONTRASENA'];
  if (!valor) throw new Error('Falta SEED_CONTRASENA (la misma que usó pnpm db:seed)');
  return valor;
}

/** Texto único por ejecución, para no chocar con datos de corridas anteriores. */
export function unico(): string {
  return `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`;
}

/**
 * Abre una pantalla y espera a que termine de cargar. Si se escribe antes de que
 * React tome el control, lo escrito puede perderse o mezclarse.
 */
export async function abrir(page: Page, ruta: string) {
  await page.goto(ruta);
  await page.waitForLoadState('networkidle');
}

/** RUC ficticio distinto en cada corrida, con dígito verificador válido. */
export function rucFicticio(): string {
  const base = `209${unico().slice(-7).padStart(7, '0')}`;
  for (let digito = 0; digito <= 9; digito++) {
    const ruc = `${base}${String(digito)}`;
    if (rucValido(ruc)) return ruc;
  }
  throw new Error('No se pudo armar un RUC de prueba');
}

export async function iniciarSesion(page: Page, correo: string, clave = contrasena()) {
  await abrir(page, '/iniciar-sesion');
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña').fill(clave);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

/** Entra y espera el inicio. */
export async function entrar(page: Page, correo: string) {
  await iniciarSesion(page, correo);
  await expect(page.getByRole('heading', { level: 1, name: /^Hola,/ })).toBeVisible();
}

export function empresaActiva(page: Page): Locator {
  return page.locator('[data-prueba=empresa-activa]');
}

/**
 * La empresa activa se guarda en el servidor: una prueba anterior pudo dejar otra.
 * Cambia a `nombre` desde la barra superior si hace falta.
 */
export async function usarEmpresa(page: Page, nombre: string) {
  if ((await empresaActiva(page).innerText()).includes(nombre)) return;
  await page.locator('[data-prueba=selector-empresa]').click();
  await page.getByRole('menuitem', { name: new RegExp(nombre) }).click();
  await expect(empresaActiva(page)).toContainText(nombre);
}

export function menu(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Menú principal' });
}

/** Aviso breve (arriba a la derecha) con ese texto. */
export function avisoBreve(page: Page, texto: string | RegExp): Locator {
  return page.locator('[data-sonner-toast]').filter({ hasText: texto });
}

/** Mensaje de error que el formulario muestra debajo de un campo. */
export async function errorDelCampo(campo: Locator): Promise<Locator> {
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  const id = await campo.getAttribute('aria-describedby');
  if (!id) throw new Error('El campo no apunta a su mensaje de error');
  return campo.page().locator(`[id="${id}"]`);
}

// Compras: proveedor, producto en g y buscadores de los formularios.

export async function crearProveedor(page: Page): Promise<string> {
  const ruc = rucFicticio();
  const nombre = `Proveedor ${ruc}`;
  await abrir(page, '/proveedores/nuevo');
  await page.getByLabel('Número de RUC').fill(ruc);
  await page.getByLabel('Razón social').fill(nombre);
  await page.getByRole('button', { name: 'Registrar proveedor' }).click();
  await expect(avisoBreve(page, `Proveedor registrado: ${nombre}`)).toBeVisible();
  return nombre;
}

export async function crearProductoEnGramos(page: Page, nombre: string) {
  await abrir(page, '/productos/nuevo');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Unidad base').click();
  await page.getByRole('option', { name: 'g (gramo)' }).click();
  await page.getByRole('button', { name: 'Registrar producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
}

export async function elegir(page: Page, buscador: string, texto: string) {
  const campo = page.getByRole('combobox', { name: buscador });
  await campo.fill(texto);
  await expect(page.getByRole('option', { name: new RegExp(texto) })).toBeVisible();
  await campo.press('Enter');
}
