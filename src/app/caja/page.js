'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Home, Printer, Plus, RotateCcw, Ban, Clock, User, Bell, BellOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora, minutosDesde, nombreItem } from '@/lib/format';
import { imprimirComanda, impresoraOnline } from '@/lib/printer';
import CobroModal from './CobroModal';

const AUTO_KEY = 'nahitan-auto-imprimir';

export default function Caja() {
  const [mesas, setMesas] = useState({});
  const [pedidos, setPedidos] = useState([]);
  const [ventasHoy, setVentasHoy] = useState({ total: 0, cantidad: 0 });
  const [online, setOnline] = useState(null);
  const [auto, setAuto] = useState(false);
  const [imprimiendo, setImprimiendo] = useState({});
  const [mesaCobro, setMesaCobro] = useState(null);
  const [, forzarRender] = useState(0);
  const vistos = useRef(null);
  const autoRef = useRef(false);

  const nombreMesa = useCallback((id) => mesas[id]?.nombre || id, [mesas]);

  const cargar = useCallback(async () => {
    const inicioDia = new Date();
    inicioDia.setHours(0, 0, 0, 0);
    const [p, c] = await Promise.all([
      supabase.from('pedidos').select('*, pedido_items(*)').in('estado', ['nuevo', 'en_cocina']).order('creado_at'),
      supabase.from('cobros').select('total').gte('creado_at', inicioDia.toISOString()),
    ]);
    if (p.error) return console.error(p.error);
    setPedidos(p.data);
    setVentasHoy({ total: (c.data || []).reduce((s, x) => s + x.total, 0), cantidad: c.data?.length || 0 });

    // Pedidos que llegaron desde la última carga: aviso sonoro + impresión automática.
    const nuevos = p.data.filter((x) => x.estado === 'nuevo');
    if (vistos.current) {
      const recien = nuevos.filter((x) => !vistos.current.has(x.id));
      if (recien.length) {
        sonar();
        if (autoRef.current) recien.forEach((x) => imprimirAuto(x));
      }
    }
    vistos.current = new Set(p.data.map((x) => x.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    supabase.from('mesas').select('*').then(({ data }) => setMesas(Object.fromEntries((data || []).map((m) => [m.id, m]))));
    const a = localStorage.getItem(AUTO_KEY) === '1';
    setAuto(a);
    autoRef.current = a;
    cargar();

    let t;
    const ch = supabase
      .channel('caja-pedidos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, () => {
        clearTimeout(t);
        t = setTimeout(cargar, 250);
      })
      .subscribe();

    const chequear = () => impresoraOnline().then(setOnline);
    chequear();
    const i1 = setInterval(chequear, 10000);
    const i2 = setInterval(() => forzarRender((n) => n + 1), 30000); // refresca "hace X min"
    const i3 = setInterval(cargar, 60000); // respaldo por si se corta el tiempo real
    return () => {
      supabase.removeChannel(ch);
      clearInterval(i1);
      clearInterval(i2);
      clearInterval(i3);
    };
  }, [cargar]);

  function toggleAuto() {
    const v = !auto;
    setAuto(v);
    autoRef.current = v;
    localStorage.setItem(AUTO_KEY, v ? '1' : '0');
  }

  // Impresión automática: primero "reclama" el pedido para que dos cajas no lo impriman dos veces.
  async function imprimirAuto(pedido) {
    const { data } = await supabase
      .from('pedidos')
      .update({ estado: 'en_cocina', comanda_impresa_at: new Date().toISOString() })
      .eq('id', pedido.id)
      .eq('estado', 'nuevo')
      .select('id');
    if (!data?.length) return;
    try {
      await imprimirComanda(pedido, nombreMesaRef.current(pedido.mesa_id));
    } catch (e) {
      await supabase.from('pedidos').update({ estado: 'nuevo', comanda_impresa_at: null }).eq('id', pedido.id);
      alert(`No se imprimió la comanda #${pedido.id}: ${e.message}`);
    }
  }
  const nombreMesaRef = useRef(nombreMesa);
  nombreMesaRef.current = nombreMesa;

  async function imprimir(pedido) {
    setImprimiendo((s) => ({ ...s, [pedido.id]: true }));
    try {
      await imprimirComanda(pedido, nombreMesa(pedido.mesa_id));
      if (pedido.estado === 'nuevo') {
        await supabase
          .from('pedidos')
          .update({ estado: 'en_cocina', comanda_impresa_at: new Date().toISOString() })
          .eq('id', pedido.id);
        cargar();
      }
    } catch (e) {
      alert(e.message);
    } finally {
      setImprimiendo((s) => ({ ...s, [pedido.id]: false }));
    }
  }

  async function anular(pedido) {
    if (!confirm(`¿Anular el pedido #${pedido.id} de ${nombreMesa(pedido.mesa_id)} (${fmtPrecio(pedido.total)})?`)) return;
    await supabase.from('pedidos').update({ estado: 'anulado' }).eq('id', pedido.id);
    cargar();
  }

  const nuevos = pedidos.filter((p) => p.estado === 'nuevo');
  const enCocina = pedidos.filter((p) => p.estado === 'en_cocina').reverse();

  const mesasAbiertas = Object.values(
    pedidos.reduce((acc, p) => {
      const m = (acc[p.mesa_id] ||= { id: p.mesa_id, total: 0, pedidos: [], desde: p.creado_at });
      m.total += p.total;
      m.pedidos.push(p);
      return acc;
    }, {})
  ).sort((a, b) => (mesas[a.id]?.orden ?? 99) - (mesas[b.id]?.orden ?? 99));

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 bg-stone-900 px-4 py-3 text-white">
        <Link href="/" className="rounded-full p-2 hover:bg-white/10"><Home size={22} /></Link>
        <h1 className="text-xl font-bold">Caja</h1>
        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${
            online == null ? 'bg-white/10' : online ? 'bg-green-600' : 'bg-red-600'
          }`}
          title="Agente de impresión (npm run impresora)"
        >
          <Printer size={16} />
          {online == null ? 'Buscando impresora…' : online ? 'Impresora conectada' : 'Impresora desconectada'}
        </span>
        <button
          onClick={toggleAuto}
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${auto ? 'bg-marca' : 'bg-white/10'}`}
          title="Imprime la comanda apenas llega el pedido"
        >
          {auto ? <Bell size={16} /> : <BellOff size={16} />} Imprimir automático: {auto ? 'SÍ' : 'NO'}
        </button>
        <div className="ml-auto flex items-center gap-4">
          <div className="text-right leading-tight">
            <p className="text-xs text-white/60">Vendido hoy ({ventasHoy.cantidad})</p>
            <p className="text-lg font-bold">{fmtPrecio(ventasHoy.total)}</p>
          </div>
          <Link
            href="/mozo?mesa=mostrador"
            className="flex items-center gap-2 rounded-xl bg-marca px-4 py-3 font-bold active:bg-marca-oscuro"
          >
            <Plus size={20} /> Pedido mostrador
          </Link>
        </div>
      </header>

      <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[1fr_380px]">
        {/* ---------- Comandas ---------- */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            Para imprimir
            <span className={`rounded-full px-2.5 text-sm text-white ${nuevos.length ? 'bg-marca' : 'bg-stone-400'}`}>
              {nuevos.length}
            </span>
          </h2>
          {nuevos.length === 0 && (
            <p className="rounded-2xl border-2 border-dashed border-stone-300 p-8 text-center text-stone-400">
              No hay pedidos nuevos. Cuando un mozo envíe uno, aparece acá y suena un aviso.
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {nuevos.map((p) => (
              <TarjetaPedido
                key={p.id}
                p={p}
                mesa={nombreMesa(p.mesa_id)}
                nuevo
                imprimiendo={imprimiendo[p.id]}
                onImprimir={() => imprimir(p)}
                onAnular={() => anular(p)}
              />
            ))}
          </div>

          {enCocina.length > 0 && (
            <>
              <h2 className="pt-2 text-lg font-bold text-stone-500">En cocina ({enCocina.length})</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {enCocina.map((p) => (
                  <TarjetaPedido
                    key={p.id}
                    p={p}
                    mesa={nombreMesa(p.mesa_id)}
                    imprimiendo={imprimiendo[p.id]}
                    onImprimir={() => imprimir(p)}
                    onAnular={() => anular(p)}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        {/* ---------- Mesas abiertas ---------- */}
        <aside className="space-y-3">
          <h2 className="text-lg font-bold">Mesas para cobrar ({mesasAbiertas.length})</h2>
          {mesasAbiertas.length === 0 && (
            <p className="rounded-2xl border-2 border-dashed border-stone-300 p-6 text-center text-stone-400">Sin mesas abiertas</p>
          )}
          {mesasAbiertas.map((m) => (
            <button
              key={m.id}
              onClick={() => setMesaCobro(m.id)}
              className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm hover:ring-2 hover:ring-marca"
            >
              <div>
                <p className="text-lg font-bold">{nombreMesa(m.id)}</p>
                <p className="text-sm text-stone-500">
                  {m.pedidos.length} pedido{m.pedidos.length > 1 ? 's' : ''} · hace {minutosDesde(m.desde)} min
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold">{fmtPrecio(m.total)}</p>
                <p className="text-sm font-semibold text-marca">Cobrar →</p>
              </div>
            </button>
          ))}
        </aside>
      </div>

      {mesaCobro && (
        <CobroModal
          mesaId={mesaCobro}
          mesaNombre={nombreMesa(mesaCobro)}
          pedidos={pedidos.filter((p) => p.mesa_id === mesaCobro)}
          onClose={() => setMesaCobro(null)}
          onCobrado={() => {
            setMesaCobro(null);
            cargar();
          }}
        />
      )}
    </main>
  );
}

function TarjetaPedido({ p, mesa, nuevo, imprimiendo, onImprimir, onAnular }) {
  const min = minutosDesde(p.creado_at);
  return (
    <article className={`flex flex-col rounded-2xl bg-white shadow-sm ${nuevo ? 'ring-2 ring-marca' : 'opacity-80'}`}>
      <div className={`flex items-start justify-between rounded-t-2xl p-3 ${nuevo ? 'bg-orange-50' : 'bg-stone-50'}`}>
        <div>
          <p className="text-xl font-bold">{mesa}</p>
          <p className="flex items-center gap-3 text-xs text-stone-500">
            <span>#{p.id}</span>
            <span className="flex items-center gap-1"><Clock size={12} />{fmtHora(p.creado_at)} ({min} min)</span>
            {p.mozo && <span className="flex items-center gap-1 capitalize"><User size={12} />{p.mozo}</span>}
          </p>
        </div>
        <button onClick={onAnular} className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600" title="Anular pedido">
          <Ban size={18} />
        </button>
      </div>
      <ul className="flex-1 space-y-1 p-3">
        {p.pedido_items.map((it) => (
          <li key={it.id}>
            <span className="font-bold">{it.cantidad}×</span> {nombreItem(it)}
            {it.notas && <p className="pl-6 text-sm font-medium italic text-marca">» {it.notas}</p>}
          </li>
        ))}
        {p.notas && <li className="mt-2 rounded-lg bg-yellow-50 p-2 text-sm">📝 {p.notas}</li>}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t p-3">
        <span className="font-semibold text-stone-600">{fmtPrecio(p.total)}</span>
        <button
          onClick={onImprimir}
          disabled={imprimiendo}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 font-bold disabled:opacity-60 ${
            nuevo ? 'bg-marca text-white active:bg-marca-oscuro' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          {nuevo ? <Printer size={18} /> : <RotateCcw size={16} />}
          {imprimiendo ? 'Imprimiendo…' : nuevo ? 'Imprimir comanda' : 'Reimprimir'}
        </button>
      </div>
    </article>
  );
}

function sonar() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.16);
    });
  } catch {}
}
