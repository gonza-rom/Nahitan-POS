'use client';
import { useMemo, useState } from 'react';
import { X, Printer, Banknote, CreditCard, Smartphone, ArrowRightLeft, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, nombreItem } from '@/lib/format';
import { agruparItems, imprimirRecibo } from '@/lib/printer';

const METODOS = [
  { id: 'Efectivo', icon: Banknote },
  { id: 'Transferencia', icon: ArrowRightLeft },
  { id: 'Mercado Pago', icon: Smartphone },
  { id: 'Débito', icon: CreditCard },
  { id: 'Crédito', icon: Wallet },
];

export default function CobroModal({ mesaId, mesaNombre, pedidos, onClose, onCobrado }) {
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

  // Billetes sugeridos para el "paga con".
  const sugeridos = [...new Set([total, Math.ceil(total / 1000) * 1000, Math.ceil(total / 10000) * 10000, 20000, 50000])]
    .filter((v) => v >= total)
    .sort((a, b) => a - b)
    .slice(0, 4);

  async function imprimirCuenta() {
    setOcupado(true);
    try {
      await imprimirRecibo({
        numero: pedidos[0]?.id,
        titulo: 'CUENTA',
        mesaNombre,
        pedidos,
        descuento: desc,
      });
    } catch (e) {
      alert(e.message);
    }
    setOcupado(false);
  }

  async function cobrar() {
    if (metodo === 'Efectivo' && paga && paga < total) return alert('El monto con el que paga es menor al total.');
    setOcupado(true);
    const { data: cobroId, error } = await supabase.rpc('cobrar_mesa', {
      p_mesa: mesaId,
      p_metodo: metodo,
      p_descuento: desc,
      p_paga_con: metodo === 'Efectivo' && paga ? paga : null,
    });
    if (error) {
      setOcupado(false);
      return alert('No se pudo cobrar: ' + error.message);
    }
    if (conRecibo) {
      try {
        await imprimirRecibo({
          numero: cobroId,
          mesaNombre,
          pedidos,
          descuento: desc,
          metodoPago: metodo,
          pagaCon: metodo === 'Efectivo' && paga ? paga : null,
        });
      } catch (e) {
        alert(`La mesa quedó cobrada, pero no se imprimió el recibo: ${e.message}`);
      }
    }
    setOcupado(false);
    onCobrado();
  }

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <section
        className="flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Detalle */}
        <div className="flex flex-1 flex-col border-b md:border-b-0 md:border-r">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="text-2xl font-bold">{mesaNombre}</h2>
            <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-100 md:hidden"><X /></button>
          </div>
          <ul className="flex-1 divide-y overflow-y-auto px-5">
            {items.map((it) => (
              <li key={it.id} className="flex justify-between gap-3 py-2">
                <span><b>{it.cantidad}×</b> {nombreItem(it)}</span>
                <span className="whitespace-nowrap font-medium">{fmtPrecio(it.precio * it.cantidad)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t p-5">
            <Fila label="Subtotal" valor={fmtPrecio(subtotal)} />
            {desc > 0 && <Fila label="Descuento" valor={'-' + fmtPrecio(desc)} />}
            <div className="flex items-center justify-between pt-1">
              <span className="text-lg font-semibold">Total</span>
              <span className="text-3xl font-bold">{fmtPrecio(total)}</span>
            </div>
          </div>
        </div>

        {/* Pago */}
        <div className="flex w-full flex-col gap-4 overflow-y-auto p-5 md:w-80">
          <div className="hidden justify-end md:flex">
            <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-100"><X /></button>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-stone-500">Medio de pago</p>
            <div className="grid grid-cols-2 gap-2">
              {METODOS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setMetodo(id)}
                  className={`flex items-center gap-2 rounded-xl border-2 p-3 text-sm font-semibold ${
                    metodo === id ? 'border-marca bg-orange-50' : 'border-stone-200'
                  }`}
                >
                  <Icon size={18} /> {id}
                </button>
              ))}
            </div>
          </div>

          {metodo === 'Efectivo' && (
            <div>
              <p className="mb-2 text-sm font-semibold text-stone-500">Paga con</p>
              <input
                type="number"
                inputMode="numeric"
                value={pagaCon}
                onChange={(e) => setPagaCon(e.target.value)}
                placeholder="$"
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-xl outline-none focus:border-marca"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {sugeridos.map((v) => (
                  <button key={v} onClick={() => setPagaCon(String(v))} className="rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium hover:bg-stone-200">
                    {fmtPrecio(v)}
                  </button>
                ))}
              </div>
              {paga > 0 && (
                <p className={`mt-3 rounded-xl p-3 text-center text-xl font-bold ${vuelto >= 0 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                  {vuelto >= 0 ? `Vuelto: ${fmtPrecio(vuelto)}` : `Faltan ${fmtPrecio(-vuelto)}`}
                </p>
              )}
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-semibold text-stone-500">Descuento ($)</p>
            <input
              type="number"
              inputMode="numeric"
              value={descuento}
              onChange={(e) => setDescuento(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-stone-300 px-4 py-2.5 outline-none focus:border-marca"
            />
            <div className="mt-2 flex gap-2">
              {[5, 10, 15].map((pct) => (
                <button key={pct} onClick={() => setDescuento(String(Math.round((subtotal * pct) / 100)))} className="rounded-full bg-stone-100 px-3 py-1 text-sm hover:bg-stone-200">
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={conRecibo} onChange={(e) => setConRecibo(e.target.checked)} className="h-4 w-4 accent-marca" />
            Imprimir recibo al cobrar
          </label>

          <div className="mt-auto space-y-2">
            <button
              onClick={imprimirCuenta}
              disabled={ocupado}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-100 py-3 font-semibold hover:bg-stone-200 disabled:opacity-60"
            >
              <Printer size={18} /> Imprimir cuenta (sin cobrar)
            </button>
            <button
              onClick={cobrar}
              disabled={ocupado}
              className="w-full rounded-xl bg-green-600 py-4 text-lg font-bold text-white hover:bg-green-700 disabled:opacity-60"
            >
              {ocupado ? 'Procesando…' : `Cobrar ${fmtPrecio(total)}`}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function Fila({ label, valor }) {
  return (
    <div className="flex justify-between text-stone-600">
      <span>{label}</span>
      <span>{valor}</span>
    </div>
  );
}
