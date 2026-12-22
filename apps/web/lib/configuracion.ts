import { z } from 'zod';

// Next.js reemplaza cada process.env.NEXT_PUBLIC_* al compilar, por eso se leen uno por uno.
// Solo van valores que pueden verse en el navegador: nunca la clave secreta.
const esquema = z.object({
  supabaseUrl: z.url({ error: 'Falta NEXT_PUBLIC_SUPABASE_URL' }),
  supabaseClave: z.string({ error: 'Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY' }).min(10),
  apiUrl: z.url({ error: 'Falta NEXT_PUBLIC_API_URL' }),
});

export function configuracionWeb(): z.infer<typeof esquema> {
  return esquema.parse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseClave: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  });
}
