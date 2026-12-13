'use client';
import { useMemo, useState } from 'react';
import { Printer, Banknote, CreditCard, Smartphone, ArrowRightLeft, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora, nombreItem } from '@/lib/format';
import { agruparItems, imprimirRecibo } from '@/lib/printer';
import { Btn, Modal, Campo, inputCls, useAviso } from '@/components/ui';

export const METODOS = [
  { id: 'Efectivo', icon: Banknote },
  { id: 'Transferencia', icon: ArrowRightLeft },
  { id: 'Mercado Pago', icon: Smartphone },
  { id: 'Débito', icon: CreditCard },
  { id: 'Crédito', icon: Wallet },
];

export default function CobroModal({ mesaId, mesaNombre, pedidos: todos, onClose, onCobrado }) {
  const avisar = useAviso();
  // Con varios pedidos se puede cobrar solo algunos (dividir la cuenta).
  const [elegidos, setElegidos] = useState(() => new Set(todos.map((p) => p.id)));
  const pedidos = useMemo(() => todos.filter((p) => elegidos.has(p.id)), [todos, elegidos]);
  const parcial = pedidos.length < todos.length;
  const alternar = (id) => setElegidos((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const [metodo, setMetodo] = useState('Efectivo');
  const [descuento, setDescuento] = useState('');
  const [pagaCon, setPagaCon] = useState('');
  const [conRecibo, setConRecibo] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const items = useMemo(() => agruparItems(pedidos), [pedidos]);
  const subtotal = pedidos.reduce((s, p) => s + p.total, 0);
  const desc = Math.min(Math.max(parseInt(descuento) || 0, 0), subtotal);
  const total = subtotal - desc;
  const paga = parseInt(pagaCon) || 0;
  const vuelto = paga - total;
  const sugeridos = [...new Set([total, Math.ceil(total / 1000) * 1000, Math.ceil(total / 10000) * 10000, 20000, 50000])]
    .filter((v) => v >= total).sort((a, b) => a - b).slice(0, 4);

  async function imprimirCuenta() {
    setOcupado(true);
    try {
      await imprimirRecibo({ numero: pedidos[0]?.id, titulo: 'CUENTA', mesaNombre, pedidos, descuento: desc });
      avisar('Cuenta impresa');
    } catch (e) {
      avisar(e.message, 'error');
    }
    setOcupado(false);
  }

  async function cobrar() {
    if (!pedidos.length) return avisar('Elegí al menos un pedido para cobrar', 'error');
    if (metodo === 'Efectivo' && paga && paga < total) return avisar('El monto con el que paga es menor al total', 'error');
    setOcupado(true);
    const pagaConFinal = metodo === 'Efectivo' && paga ? paga : null;
    const { data: cobroId, error } = await supabase.rpc('cobrar_mesa', {
      p_mesa: mesaId, p_metodo: metodo, p_descuento: desc, p_paga_con: pagaConFinal,
      p_pedidos: pedidos.map((p) => p.id),
    });
    if (error) {
      setOcupado(false);
      return avisar('No se pudo cobrar: ' + error.message, 'error');
    }
    if (conRecibo) {
      try {
        await imprimirRecibo({ numero: cobroId, etiqueta: 'Venta', mesaNombre, pedidos, descuento: desc, metodoPago: metodo, pagaCon: pagaConFinal });
      } catch (e) {
        avisar(`Cobrado, pero no se imprimió el recibo: ${e.message}`, 'error');
      }
    }
    avisar(`${mesaNombre}${parcial ? ` (${pedidos.length} de ${todos.length} pedidos)` : ''} cobrado: ${fmtPrecio(total)}${pagaConFinal ? ` · Vuelto ${fmtPrecio(vuelto)}` : ''}`);
    setOcupado(false);
    onCobrado();
  }

  return (
    <Modal titulo={`Cobrar · ${mesaNombre}`} onClose={onClose} ancho="max-w-4xl">
      <div className="grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="flex flex-col">
          {todos.length > 1 && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                Pedidos a cobrar {parcial && <span className="text-secondary">· cobrando {pedidos.length} de {todos.length}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {todos.map((p) => (
                  <label key={p.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold ${elegidos.has(p.id) ? 'border-primary bg-secondary-container' : 'border-outline-variant bg-white text-on-surface-variant'}`}>
                    <input type="checkbox" checked={elegidos.has(p.id)} onChange={() => alternar(p.id)} className="h-4 w-4 accent-primary" />
                    {p.cliente ? <b>{p.cliente}</b> : `#${p.id}`} · {fmtHora(p.creado_at)}{p.mozo ? ` · ${p.mozo}` : ''} · <span className="font-price">{fmtPrecio(p.total)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <ul className="flex-1 divide-y-2 divide-dashed divide-outline-variant">
            {items.map((it) => (
              <li key={it.id} className="flex justify-between gap-3 py-2">
                <span><b className="font-price">{it.cantidad}×</b> {nombreItem(it)}</span>
                <span className="whitespace-nowrap font-price font-semibold">{fmtPrecio(it.precio * it.cantidad)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t-2 border-primary pt-3">
            <div className="flex justify-between text-on-surface-variant"><span>Subtotal</span><span className="font-price">{fmtPrecio(subtotal)}</span></div>
            {desc > 0 && <div className="flex justify-between text-on-surface-variant"><span>Descuento</span><span className="font-price">-{fmtPrecio(desc)}</span></div>}
            <div className="flex items-center justify-between pt-1">
              <span className="font-display text-lg font-bold uppercase">Total</span>
              <span className="font-price text-4xl font-bold text-primary">{fmtPrecio(total)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Medio de pago</p>
            <div className="grid grid-cols-2 gap-2">
              {METODOS.map(({ id, icon: Icon }) => (
                <button key={id} onClick={() => setMetodo(id)}
                  className={`flex items-center gap-2 rounded-xl border-2 p-3 text-sm font-bold ${metodo === id ? 'border-primary bg-secondary-container text-primary shadow-hard-sm' : 'border-outline-variant bg-white'}`}>
                  <Icon size={18} /> {id}
                </button>
              ))}
            </div>
          </div>

          {metodo === 'Efectivo' && (
            <Campo label="Paga con">
              <input type="number" inputMode="numeric" value={pagaCon} onChange={(e) => setPagaCon(e.target.value)}
                placeholder="$" className={inputCls + ' font-price text-xl'} />
              <div className="mt-2 flex flex-wrap gap-2">
                {sugeridos.map((v) => (
                  <button key={v} onClick={() => setPagaCon(String(v))} className="rounded-full border-2 border-outline-variant bg-white px-3 py-1 font-price text-sm font-semibold hover:border-primary">
                    {fmtPrecio(v)}
                  </button>
                ))}
              </div>
              {paga > 0 && (
                <p className={`mt-3 rounded-xl border-2 p-3 text-center font-price text-2xl font-bold ${vuelto >= 0 ? 'border-success bg-success-container text-success' : 'border-error bg-error-container text-error'}`}>
                  {vuelto >= 0 ? `Vuelto ${fmtPrecio(vuelto)}` : `Faltan ${fmtPrecio(-vuelto)}`}
                </p>
              )}
            </Campo>
          )}

          <Campo label="Descuento ($)">
            <input type="number" inputMode="numeric" value={descuento} onChange={(e) => setDescuento(e.target.value)} placeholder="0" className={inputCls} />
            <div className="mt-2 flex gap-2">
              {[5, 10, 15, 20].map((pct) => (
                <button key={pct} onClick={() => setDescuento(String(Math.round((subtotal * pct) / 100)))}
                  className="rounded-full border-2 border-outline-variant bg-white px-3 py-1 text-sm font-bold hover:border-primary">{pct}%</button>
              ))}
            </div>
          </Campo>

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={conRecibo} onChange={(e) => setConRecibo(e.target.checked)} className="h-4 w-4 accent-primary" />
            Imprimir recibo al cobrar
          </label>

          <div className="mt-auto space-y-2">
            <Btn variant="ghost" className="w-full" onClick={imprimirCuenta} disabled={ocupado}>
              <Printer size={18} /> Imprimir cuenta (sin cobrar)
            </Btn>
            <Btn variant="success" size="xl" className="w-full" onClick={cobrar} disabled={ocupado || !pedidos.length}>
              {ocupado ? 'Procesando…' : `Cobrar ${fmtPrecio(total)}`}
            </Btn>
          </div>
        </div>
      </div>
    </Modal>
  );
}
