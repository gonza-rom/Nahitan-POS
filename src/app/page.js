'use client';
import Link from 'next/link';
import { NotebookPen, Printer, LogOut } from 'lucide-react';
import { useUsuario } from '@/components/AuthGate';

export default function Inicio() {
  const usuario = useUsuario();
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col p-6">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo-nahitan.jpeg" alt="" className="h-12 w-12 rounded-full object-cover" />
          <div>
            <p className="text-sm text-stone-500">Hola,</p>
            <p className="text-xl font-bold capitalize">{usuario.nombre}</p>
          </div>
        </div>
        <button onClick={usuario.salir} className="flex items-center gap-2 rounded-xl px-3 py-2 text-stone-500 hover:bg-stone-200">
          <LogOut size={18} /> Salir
        </button>
      </header>

      <div className="grid flex-1 content-center gap-5 sm:grid-cols-2">
        <Link href="/mozo" className="flex flex-col items-center gap-4 rounded-3xl bg-marca p-10 text-white shadow-lg active:scale-[0.98]">
          <NotebookPen size={56} />
          <span className="text-2xl font-bold">Tomar pedido</span>
          <span className="text-center text-white/80">Para mozos: elegí la mesa y cargá el pedido</span>
        </Link>
        <Link href="/caja" className="flex flex-col items-center gap-4 rounded-3xl bg-stone-900 p-10 text-white shadow-lg active:scale-[0.98]">
          <Printer size={56} />
          <span className="text-2xl font-bold">Caja</span>
          <span className="text-center text-white/70">Imprimir comandas, cobrar mesas y recibos</span>
        </Link>
      </div>
    </main>
  );
}
