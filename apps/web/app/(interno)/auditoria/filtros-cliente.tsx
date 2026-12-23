'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_TIPOS_AUDITORIA,
  TIPOS_AUDITORIA,
  filtroAuditoriaSchema,
  type RespuestaAuditoria,
} from '@lotiva/shared';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Campo as CampoTexto } from '../../componentes/ui';

// La lista de opciones no admite un valor vacío: "todos" equivale a sin filtro.
const TODOS = 'todos';

const CAMPOS = ['desde', 'hasta', 'usuarioId', 'tipo'] as const;
type Campo = (typeof CAMPOS)[number];
// El esquema acepta valores de cualquier tipo (vienen de la dirección); el formulario usa texto.
type Datos = z.input<typeof filtroAuditoriaSchema>;

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function Lista({
  id,
  etiqueta,
  valor,
  onChange,
  opciones,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  opciones: { valor: string; texto: string }[];
}) {
  return (
    <div className="mb-4 grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Select
        value={valor || TODOS}
        onValueChange={(nuevo) => {
          onChange(nuevo === TODOS ? '' : nuevo);
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {opciones.map((opcion) => (
            <SelectItem key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Filtros de la auditoría. Se validan aquí y en la API; la búsqueda la hace la API. */
export function FiltrosAuditoria({
  filtros,
  autores,
}: {
  filtros: Partial<Record<Campo, string>>;
  autores: RespuestaAuditoria['autores'];
}) {
  const router = useRouter();
  const formulario = useForm<Datos, unknown, z.output<typeof filtroAuditoriaSchema>>({
    resolver: zodResolver(filtroAuditoriaSchema),
    defaultValues: {
      desde: filtros.desde ?? '',
      hasta: filtros.hasta ?? '',
      usuarioId: filtros.usuarioId ?? '',
      tipo: filtros.tipo ?? '',
    },
  });
  const { errors } = formulario.formState;

  const filtrar = formulario.handleSubmit(() => {
    const valores = formulario.getValues();
    const parametros = new URLSearchParams();
    for (const campo of CAMPOS) {
      const valor = texto(valores[campo]);
      if (valor) parametros.set(campo, valor);
    }
    router.push(`/auditoria?${parametros.toString()}`);
  });

  return (
    <form
      onSubmit={(evento) => void filtrar(evento)}
      aria-label="Filtros"
      noValidate
      className="grid items-start gap-x-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <CampoTexto
        etiqueta="Desde"
        type="date"
        error={errors.desde?.message}
        {...formulario.register('desde')}
      />
      <CampoTexto
        etiqueta="Hasta"
        type="date"
        error={errors.hasta?.message}
        {...formulario.register('hasta')}
      />
      <Controller
        control={formulario.control}
        name="usuarioId"
        render={({ field }) => (
          <Lista
            id="filtro-usuario"
            etiqueta="Usuario"
            valor={texto(field.value)}
            onChange={field.onChange}
            opciones={autores.map((autor) => ({ valor: autor.id, texto: autor.nombre }))}
          />
        )}
      />
      <Controller
        control={formulario.control}
        name="tipo"
        render={({ field }) => (
          <Lista
            id="filtro-tipo"
            etiqueta="Tipo"
            valor={texto(field.value)}
            onChange={field.onChange}
            opciones={TIPOS_AUDITORIA.map((tipo) => ({
              valor: tipo,
              texto: ETIQUETAS_TIPOS_AUDITORIA[tipo],
            }))}
          />
        )}
      />
      <div className="mb-4 flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit">Filtrar</Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            formulario.reset({ desde: '', hasta: '', usuarioId: '', tipo: '' });
            router.push('/auditoria');
          }}
        >
          Limpiar
        </Button>
      </div>
    </form>
  );
}
