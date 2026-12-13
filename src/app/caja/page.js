'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Printer, Plus, RotateCcw, Ban, Clock, User, Bell, BellOff, Lock, Unlock, ArrowDownUp, FileText, ChefHat, Wallet, AlertTriangle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora, minutosDesde, nombreItem } from '@/lib/format';
import { imprimirComanda, imprimirCierre, estadoImpresora, AGENT_VERSION_MINIMA } from '@/lib/printer';
import { Solo } from '@/components/AuthGate';
import { Btn, Card, Badge, Vacio, ModalMotivo, NombreEditable, inputCls, useAviso } from '@/components/ui';
import CobroModal from './CobroModal';
import CierreModal from './CierreModal';
import MovimientoModal from './MovimientoModal';

const AUTO_KEY = 'nahitan-auto-imprimir';

export default function CajaPage() {
  return (
    <Solo roles={['admin', 'cajero']}>
      <Caja />
    </Solo>
  );
}

function Caja() {
  const router = useRouter();
  const avisar = useAviso();
  const [mesas, setMesas] = useState({});
  const [pedidos, setPedidos] = useState([]);
  const [turno, setTurno] = useState(undefined);
  const [resumen, setResumen] = useState(null);
  const [impresora, setImpresora] = useState(null);
  const [auto, setAuto] = useState(false);
  const [imprimiendo, setImprimiendo] = useState({});
  const [mesaCobro, setMesaCobro] = useState(null);
  const [modal, setModal] = useState(null); // 'cierre' | 'movimiento' | {anular: pedido}
  const [montoInicial, setMontoInicial] = useState('');
  const [, forzarRender] = useState(0);
  const vistos = useRef(null);
  const autoRef = useRef(false);
  const nombreMesaRef = useRef((id) => id);

  const nombreMesa = useCallback((id) => mesas[id]?.nombre || id, [mesas]);
  nombreMesaRef.current = nombreMesa;

  const cargar = useCallback(async () => {
    const [p, t] = await Promise.all([
      supabase.from('pedidos').select('*, pedido_items(*, productos(descripcion, ingredientes))').in('estado', ['nuevo', 'en_cocina']).order('creado_at'),
      supabase.from('turnos_caja').select('*').is('cerrado_at', null).maybeSingle(),
    ]);
    if (p.error) return avisar(p.error.message, 'error');
    setPedidos(p.data);
    setTurno(t.data || null);
    if (t.data) {
      const r = await supabase.rpc('resumen_turno', { p_turno: t.data.id });
      setResumen(r.data);
    } else setResumen(null);

    const nuevos = p.data.filter((x) => x.estado === 'nuevo');
    if (vistos.current) {
      const recien = nuevos.filter((x) => !vistos.current.has(x.id));
      if (recien.length) {
        sonar();
        if (autoRef.current) recien.forEach((x) => imprimirAuto(x));
      }
    }
    vistos.current = new Set(p.data.map((x) => x.id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    supabase.from('mesas').select('*').then(({ data }) => setMesas(Object.fromEntries((data || []).map((m) => [m.id, m]))));
    const a = localStorage.getItem(AUTO_KEY) === '1';
    setAuto(a);
    autoRef.current = a;
    cargar();

    let t;
    const recargar = () => { clearTimeout(t); t = setTimeout(cargar, 250); };
    const ch = supabase
      .channel('caja')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, recargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cobros' }, recargar)
      .subscribe();

    const chequear = () => estadoImpresora().then(setImpresora);
    chequear();
    const i1 = setInterval(chequear, 10000);
    const i2 = setInterval(() => forzarRender((n) => n + 1), 30000);
    const i3 = setInterval(cargar, 60000);
    return () => { supabase.removeChannel(ch); clearInterval(i1); clearInterval(i2); clearInterval(i3); };
  }, [cargar]);

  function toggleAuto() {
    const v = !auto;
    setAuto(v);
    autoRef.current = v;
    localStorage.setItem(AUTO_KEY, v ? '1' : '0');
    avisar(v ? 'Las comandas se imprimirán solas al llegar' : 'Impresión automática desactivada', 'info');
  }

  // Primero "reclama" el pedido para que dos cajas abiertas no lo impriman dos veces.
  async function imprimirAuto(pedido) {
    const { data } = await supabase
      .from('pedidos')
      .update({ estado: 'en_cocina', comanda_impresa_at: new Date().toISOString() })
      .eq('id', pedido.id).eq('estado', 'nuevo').select('id');
    if (!data?.length) return;
    try {
      await imprimirComanda(pedido, nombreMesaRef.current(pedido.mesa_id));
    } catch (e) {
      await supabase.from('pedidos').update({ estado: 'nuevo', comanda_impresa_at: null }).eq('id', pedido.id);
      avisar(`No se imprimió la comanda #${pedido.id}: ${e.message}`, 'error');
    }
  }

  async function imprimir(pedido) {
    setImprimiendo((s) => ({ ...s, [pedido.id]: true }));
    try {
      await imprimirComanda(pedido, nombreMesa(pedido.mesa_id));
      if (pedido.estado === 'nuevo') {
        await supabase.from('pedidos')
          .update({ estado: 'en_cocina', comanda_impresa_at: new Date().toISOString() }).eq('id', pedido.id);
        cargar();
      }
    } catch (e) {
      avisar(e.message, 'error');
    } finally {
      setImprimiendo((s) => ({ ...s, [pedido.id]: false }));
    }
  }

  // Ponerle o cambiarle el nombre a un pedido (desde la tarjeta de comanda o la de cobro).
  async function nombrar(pedido, nombre) {
    const { error } = await supabase.rpc('nombrar_pedido', { p_pedido: pedido.id, p_cliente: nombre });
    if (error) { avisar(error.message, 'error'); throw error; }
    setPedidos((ps) => ps.map((x) => (x.id === pedido.id ? { ...x, cliente: nombre || null } : x)));
  }

  async function anular(pedido, motivo) {
    const { error } = await supabase.rpc('anular_pedido', { p_pedido: pedido.id, p_motivo: motivo });
    if (error) return avisar(error.message, 'error');
    avisar(`Pedido #${pedido.id} anulado`);
    setModal(null);
    cargar();
  }

  async function abrirCaja() {
    const { error } = await supabase.rpc('abrir_caja', { p_monto_inicial: parseInt(montoInicial) || 0 });
    if (error) return avisar(error.message, 'error');
    avisar('Caja abierta');
    setMontoInicial('');
    cargar();
  }

  async function corteParcial() {
    try {
      await imprimirCierre(resumen, { parcial: true });
      avisar('Corte parcial impreso');
    } catch (e) {
      avisar(e.message, 'error');
    }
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

  // Lo que se cobra: cada pedido del Mostrador va por separado (cada cliente paga lo suyo);
  // las mesas se cobran juntas.
  const paraCobrar = mesasAbiertas.flatMap((m) =>
    m.id === 'mostrador'
      ? m.pedidos.map((p) => ({
          key: `p${p.id}`, mesaId: m.id, pedidos: [p], total: p.total, desde: p.creado_at,
          titulo: `${nombreMesa(m.id)} · #${p.id}`, pedidoNombrable: p,
          detalle: p.pedido_items.map((it) => `${it.cantidad} ${nombreItem(it)}`).join(', '),
        }))
      : [{ key: m.id, mesaId: m.id, pedidos: m.pedidos, total: m.total, desde: m.desde, titulo: nombreMesa(m.id),
          detalle: [`${m.pedidos.length} pedido${m.pedidos.length > 1 ? 's' : ''}`, ...new Set(m.pedidos.map((p) => p.cliente).filter(Boolean))].join(' · ') }]
  );
  const cobroActual = paraCobrar.find((c) => c.key === mesaCobro);

  const impresoraVieja = impresora?.online && impresora.version < AGENT_VERSION_MINIMA;

  return (
    <div className="p-4 sm:p-6">
      {/* ---------- Barra de estado ---------- */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="mr-2 font-display text-3xl font-extrabold uppercase text-primary">Caja</h1>
        {turno === undefined ? null : turno ? (
          <Badge tono="exito"><Unlock size={14} /> Abierta {fmtHora(turno.abierto_at)} · {turno.abierto_por}</Badge>
        ) : (
          <Badge tono="error"><Lock size={14} /> Cerrada</Badge>
        )}
        <Badge tono={impresora == null ? 'neutro' : impresora.online ? (impresoraVieja ? 'marca' : 'exito') : 'error'}>
          <Printer size={14} />
          {impresora == null ? 'Buscando impresora…' : !impresora.online ? 'Impresora desconectada' : impresoraVieja ? 'Actualizar programa de impresión' : 'Impresora lista'}
        </Badge>
        <button onClick={toggleAuto} title="Imprime la comanda apenas llega el pedido">
          <Badge tono={auto ? 'oscuro' : 'neutro'}>
            {auto ? <Bell size={14} /> : <BellOff size={14} />} Auto-imprimir: {auto ? 'SÍ' : 'NO'}
          </Badge>
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Btn variant="secondary" onClick={() => router.push('/mozo?mesa=mostrador')}><Plus size={18} /> Pedido mostrador</Btn>
          {turno && (
            <>
              <Btn variant="ghost" onClick={() => setModal('movimiento')}><ArrowDownUp size={18} /> Ingreso / Egreso</Btn>
              <Btn variant="ghost" onClick={corteParcial} disabled={!resumen}><FileText size={18} /> Corte parcial</Btn>
              <Btn onClick={() => setModal('cierre')}><Lock size={18} /> Cerrar caja</Btn>
            </>
          )}
        </div>
      </div>

      {impresora && !impresora.online && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border-2 border-error bg-error-container p-4 text-error">
          <AlertTriangle className="shrink-0" />
          <div className="space-y-1 text-sm font-semibold">
            <p>No se detecta la impresora en esta PC. Revisá que esté encendida y conectada por USB. Si es una PC nueva, ejecutá <b>instalar.bat</b>.</p>
            <p className="font-normal">
              Si la hoja de prueba salió bien, el navegador está bloqueando la conexión: tocá el candado junto a la dirección,
              poné <b>Acceso a la red local</b> (o &quot;Dispositivos de la red local&quot;) en <b>Permitir</b> y recargá la página.
              Para comprobar el programa, abrí <a href="http://localhost:9123/health" target="_blank" rel="noreferrer" className="underline">localhost:9123/health</a>.
            </p>
          </div>
        </div>
      )}

      {/* ---------- Caja cerrada / resumen del turno ---------- */}
      {turno === null && (
        <Card className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-end">
          <div className="flex-1">
            <p className="font-display text-xl font-bold text-primary">La caja está cerrada</p>
            <p className="text-sm text-on-surface-variant">Abrila para poder cobrar. Ingresá el efectivo con el que arrancás (cambio).</p>
          </div>
          <div className="flex gap-2">
            <input type="number" inputMode="numeric" placeholder="Monto inicial $" value={montoInicial}
              onChange={(e) => setMontoInicial(e.target.value)} className={inputCls + ' w-44!'} />
            <Btn variant="success" size="lg" onClick={abrirCaja}><Unlock size={18} /> Abrir caja</Btn>
          </div>
        </Card>
      )}
      {turno && resumen && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Ventas del turno" valor={fmtPrecio(resumen.ventas_total)} sub={`${resumen.ventas_cantidad} cobros`} />
          <Kpi label="Efectivo en caja" valor={fmtPrecio(resumen.efectivo_esperado)} sub={`Inicial ${fmtPrecio(resumen.monto_inicial)}`} />
          <Kpi label="Mesas abiertas" valor={mesasAbiertas.length} sub={fmtPrecio(mesasAbiertas.reduce((s, m) => s + m.total, 0)) + ' sin cobrar'} />
          <Kpi label="Comandas pendientes" valor={nuevos.length} sub={`${enCocina.length} en cocina`} resaltar={nuevos.length > 0} />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* ---------- Comandas ---------- */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase text-primary">
            <ChefHat /> Para imprimir
            <span className={`rounded-full px-2.5 font-price text-sm text-white ${nuevos.length ? 'bg-error' : 'bg-outline'}`}>{nuevos.length}</span>
          </h2>
          {nuevos.length === 0 && (
            <Vacio icono={ChefHat} titulo="No hay pedidos nuevos">Cuando un mozo envíe uno, aparece acá y suena un aviso.</Vacio>
          )}
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {nuevos.map((p) => (
              <TarjetaPedido key={p.id} p={p} mesa={nombreMesa(p.mesa_id)} nuevo imprimiendo={imprimiendo[p.id]}
                onImprimir={() => imprimir(p)} onAnular={() => setModal({ anular: p })} onNombrar={(n) => nombrar(p, n)} />
            ))}
          </div>

          {enCocina.length > 0 && (
            <>
              <h2 className="pt-2 font-display text-lg font-bold uppercase text-on-surface-variant">En cocina ({enCocina.length})</h2>
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {enCocina.map((p) => (
                  <TarjetaPedido key={p.id} p={p} mesa={nombreMesa(p.mesa_id)} imprimiendo={imprimiendo[p.id]}
                    onImprimir={() => imprimir(p)} onAnular={() => setModal({ anular: p })} onNombrar={(n) => nombrar(p, n)} />
                ))}
              </div>
            </>
          )}
        </section>

        {/* ---------- Mesas para cobrar ---------- */}
        <aside className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase text-primary">
            <Wallet /> Para cobrar ({paraCobrar.length})
          </h2>
          {paraCobrar.length === 0 && <Vacio titulo="Sin mesas abiertas" />}
          {paraCobrar.map((m) => (
            <div
              key={m.key}
              role="button"
              tabIndex={0}
              onClick={() => (turno ? setMesaCobro(m.key) : avisar('Abrí la caja antes de cobrar', 'error'))}
              onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && e.currentTarget.click()}
              className="btn-press flex w-full cursor-pointer items-center justify-between rounded-2xl border-2 border-primary bg-white p-4 text-left shadow-hard-sm hover:bg-surface-container-low"
            >
              <div className="min-w-0">
                {m.pedidoNombrable && (
                  <NombreEditable valor={m.pedidoNombrable.cliente} onGuardar={(n) => nombrar(m.pedidoNombrable, n)}
                    textoCls="font-display text-2xl font-extrabold uppercase leading-tight text-primary" />
                )}
                <p className={`font-display font-bold ${m.pedidoNombrable?.cliente ? 'text-sm text-on-surface-variant' : 'text-xl text-primary'}`}>{m.titulo}</p>
                <p className="line-clamp-2 text-sm text-on-surface-variant">
                  {m.detalle} · hace {minutosDesde(m.desde)} min
                </p>
              </div>
              <div className="shrink-0 pl-3 text-right">
                <p className="font-price text-xl font-bold">{fmtPrecio(m.total)}</p>
                <p className="text-sm font-bold uppercase text-secondary">Cobrar →</p>
              </div>
            </div>
          ))}
        </aside>
      </div>

      {cobroActual && (
        <CobroModal
          key={cobroActual.key}
          mesaId={cobroActual.mesaId}
          mesaNombre={cobroActual.titulo}
          pedidos={cobroActual.pedidos}
          onClose={() => setMesaCobro(null)}
          onCobrado={() => { setMesaCobro(null); cargar(); }}
        />
      )}
      {modal === 'cierre' && turno && (
        <CierreModal turno={turno} mesasAbiertas={mesasAbiertas.length} onClose={() => setModal(null)}
          onCerrado={() => { setModal(null); cargar(); }} />
      )}
      {modal === 'movimiento' && (
        <MovimientoModal onClose={() => setModal(null)} onListo={() => { setModal(null); cargar(); }} />
      )}
      {modal?.anular && (
        <ModalMotivo
          titulo={`Anular pedido #${modal.anular.id}`}
          mensaje={`${nombreMesa(modal.anular.mesa_id)} · ${fmtPrecio(modal.anular.total)}. El pedido queda registrado como anulado.`}
          confirmar="Anular pedido"
          onClose={() => setModal(null)}
          onConfirm={(motivo) => anular(modal.anular, motivo)}
        />
      )}
    </div>
  );
}

function Kpi({ label, valor, sub, resaltar }) {
  return (
    <div className={`rounded-2xl border-2 border-primary p-4 shadow-hard-sm ${resaltar ? 'bg-secondary-container' : 'bg-white'}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
      <p className="mt-1 font-price text-2xl font-bold text-primary">{valor}</p>
      {sub && <p className="text-xs text-on-surface-variant">{sub}</p>}
    </div>
  );
}

function TarjetaPedido({ p, mesa, nuevo, imprimiendo, onImprimir, onAnular, onNombrar }) {
  const min = minutosDesde(p.creado_at);
  return (
    <article className={`flex flex-col overflow-hidden rounded-2xl border-2 border-primary bg-white ${nuevo ? 'animate-latido shadow-hard' : 'opacity-85 shadow-hard-sm'}`}>
      <div className={`flex items-start justify-between gap-2 border-b-2 border-primary p-3 ${nuevo ? 'bg-secondary-container' : 'bg-surface-container'}`}>
        <div>
          <p className="font-display text-2xl font-extrabold uppercase leading-none text-primary">{mesa}</p>
          <NombreEditable valor={p.cliente} onGuardar={onNombrar} className="mt-1" textoCls="text-lg text-primary" />
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold text-on-surface-variant">
            <span>#{p.id}</span>
            <span className="flex items-center gap-1"><Clock size={12} />{fmtHora(p.creado_at)} · {min} min</span>
            {p.mozo && <span className="flex items-center gap-1 capitalize"><User size={12} />{p.mozo}</span>}
          </p>
        </div>
        <button onClick={onAnular} className="rounded-lg p-1.5 text-on-surface-variant hover:bg-error-container hover:text-error" title="Anular pedido">
          <Ban size={18} />
        </button>
      </div>
      <ul className="flex-1 space-y-1 p-3">
        {p.pedido_items.map((it) => (
          <li key={it.id}>
            <span className="font-price font-bold">{it.cantidad}×</span> <span className="font-semibold">{nombreItem(it)}</span>
            {it.notas && <p className="pl-6 text-sm font-bold italic text-secondary">» {it.notas}</p>}
          </li>
        ))}
        {p.notas && <li className="mt-2 rounded-lg border-2 border-dashed border-secondary bg-surface-container-low p-2 text-sm font-semibold">📝 {p.notas}</li>}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-outline-variant p-3">
        <span className="font-price font-bold text-on-surface-variant">{fmtPrecio(p.total)}</span>
        <Btn variant={nuevo ? 'primary' : 'ghost'} size={nuevo ? 'md' : 'sm'} onClick={onImprimir} disabled={imprimiendo}>
          {nuevo ? <Printer size={18} /> : <RotateCcw size={16} />}
          {imprimiendo ? 'Imprimiendo…' : nuevo ? 'Imprimir comanda' : 'Reimprimir'}
        </Btn>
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
