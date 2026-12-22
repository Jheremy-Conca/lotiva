// Activa el rol de la API (lotiva_api) con la contraseña de DATABASE_URL_API.
// Se ejecuta con la conexión de administración (DATABASE_URL), después de migrar.
// No es para producción: allí lo hace una persona, con su propia contraseña.
import pg from 'pg';

const urlAdmin = process.env['DATABASE_URL'];
const urlApi = process.env['DATABASE_URL_API'];
if (!urlAdmin || !urlApi) {
  throw new Error('Faltan DATABASE_URL y DATABASE_URL_API');
}

const api = new URL(urlApi);
if (api.username !== 'lotiva_api') {
  throw new Error('DATABASE_URL_API debe usar el usuario lotiva_api');
}
const contrasena = decodeURIComponent(api.password);
if (contrasena.length < 16) {
  throw new Error('La contraseña de lotiva_api debe tener al menos 16 caracteres');
}

const cliente = new pg.Client({ connectionString: urlAdmin });
await cliente.connect();
try {
  const base = decodeURIComponent(new URL(urlAdmin).pathname.slice(1));
  await cliente.query(`ALTER ROLE lotiva_api LOGIN PASSWORD ${cliente.escapeLiteral(contrasena)}`);
  await cliente.query(`GRANT CONNECT ON DATABASE ${cliente.escapeIdentifier(base)} TO lotiva_api`);
  console.log(`Rol lotiva_api listo en la base ${base}`);
} finally {
  await cliente.end();
}
