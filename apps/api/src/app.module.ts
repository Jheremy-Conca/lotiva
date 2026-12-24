import { Module } from '@nestjs/common';
import { AuditoriaModule } from './auditoria/auditoria.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ClientesModule } from './clientes/clientes.module.js';
import { ComprasModule } from './compras/compras.module.js';
import { BaseDatosModule } from './base-datos/base-datos.module.js';
import { EmpresaModule } from './empresa/empresa.module.js';
import { InvitacionesModule } from './invitaciones/invitaciones.module.js';
import { ImportacionesModule } from './importaciones/importaciones.module.js';
import { InventarioModule } from './inventario/inventario.module.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { ProformasModule } from './proformas/proformas.module.js';
import { RolesModule } from './roles/roles.module.js';
import { SaludModule } from './salud/salud.module.js';
import { SolicitudesModule } from './solicitudes/solicitudes.module.js';
import { AvisosModule } from './avisos/avisos.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';

@Module({
  imports: [
    BaseDatosModule,
    AuthModule,
    EmpresaModule,
    InvitacionesModule,
    UsuariosModule,
    RolesModule,
    AuditoriaModule,
    ClientesModule,
    ProductosModule,
    ImportacionesModule,
    ProformasModule,
    InventarioModule,
    PedidosModule,
    SolicitudesModule,
    AvisosModule,
    ComprasModule,
    SaludModule,
  ],
})
export class AppModule {}
