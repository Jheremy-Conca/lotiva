import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Archivo {
  datos: Uint8Array;
  tipo: string;
}

/**
 * Lo que la API necesita para guardar archivos. Detrás de esta interfaz está
 * Supabase Storage; en las pruebas se usa un almacén en memoria.
 */
export abstract class AlmacenArchivos {
  abstract subir(ruta: string, archivo: Archivo): Promise<void>;
  /** Devuelve null si el archivo no existe. */
  abstract descargar(ruta: string): Promise<Archivo | null>;
  abstract eliminar(ruta: string): Promise<void>;
}

/** Espacio privado de Supabase Storage. Solo la API tiene la clave para usarlo. */
export class AlmacenSupabase extends AlmacenArchivos {
  private readonly espacio: ReturnType<SupabaseClient['storage']['from']>;

  constructor(url: string, claveSecreta: string, nombreEspacio: string) {
    super();
    this.espacio = createClient(url, claveSecreta, {
      auth: { autoRefreshToken: false, persistSession: false },
    }).storage.from(nombreEspacio);
  }

  async subir(ruta: string, archivo: Archivo): Promise<void> {
    const { error } = await this.espacio.upload(ruta, archivo.datos, {
      contentType: archivo.tipo,
      upsert: false,
    });
    if (error) throw error;
  }

  async descargar(ruta: string): Promise<Archivo | null> {
    const { data, error } = await this.espacio.download(ruta);
    if (error) {
      if ('status' in error && error.status === 404) return null;
      throw error;
    }
    return { datos: new Uint8Array(await data.arrayBuffer()), tipo: data.type };
  }

  async eliminar(ruta: string): Promise<void> {
    const { error } = await this.espacio.remove([ruta]);
    if (error) throw error;
  }
}
