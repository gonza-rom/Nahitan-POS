'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Store, NotebookPen, Receipt, Vault, UtensilsCrossed, LayoutGrid, Users, LogOut, Menu, X,
} from 'lucide-react';
import { useUsuario, ROLES } from '@/components/AuthGate';
import ActualizarVersion from '@/components/ActualizarVersion';

const NAV = [
  { href: '/admin', label: 'Resumen', icon: LayoutDashboard, roles: ['admin'] },
  { href: '/caja', label: 'Caja', icon: Store, roles: ['admin', 'cajero'] },
  { href: '/mozo', label: 'Tomar pedido', icon: NotebookPen, roles: ['admin', 'cajero', 'mozo'] },
  { href: '/ventas', label: 'Ventas', icon: Receipt, roles: ['admin', 'cajero'] },
  { href: '/admin/cierres', label: 'Cierres de caja', icon: Vault, roles: ['admin'] },
  { href: '/admin/menu', label: 'Menú', icon: UtensilsCrossed, roles: ['admin'] },
  { href: '/admin/mesas', label: 'Mesas', icon: LayoutGrid, roles: ['admin'] },
  { href: '/admin/empleados', label: 'Empleados', icon: Users, roles: ['admin'] },
];

export const inicioPorRol = (rol) => (rol === 'admin' ? '/admin' : rol === 'cajero' ? '/caja' : '/mozo');

export default function AppShell({ children }) {
  const u = useUsuario();
  const path = usePathname();
  const [abierto, setAbierto] = useState(false);
  const items = NAV.filter((n) => n.roles.includes(u.rol));
  const activo = (href) => (href === '/admin' ? path === '/admin' : path.startsWith(href));
  const actual = items.find((n) => activo(n.href));

  const enlaces = (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setAbierto(false)}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold uppercase tracking-wide transition-colors ${
            activo(href) ? 'bg-secondary-container text-primary' : 'text-white/80 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Icon size={20} /> {label}
        </Link>
      ))}
    </nav>
  );

  const perfil = (
    <div className="flex items-center gap-3 border-t border-white/15 pt-4">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary-container font-display text-lg font-extrabold uppercase text-primary">
        {u.nombre.slice(0, 1)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold capitalize text-white">{u.nombre}</p>
        <p className="text-xs text-white/60">{ROLES[u.rol].nombre}</p>
      </div>
      <button onClick={u.salir} className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white" title="Salir">
        <LogOut size={20} />
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      <ActualizarVersion />
      {/* Barra lateral (escritorio) */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col justify-between bg-primary p-4 lg:flex">
        <div>
          <Link href="/" className="mb-6 flex items-center gap-3 px-1">
            <img src="/logo-nahitan.jpeg" alt="" className="h-12 w-12 rounded-full border-2 border-secondary-container object-cover" />
            <span className="font-display text-lg font-extrabold uppercase leading-none text-white">
              Nahitan<br /><span className="text-secondary-container">Burger's</span>
            </span>
          </Link>
          {enlaces}
        </div>
        {perfil}
      </aside>

      {/* Barra superior (celular / tablet) */}
      <header className="no-print sticky top-0 z-40 flex h-14 items-center gap-3 border-b-2 border-primary bg-primary px-3 text-white lg:hidden">
        <button onClick={() => setAbierto(true)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Abrir menú">
          <Menu size={24} />
        </button>
        <img src="/logo-nahitan.jpeg" alt="" className="h-9 w-9 rounded-full border-2 border-secondary-container object-cover" />
        <span className="font-display text-lg font-bold uppercase">{actual?.label || "Nahitan Burger's"}</span>
      </header>

      {abierto && (
        <div className="fixed inset-0 z-50 flex lg:hidden" onClick={() => setAbierto(false)}>
          <div className="animate-aparecer flex w-72 flex-col justify-between bg-primary p-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <div className="mb-6 flex items-center justify-between">
                <span className="font-display text-xl font-extrabold uppercase text-white">Nahitan <span className="text-secondary-container">Burger's</span></span>
                <button onClick={() => setAbierto(false)} className="rounded-lg p-2 text-white hover:bg-white/10"><X /></button>
              </div>
              {enlaces}
            </div>
            {perfil}
          </div>
          <div className="flex-1 bg-black/40" />
        </div>
      )}

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
