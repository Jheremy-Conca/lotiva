// Datos ficticios para desarrollo. Se puede ejecutar varias veces sin duplicar.
// Usa la conexión de administración (DATABASE_URL). Nunca usar con datos reales.
import { PrismaPg } from '@prisma/adapter-pg';
import { ROLES_BASE, contrasenaSchema, type CodigoRolBase } from '@lotiva/shared';
import { createClient } from '@supabase/supabase-js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const EMPRESAS_FICTICIAS = [
  { ruc: '20000000001', razonSocial: 'Insumos Demo Norte S.A.C.', nombreComercial: 'Demo Norte' },
  { ruc: '20000000002', razonSocial: 'Insumos Demo Sur S.A.C.', nombreComercial: 'Demo Sur' },
];

// Personas ficticias para entrar al sistema en desarrollo.
const USUARIOS_FICTICIOS: {
  correo: string;
  nombre: string;
  roles: { ruc: string; rol: CodigoRolBase }[];
}[] = [
  {
    correo: 'admin.norte@demo.test',
    nombre: 'Admin Demo Norte',
    roles: [
      { ruc: '20000000001', rol: 'administrador' },
      { ruc: '20000000002', rol: 'vendedor' },
    ],
  },
  {
    correo: 'admin.sur@demo.test',
    nombre: 'Admin Demo Sur',
    roles: [{ ruc: '20000000002', rol: 'administrador' }],
  },
];

async function crearEmpresas(): Promise<void> {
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
    if ((await prisma.almacen.count({ where: { empresaId: empresa.id } })) === 0) {
      await prisma.almacen.create({ data: { empresaId: empresa.id, nombre: 'Almacén principal' } });
    }
    console.log(`Empresa ficticia lista: ${empresa.razonSocial}`);
  }
}

/** Crea las cuentas de acceso en Supabase Auth local y las registra en el sistema. */
async function crearUsuarios(): Promise<void> {
  const urlSupabase = process.env['SUPABASE_URL'];
  const claveSecreta = process.env['SUPABASE_SECRET_KEY'];
  const contrasena = process.env['SEED_CONTRASENA'];
  if (!urlSupabase || !claveSecreta || !contrasena) {
    console.log(
      'Sin usuarios de prueba: faltan SUPABASE_URL, SUPABASE_SECRET_KEY o SEED_CONTRASENA en .env',
    );
    return;
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(urlSupabase)) {
    throw new Error('Los usuarios de prueba solo se crean en Supabase local');
  }
  contrasenaSchema.parse(contrasena);

  const auth = createClient(urlSupabase, claveSecreta, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
  const { data: lista, error: errorLista } = await auth.listUsers({ perPage: 1000 });
  if (errorLista) throw errorLista;

  for (const ficticio of USUARIOS_FICTICIOS) {
    let id = lista.users.find((usuario) => usuario.email === ficticio.correo)?.id;
    if (!id) {
      const { data, error } = await auth.createUser({
        email: ficticio.correo,
        password: contrasena,
        email_confirm: true,
        user_metadata: { nombre: ficticio.nombre },
      });
      if (error) throw error;
      id = data.user.id;
    }

    let primeraEmpresa: string | undefined;
    for (const { ruc, rol: codigo } of ficticio.roles) {
      const empresa = await prisma.empresa.findUniqueOrThrow({ where: { ruc } });
      primeraEmpresa ??= empresa.id;
      const rol = await prisma.rol.findUniqueOrThrow({
        where: { empresaId_codigo: { empresaId: empresa.id, codigo } },
      });
      await prisma.usuario.upsert({
        where: { id },
        update: {},
        create: {
          id,
          correo: ficticio.correo,
          nombre: ficticio.nombre,
          empresaActivaId: primeraEmpresa,
        },
      });
      await prisma.membresia.upsert({
        where: { empresaId_usuarioId: { empresaId: empresa.id, usuarioId: id } },
        update: {},
        create: { empresaId: empresa.id, usuarioId: id, rolId: rol.id },
      });
    }
    console.log(`Usuario de prueba listo: ${ficticio.correo}`);
  }
}

try {
  await crearEmpresas();
  await crearUsuarios();
} finally {
  await prisma.$disconnect();
}
