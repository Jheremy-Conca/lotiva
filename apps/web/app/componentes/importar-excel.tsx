'use client';

import {
  ETIQUETAS_ESTADOS_FILA,
  ETIQUETAS_TIPOS_IMPORTACION,
  ZONA_HORARIA,
  type EstadoFilaImportacion,
  type ResultadoImportacion,
  type TipoImportacion,
  type VistaPreviaImportacion,
} from '@lotiva/shared';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { confirmarImportacion, revisarImportacion } from '../acciones';
import { Aviso, Seccion } from './ui';

/** Para que la pantalla siga fluida, la tabla muestra a lo más estas filas. */
const FILAS_A_MOSTRAR = 200;

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_HORARIA,
  dateStyle: 'short',
  timeStyle: 'short',
});

const TEXTOS: Readonly<
  Record<TipoImportacion, { clave: string; lista: string; singular: string; plural: string }>
> = {
  clientes: { clave: 'Documento', lista: '/clientes', singular: 'cliente', plural: 'clientes' },
  productos: { clave: 'Código', lista: '/productos', singular: 'producto', plural: 'productos' },
};

type Filtro = 'todas' | EstadoFilaImportacion;

const ESTILO_ESTADO: Readonly<Record<EstadoFilaImportacion, string>> = {
  nuevo: 'border-exito/40 text-exito',
  cambia: 'border-primary/40 text-primary',
  sin_cambios: 'text-muted-foreground',
  error: 'border-destructive/40 text-destructive',
};

function cantidad(n: number, singular: string, plural: string): string {
  return `${String(n)} ${n === 1 ? singular : plural}`;
}

function resumenCorto({ nuevos, cambian }: { nuevos: number; cambian: number }): string {
  return `${cantidad(nuevos, 'nuevo', 'nuevos')} y ${cantidad(cambian, 'actualizado', 'actualizados')}`;
}

