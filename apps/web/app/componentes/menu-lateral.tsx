'use client';

import type { Permiso, RespuestaSesion } from '@lotiva/shared';
import {
  ArrowLeftRight,
  Building2,
  CalendarClock,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardPen,
  Contact,
  FileText,
  Bell,
  Inbox,
  Package,
  PackageCheck,
  House,
  ListOrdered,
  LogOut,
  Scissors,
  ScrollText,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { cerrarSesion } from '../acciones';

interface Enlace {
  href: string;
  texto: string;
  icono: LucideIcon;
  /** Basta con uno. Vacío: lo ve todo miembro. */
  permisos: Permiso[];
}

const ENLACES: Enlace[] = [
  { href: '/', texto: 'Inicio', icono: House, permisos: [] },
  { href: '/avisos', texto: 'Avisos', icono: Bell, permisos: ['empresa.ver'] },
  { href: '/solicitudes', texto: 'Solicitudes', icono: Inbox, permisos: ['solicitudes.usar'] },
  { href: '/clientes', texto: 'Clientes', icono: Contact, permisos: ['clientes.ver'] },
  { href: '/productos', texto: 'Productos', icono: Package, permisos: ['productos.ver'] },
  { href: '/proformas', texto: 'Proformas', icono: FileText, permisos: ['proformas.ver'] },
  {
    href: '/pedidos',
    texto: 'Pedidos',
    icono: ClipboardCheck,
    permisos: ['pedidos.ver'],
  },
  {
    href: '/ordenes-compra',
    texto: 'Órdenes de compra',
    icono: ShoppingCart,
    permisos: ['ordenes_compra.ver'],
  },
  {
    href: '/recepciones',
    texto: 'Recepciones',
    icono: PackageCheck,
    permisos: ['inventario.ver'],
  },
  {
    href: '/inventario',
    texto: 'Stock',
    icono: Warehouse,
    permisos: ['inventario.ver'],
  },
  {
    href: '/inventario/lotes',
    texto: 'Lotes y vencimientos',
    icono: CalendarClock,
    permisos: ['inventario.ver'],
  },
  {
    href: '/inventario/kardex',
    texto: 'Kardex',
    icono: ListOrdered,
    permisos: ['inventario.ver'],
  },
  {
    href: '/ajustes',
    texto: 'Ajustes de stock',
    icono: ClipboardPen,
    permisos: ['inventario.ver'],
  },
  {
    href: '/transferencias',
    texto: 'Transferencias',
    icono: ArrowLeftRight,
    permisos: ['inventario.ver'],
  },
  {
    href: '/fraccionamientos',
    texto: 'Fraccionamiento',
    icono: Scissors,
    permisos: ['inventario.ver'],
  },
  { href: '/proveedores', texto: 'Proveedores', icono: Truck, permisos: ['proveedores.ver'] },
  { href: '/empresa', texto: 'Empresa', icono: Building2, permisos: ['empresa.ver'] },
  {
    href: '/usuarios',
    texto: 'Usuarios',
    icono: Users,
    permisos: ['usuarios.ver', 'usuarios.invitar'],
  },
  { href: '/roles', texto: 'Roles', icono: ShieldCheck, permisos: ['roles.ver'] },
  { href: '/auditoria', texto: 'Auditoría', icono: ScrollText, permisos: ['auditoria.ver'] },
];

/** Iniciales para cuando la empresa no tiene logo. */
function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

/** Menú lateral: empresa, enlaces según permisos y la cuenta de la persona. */
export function MenuLateral({ sesion }: { sesion: RespuestaSesion }) {
  const ruta = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const empresa = sesion.empresaActiva;
  const nombreEmpresa = empresa ? (empresa.nombreComercial ?? empresa.razonSocial) : null;
  // El menú solo se ofrece con una empresa activa; la API igual valida cada permiso.
  const enlaces = empresa
    ? ENLACES.filter(
        (enlace) =>
          enlace.permisos.length === 0 || enlace.permisos.some((p) => sesion.permisos.includes(p)),
      )
    : ENLACES.filter((enlace) => enlace.href === '/');

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-1.5">
          {empresa?.logoId ? (
            // El logo pasa por la web, que lo pide a la API con la sesión.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/empresa/logo?v=${empresa.logoId}`}
              alt=""
              className="size-9 shrink-0 rounded-md bg-white object-contain p-0.5"
            />
          ) : (
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sm font-semibold text-sidebar-primary-foreground"
            >
              {nombreEmpresa ? iniciales(nombreEmpresa) : '—'}
            </span>
          )}
          <span className="min-w-0 truncate text-sm font-semibold" data-prueba="empresa-activa">
            {nombreEmpresa ?? 'Sin empresa activa'}
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Menú principal">
              <SidebarMenu>
                {enlaces.map((enlace) => {
                  // Activo: el enlace más largo que contiene la ruta (/inventario/lotes no
                  // marca también /inventario).
                  const contiene = (href: string) =>
                    href === '/' ? ruta === '/' : ruta === href || ruta.startsWith(`${href}/`);
                  const activo =
                    contiene(enlace.href) &&
                    !enlaces.some(
                      (otro) => otro.href.length > enlace.href.length && contiene(otro.href),
                    );
                  return (
                    <SidebarMenuItem key={enlace.href}>
                      <SidebarMenuButton asChild isActive={activo}>
                        <Link
                          href={enlace.href}
                          aria-current={activo ? 'page' : undefined}
                          onClick={() => {
                            if (isMobile) setOpenMobile(false);
                          }}
                        >
                          <enlace.icono />
                          <span>{enlace.texto}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" aria-label="Mi cuenta">
                  <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                    <span className="truncate font-medium">{sesion.usuario.nombre}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {empresa?.rol.nombre ?? sesion.usuario.correo}
                    </span>
                  </span>
                  <ChevronsUpDown className="ml-auto" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <span className="block truncate font-medium">{sesion.usuario.nombre}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {sesion.usuario.correo}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <form action={cerrarSesion}>
                  <DropdownMenuItem asChild>
                    <button type="submit" className="w-full">
                      <LogOut />
                      Cerrar sesión
                    </button>
                  </DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
