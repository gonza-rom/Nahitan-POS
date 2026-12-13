'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Printer, Ban, Receipt, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora, fmtFecha, fmtFechaHora, nombreItem, normalizar } from '@/lib/format';
import { imprimirRecibo, agruparItems } from '@/lib/printer';
import { Solo, useUsuario } from '@/components/AuthGate';
import { Titulo, Card, Btn, Chip, Badge, Modal, ModalMotivo, Vacio, Cargando, inputCls, useAviso } from '@/components/ui';
import SelectorRango, { rangoInicial } from '@/components/SelectorRango';
import { METODOS } from '@/app/caja/CobroModal';

export default function VentasPage() {
  return <Solo roles={['admin', 'cajero']}><Ventas /></Solo>;
}

function Ventas() {
  const u = useUsuario();
  const avisar = useAviso();
  const [r, setR] = useState(() => rangoInicial('hoy'));
  const [ventas, setVentas] = useState(null);
  const [mesas, setMesas] = useState({});
  const [metodo, setMetodo] = useState('todos');
  const [estado, setEstado] = useState('validas');
  const [q, setQ] = useState('');
  const [detalle, setDetalle] = useState(null);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('cobros').select('*')
      .gte('creado_at', r.desde.toISOString()).lt('creado_at', r.hasta.toISOString())
      .order('creado_at', { ascending: false });
    if (error) return avisar(error.message, 'error');
    setVentas(data);
  }, [r, avisar]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    supabase.from('mesas').select('id,nombre').then(({ data }) => setMesas(Object.fromEntries((data || []).map((m) => [m.id, m.nombre]))));
  }, []);

  const nombreMesa = (id) => mesas[id] || id;
  const filtradas = useMemo(() => {
    if (!ventas) return [];
    const nq = normalizar(q);
    return ventas.filter((v) =>
      (metodo === 'todos' || v.metodo_pago === metodo) &&
      (estado === 'todas' || (estado === 'anuladas' ? v.anulado_at : !v.anulado_at)) &&
      (!nq || String(v.id) === nq || normalizar(nombreMesa(v.mesa_id)).includes(nq) || normalizar(v.cliente || '').includes(nq) || normalizar(v.cajero).includes(nq))
    );
  }, [ventas, metodo, estado, q, mesas]); // eslint-disable-line react-hooks/exhaustive-deps

  const validas = filtradas.filter((v) => !v.anulado_at);
  const total = validas.reduce((s, v) => s + v.total, 0);

  return (
    <div className="p-4 sm:p-6">
      <Titulo sub={u.esAdmin ? 'Historial completo. Tocá una venta para ver el detalle, reimprimir o anular.' : 'Ventas de hoy. Tocá una para ver el detalle o reimprimir el recibo.'}>
        Ventas
      </Titulo>

      <div className="mb-4 space-y-3">
        {u.esAdmin && <SelectorRango valor={r} onChange={setR} />}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="N° de venta, nombre, mesa o cajero" className={inputCls + ' py-2 pl-9'} />
          </div>
          <div className="scrollbar-hide flex gap-2 overflow-x-auto">
            <Chip activo={metodo === 'todos'} onClick={() => setMetodo('todos')}>Todos</Chip>
            {METODOS.map((m) => <Chip key={m.id} activo={metodo === m.id} onClick={() => setMetodo(m.id)}>{m.id}</Chip>)}
          </div>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={inputCls + ' w-auto! py-2 text-sm'}>
            <option value="validas">Válidas</option>
            <option value="anuladas">Anuladas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
      </div>

      {!ventas ? <Cargando /> : (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            <Card className="px-4 py-3">
              <p className="text-xs font-bold uppercase text-on-surface-variant">Total</p>
              <p className="font-price text-2xl font-bold text-primary">{fmtPrecio(total)}</p>
            </Card>
            <Card className="px-4 py-3">
              <p className="text-xs font-bold uppercase text-on-surface-variant">Ventas</p>
              <p className="font-price text-2xl font-bold text-primary">{validas.length}</p>
            </Card>
            {METODOS.map((m) => {
              const s = validas.filter((v) => v.metodo_pago === m.id).reduce((a, v) => a + v.total, 0);
              return s ? (
                <div key={m.id} className="rounded-2xl border-2 border-outline-variant bg-white px-4 py-3">
                  <p className="text-xs font-bold uppercase text-on-surface-variant">{m.id}</p>
                  <p className="font-price text-lg font-bold">{fmtPrecio(s)}</p>
                </div>
              ) : null;
            })}
          </div>

          {filtradas.length === 0 ? <Vacio icono={Receipt} titulo="No hay ventas con estos filtros" /> : (
            <Card className="overflow-hidden">
              <ul className="divide-y-2 divide-surface-container-highest">
                {filtradas.map((v) => (
                  <li key={v.id}>
                    <button onClick={() => setDetalle(v)} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-container-low ${v.anulado_at ? 'opacity-60' : ''}`}>
                      <div className="w-16 shrink-0">
                        <p className="font-price font-bold">#{v.id}</p>
                        <p className="text-xs text-on-surface-variant">{fmtHora(v.creado_at)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{v.cliente ? <>{v.cliente} <span className="font-normal text-on-surface-variant">· {nombreMesa(v.mesa_id)}</span></> : nombreMesa(v.mesa_id)}</p>
                        <p className="truncate text-xs capitalize text-on-surface-variant">
                          {r.id !== 'hoy' && `${fmtFecha(v.creado_at)} · `}{v.metodo_pago} · {v.cajero}
                        </p>
                      </div>
                      {v.anulado_at && <Badge tono="error">Anulada</Badge>}
                      {v.descuento > 0 && !v.anulado_at && <Badge tono="marca">-{fmtPrecio(v.descuento)}</Badge>}
                      <span className={`font-price text-lg font-bold ${v.anulado_at ? 'line-through' : ''}`}>{fmtPrecio(v.total)}</span>
                      <ChevronRight size={18} className="text-outline" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {detalle && (
        <DetalleVenta venta={detalle} mesaNombre={nombreMesa(detalle.mesa_id)} puedeAnular={u.esAdmin}
          onClose={() => setDetalle(null)} onCambio={() => { setDetalle(null); cargar(); }} />
      )}
    </div>
  );
}

function DetalleVenta({ venta, mesaNombre, puedeAnular, onClose, onCambio }) {
  const avisar = useAviso();
  const [pedidos, setPedidos] = useState(null);
  const [anulando, setAnulando] = useState(false);

  useEffect(() => {
    supabase.from('pedidos').select('*, pedido_items(*)').eq('cobro_id', venta.id).order('creado_at')
      .then(({ data }) => setPedidos(data || []));
  }, [venta.id]);

  async function reimprimir() {
    try {
      await imprimirRecibo({
        numero: venta.id, etiqueta: 'Venta', titulo: 'COPIA', fecha: venta.creado_at, mesaNombre, pedidos,
        descuento: venta.descuento, metodoPago: venta.metodo_pago, pagaCon: venta.paga_con, cliente: venta.cliente,
      });
      avisar('Recibo reimpreso');
    } catch (e) {
      avisar(e.message, 'error');
    }
  }

  async function anular(motivo) {
    const { error } = await supabase.rpc('anular_cobro', { p_cobro: venta.id, p_motivo: motivo });
    if (error) return avisar(error.message, 'error');
    avisar(`Venta #${venta.id} anulada`);
    onCambio();
  }

  const items = pedidos ? agruparItems(pedidos) : [];
  return (
    <>
      <Modal
        titulo={`Venta #${venta.id}`}
        onClose={onClose}
        pie={
          <>
            {puedeAnular && !venta.anulado_at && (
              <Btn variant="danger" onClick={() => setAnulando(true)}><Ban size={18} /> Anular venta</Btn>
            )}
            <Btn variant="ghost" onClick={reimprimir} disabled={!pedidos || venta.anulado_at}><Printer size={18} /> Reimprimir recibo</Btn>
          </>
        }
      >
        {venta.anulado_at && (
          <div className="mb-4 rounded-xl border-2 border-error bg-error-container p-3 text-sm text-error">
            <b>Anulada</b> el {fmtFechaHora(venta.anulado_at)} por <span className="capitalize">{venta.anulado_por}</span>.<br />Motivo: {venta.motivo_anulacion}
          </div>
        )}
        <dl className="mb-4 grid grid-cols-2 gap-2 text-sm">
          <Dato k="Fecha" v={fmtFechaHora(venta.creado_at)} />
          <Dato k="Mesa" v={mesaNombre} />
          {venta.cliente && <Dato k="Cliente" v={venta.cliente} />}
          <Dato k="Cobró" v={<span className="capitalize">{venta.cajero}</span>} />
          <Dato k="Medio de pago" v={venta.metodo_pago} />
          {venta.paga_con && <Dato k="Pagó con" v={fmtPrecio(venta.paga_con)} />}
          {venta.paga_con && <Dato k="Vuelto" v={fmtPrecio(venta.paga_con - venta.total)} />}
        </dl>
        {!pedidos ? <Cargando /> : (
          <ul className="divide-y-2 divide-dashed divide-outline-variant border-y-2 border-primary">
            {items.map((it) => (
              <li key={it.id} className="flex justify-between gap-3 py-2 text-sm">
                <span><b className="font-price">{it.cantidad}×</b> {nombreItem(it)}</span>
                <span className="font-price">{fmtPrecio(it.precio * it.cantidad)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 space-y-1">
          {venta.descuento > 0 && (
            <>
              <div className="flex justify-between text-sm text-on-surface-variant"><span>Subtotal</span><span className="font-price">{fmtPrecio(venta.subtotal)}</span></div>
              <div className="flex justify-between text-sm text-on-surface-variant"><span>Descuento</span><span className="font-price">-{fmtPrecio(venta.descuento)}</span></div>
            </>
          )}
          <div className="flex items-center justify-between">
            <span className="font-display font-bold uppercase">Total</span>
            <span className="font-price text-2xl font-bold text-primary">{fmtPrecio(venta.total)}</span>
          </div>
        </div>
        {pedidos?.some((p) => p.mozo) && (
          <p className="mt-3 text-xs text-on-surface-variant">
            Pedidos: {pedidos.map((p) => `#${p.id} (${p.mozo || '-'}, ${fmtHora(p.creado_at)})`).join(' · ')}
          </p>
        )}
      </Modal>
      {anulando && (
        <ModalMotivo
          titulo={`Anular venta #${venta.id}`}
          mensaje={`Se descuenta ${fmtPrecio(venta.total)} de las estadísticas y del cierre de caja. Queda registrada como anulada.`}
          confirmar="Anular venta"
          onClose={() => setAnulando(false)}
          onConfirm={anular}
        />
      )}
    </>
  );
}

function Dato({ k, v }) {
  return (
    <div className="rounded-lg bg-surface-container-low px-3 py-2">
      <dt className="text-xs font-bold uppercase text-on-surface-variant">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}
