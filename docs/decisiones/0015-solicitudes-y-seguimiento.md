# 0015 — Solicitudes y seguimiento (etapa 3a de ventas rápidas)

Fecha: 2026-12-24

El usuario aprobó que la etapa "Ventas rápidas y seguimiento" se planifique y programe sin
esperar confirmación. Es grande, así que se divide en dos (ver `docs/plan.md`):

- **3a (esta):** solicitudes con bandeja por vendedor y próxima acción, duplicar proforma con
  el último precio y el stock a la vista, y mensaje para copiar en WhatsApp.
- **3b (después):** avisos de clientes sin atender y de proformas sin respuesta, y descuento
  por línea con motivo, auditoría y tope de la empresa (sobre el tope pide aprobación).

## Qué es una solicitud

Lo que pide un cliente por WhatsApp, teléfono o en persona. Se registra **solo con el cliente
y el mensaje**; la próxima acción ("Cotizar") y su fecha (hoy) se ponen solas si no se
escriben. Así se registra en segundos, también desde el celular.

| Estado           | Qué significa                       | Próxima acción         |
| ---------------- | ----------------------------------- | ---------------------- |
| Por cotizar      | Recién registrada                   | Obligatoria, con fecha |
| Proforma enviada | Se vinculó una proforma emitida     | Obligatoria, con fecha |
| Ganada           | El cliente aceptó (nota opcional)   | Ninguna                |
| Perdida          | No se concretó (motivo obligatorio) | Ninguna                |

- **Ninguna abierta queda sin fecha.** Lo exige la API (reprogramar pide acción y fecha) y
  también la base, con una regla `CHECK`. La fecha no puede ser pasada al guardarla; con el
  paso de los días queda atrasada.
- Al marcar la proforma enviada, se propone "Preguntar si acepta la proforma" en 2 días.
- Ganada o perdida no se reabre ni se borra (como el resto de documentos).
- Repetir el mismo envío (`idSolicitud`) no duplica la solicitud.
- Cada cambio queda en la auditoría: alta, seguimiento y cierre, con valor anterior y nuevo.

## Bandeja

Pestañas: **Por seguir hoy** (abiertas con acción para hoy o atrasada; es la inicial), Por
cotizar, Enviadas, Ganadas y Perdidas, cada una con su número. En las abiertas, **las
atrasadas salen primero** (orden por fecha de la próxima acción, la más vieja arriba). Las
cerradas, la más reciente primero. Búsqueda por cliente, RUC/DNI o texto del mensaje, con
paginación en el servidor.

## Permisos

| Permiso                 | Quién lo tiene al inicio           | Qué permite                                                                   |
| ----------------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| `solicitudes.usar`      | Vendedor, Encargado, Administrador | Registrar y seguir **sus** solicitudes                                        |
| `solicitudes.ver_todas` | Encargado, Administrador           | Ver y trabajar las de todos; filtrar por vendedor; registrar a nombre de otro |

Un vendedor no ve las de otro: la API las filtra y responde "no existe" si pide una ajena.
Almacén y Solo lectura no tienen bandeja. Los permisos se cambian en Roles, como los demás.

## Duplicar proforma

Crea un borrador nuevo del mismo cliente, a nombre de quien duplica, con los mismos
productos y cantidades. Cada precio es el de la **última proforma emitida a ese cliente en
esa moneda** (la regla de precio de referencia que ya existe); si no hay, se queda el de la
original. **La original no cambia.** Se abre en edición para revisar antes de emitir.

## Stock a la vista

En el editor de proformas, cada producto muestra lo disponible para vender: stock no vencido
menos lo reservado por pedidos aprobados, sumado en los almacenes activos. Si la cantidad no
alcanza, lo avisa. Es informativo: la proforma sigue sin reservar stock. Solo lo ve quien
tiene `inventario.ver`.

## Mensaje para WhatsApp

En una proforma emitida, "Copiar mensaje" copia un texto con el cliente, número, cantidad de
productos, total con IGV, vigencia y el nombre del vendedor. **No se envía nada**: el vendedor
lo pega en su propio WhatsApp junto con el PDF. No hay agente automático (eso es el paso 6).

## Fuera de esta etapa

Avisos automáticos, descuentos con tope, reabrir solicitudes y enviar mensajes desde el
sistema.
