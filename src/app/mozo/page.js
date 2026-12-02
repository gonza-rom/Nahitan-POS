'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, X, Minus, Plus, ShoppingBag, Send, MessageSquarePlus, Home, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, normalizar } from '@/lib/format';

const NOTAS_RAPIDAS = ['Sin cebolla', 'Sin tomate', 'Sin lechuga', 'Sin mayo', 'Sin huevo', 'Bien cocida', 'Sin papas'];
const BORRADOR = 'nahitan-borrador';

export default function Mozo() {
  const router = useRouter();
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [mesas, setMesas] = useState([]);
  const [abiertas, setAbiertas] = useState({});
  const [error, setError] = useState('');

  const [mesaId, setMesaId] = useState(null);
  const [desdeCaja, setDesdeCaja] = useState(false);
  const [carrito, setCarrito] = useState([]);
  const [notas, setNotas] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cat, setCat] = useState('todas');
  const [verCarrito, setVerCarrito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargarAbiertas = useCallback(async () => {
    const { data } = await supabase.from('pedidos').select('mesa_id,total').in('estado', ['nuevo', 'en_cocina']);
    const acc = {};
    for (const p of data || []) acc[p.mesa_id] = (acc[p.mesa_id] || 0) + p.total;
    setAbiertas(acc);
  }, []);

  useEffect(() => {
    (async () => {
      const [c, p, m] = await Promise.all([
        supabase.from('categorias').select('*').order('orden'),
        supabase.from('productos').select('*').eq('activo', true).order('orden'),
        supabase.from('mesas').select('*').eq('activa', true).order('orden'),
      ]);
      const err = c.error || p.error || m.error;
      if (err) return setError(err.message);
      setCategorias(c.data);
      setProductos(p.data);
      setMesas(m.data);
    })();
    cargarAbiertas();

    // Retoma un pedido a medio cargar (si se bloqueó el celular o se recargó la página).
    const params = new URLSearchParams(window.location.search);
    if (params.get('mesa')) {
      setMesaId(params.get('mesa'));
      setDesdeCaja(true);
    } else {
      try {
        const b = JSON.parse(localStorage.getItem(BORRADOR));
        if (b?.mesaId && b.carrito?.length) {
          setMesaId(b.mesaId);
          setCarrito(b.carrito);
          setNotas(b.notas || '');
        }
      } catch {}
    }

    const ch = supabase
      .channel('mozo-pedidos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, cargarAbiertas)
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [cargarAbiertas]);

  useEffect(() => {
    if (desdeCaja) return;
    if (mesaId && carrito.length) localStorage.setItem(BORRADOR, JSON.stringify({ mesaId, carrito, notas }));
    else localStorage.removeItem(BORRADOR);
  }, [mesaId, carrito, notas, desdeCaja]);

  const mesa = mesas.find((m) => m.id === mesaId);
  const total = carrito.reduce((s, it) => s + it.precio * it.cantidad, 0);
  const unidades = carrito.reduce((s, it) => s + it.cantidad, 0);

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda);
    return productos.filter(
      (p) =>
        (cat === 'todas' || p.categoria_id === cat) &&
        (!q || normalizar(p.nombre + ' ' + p.ingredientes.join(' ')).includes(q))
    );
  }, [productos, busqueda, cat]);

  function agregar(p, v) {
    const variante = p.variantes.length > 1 ? v.nombre : null;
    const key = `${p.id}|${variante || ''}`;
    setCarrito((c) => {
      const i = c.findIndex((x) => x.key === key);
      if (i >= 0) return c.map((x, j) => (j === i ? { ...x, cantidad: x.cantidad + 1 } : x));
      return [...c, { key, producto_id: p.id, nombre: p.nombre, variante, precio: v.precio, cantidad: 1, notas: '' }];
    });
    if (navigator.vibrate) navigator.vibrate(15);
  }

  function cambiarCantidad(key, delta) {
    setCarrito((c) =>
      c.map((x) => (x.key === key ? { ...x, cantidad: x.cantidad + delta } : x)).filter((x) => x.cantidad > 0)
    );
  }

  function setNotaItem(key, texto) {
    setCarrito((c) => c.map((x) => (x.key === key ? { ...x, notas: texto } : x)));
  }

  function cerrarMesa() {
    if (carrito.length && !confirm('¿Descartar el pedido que estás cargando?')) return;
    if (desdeCaja) return router.push('/caja');
    setCarrito([]);
    setNotas('');
    setMesaId(null);
    setBusqueda('');
    setCat('todas');
  }

  async function enviar() {
    setEnviando(true);
    const { data, error } = await supabase.rpc('crear_pedido', {
      p_mesa: mesaId,
      p_notas: notas,
      p_items: carrito.map(({ producto_id, variante, cantidad, notas }) => ({ producto_id, variante, cantidad, notas })),
    });
    setEnviando(false);
    if (error) return alert('No se pudo enviar: ' + error.message);

    setVerCarrito(false);
    setCarrito([]);
    setNotas('');
    localStorage.removeItem(BORRADOR);
    if (desdeCaja) return router.push('/caja');
    setAviso(`Pedido #${data} enviado a caja · ${mesa?.nombre}`);
    setTimeout(() => setAviso(''), 3500);
    setMesaId(null);
    setBusqueda('');
    setCat('todas');
  }

  if (error) return <p className="p-6 text-red-600">Error: {error}</p>;

  // ---------- Paso 1: elegir mesa ----------
  if (!mesaId) {
    return (
      <main className="mx-auto min-h-dvh max-w-3xl p-4">
        <header className="mb-4 flex items-center gap-3">
          <Link href="/" className="rounded-full p-2 hover:bg-stone-200"><Home size={22} /></Link>
          <h1 className="text-2xl font-bold">¿Qué mesa?</h1>
        </header>
        {aviso && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-green-600 p-4 font-semibold text-white">
            <Check /> {aviso}
          </div>
        )}
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {mesas.map((m) => {
            const abierta = abiertas[m.id];
            return (
              <button
                key={m.id}
                onClick={() => setMesaId(m.id)}
                className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 p-2 shadow-sm active:scale-95 ${
                  m.id === 'mostrador' ? 'col-span-3 aspect-auto py-4 sm:col-span-4' : ''
                } ${abierta ? 'border-marca bg-orange-50' : 'border-transparent bg-white'}`}
              >
                <span className={`font-bold ${m.id === 'mostrador' ? 'text-xl' : 'text-3xl'}`}>
                  {m.id === 'mostrador' ? m.nombre : m.nombre.replace(/^Mesa\s*/i, '')}
                </span>
                {abierta ? (
                  <span className="mt-1 text-xs font-semibold text-marca">{fmtPrecio(abierta)}</span>
                ) : (
                  <span className="mt-1 text-xs text-stone-400">{m.id === 'mostrador' ? 'Para llevar' : 'Libre'}</span>
                )}
              </button>
            );
          })}
        </div>
      </main>
    );
  }

  // ---------- Paso 2: cargar productos ----------
  return (
    <main className="mx-auto min-h-dvh max-w-3xl pb-28">
      <header className="sticky top-0 z-10 space-y-3 bg-stone-100/95 p-4 pb-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <button onClick={cerrarMesa} className="rounded-full p-2 hover:bg-stone-200" aria-label="Volver">
            <ArrowLeft size={24} />
          </button>
          <div className="flex-1">
            <h1 className="text-xl font-bold leading-tight">{mesa?.nombre || mesaId}</h1>
            {abiertas[mesaId] ? (
              <p className="text-xs text-stone-500">Ya pedido: {fmtPrecio(abiertas[mesaId])}</p>
            ) : null}
          </div>
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar: cheddar, lomo, pepsi…"
            className="w-full rounded-xl border border-stone-200 bg-white py-3 pl-10 pr-10 outline-none focus:border-marca"
          />
          {busqueda && (
            <button onClick={() => setBusqueda('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400">
              <X size={18} />
            </button>
          )}
        </div>
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: 'todas', nombre: 'Todo' }, ...categorias].map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                cat === c.id ? 'bg-stone-900 text-white' : 'bg-white text-stone-700'
              }`}
            >
              {c.nombre}
            </button>
          ))}
        </nav>
      </header>

      <ul className="space-y-3 px-4">
        {filtrados.length === 0 && <li className="py-10 text-center text-stone-400">No hay productos con “{busqueda}”</li>}
        {filtrados.map((p) => {
          const enCarrito = carrito.filter((x) => x.producto_id === p.id).reduce((s, x) => s + x.cantidad, 0);
          return (
            <li key={p.id} className="relative rounded-2xl bg-white p-3 shadow-sm">
              {enCarrito > 0 && (
                <span className="absolute -right-1 -top-1 grid h-7 min-w-7 place-items-center rounded-full bg-marca px-2 text-sm font-bold text-white">
                  {enCarrito}
                </span>
              )}
              <div className="flex gap-3">
                <img
                  src={p.imagen || '/sin-imagen.png'}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-xl bg-stone-100 object-cover"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <h2 className="font-bold leading-tight">{p.nombre}</h2>
                  <p className="line-clamp-2 text-xs text-stone-500">
                    {p.ingredientes.length ? p.ingredientes.join(' · ') : p.descripcion}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {p.variantes.map((v) => (
                  <button
                    key={v.nombre}
                    onClick={() => agregar(p, v)}
                    className="flex min-w-[5.5rem] flex-1 flex-col items-center rounded-xl border-2 border-orange-200 bg-orange-50 px-3 py-2 active:scale-95 active:bg-orange-200"
                  >
                    <span className="text-sm font-bold">{p.variantes.length > 1 ? v.nombre : '+ Agregar'}</span>
                    <span className="text-xs text-stone-600">{fmtPrecio(v.precio)}</span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      {carrito.length > 0 && !verCarrito && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-3xl px-4 pt-3">
          <button
            onClick={() => setVerCarrito(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-marca px-5 py-4 text-lg font-bold text-white shadow-xl active:bg-marca-oscuro"
          >
            <span className="flex items-center gap-2"><ShoppingBag /> Ver pedido ({unidades})</span>
            <span>{fmtPrecio(total)}</span>
          </button>
        </div>
      )}

      {verCarrito && (
        <div className="fixed inset-0 z-30 flex flex-col bg-black/40" onClick={() => setVerCarrito(false)}>
          <section
            className="pb-safe mx-auto mt-auto flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-t-3xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b p-4">
              <h2 className="text-xl font-bold">Pedido · {mesa?.nombre}</h2>
              <button onClick={() => setVerCarrito(false)} className="rounded-full p-2 hover:bg-stone-100"><X /></button>
            </div>
            <ul className="flex-1 divide-y overflow-y-auto px-4">
              {carrito.map((it) => (
                <ItemCarrito key={it.key} it={it} onCantidad={cambiarCantidad} onNota={setNotaItem} />
              ))}
            </ul>
            <div className="space-y-3 border-t p-4">
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                placeholder="Nota para todo el pedido (ej: traer todo junto)"
                className="w-full resize-none rounded-xl border border-stone-200 p-3 outline-none focus:border-marca"
              />
              <div className="flex items-center justify-between text-lg">
                <span className="text-stone-500">Total</span>
                <span className="text-2xl font-bold">{fmtPrecio(total)}</span>
              </div>
              <button
                onClick={enviar}
                disabled={enviando}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-600 py-4 text-lg font-bold text-white active:bg-green-700 disabled:opacity-60"
              >
                <Send size={20} /> {enviando ? 'Enviando…' : 'Enviar a caja'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function ItemCarrito({ it, onCantidad, onNota }) {
  const [editando, setEditando] = useState(!!it.notas);
  const agregarRapida = (n) => onNota(it.key, it.notas ? `${it.notas}, ${n.toLowerCase()}` : n);

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">
            {it.nombre} {it.variante && <span className="text-marca">{it.variante}</span>}
          </p>
          <p className="text-sm text-stone-500">{fmtPrecio(it.precio * it.cantidad)}</p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onCantidad(it.key, -1)} className="grid h-10 w-10 place-items-center rounded-full bg-stone-100 active:bg-stone-200">
            <Minus size={18} />
          </button>
          <span className="w-8 text-center text-lg font-bold">{it.cantidad}</span>
          <button onClick={() => onCantidad(it.key, 1)} className="grid h-10 w-10 place-items-center rounded-full bg-stone-100 active:bg-stone-200">
            <Plus size={18} />
          </button>
        </div>
      </div>
      {!editando ? (
        <button onClick={() => setEditando(true)} className="mt-1 flex items-center gap-1 text-sm text-stone-500">
          <MessageSquarePlus size={16} /> Agregar nota
        </button>
      ) : (
        <div className="mt-2 space-y-2">
          <input
            value={it.notas}
            onChange={(e) => onNota(it.key, e.target.value)}
            placeholder="Ej: una sin cebolla"
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-marca"
          />
          <div className="flex flex-wrap gap-1.5">
            {NOTAS_RAPIDAS.map((n) => (
              <button key={n} onClick={() => agregarRapida(n)} className="rounded-full bg-stone-100 px-3 py-1 text-xs active:bg-stone-200">
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}
