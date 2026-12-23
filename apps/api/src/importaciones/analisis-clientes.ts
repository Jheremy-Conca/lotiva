import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  datosClienteSchema,
  nombreComparable,
  type Cliente,
  type Contacto,
  type DatosCliente,
  type FilaImportacion,
  type TipoDocumento,
} from '@lotiva/shared';
import type { z } from 'zod';
import { fotoAuditoria } from '../clientes/clientes.service.js';
import type { Celda, FilaLeida } from './lectura.js';

export interface Vendedor {
  id: string;
  nombre: string;
}

/** Lo que se hará con una fila sin errores. */
export type OperacionCliente =
  | { tipo: 'crear'; fila: number; datos: DatosCliente; despues: Cliente }
  | {
      tipo: 'editar';
      fila: number;
      datos: DatosCliente;
      actual: Cliente;
      despues: Cliente;
      contactosNuevos: Contacto[];
    };

export interface AnalisisClientes {
  filas: FilaImportacion[];
  operaciones: OperacionCliente[];
}

const ETIQUETAS_CAMBIOS: Readonly<Record<keyof ReturnType<typeof fotoAuditoria>, string>> = {
  documento: 'Documento',
  nombre: 'Nombre',
  direccion: 'Dirección',
  vendedor: 'Vendedor',
  notas: 'Notas',
  contactos: 'Contactos',
};

export function claveDocumento(tipo: TipoDocumento, numero: string): string {
  return `${tipo}:${numero}`;
}

function leerTipo(celda: Celda | undefined): TipoDocumento | null {
  const texto = celda?.texto.toLowerCase();
  return texto === 'ruc' || texto === 'dni' ? texto : null;
}

/** En Excel un DNI escrito como número pierde los ceros de la izquierda: se recuperan. */
function leerNumero(tipo: TipoDocumento | null, celda: Celda | undefined): string {
  const texto = celda?.texto.replace(/\s/g, '') ?? '';
  if (tipo === 'dni' && celda?.numerica && /^\d{1,7}$/.test(texto)) return texto.padStart(8, '0');
  return texto;
}

function mensajes(error: z.ZodError): string[] {
  return error.issues.map((problema) =>
    problema.path[0] === 'contactos' ? `Contacto: ${problema.message}` : problema.message,
  );
}

function texto(valor: string | null): string {
  return valor === null || valor === '' ? '(vacío)' : valor;
}

/**
 * Revisa cada fila del Excel de clientes contra los que ya existen. Un cliente
 * existe si tiene el mismo tipo y número de documento. En un cliente que ya
 * existe, las celdas vacías no cambian nada, y un contacto se agrega solo si
 * el cliente no tiene ya uno con ese nombre.
 */
