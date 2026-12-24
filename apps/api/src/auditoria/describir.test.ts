import { describe, expect, it } from 'vitest';
import { describirCambio } from './describir.js';

const ROLES = new Map([
  ['vendedor', 'Vendedor'],
  ['encargado', 'Encargado de área'],
]);

describe('detalle de la auditoría en frases', () => {
  it('cambio de rol', () => {
    expect(
      describirCambio('cambiar_rol', { rol: 'vendedor' }, { rol: 'encargado' }, ROLES),
    ).toEqual(['Rol: Vendedor → Encargado de área']);
  });

  it('desactivar y reactivar', () => {
    expect(describirCambio('desactivar', { activa: true }, { activa: false }, ROLES)).toEqual([
      'Estado: Activa → Desactivada',
    ]);
    expect(describirCambio('reactivar', { activa: false }, { activa: true }, ROLES)).toEqual([
      'Estado: Desactivada → Activa',
    ]);
  });

  it('cambio de permisos: dice cuáles se agregaron y cuáles se quitaron', () => {
    expect(
      describirCambio(
        'cambiar_permisos',
        { permisos: ['empresa.ver', 'usuarios.ver'] },
        { permisos: ['empresa.ver', 'roles.ver', 'usuarios.invitar'] },
        ROLES,
      ),
    ).toEqual([
      'Permisos agregados: Invitar usuarios, Ver roles y permisos',
      'Permisos quitados: Ver usuarios',
    ]);
  });

  it('invitación', () => {
    expect(
      describirCambio(
        'invitar',
        null,
        { correo: 'ana@ejemplo.test', rol: 'vendedor', activa: true },
        ROLES,
      ),
    ).toEqual(['Invitación a ana@ejemplo.test con el rol Vendedor']);
  });

  it('si el rol ya no existe, muestra su código', () => {
    expect(describirCambio('cambiar_rol', { rol: 'antiguo' }, { rol: 'vendedor' }, ROLES)).toEqual([
      'Rol: antiguo → Vendedor',
    ]);
  });

  it('si los datos no tienen la forma esperada, no inventa nada', () => {
    expect(describirCambio('cambiar_rol', 'raro', 5, ROLES)).toEqual([]);
    expect(describirCambio('otro_tipo', {}, {}, ROLES)).toEqual([]);
  });

  it('datos de la empresa: solo los campos que cambiaron', () => {
    expect(
      describirCambio(
        'editar_empresa',
        { nombreComercial: 'Demo', direccion: null },
        { nombreComercial: 'Demo Norte', direccion: 'Av. Uno 1' },
        ROLES,
      ),
    ).toEqual(['Nombre comercial: Demo → Demo Norte', 'Dirección: (vacío) → Av. Uno 1']);
  });

  it('logo subido, reemplazado y quitado', () => {
    expect(describirCambio('cambiar_logo', { logo: null }, { logo: 'e/a.png' }, ROLES)).toEqual([
      'Logo: subido',
    ]);
    expect(
      describirCambio('cambiar_logo', { logo: 'e/a.png' }, { logo: 'e/b.jpg' }, ROLES),
    ).toEqual(['Logo: reemplazado']);
    expect(describirCambio('cambiar_logo', { logo: 'e/b.jpg' }, { logo: null }, ROLES)).toEqual([
      'Logo: quitado',
    ]);
  });

  it('cliente nuevo: lista los datos que se llenaron', () => {
    expect(
      describirCambio(
        'crear_cliente',
        null,
        {
          documento: 'RUC 20600000005',
          nombre: 'Cliente Demo',
          direccion: null,
          vendedor: 'Vera Prueba',
          notas: null,
          contactos: '',
        },
        ROLES,
      ),
    ).toEqual(['Documento: RUC 20600000005', 'Nombre: Cliente Demo', 'Vendedor: Vera Prueba']);
  });

  it('cliente editado: antes y después de cada campo que cambió', () => {
    expect(
      describirCambio(
        'editar_cliente',
        { nombre: 'Cliente Demo', vendedor: null },
        { nombre: 'Cliente Demo S.A.C.', vendedor: 'Vera Prueba' },
        ROLES,
      ),
    ).toEqual(['Nombre: Cliente Demo → Cliente Demo S.A.C.', 'Vendedor: (vacío) → Vera Prueba']);
  });

  it('cliente desactivado', () => {
    expect(describirCambio('desactivar', { activo: true }, { activo: false }, ROLES)).toEqual([
      'Estado: Activo → Desactivado',
    ]);
  });

  it('producto editado: antes y después', () => {
    expect(
      describirCambio(
        'editar_producto',
        { unidadBase: 'kg', presentaciones: '' },
        { unidadBase: 'g', presentaciones: 'Frasco: 500 g' },
        ROLES,
      ),
    ).toEqual(['Unidad base: kg → g', 'Presentaciones: (vacío) → Frasco: 500 g']);
  });

  it('precio de lista: puesto, cambiado y quitado por cambio de unidad', () => {
    expect(
      describirCambio(
        'cambiar_precio_lista',
        { precioLista: null },
        { precioLista: 'S/ 2.80' },
        ROLES,
      ),
    ).toEqual(['Precio de lista: (vacío) → S/ 2.80']);
    expect(
      describirCambio(
        'cambiar_precio_lista',
        { precioLista: 'S/ 2.80' },
        { precioLista: 'US$ 0.9512' },
        ROLES,
      ),
    ).toEqual(['Precio de lista: S/ 2.80 → US$ 0.9512']);
    expect(
      describirCambio(
        'cambiar_precio_lista',
        { precioLista: 'S/ 42.00' },
        { precioLista: null, motivo: 'Cambió la unidad base' },
        ROLES,
      ),
    ).toEqual(['Precio de lista: S/ 42.00 → (vacío)', 'Motivo: Cambió la unidad base']);
  });

  it('proforma editada: antes y después de lo que cambió', () => {
    expect(
      describirCambio(
        'editar_proforma',
        { condicionPago: null, total: 'S/ 2,277.40' },
        { condicionPago: 'Crédito 30 días', total: 'S/ 1,652.00' },
        ROLES,
      ),
    ).toEqual(['Condición de pago: (vacío) → Crédito 30 días', 'Total: S/ 2,277.40 → S/ 1,652.00']);
  });

  it('estado de proforma: antes, después y motivo si lo hay', () => {
    expect(
      describirCambio(
        'cambiar_estado_proforma',
        { estado: 'Emitida' },
        { estado: 'Anulada', motivo: 'Cliente desistió' },
        ROLES,
      ),
    ).toEqual(['Estado: Emitida → Anulada', 'Motivo: Cliente desistió']);
    expect(
      describirCambio(
        'cambiar_estado_proforma',
        { estado: 'Borrador' },
        { estado: 'Emitida' },
        ROLES,
      ),
    ).toEqual(['Estado: Borrador → Emitida']);
  });

  it('almacenes y proveedores: alta y cambios', () => {
    expect(
      describirCambio('crear_almacen', null, { nombre: 'Almacén Lurín', direccion: null }, ROLES),
    ).toEqual(['Nombre: Almacén Lurín']);
    expect(
      describirCambio(
        'editar_proveedor',
        { contacto: 'Ana · 999' },
        { contacto: 'Ana · 998' },
        ROLES,
      ),
    ).toEqual(['Contacto: Ana · 999 → Ana · 998']);
  });
});

