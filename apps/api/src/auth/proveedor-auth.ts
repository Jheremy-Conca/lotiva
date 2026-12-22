import { createClient, isAuthApiError, type SupabaseClient } from '@supabase/supabase-js';

type AdminAuth = SupabaseClient['auth']['admin'];

export type ResultadoInvitacion = { usuarioId: string } | 'correo_ya_registrado';

/**
 * Lo que la API necesita del servicio de login. Detrás de esta interfaz está
 * Supabase Auth; en las pruebas se usa una versión falsa.
 */
export abstract class ProveedorAuth {
  /** Crea la cuenta y envía el correo para que la persona cree su contraseña. */
  abstract invitar(correo: string, nombre: string): Promise<ResultadoInvitacion>;
  /** Deshace una invitación recién creada, si falló el resto del registro. */
  abstract eliminar(usuarioId: string): Promise<void>;
}

export class ProveedorAuthSupabase extends ProveedorAuth {
  private readonly admin: AdminAuth;

  constructor(url: string, claveSecreta: string) {
    super();
    this.admin = createClient(url, claveSecreta, {
      auth: { autoRefreshToken: false, persistSession: false },
    }).auth.admin;
  }

  async invitar(correo: string, nombre: string): Promise<ResultadoInvitacion> {
    const { data, error } = await this.admin.inviteUserByEmail(correo, {
      data: { nombre },
    });
    if (error) {
      if (isAuthApiError(error) && error.code === 'email_exists') return 'correo_ya_registrado';
      throw error;
    }
    return { usuarioId: data.user.id };
  }

  async eliminar(usuarioId: string): Promise<void> {
    const { error } = await this.admin.deleteUser(usuarioId);
    if (error) throw error;
  }
}