export function analizarClientes(
  leidas: FilaLeida<'clientes'>[],
  existentes: ReadonlyMap<string, Cliente>,
  vendedores: ReadonlyMap<string, Vendedor>,
): AnalisisClientes {
  // Documentos repetidos dentro del archivo.
  const filasPorDocumento = new Map<string, number[]>();
  for (const leida of leidas) {
    const tipo = leerTipo(leida.celdas.tipoDocumento);
    if (!tipo) continue;
    const clave = claveDocumento(tipo, leerNumero(tipo, leida.celdas.numeroDocumento));
    filasPorDocumento.set(clave, [...(filasPorDocumento.get(clave) ?? []), leida.numero]);
  }

  const filas: FilaImportacion[] = [];
  const operaciones: OperacionCliente[] = [];

  for (const leida of leidas) {
    const { celdas } = leida;
    const errores: string[] = [];
    const avisos: string[] = [];
    const tipo = leerTipo(celdas.tipoDocumento);
    const numero = leerNumero(tipo, celdas.numeroDocumento);
    const resultado = (estado: FilaImportacion['estado'], cambios: string[] = []) => {
      filas.push({
        fila: leida.numero,
        estado,
        clave: tipo ? `${ETIQUETAS_TIPOS_DOCUMENTO[tipo]} ${numero}` : numero || null,
        nombre: celdas.nombre?.texto ?? null,
        errores,
        avisos,
        cambios,
      });
    };

    if (!tipo) errores.push('Tipo de documento no válido: escribe RUC o DNI');
    const repetidas = tipo ? (filasPorDocumento.get(claveDocumento(tipo, numero)) ?? []) : [];
    if (repetidas.length > 1) {
      const otras = repetidas.filter((n) => n !== leida.numero).map(String);
      errores.push(`El documento se repite en la fila ${otras.join(', ')}`);
    }

    let vendedor: Vendedor | undefined;
    if (celdas.vendedor) {
      vendedor = vendedores.get(celdas.vendedor.texto.toLowerCase());
      if (!vendedor) {
        errores.push(
          `No hay un usuario activo con el correo ${celdas.vendedor.texto} en esta empresa`,
        );
      }
    }

    const contactoFila = celdas.contacto
      ? {
          nombre: celdas.contacto.texto,
          telefono: celdas.telefono?.texto ?? '',
          correo: celdas.correo?.texto ?? '',
        }
      : null;
    if (!contactoFila && (celdas.telefono || celdas.correo)) {
      errores.push('Escribe el nombre del contacto');
    }

    const actual = tipo ? existentes.get(claveDocumento(tipo, numero)) : undefined;
    let contactosNuevos: Contacto[] = [];
    let entrada: Record<string, unknown>;
    if (actual) {
      const contactos: Record<string, unknown>[] = [...actual.contactos];
      if (contactoFila) {
        const yaExiste = actual.contactos.find(
          (c) => nombreComparable(c.nombre) === nombreComparable(contactoFila.nombre),
        );
        if (yaExiste) {
          if (
            (contactoFila.telefono && contactoFila.telefono !== (yaExiste.telefono ?? '')) ||
            (contactoFila.correo && contactoFila.correo !== (yaExiste.correo ?? ''))
          ) {
            avisos.push(`El contacto ${yaExiste.nombre} ya existe: sus datos no se cambian`);
          }
        } else {
          contactos.push(contactoFila);
        }
      }
      if (!actual.activo) avisos.push('El cliente está desactivado: se actualiza igual');
      entrada = {
        tipoDocumento: tipo,
        numeroDocumento: numero,
        nombre: celdas.nombre?.texto ?? '',
        direccion: celdas.direccion?.texto ?? actual.direccion ?? '',
        vendedorId: vendedor?.id ?? actual.vendedor?.id ?? '',
        notas: celdas.notas?.texto ?? actual.notas ?? '',
        contactos,
      };
    } else {
      entrada = {
        tipoDocumento: tipo,
        numeroDocumento: numero,
        nombre: celdas.nombre?.texto ?? '',
        direccion: celdas.direccion?.texto ?? '',
        vendedorId: vendedor?.id ?? '',
        notas: celdas.notas?.texto ?? '',
        contactos: contactoFila ? [contactoFila] : [],
      };
    }

    const validado = datosClienteSchema.safeParse(entrada);
    if (!validado.success) {
      for (const mensaje of mensajes(validado.error)) {
        // El tipo de documento ya tiene su propio mensaje.
        if (tipo || mensaje !== 'Elige RUC o DNI') errores.push(mensaje);
      }
    }
    if (errores.length > 0 || !validado.success) {
      resultado('error');
      continue;
    }

    const datos = validado.data;
    const vendedorFinal = vendedor ?? actual?.vendedor ?? null;
    if (actual) contactosNuevos = datos.contactos.slice(actual.contactos.length);
    const despues: Cliente = {
      id: actual?.id ?? '',
      activo: actual?.activo ?? true,
      tipoDocumento: datos.tipoDocumento,
      numeroDocumento: datos.numeroDocumento,
      nombre: datos.nombre,
      direccion: datos.direccion,
      notas: datos.notas,
      vendedor: vendedorFinal,
      contactos: datos.contactos.map((c, i) => ({
        id: actual?.contactos[i]?.id ?? '',
        nombre: c.nombre,
        telefono: c.telefono,
        correo: c.correo,
      })),
    };

    if (!actual) {
      operaciones.push({ tipo: 'crear', fila: leida.numero, datos, despues });
      resultado('nuevo');
      continue;
    }

    const antes = fotoAuditoria(actual);
    const ahora = fotoAuditoria(despues);
    const cambios: string[] = [];
    for (const clave of Object.keys(antes) as (keyof typeof antes)[]) {
      if (clave === 'contactos' || antes[clave] === ahora[clave]) continue;
      cambios.push(`${ETIQUETAS_CAMBIOS[clave]}: ${texto(antes[clave])} → ${texto(ahora[clave])}`);
    }
    for (const contacto of contactosNuevos) cambios.push(`Contacto nuevo: ${contacto.nombre}`);

    if (cambios.length === 0) {
      resultado('sin_cambios');
      continue;
    }
    operaciones.push({
      tipo: 'editar',
      fila: leida.numero,
      datos,
      actual,
      despues,
      contactosNuevos,
    });
    resultado('cambia', cambios);
  }

  return { filas, operaciones };
}