export function ImportarExcel({ tipo }: { tipo: TipoImportacion }) {
  const textos = TEXTOS[tipo];
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<VistaPreviaImportacion | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [revisando, iniciarRevision] = useTransition();
  const [importando, iniciarImportacion] = useTransition();

  function elegir(nuevo: File | null) {
    setArchivo(nuevo);
    setVistaPrevia(null);
    setResultado(null);
    setError(null);
  }

  function revisar() {
    if (!archivo) {
      setError('Elige un archivo de Excel');
      return;
    }
    const datos = new FormData();
    datos.append('archivo', archivo);
    iniciarRevision(async () => {
      const respuesta = await revisarImportacion(tipo, datos);
      if (respuesta.tipo === 'error') {
        setError(respuesta.mensaje);
        setVistaPrevia(null);
        return;
      }
      setError(null);
      setVistaPrevia(respuesta.vistaPrevia);
      setFiltro(respuesta.vistaPrevia.resumen.errores > 0 ? 'error' : 'todas');
    });
  }

  function importar() {
    if (!archivo || !vistaPrevia) return;
    const datos = new FormData();
    datos.append('archivo', archivo);
    datos.append('huella', vistaPrevia.huella);
    iniciarImportacion(async () => {
      const respuesta = await confirmarImportacion(tipo, datos);
      if (respuesta.tipo === 'error') {
        setError(respuesta.mensaje);
        return;
      }
      const { nuevos, cambian } = respuesta.resultado.resumen;
      toast.success(`Importación lista: ${resumenCorto({ nuevos, cambian })}`);
      setResultado(respuesta.resultado);
      setVistaPrevia(null);
      setArchivo(null);
      setError(null);
      if (entrada.current) entrada.current.value = '';
    });
  }

  function otroArchivo() {
    elegir(null);
    if (entrada.current) entrada.current.value = '';
  }

  return (
    <div className="space-y-6">
      <Seccion
        titulo="1. Descarga la plantilla"
        descripcion="Llena una fila por cada uno. La hoja Instrucciones explica cada columna con un ejemplo."
      >
        <Button variant="outline" asChild>
          <a href={`/plantillas/${tipo}`} download>
            <Download />
            Plantilla de {textos.plural}
          </a>
        </Button>
      </Seccion>

      <Seccion
        titulo="2. Sube el archivo"
        descripcion="Excel (.xlsx) de hasta 5 MB y 5000 filas. Revisarlo no guarda nada."
      >
        {error && <Aviso tipo="error">{error}</Aviso>}
        {resultado && (
          <Aviso tipo="exito">
            Importación lista: {resumenCorto(resultado.resumen)}.{' '}
            <Link href={textos.lista} className="font-medium underline">
              Ver {textos.plural}
            </Link>
          </Aviso>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid min-w-64 flex-1 gap-2 sm:max-w-md">
            <Label htmlFor="importar-archivo">Archivo de Excel</Label>
            <Input
              ref={entrada}
              id="importar-archivo"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(evento) => {
                elegir(evento.target.files?.[0] ?? null);
              }}
              disabled={revisando || importando}
            />
          </div>
          <Button onClick={revisar} disabled={!archivo || revisando || importando}>
            <Upload />
            {revisando ? 'Revisando…' : 'Revisar archivo'}
          </Button>
          {resultado && (
            <Button variant="outline" onClick={otroArchivo}>
              Importar otro archivo
            </Button>
          )}
        </div>
      </Seccion>

      {vistaPrevia && (
        <Revision
          vistaPrevia={vistaPrevia}
          tipo={tipo}
          filtro={filtro}
          onFiltro={setFiltro}
          importando={importando}
          onImportar={importar}
        />
      )}
    </div>
  );
}

function Revision({
  vistaPrevia,
  tipo,
  filtro,
  onFiltro,
  importando,
  onImportar,
}: {
  vistaPrevia: VistaPreviaImportacion;
  tipo: TipoImportacion;
  filtro: Filtro;
  onFiltro: (filtro: Filtro) => void;
  importando: boolean;
  onImportar: () => void;
}) {
  const textos = TEXTOS[tipo];
  const { resumen, filas, yaImportado } = vistaPrevia;
  const visibles = filtro === 'todas' ? filas : filas.filter((f) => f.estado === filtro);
  const porGuardar = resumen.nuevos + resumen.cambian;
  const opciones: { valor: Filtro; texto: string; total: number }[] = [
    { valor: 'todas', texto: 'Todas', total: filas.length },
    { valor: 'nuevo', texto: 'Nuevos', total: resumen.nuevos },
    { valor: 'cambia', texto: 'Cambian', total: resumen.cambian },
    { valor: 'sin_cambios', texto: 'Sin cambios', total: resumen.sinCambios },
    { valor: 'error', texto: 'Errores', total: resumen.errores },
  ];

  let bloqueo: string | null = null;
  if (yaImportado) {
    bloqueo = `Este archivo ya se importó el ${formatoFecha.format(new Date(yaImportado.fecha))}${
      yaImportado.usuario ? ` (${yaImportado.usuario})` : ''
    }. No se vuelve a importar.`;
  } else if (resumen.errores > 0) {
    bloqueo = `Hay ${cantidad(resumen.errores, 'fila', 'filas')} con errores. Corrígelas en el Excel y vuelve a subirlo: no se guarda nada hasta que todas estén bien.`;
  } else if (porGuardar === 0) {
    bloqueo = 'No hay nada que importar: ninguna fila trae cambios.';
  }

  return (
    <Seccion titulo="3. Revisa y confirma" descripcion={`Archivo: ${vistaPrevia.archivo}`}>
      <div className="space-y-4">
        <div role="group" aria-label="Mostrar filas" className="flex flex-wrap gap-2">
          {opciones.map((opcion) => (
            <Button
              key={opcion.valor}
              size="sm"
              variant={filtro === opcion.valor ? 'default' : 'outline'}
              aria-pressed={filtro === opcion.valor}
              onClick={() => {
                onFiltro(opcion.valor);
              }}
            >
              {opcion.texto}: {opcion.total}
            </Button>
          ))}
        </div>

        {vistaPrevia.avisos.length > 0 && (
          <ul className="text-sm text-advertencia">
            {vistaPrevia.avisos.map((aviso) => (
              <li key={aviso}>{aviso}</li>
            ))}
          </ul>
        )}

        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Fila</TableHead>
                <TableHead className="w-28">Estado</TableHead>
                <TableHead>{textos.clave}</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Detalle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                    No hay filas con este estado.
                  </TableCell>
                </TableRow>
              ) : (
                visibles.slice(0, FILAS_A_MOSTRAR).map((fila) => (
                  <TableRow key={fila.fila}>
                    <TableCell className="tabular-nums">{fila.fila}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={ESTILO_ESTADO[fila.estado]}>
                        {ETIQUETAS_ESTADOS_FILA[fila.estado]}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{fila.clave ?? '—'}</TableCell>
                    <TableCell>{fila.nombre ?? '—'}</TableCell>
                    <TableCell className="whitespace-normal">
                      <ul className="space-y-0.5 text-sm">
                        {fila.errores.map((m) => (
                          <li key={m} className="text-destructive">
                            {m}
                          </li>
                        ))}
                        {fila.avisos.map((m) => (
                          <li key={m} className="text-advertencia">
                            {m}
                          </li>
                        ))}
                        {fila.cambios.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {visibles.length > FILAS_A_MOSTRAR && (
          <p className="text-sm text-muted-foreground">
            Se muestran las primeras {FILAS_A_MOSTRAR} de {visibles.length} filas. Usa los botones
            de arriba para ver las demás por estado.
          </p>
        )}

        {bloqueo ? (
          <p
            role="status"
            className={cn(
              'text-sm',
              resumen.errores > 0 || yaImportado ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {bloqueo}
          </p>
        ) : (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={importando}>
                <FileSpreadsheet />
                {importando ? 'Importando…' : `Importar ${cantidad(porGuardar, 'fila', 'filas')}`}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  ¿Importar {ETIQUETAS_TIPOS_IMPORTACION[tipo].toLowerCase()}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {ETIQUETAS_TIPOS_IMPORTACION[tipo]}: {resumenCorto(resumen)}. Se guardan todos
                  juntos; después, cada cambio se corrige a mano.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={onImportar}>Sí, importar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </Seccion>
  );
}
