'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, X, Minus, Plus, ShoppingBag, Send, MessageSquarePlus, ClipboardList, Utensils, Trash2, UserRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora, normalizar, nombreItem } from '@/lib/format';
import { useUsuario } from '@/components/AuthGate';
import { Btn, Chip, Badge, Vacio, Cargando, NombreEditable, useAviso } from '@/components/ui';

const NOTAS_RAPIDAS = ['Sin cebolla', 'Sin tomate', 'Sin lechuga', 'Sin mayo', 'Sin huevo', 'Sin panceta', 'Bien cocida', 'Sin papas'];
const BORRADOR = 'nahitan-borrador';
const ESTADOS = {
  nuevo: { txt: 'Esperando caja', tono: 'marca' },
  en_cocina: { txt: 'En cocina', tono: 'oscuro' },
  cobrado: { txt: 'Cobrado', tono: 'exito' },
  anulado: { txt: 'Anulado', tono: 'error' },
};

export default function Mozo() {
  const router = useRouter();
  const usuario = useUsuario();
  const avisar = useAviso();
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [mesas, setMesas] = useState([]);
  const [abiertas, setAbiertas] = useState({});
  const [misPedidos, setMisPedidos] = useState([]);
  const [cargado, setCargado] = useState(false);

  const [vista, setVista] = useState('mesas');
  const [mesaId, setMesaId] = useState(null);
  const [desdeCaja, setDesdeCaja] = useState(false);
  const [carrito, setCarrito] = useState([]);
  const [notas, setNotas] = useState('');
  const [cliente, setCliente] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cat, setCat] = useState('todas');
  const [verCarrito, setVerCarrito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const cargarPedidos = useCallback(async () => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const [ab, mios] = await Promise.all([
      supabase.from('pedidos').select('mesa_id,total').in('estado', ['nuevo', 'en_cocina']),
      supabase.from('pedidos').select('*, pedido_items(*)').eq('mozo', usuario.nombre)
        .gte('creado_at', hoy.toISOString()).order('creado_at', { ascending: false }),
    ]);
    const acc = {};
    for (const p of ab.data || []) acc[p.mesa_id] = (acc[p.mesa_id] || 0) + p.total;
    setAbiertas(acc);
    setMisPedidos(mios.data || []);
  }, [usuario.nombre]);

  useEffect(() => {
    (async () => {
      const [c, p, m] = await Promise.all([
        supabase.from('categorias').select('*').order('orden'),
        supabase.from('productos').select('*').eq('activo', true).order('orden'),
        supabase.from('mesas').select('*').eq('activa', true).order('orden'),
      ]);
      setCategorias(c.data || []);
      setProductos(p.data || []);
      setMesas(m.data || []);
      setCargado(true);
    })();
    cargarPedidos();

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
          setCliente(b.cliente || '');
        }
      } catch {}
    }

    const ch = supabase
      .channel('mozo-pedidos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, cargarPedidos)
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [cargarPedidos]);

  useEffect(() => {
    if (desdeCaja) return;
    if (mesaId && carrito.length) localStorage.setItem(BORRADOR, JSON.stringify({ mesaId, carrito, notas, cliente }));
    else localStorage.removeItem(BORRADOR);
  }, [mesaId, carrito, notas, cliente, desdeCaja]);

  const mesa = mesas.find((m) => m.id === mesaId);
  const total = carrito.reduce((s, it) => s + it.precio * it.cantidad, 0);
  const unidades = carrito.reduce((s, it) => s + it.cantidad, 0);

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda);
    return productos.filter(
      (p) =>
        (cat === 'todas' || p.categoria_id === cat) &&
        (!q || normalizar(p.nombre + ' ' + p.ingredientes.join(' ') + ' ' + (p.descripcion || '')).includes(q))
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

  const cambiarCantidad = (key, delta) =>
    setCarrito((c) => c.map((x) => (x.key === key ? { ...x, cantidad: x.cantidad + delta } : x)).filter((x) => x.cantidad > 0));
  const setNotaItem = (key, texto) => setCarrito((c) => c.map((x) => (x.key === key ? { ...x, notas: texto } : x)));

  function salirDeMesa() {
    if (carrito.length && !confirm('¿Descartar el pedido que estás cargando?')) return;
    if (desdeCaja) return router.push('/caja');
    setCarrito([]);
    setNotas('');
    setCliente('');
    setMesaId(null);
    setBusqueda('');
    setCat('todas');
  }

  async function nombrarPedido(p, nombre) {
    const { error } = await supabase.rpc('nombrar_pedido', { p_pedido: p.id, p_cliente: nombre });
    if (error) { avisar(error.message, 'error'); throw error; }
    setMisPedidos((ps) => ps.map((x) => (x.id === p.id ? { ...x, cliente: nombre || null } : x)));
  }

  async function enviar() {
    setEnviando(true);
    const { data, error } = await supabase.rpc('crear_pedido', {
      p_mesa: mesaId,
      p_notas: notas,
      p_cliente: cliente.trim() || null,
      p_items: carrito.map(({ producto_id, variante, cantidad, notas }) => ({ producto_id, variante, cantidad, notas })),
    });
    setEnviando(false);
    if (error) return avisar('No se pudo enviar: ' + error.message, 'error');

    setVerCarrito(false);
    setCarrito([]);
    setNotas('');
    setCliente('');
    localStorage.removeItem(BORRADOR);
    avisar(`Pedido #${data}${cliente.trim() ? ` (${cliente.trim()})` : ''} enviado a caja · ${mesa?.nombre}`);
    if (desdeCaja) return router.push('/caja');
    setMesaId(null);
    setBusqueda('');
    setCat('todas');
  }

  if (!cargado) return <Cargando />;

  // ---------------------------------------------------------------- Elegir mesa / Mis pedidos
  if (!mesaId) {
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border-2 border-primary bg-white p-1.5 shadow-hard-sm">
          {[['mesas', 'Nuevo pedido', Utensils], ['mios', `Mis pedidos (${misPedidos.length})`, ClipboardList]].map(([id, txt, Icon]) => (
            <button
              key={id}
              onClick={() => setVista(id)}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold uppercase tracking-wide ${
                vista === id ? 'bg-primary text-white' : 'text-on-surface-variant'
              }`}
            >
              <Icon size={18} /> {txt}
            </button>
          ))}
        </div>

        {vista === 'mesas' ? (
          <>
            <h1 className="mb-4 font-display text-2xl font-extrabold uppercase text-primary">¿Qué mesa?</h1>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {mesas.map((m) => {
                const abierta = abiertas[m.id];
                const esMostrador = m.id === 'mostrador';
                return (
                  <button
                    key={m.id}
                    onClick={() => setMesaId(m.id)}
                    className={`btn-press flex flex-col items-center justify-center rounded-2xl border-2 border-primary p-2 shadow-hard-sm ${
                      esMostrador ? 'col-span-3 py-4 sm:col-span-4' : 'aspect-square'
                    } ${abierta ? 'bg-secondary-container' : 'bg-white'}`}
                  >
                    <span className={`font-display font-extrabold text-primary ${esMostrador ? 'text-xl uppercase' : 'text-4xl'}`}>
                      {esMostrador ? m.nombre : m.nombre.replace(/^Mesa\s*/i, '')}
                    </span>
                    <span className={`mt-1 font-price text-xs font-bold ${abierta ? 'text-primary' : 'text-outline'}`}>
                      {abierta ? fmtPrecio(abierta) : esMostrador ? 'Para llevar' : 'Libre'}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-on-surface-variant">
              <span className="h-3 w-3 rounded-sm border-2 border-primary bg-secondary-container" /> Mesa con pedidos sin cobrar
            </p>
          </>
        ) : (
          <MisPedidos pedidos={misPedidos} mesas={mesas} onNombrar={nombrarPedido} />
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------- Cargar productos
  return (
    <div className="mx-auto max-w-3xl pb-28">
      <header className="sticky top-14 z-10 space-y-3 border-b-2 border-primary bg-background/95 p-4 pb-3 backdrop-blur lg:top-0">
        <div className="flex items-center gap-2">
          <button onClick={salirDeMesa} className="rounded-full border-2 border-primary bg-white p-1.5 text-primary" aria-label="Volver">
            <ArrowLeft size={22} />
          </button>
          <div className="flex-1">
            <h1 className="font-display text-2xl font-extrabold uppercase leading-none text-primary">{mesa?.nombre || mesaId}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <NombreEditable valor={cliente} onGuardar={setCliente} placeholder="Nombre del cliente" textoCls="text-secondary" />
              {abiertas[mesaId] ? <span className="text-xs text-on-surface-variant">Ya pedido: <b>{fmtPrecio(abiertas[mesaId])}</b></span> : null}
            </div>
          </div>
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar: cheddar, lomo, pepsi…"
            className="w-full rounded-xl border-2 border-primary bg-white py-2.5 pl-10 pr-10 outline-none"
          />
          {busqueda && (
            <button onClick={() => setBusqueda('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-outline"><X size={18} /></button>
          )}
        </div>
        <nav className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: 'todas', nombre: 'Todo' }, ...categorias].map((c) => (
            <Chip key={c.id} activo={cat === c.id} onClick={() => setCat(c.id)}>{c.nombre}</Chip>
          ))}
        </nav>
      </header>

      <ul className="grid gap-4 p-4 sm:grid-cols-2">
        {filtrados.length === 0 && <li className="col-span-full"><Vacio icono={Search} titulo={`Nada con “${busqueda}”`} /></li>}
        {filtrados.map((p) => {
          const enCarrito = carrito.filter((x) => x.producto_id === p.id).reduce((s, x) => s + x.cantidad, 0);
          return (
            <li key={p.id} className="relative flex flex-col overflow-hidden rounded-2xl border-2 border-primary bg-white shadow-hard-sm">
              {enCarrito > 0 && (
                <span className="absolute right-2 top-2 z-[1] grid h-8 min-w-8 place-items-center rounded-full border-2 border-primary bg-secondary-container px-2 font-price text-sm font-bold text-primary">
                  {enCarrito}
                </span>
              )}
              <div className="flex gap-3 p-3">
                <img src={p.imagen || '/sin-imagen.png'} alt="" loading="lazy"
                  className="h-20 w-20 shrink-0 rounded-xl border-2 border-primary bg-surface-container object-cover" />
                <div className="min-w-0 pr-6">
                  <h2 className="font-display text-lg font-bold leading-tight text-primary">{p.nombre}</h2>
                  <p className="line-clamp-2 text-xs text-on-surface-variant">
                    {p.ingredientes.length ? p.ingredientes.join(' · ') : p.descripcion}
                  </p>
                </div>
              </div>
              <div className="mt-auto flex gap-2 border-t-2 border-dashed border-outline-variant p-3">
                {p.variantes.map((v) => (
                  <button
                    key={v.nombre}
                    onClick={() => agregar(p, v)}
                    className="btn-press flex min-w-0 flex-1 flex-col items-center rounded-xl border-2 border-primary bg-surface-container-low px-2 py-2 active:bg-secondary-container"
                  >
                    <span className="text-xs font-bold uppercase tracking-wide text-primary">
                      {p.variantes.length > 1 ? v.nombre : '+ Agregar'}
                    </span>
                    <span className="font-price text-sm font-bold text-on-surface">{fmtPrecio(v.precio)}</span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      {carrito.length > 0 && !verCarrito && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-3xl px-4 pt-3 lg:pl-64">
          <button
            onClick={() => setVerCarrito(true)}
            className="btn-press flex w-full items-center justify-between rounded-2xl border-2 border-primary bg-primary px-5 py-4 text-lg font-bold text-white shadow-[4px_4px_0_0_#feaa2d]"
          >
            <span className="flex items-center gap-2"><ShoppingBag /> Ver pedido ({unidades})</span>
            <span className="font-price">{fmtPrecio(total)}</span>
          </button>
        </div>
      )}

      {verCarrito && (
        <div className="fixed inset-0 z-50 flex flex-col bg-primary/40" onClick={() => setVerCarrito(false)}>
          <section
            className="animate-aparecer pb-safe mx-auto mt-auto flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-t-3xl border-2 border-primary bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-primary p-4">
              <h2 className="font-display text-xl font-bold text-primary">Pedido · {mesa?.nombre}</h2>
              <button onClick={() => setVerCarrito(false)} className="rounded-full p-2 text-primary hover:bg-surface-container"><X /></button>
            </div>
            <ul className="flex-1 divide-y-2 divide-dashed divide-outline-variant overflow-y-auto px-4">
              {carrito.map((it) => (
                <ItemCarrito key={it.key} it={it} onCantidad={cambiarCantidad} onNota={setNotaItem} />
              ))}
            </ul>
            <div className="space-y-3 border-t-2 border-primary p-4">
              <label className="flex items-center gap-2 rounded-xl border-2 border-primary bg-white px-3 focus-within:shadow-hard-sm">
                <UserRound size={20} className="shrink-0 text-secondary" />
                <input
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  maxLength={40}
                  autoFocus={mesaId === 'mostrador' && !cliente}
                  placeholder={mesaId === 'mostrador' ? '¿A nombre de quién? (ej: Juan)' : 'Nombre del cliente (opcional)'}
                  className="w-full bg-transparent py-3 text-lg font-bold text-primary outline-none placeholder:text-base placeholder:font-normal placeholder:text-outline"
                />
                {cliente && <button onClick={() => setCliente('')} className="p-1 text-outline" aria-label="Borrar nombre"><X size={18} /></button>}
              </label>
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                placeholder="Nota para todo el pedido (ej: traer todo junto)"
                className="w-full resize-none rounded-xl border-2 border-outline-variant bg-white p-3 outline-none focus:border-primary"
              />
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wide text-on-surface-variant">Total</span>
                <span className="font-price text-3xl font-bold text-primary">{fmtPrecio(total)}</span>
              </div>
              <div className="flex gap-2">
                <Btn variant="ghost" size="lg" onClick={() => confirm('¿Vaciar el pedido?') && setCarrito([])} aria-label="Vaciar pedido">
                  <Trash2 size={20} />
                </Btn>
                <Btn variant="success" size="xl" className="flex-1" onClick={enviar} disabled={enviando}>
                  <Send size={20} /> {enviando ? 'Enviando…' : 'Enviar a caja'}
                </Btn>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function ItemCarrito({ it, onCantidad, onNota }) {
  const [editando, setEditando] = useState(!!it.notas);
  const agregarRapida = (n) => onNota(it.key, it.notas ? `${it.notas}, ${n.toLowerCase()}` : n);
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-tight">
            {it.nombre} {it.variante && <span className="text-secondary">{it.variante}</span>}
          </p>
          <p className="font-price text-sm text-on-surface-variant">{fmtPrecio(it.precio * it.cantidad)}</p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onCantidad(it.key, -1)} className="grid h-10 w-10 place-items-center rounded-full border-2 border-primary bg-white text-primary active:bg-surface-container">
            <Minus size={18} />
          </button>
          <span className="w-8 text-center font-price text-lg font-bold">{it.cantidad}</span>
          <button onClick={() => onCantidad(it.key, 1)} className="grid h-10 w-10 place-items-center rounded-full border-2 border-primary bg-secondary-container text-primary">
            <Plus size={18} />
          </button>
        </div>
      </div>
      {!editando ? (
        <button onClick={() => setEditando(true)} className="mt-1 flex items-center gap-1 text-sm font-semibold text-secondary">
          <MessageSquarePlus size={16} /> Agregar nota
        </button>
      ) : (
        <div className="mt-2 space-y-2">
          <input
            value={it.notas}
            onChange={(e) => onNota(it.key, e.target.value)}
            placeholder="Ej: una sin cebolla"
            className="w-full rounded-lg border-2 border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-1.5">
            {NOTAS_RAPIDAS.map((n) => (
              <button key={n} onClick={() => agregarRapida(n)} className="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 text-xs font-semibold active:bg-secondary-container">
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function MisPedidos({ pedidos, mesas, onNombrar }) {
  const nombreMesa = (id) => mesas.find((m) => m.id === id)?.nombre || id;
  if (!pedidos.length) return <Vacio icono={ClipboardList} titulo="Todavía no mandaste pedidos hoy" />;
  return (
    <ul className="space-y-3">
      {pedidos.map((p) => (
        <li key={p.id} className="rounded-2xl border-2 border-primary bg-white p-4 shadow-hard-sm">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <p className="font-display text-lg font-bold text-primary">{nombreMesa(p.mesa_id)}</p>
              {['nuevo', 'en_cocina'].includes(p.estado)
                ? <NombreEditable valor={p.cliente} onGuardar={(n) => onNombrar(p, n)} textoCls="text-secondary" />
                : p.cliente && <p className="font-bold text-secondary">{p.cliente}</p>}
              <p className="text-xs text-on-surface-variant">#{p.id} · {fmtHora(p.creado_at)}</p>
            </div>
            <Badge tono={ESTADOS[p.estado].tono}>{ESTADOS[p.estado].txt}</Badge>
          </div>
          <ul className="text-sm">
            {p.pedido_items.map((it) => (
              <li key={it.id}><b>{it.cantidad}×</b> {nombreItem(it)} {it.notas && <span className="italic text-secondary">({it.notas})</span>}</li>
            ))}
          </ul>
          {p.motivo_anulacion && <p className="mt-2 text-xs text-error">Motivo: {p.motivo_anulacion}</p>}
          <p className="mt-2 text-right font-price font-bold">{fmtPrecio(p.total)}</p>
        </li>
      ))}
    </ul>
  );
}
