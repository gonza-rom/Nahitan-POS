'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Calculator, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtHora } from '@/lib/format';
import { imprimirCierre } from '@/lib/printer';
import { Btn, Modal, Campo, inputCls, useAviso, Cargando } from '@/components/ui';

const BILLETES = [20000, 10000, 2000, 1000, 500, 200, 100, 50, 20, 10];

export default function CierreModal({ turno, mesasAbiertas, onClose, onCerrado }) {
  const avisar = useAviso();
  const [r, setR] = useState(null);
  const [modoBilletes, setModoBilletes] = useState(false);
  const [contado, setContado] = useState('');
  const [billetes, setBilletes] = useState({});
  const [notas, setNotas] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    supabase.rpc('resumen_turno', { p_turno: turno.id }).then(({ data, error }) => {
      if (error) avisar(error.message, 'error');
      setR(data);
    });
  }, [turno.id, avisar]);

  const totalBilletes = BILLETES.reduce((s, b) => s + b * (parseInt(billetes[b]) || 0), 0) + (parseInt(billetes.otros) || 0);
  const efectivo = modoBilletes ? totalBilletes : parseInt(contado) || 0;
  const hayConteo = modoBilletes ? totalBilletes > 0 : contado !== '';
  const diferencia = r ? efectivo - r.efectivo_esperado : 0;

  async function cerrar() {
    setOcupado(true);
    const { data, error } = await supabase.rpc('cerrar_caja', { p_efectivo_contado: efectivo, p_notas: notas });
    if (error) {
      setOcupado(false);
      return avisar(error.message, 'error');
    }
    try {
      await imprimirCierre(data);
    } catch (e) {
      avisar(`Caja cerrada, pero no se imprimió el ticket: ${e.message}`, 'error');
    }
    avisar('Caja cerrada');
    onCerrado();
  }

  return (
    <Modal
      titulo={`Cierre de caja · Turno #${turno.id}`}
      onClose={onClose}
      ancho="max-w-3xl"
      pie={
        <>
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn onClick={cerrar} disabled={!r || !hayConteo || ocupado || mesasAbiertas > 0}>
            <Lock size={18} /> {ocupado ? 'Cerrando…' : 'Cerrar caja e imprimir'}
          </Btn>
        </>
      }
    >
      {!r ? <Cargando /> : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <p className="text-sm text-on-surface-variant">Abierta a las <b>{fmtHora(r.abierto_at)}</b> por <b className="capitalize">{r.abierto_por}</b></p>
            <Bloque titulo={`Ventas (${r.ventas_cantidad})`}>
              {r.por_metodo.length === 0 && <Fila l="Sin ventas" r="" />}
              {r.por_metodo.map((m) => <Fila key={m.metodo} l={`${m.metodo} (${m.cantidad})`} r={fmtPrecio(m.total)} />)}
              <Fila l="Total vendido" r={fmtPrecio(r.ventas_total)} fuerte />
              {r.descuentos > 0 && <Fila l="Descuentos otorgados" r={fmtPrecio(r.descuentos)} />}
              {r.anuladas > 0 && <Fila l="Ventas anuladas" r={r.anuladas} />}
            </Bloque>
            <Bloque titulo="Efectivo">
              <Fila l="Monto inicial" r={fmtPrecio(r.monto_inicial)} />
              <Fila l="+ Ventas en efectivo" r={fmtPrecio(r.efectivo_ventas)} />
              <Fila l="+ Ingresos" r={fmtPrecio(r.ingresos)} />
              <Fila l="− Egresos" r={fmtPrecio(r.egresos)} />
              <Fila l="Debería haber" r={fmtPrecio(r.efectivo_esperado)} fuerte />
            </Bloque>
            {r.movimientos.length > 0 && (
              <Bloque titulo="Movimientos">
                {r.movimientos.map((m) => <Fila key={m.id} l={`${m.tipo === 'ingreso' ? '+' : '−'} ${m.motivo}`} r={fmtPrecio(m.monto)} />)}
              </Bloque>
            )}
          </div>

          <div className="space-y-4">
            {mesasAbiertas > 0 && (
              <p className="flex gap-2 rounded-xl border-2 border-error bg-error-container p-3 text-sm font-semibold text-error">
                <AlertTriangle size={18} className="shrink-0" /> Hay {mesasAbiertas} mesa(s) sin cobrar. Cobralas o anulá los pedidos antes de cerrar.
              </p>
            )}
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Efectivo contado</p>
              <button onClick={() => setModoBilletes((v) => !v)} className="flex items-center gap-1 text-sm font-bold text-secondary">
                <Calculator size={16} /> {modoBilletes ? 'Ingresar total' : 'Contar billetes'}
              </button>
            </div>
            {modoBilletes ? (
              <div className="space-y-1.5">
                {BILLETES.map((b) => (
                  <div key={b} className="flex items-center gap-2">
                    <span className="w-20 text-right font-price text-sm font-semibold">{fmtPrecio(b)}</span>
                    <span className="text-outline">×</span>
                    <input type="number" inputMode="numeric" min="0" value={billetes[b] || ''}
                      onChange={(e) => setBilletes((x) => ({ ...x, [b]: e.target.value }))}
                      className={inputCls + ' w-20! py-1.5 text-center'} />
                    <span className="ml-auto font-price text-sm text-on-surface-variant">{fmtPrecio(b * (parseInt(billetes[b]) || 0))}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <span className="w-20 text-right text-sm font-semibold">Monedas</span>
                  <span className="text-outline">$</span>
                  <input type="number" inputMode="numeric" value={billetes.otros || ''}
                    onChange={(e) => setBilletes((x) => ({ ...x, otros: e.target.value }))} className={inputCls + ' w-20! py-1.5 text-center'} />
                </div>
                <p className="border-t-2 border-primary pt-2 text-right font-price text-xl font-bold">{fmtPrecio(totalBilletes)}</p>
              </div>
            ) : (
              <input autoFocus type="number" inputMode="numeric" value={contado} onChange={(e) => setContado(e.target.value)}
                placeholder="$ total contado en la caja" className={inputCls + ' font-price text-2xl'} />
            )}

            {hayConteo && (
              <div className={`flex items-center gap-3 rounded-xl border-2 p-4 ${diferencia === 0 ? 'border-success bg-success-container text-success' : 'border-error bg-error-container text-error'}`}>
                {diferencia === 0 ? <CheckCircle2 /> : <AlertTriangle />}
                <div>
                  <p className="text-xs font-bold uppercase">{diferencia === 0 ? 'Caja exacta' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</p>
                  <p className="font-price text-2xl font-bold">{fmtPrecio(Math.abs(diferencia))}</p>
                </div>
              </div>
            )}
            <Campo label="Notas (opcional)">
              <textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} className={inputCls + ' resize-none'}
                placeholder="Ej: faltante por error de vuelto" />
            </Campo>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Bloque({ titulo, children }) {
  return (
    <div className="rounded-xl border-2 border-primary bg-white p-3">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-secondary">{titulo}</p>
      {children}
    </div>
  );
}

function Fila({ l, r, fuerte }) {
  return (
    <div className={`flex justify-between gap-3 py-0.5 ${fuerte ? 'mt-1 border-t-2 border-dashed border-outline-variant pt-1.5 font-bold' : 'text-sm'}`}>
      <span>{l}</span>
      <span className="font-price">{r}</span>
    </div>
  );
}
