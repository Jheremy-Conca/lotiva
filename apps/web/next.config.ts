import type { NextConfig } from 'next';

const configuracion: NextConfig = {
  reactStrictMode: true,
  // No generar AGENTS.md: las instrucciones del proyecto están en CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default configuracion;
