import { z } from 'zod';

export const CLIENTES_POR_PAGINA = 20;
export const MAXIMO_CONTACTOS = 20;

export const TIPOS_DOCUMENTO = ['ruc', 'dni'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export const ETIQUETAS_TIPOS_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  ruc: 'RUC',
  dni: 'DNI',
};

const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;
const PREFIJOS_RUC = ['10', '15', '16', '17', '20'] as const;

/**
 * RUC de SUNAT: 11 dígitos, empieza en 10, 15, 16, 17 o 20, y el último es el
 * dígito verificador (módulo 11 con pesos 5, 4, 3, 2, 7, 6, 5, 4, 3, 2).
 */
export function rucValido(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) return false;
  if (!PREFIJOS_RUC.some((prefijo) => ruc.startsWith(prefijo))) return false;
  const suma = PESOS_RUC.reduce((total, peso, i) => total + peso * Number(ruc[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 10 ? 0 : resto === 11 ? 1 : resto;
  return verificador === Number(ruc[10]);
}

export function dniValido(dni: string): boolean {
  return /^\d{8}$/.test(dni);
}

/** Texto opcional de un formulario: "" o solo espacios se guarda como vacío (null). */
const textoOpcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .transform((valor) => (valor === '' ? null : valor))
    .nullable()
    .default(null);

export const contactoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre del contacto')
    .max(120, 'Nombre demasiado largo'),
  telefono: textoOpcional(30, 'Teléfono demasiado largo').refine(
    (valor) => valor === null || /^\+?[\d\s()-]{6,}$/.test(valor),
    'Teléfono no válido: usa solo números, espacios, +, - o paréntesis',
  ),
  correo: textoOpcional(254, 'Correo demasiado largo').refine(
    (valor) => valor === null || z.email().safeParse(valor).success,
    'Correo no válido',
  ),
});
export type Contacto = z.infer<typeof contactoSchema>;

/** Datos de un cliente al crearlo o editarlo. El documento no se repite en la empresa. */
export const datosClienteSchema = z
  .object({
    tipoDocumento: z.enum(TIPOS_DOCUMENTO, { error: 'Elige RUC o DNI' }),
    numeroDocumento: z.string().trim(),
    nombre: z
      .string()
      .trim()
      .min(1, 'Escribe el nombre o la razón social')
      .max(200, 'Nombre demasiado largo'),
    direccion: textoOpcional(300, 'Dirección demasiado larga'),
    vendedorId: z
      .union([z.uuid('Vendedor no válido'), z.literal('')])
      .transform((valor) => (valor === '' ? null : valor))
      .nullable()
      .default(null),
    notas: textoOpcional(2000, 'Las notas no pueden pasar de 2000 caracteres'),
    contactos: z
      .array(contactoSchema)
      .max(MAXIMO_CONTACTOS, `Máximo ${String(MAXIMO_CONTACTOS)} contactos`)
      .default([]),
  })
  .superRefine((datos, ctx) => {
    const { tipoDocumento: tipo, numeroDocumento: numero } = datos;
    if (tipo === 'ruc' && !rucValido(numero)) {
      ctx.addIssue({
        code: 'custom',
        path: ['numeroDocumento'],
        message: /^\d{11}$/.test(numero)
          ? 'RUC no válido: revisa los dígitos'
          : 'El RUC tiene 11 dígitos',
      });
    }
    if (tipo === 'dni' && !dniValido(numero)) {
      ctx.addIssue({
        code: 'custom',
        path: ['numeroDocumento'],
        message: 'El DNI tiene 8 dígitos',
      });
    }
  });
export type DatosCliente = z.infer<typeof datosClienteSchema>;

export const ESTADOS_FILTRO = ['activos', 'desactivados', 'todos'] as const;

const vacioComoNoEnviado = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

/** Filtros del listado de clientes (vienen en la URL). */
export const filtroClientesSchema = z.object({
  busqueda: vacioComoNoEnviado(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  vendedorId: vacioComoNoEnviado(z.uuid('Vendedor no válido')),
  estado: z.preprocess(
    (valor) => (valor === '' ? undefined : valor),
    z.enum(ESTADOS_FILTRO, { error: 'Estado no válido' }).default('activos'),
  ),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroClientes = z.infer<typeof filtroClientesSchema>;

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const clienteResumenSchema = z.object({
  id: z.uuid(),
  tipoDocumento: z.enum(TIPOS_DOCUMENTO),
  numeroDocumento: z.string(),
  nombre: z.string(),
  vendedor: personaSchema.nullable(),
  activo: z.boolean(),
});
export type ClienteResumen = z.infer<typeof clienteResumenSchema>;

export const clienteSchema = clienteResumenSchema.extend({
  direccion: z.string().nullable(),
  notas: z.string().nullable(),
  contactos: z.array(
    z.object({
      id: z.uuid(),
      nombre: z.string(),
      telefono: z.string().nullable(),
      correo: z.string().nullable(),
    }),
  ),
});
export type Cliente = z.infer<typeof clienteSchema>;

export const respuestaClientesSchema = z.object({
  elementos: z.array(clienteResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaClientes = z.infer<typeof respuestaClientesSchema>;

/** Personas que se pueden asignar como vendedor: miembros activos de la empresa. */
export const respuestaVendedoresSchema = z.array(personaSchema);

export const cambioActivoClienteSchema = z.object({
  activo: z.boolean({ error: 'Indica si queda activo o no' }),
});

/** Respuesta 409 cuando el documento ya está registrado: lleva el cliente existente. */
export const clienteDuplicadoSchema = z.object({
  message: z.string(),
  clienteId: z.uuid(),
});
