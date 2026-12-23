import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

// El .env está en la raíz del monorepo, no en apps/web.
const archivoEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

const configuracion: NextConfig = {
  reactStrictMode: true,
  // El indicador de Next (solo en desarrollo) va a la derecha para no tapar el menú de la cuenta.
  devIndicators: { position: 'bottom-right' },
  // No generar AGENTS.md: las instrucciones del proyecto están en CLAUDE.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // El Excel a importar pesa hasta 5 MB (el logo, hasta 1 MB); se deja margen
    // para el resto del formulario.
    serverActions: { bodySizeLimit: '6mb' },
  },
};

export default configuracion;
