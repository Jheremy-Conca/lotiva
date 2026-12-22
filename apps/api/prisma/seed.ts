// Datos ficticios para desarrollo. Se puede ejecutar varias veces sin duplicar.
// Usa la conexión de administración (DATABASE_URL). Nunca usar con datos reales.
import { PrismaPg } from '@prisma/adapter-pg';
import { ROLES_BASE, type CodigoRolBase } from '@lotiva/shared';
import { PrismaClient } from '../src/generated/prisma/client.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const EMPRESAS_FICTICIAS = [
  { ruc: '20000000001', razonSocial: 'Insumos Demo Norte S.A.C.', nombreComercial: 'Demo Norte' },
  { ruc: '20000000002', razonSocial: 'Insumos Demo Sur S.A.C.', nombreComercial: 'Demo Sur' },
];

try {
  for (const datos of EMPRESAS_FICTICIAS) {
    const empresa = await prisma.empresa.upsert({
      where: { ruc: datos.ruc },
      update: {},
      create: { ...datos, direccion: 'Av. Ficticia 123, Lima' },
    });

    for (const [codigo, rolBase] of Object.entries(ROLES_BASE) as [
      CodigoRolBase,
      (typeof ROLES_BASE)[CodigoRolBase],
    ][]) {
      const rol = await prisma.rol.upsert({
        where: { empresaId_codigo: { empresaId: empresa.id, codigo } },
        update: {},
        create: { empresaId: empresa.id, codigo, nombre: rolBase.nombre },
      });
      await prisma.rolPermiso.createMany({
        data: rolBase.permisos.map((permiso) => ({
          empresaId: empresa.id,
          rolId: rol.id,
          permiso,
        })),
        skipDuplicates: true,
      });
    }
    console.log(`Empresa ficticia lista: ${empresa.razonSocial}`);
  }
} finally {
  await prisma.$disconnect();
}