describe('órdenes de compra', () => {
  it('alta, cambios y estado', () => {
    expect(
      describirCambio(
        'crear_orden_compra',
        null,
        {
          numero: 'OC-00000001',
          estado: 'Borrador',
          proveedor: '20999999881 Insumos Ficticios SAC',
          almacen: 'Almacén principal',
          moneda: 'PEN',
          total: 'S/ 7,316.00',
        },
        ROLES,
      ),
    ).toEqual([
      'Estado: Borrador',
      'Proveedor: 20999999881 Insumos Ficticios SAC',
      'Almacén: Almacén principal',
      'Moneda: PEN',
      'Total: S/ 7,316.00',
    ]);
    expect(
      describirCambio(
        'editar_orden_compra',
        { notas: null },
        { notas: 'Entregar en la mañana' },
        ROLES,
      ),
    ).toEqual(['Notas: (vacío) → Entregar en la mañana']);
    expect(
      describirCambio(
        'cambiar_estado_orden_compra',
        { estado: 'Emitida' },
        { estado: 'Anulada', motivo: 'Proveedor sin stock' },
        ROLES,
      ),
    ).toEqual(['Estado: Emitida → Anulada', 'Motivo: Proveedor sin stock']);
  });
  it('describe un ajuste de stock', () => {
    expect(
      describirCambio(
        'registrar_ajuste',
        null,
        {
          numero: 'AJ-00000001',
          tipo: 'Merma',
          almacen: 'Almacén principal',
          motivo: 'Envase roto',
          lineas: 'P-00001 Ácido ficticio: -0.8 kg, lote A',
          costoTotal: 'S/ 17.92',
        },
        ROLES,
      ),
    ).toEqual([
      'Tipo: Merma',
      'Almacén: Almacén principal',
      'Motivo: Envase roto',
      'Productos: P-00001 Ácido ficticio: -0.8 kg, lote A',
      'Costo total: S/ 17.92',
    ]);
  });

  it('describe una transferencia entre almacenes, con o sin nota', () => {
    const nuevo = {
      numero: 'TR-00000001',
      origen: 'Almacén principal',
      destino: 'Tienda',
      nota: 'Para la tienda',
      lineas: 'P-00001 Ácido ficticio: 8 kg, lote B (vence 31/03/2027)',
    };
    expect(describirCambio('registrar_transferencia', null, nuevo, ROLES)).toEqual([
      'Desde: Almacén principal',
      'Hacia: Tienda',
      'Nota: Para la tienda',
      'Productos: P-00001 Ácido ficticio: 8 kg, lote B (vence 31/03/2027)',
    ]);
    expect(
      describirCambio('registrar_transferencia', null, { ...nuevo, nota: null }, ROLES),
    ).not.toContainEqual(expect.stringMatching(/^Nota/));
  });

  it('describe un pedido: creado, aprobado y anulado', () => {
    expect(
      describirCambio(
        'crear_pedido',
        null,
        {
          numero: 'PE-00000001',
          estado: 'Por aprobar',
          proforma: 'PF01-00000012',
          cliente: 'Cliente Ficticio S.A.C. (20999999995)',
          almacen: 'Almacén principal',
          total: 'S/ 314.47',
          lineas: 'P-00001 Base ficticia: 10 kg; P-00002 Frasco ficticio: 3 unidad',
          nota: null,
        },
        ROLES,
      ),
    ).toEqual([
      'Proforma: PF01-00000012',
      'Cliente: Cliente Ficticio S.A.C. (20999999995)',
      'Almacén: Almacén principal',
      'Total: S/ 314.47',
      'Productos: P-00001 Base ficticia: 10 kg; P-00002 Frasco ficticio: 3 unidad',
    ]);
    expect(
      describirCambio(
        'anular_pedido',
        { estado: 'Aprobado' },
        { estado: 'Anulado', numero: 'PE-00000001', motivo: 'El cliente desistió' },
        ROLES,
      ),
    ).toEqual(['Estado: Aprobado → Anulado', 'Motivo: El cliente desistió']);
  });

  it('describe un fraccionamiento', () => {
    expect(
      describirCambio(
        'registrar_fraccionamiento',
        null,
        {
          numero: 'FR-00000001',
          almacen: 'Almacén principal',
          producto: 'P-00001 Ácido ficticio',
          lote: 'C (vence 30/06/2027)',
          envases: '24 Bolsa 1 kg = 24 kg',
          merma: '0.8 kg',
          stock: '25 kg → 24.2 kg',
          costoMerma: 'S/ 16.00',
          nota: null,
        },
        ROLES,
      ),
    ).toEqual([
      'Almacén: Almacén principal',
      'Producto: P-00001 Ácido ficticio',
      'Lote: C (vence 30/06/2027)',
      'Envases: 24 Bolsa 1 kg = 24 kg',
      'Merma: 0.8 kg',
      'Stock del lote: 25 kg → 24.2 kg',
      'Costo de la merma: S/ 16.00',
    ]);
  });

  it('describe una recepción y su anulación', () => {
    expect(
      describirCambio(
        'registrar_recepcion',
        null,
        {
          numero: 'RC-00000001',
          orden: 'OC-00000001',
          proveedor: '20999999881 Insumos Ficticios SAC',
          almacen: 'Almacén principal',
          factura: 'F001-100',
          guia: null,
          tipoCambio: null,
          lineas: 'P-00001 Ácido ficticio: 2 kg, lote A (vence 30/06/2027)',
          costoTotal: 'S/ 6,200.00',
        },
        ROLES,
      ),
    ).toEqual([
      'Orden de compra: OC-00000001',
      'Proveedor: 20999999881 Insumos Ficticios SAC',
      'Almacén: Almacén principal',
      'Factura: F001-100',
      'Productos: P-00001 Ácido ficticio: 2 kg, lote A (vence 30/06/2027)',
      'Costo total: S/ 6,200.00',
    ]);
    expect(
      describirCambio(
        'anular_recepcion',
        { estado: 'Registrada' },
        { estado: 'Anulada', motivo: 'Lote equivocado' },
        ROLES,
      ),
    ).toEqual(['Estado: Registrada → Anulada', 'Motivo: Lote equivocado']);
  });
});
