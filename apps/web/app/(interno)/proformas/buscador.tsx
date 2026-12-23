'use client';

import { LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type Resultado<T> = { tipo: 'error'; mensaje: string } | { tipo: 'exito'; elementos: T[] };

/** Espera tras la última tecla antes de buscar, para no pedir una búsqueda por letra. */
const ESPERA_MS = 200;

/**
 * Campo de búsqueda con lista de resultados, para usar solo con el teclado:
 * escribir, flechas para moverse, Enter para elegir y Escape para cerrar.
 * La búsqueda la hace la API.
 */
export function Buscador<T extends { id: string }>({
  id,
  etiqueta,
  placeholder,
  buscar,
  mostrar,
  elegir,
  deshabilitado = false,
  ayuda,
  error,
  ref,
}: {
  id: string;
  etiqueta: string;
  placeholder: string;
  buscar: (texto: string) => Promise<Resultado<T>>;
  mostrar: (elemento: T) => ReactNode;
  elegir: (elemento: T) => void;
  deshabilitado?: boolean;
  ayuda?: string | undefined;
  error?: string | undefined;
  ref?: Ref<HTMLInputElement>;
}) {
  const idLista = useId();
  const idAyuda = `${id}-ayuda`;
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resultado, setResultado] = useState<Resultado<T> | null>(null);
  const [cargando, setCargando] = useState(false);
  const [activo, setActivo] = useState(0);
  // Solo cuenta la respuesta de la última búsqueda: las anteriores pueden llegar tarde.
  const ultimaBusqueda = useRef(0);

  useEffect(() => {
    if (!abierto) return;
    const numero = ++ultimaBusqueda.current;
    const temporizador = setTimeout(() => {
      setCargando(true);
      void buscar(texto.trim())
        .catch(
          () => ({ tipo: 'error', mensaje: 'No se pudo buscar. Vuelve a intentarlo' }) as const,
        )
        .then((respuesta) => {
          if (numero !== ultimaBusqueda.current) return;
          setResultado(respuesta);
          setActivo(0);
          setCargando(false);
        });
    }, ESPERA_MS);
    return () => {
      clearTimeout(temporizador);
    };
  }, [texto, abierto, buscar]);

  const elementos = resultado?.tipo === 'exito' ? resultado.elementos : [];
  const confirmar = (elemento: T) => {
    elegir(elemento);
    setTexto('');
    setAbierto(false);
    setResultado(null);
  };

  return (
    <div className="relative grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <div className="relative">
        <Input
          id={id}
          ref={ref}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={abierto}
          aria-controls={idLista}
          aria-activedescendant={
            abierto && elementos[activo] ? `${idLista}-${String(activo)}` : undefined
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={error || ayuda ? idAyuda : undefined}
          placeholder={placeholder}
          disabled={deshabilitado}
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
            setAbierto(true);
          }}
          onFocus={() => {
            setAbierto(true);
          }}
          onBlur={() => {
            setAbierto(false);
          }}
          onKeyDown={(evento) => {
            if (evento.key === 'ArrowDown') {
              evento.preventDefault();
              setAbierto(true);
              setActivo((i) => Math.min(i + 1, Math.max(elementos.length - 1, 0)));
            } else if (evento.key === 'ArrowUp') {
              evento.preventDefault();
              setActivo((i) => Math.max(i - 1, 0));
            } else if (evento.key === 'Enter' && !evento.ctrlKey && !evento.metaKey) {
              evento.preventDefault();
              const elegido = elementos[activo];
              if (abierto && elegido && !cargando) confirmar(elegido);
            } else if (evento.key === 'Escape' && abierto) {
              evento.preventDefault();
              setAbierto(false);
            }
          }}
        />
        {cargando && (
          <LoaderCircle
            aria-hidden
            className="absolute top-1/2 right-2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
          />
        )}
      </div>
      {(error ?? ayuda) && (
        <p
          id={idAyuda}
          className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}
        >
          {error ?? ayuda}
        </p>
      )}
      <ul
        id={idLista}
        role="listbox"
        aria-label={etiqueta}
        className={cn(
          'absolute top-full z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md',
          (!abierto || !resultado) && 'hidden',
        )}
      >
        {resultado?.tipo === 'error' && (
          <li role="presentation" className="px-2 py-1.5 text-destructive">
            {resultado.mensaje}
          </li>
        )}
        {resultado?.tipo === 'exito' && elementos.length === 0 && (
          <li role="presentation" className="px-2 py-1.5 text-muted-foreground">
            Sin resultados
          </li>
        )}
        {elementos.map((elemento, indice) => (
          <li
            key={elemento.id}
            id={`${idLista}-${String(indice)}`}
            role="option"
            aria-selected={indice === activo}
            className={cn(
              'cursor-pointer rounded-sm px-2 py-1.5',
              indice === activo && 'bg-accent text-accent-foreground',
            )}
            // Antes de que el campo pierda el foco y cierre la lista.
            onMouseDown={(evento) => {
              evento.preventDefault();
              confirmar(elemento);
            }}
            onMouseEnter={() => {
              setActivo(indice);
            }}
          >
            {mostrar(elemento)}
          </li>
        ))}
      </ul>
    </div>
  );
}
