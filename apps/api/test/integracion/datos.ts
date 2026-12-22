// Datos ficticios para las pruebas: tres empresas y dos usuarios.
// La usuaria Ana es miembro de las empresas A y C; Beto solo de la B.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { urlAdminPruebas } from './entorno.js';

export const IDS = {
  empresaA: '00000000-0000-4000-8000-00000000000a',
  empresaB: '00000000-0000-4000-8000-00000000000b',
  empresaC: '00000000-0000-4000-8000-00000000000c',
  ana: '00000000-0000-4000-8000-0000000000a1',
  beto: '00000000-0000-4000-8000-0000000000b1',
} as const;

export function clienteAdmin(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: urlAdminPruebas }) });
}

export async function cargarDatos(admin: PrismaClient): Promise<{ rolA: string; rolB: string }> {
  await admin.empresa.createMany({
    data: [
      { id: IDS.empresaA, ruc: '20999999901', razonSocial: 'Empresa Prueba A S.A.C.' },
      { id: IDS.empresaB, ruc: '20999999902', razonSocial: 'Empresa Prueba B S.A.C.' },
      { id: IDS.empresaC, ruc: '20999999903', razonSocial: 'Empresa Prueba C S.A.C.' },
    ],
  });
  const [rolA, rolB, rolC] = await Promise.all(
    [IDS.empresaA, IDS.empresaB, IDS.empresaC].map((empresaId) =>
      admin.rol.create({ data: { empresaId, codigo: 'vendedor', nombre: 'Vendedor' } }),
    ),
  );
  if (!rolA || !rolB || !rolC) throw new Error('No se crearon los roles de prueba');

  await admin.usuario.createMany({
    data: [
      {
        id: IDS.ana,
        correo: 'ana@ejemplo.test',
        nombre: 'Ana Prueba',
        empresaActivaId: IDS.empresaA,
      },
      {
        id: IDS.beto,
        correo: 'beto@ejemplo.test',
        nombre: 'Beto Prueba',
        empresaActivaId: IDS.empresaB,
      },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaA, usuarioId: IDS.ana, rolId: rolA.id },
      { empresaId: IDS.empresaC, usuarioId: IDS.ana, rolId: rolC.id },
      { empresaId: IDS.empresaB, usuarioId: IDS.beto, rolId: rolB.id },
    ],
  });
  await admin.rolPermiso.createMany({
    data: [
      { empresaId: IDS.empresaA, rolId: rolA.id, permiso: 'empresa.ver' },
      { empresaId: IDS.empresaB, rolId: rolB.id, permiso: 'empresa.ver' },
    ],
  });
  await admin.auditoria.createMany({
    data: [
      {
        empresaId: IDS.empresaA,
        usuarioId: IDS.ana,
        entidad: 'rol',
        entidadId: rolA.id,
        accion: 'crear',
      },
      {
        empresaId: IDS.empresaB,
        usuarioId: IDS.beto,
        entidad: 'rol',
        entidadId: rolB.id,
        accion: 'crear',
      },
    ],
  });
  return { rolA: rolA.id, rolB: rolB.id };
}
