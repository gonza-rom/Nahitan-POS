'use client';
import { useCallback, useEffect, useState } from 'react';
import { Vault, Printer, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtFechaHora, fmtHora } from '@/lib/format';
import { imprimirCierre } from '@/lib/printer';
import { Solo } from '@/components/AuthGate';
import { Titulo, Card, Btn, Badge, Modal, Cargando, Vacio, useAviso } from '@/components/ui';
import SelectorRango, { rangoInicial } from '@/components/SelectorRango';

export default function CierresPage() {
  return <Solo roles={['admin']}><Cierres /></Solo>;
}

function Cierres() {
  const avisar = useAviso();
  const [r, setR] = useState(() => rangoInicial('30d'));
  const [turnos, setTurnos] = useState(null);
  const [detalle, setDetalle] = useState(null);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('turnos_caja').select('*')
      .gte('abierto_at', r.desde.toISOString()).lt('abierto_at', r.hasta.toISOString()).order('abierto_at', { ascending: false });
    if (error) return avisar(error.message, 'error');
    setTurnos(data);
  }, [r, avisar]);
  useEffect(() => { cargar(); }, [cargar]);

  async function verDetalle(t) {
    if (t.resumen) return setDetalle({ ...t.resumen, efectivo_contado: t.efectivo_contado, diferencia: t.diferencia, notas: t.notas, cerrado_at: t.cerrado_at, cerrado_por: t.cerrado_por });
    const { data, error } = await supabase.rpc('resumen_turno', { p_turno: t.id });
    if (error) return avisar(error.message, 'error');
    setDetalle(data);
  }

  const diferencias = (turnos || []).filter((t) => t.diferencia);
  return (
    <div className="p-4 sm:p-6">
      <Titulo sub="Cada apertura y cierre de caja, con lo contado y las diferencias.">Cierres de caja</Titulo>
      <div className="mb-5"><SelectorRango valor={r} onChange={setR} /></div>
      {!turnos ? <Cargando /> : turnos.length === 0 ? <Vacio icono={Vault} titulo="No hay turnos en este período" /> : (
        <>
          {diferencias.length > 0 && (
            <p className="mb-4 text-sm text-on-surface-variant">
              {diferencias.length} cierre(s) con diferencia · Total: <b className="font-price">{fmtPrecio(diferencias.reduce((s, t) => s + t.diferencia, 0))}</b>
            </p>
          )}
          <Card className="overflow-hidden">
            <ul className="divide-y-2 divide-surface-container-highest">
              {turnos.map((t) => (
                <li key={t.id}>
                  <button onClick={() => verDetalle(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-container-low">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">Turno #{t.id} · {fmtFechaHora(t.abierto_at)}{t.cerrado_at && ` → ${fmtHora(t.cerrado_at)}`}</p>
                      <p className="text-xs capitalize text-on-surface-variant">Abrió {t.abierto_por}{t.cerrado_por && ` · cerró ${t.cerrado_por}`}</p>
                    </div>
                    {!t.cerrado_at ? <Badge tono="exito">Abierta</Badge> : t.diferencia === 0 ? <Badge tono="exito">Exacta</Badge> : (
                      <Badge tono="error">{t.diferencia > 0 ? 'Sobrante' : 'Faltante'} {fmtPrecio(Math.abs(t.diferencia))}</Badge>
                    )}
                    {t.resumen && <span className="font-price text-lg font-bold">{fmtPrecio(t.resumen.ventas_total)}</span>}
                    <ChevronRight size={18} className="text-outline" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      {detalle && <DetalleTurno r={detalle} onClose={() => setDetalle(null)} />}
    </div>
  );
}

function DetalleTurno({ r, onClose }) {
  const avisar = useAviso();
  const cerrado = r.efectivo_contado != null;
  async function imprimir() {
    try { await imprimirCierre(r, { parcial: !cerrado }); avisar('Ticket impreso'); } catch (e) { avisar(e.message, 'error'); }
  }
  const F = ({ l, v, b }) => (
    <div className={`flex justify-between py-0.5 ${b ? 'mt-1 border-t-2 border-dashed border-outline-variant pt-1.5 font-bold' : 'text-sm'}`}>
      <span>{l}</span><span className="font-price">{v}</span>
    </div>
  );
  return (
    <Modal titulo={`Turno #${r.turno}`} onClose={onClose} pie={<Btn variant="ghost" onClick={imprimir}><Printer size={18} /> Imprimir ticket</Btn>}>
      <p className="mb-3 text-sm capitalize text-on-surface-variant">
        {fmtFechaHora(r.abierto_at)} ({r.abierto_por}){r.cerrado_at && ` → ${fmtFechaHora(r.cerrado_at)} (${r.cerrado_por})`}
      </p>
      <p className="text-xs font-bold uppercase text-secondary">Ventas</p>
      {r.por_metodo.map((m) => <F key={m.metodo} l={`${m.metodo} (${m.cantidad})`} v={fmtPrecio(m.total)} />)}
      <F l={`Total (${r.ventas_cantidad})`} v={fmtPrecio(r.ventas_total)} b />
      {r.anuladas > 0 && <F l="Anuladas" v={r.anuladas} />}
      <p className="mt-4 text-xs font-bold uppercase text-secondary">Efectivo</p>
      <F l="Monto inicial" v={fmtPrecio(r.monto_inicial)} />
      <F l="+ Ventas en efectivo" v={fmtPrecio(r.efectivo_ventas)} />
      <F l="+ Ingresos" v={fmtPrecio(r.ingresos)} />
      <F l="− Egresos" v={fmtPrecio(r.egresos)} />
      <F l="Esperado" v={fmtPrecio(r.efectivo_esperado)} b />
      {cerrado && (
        <>
          <F l="Contado" v={fmtPrecio(r.efectivo_contado)} />
          <F l={r.diferencia === 0 ? 'Diferencia' : r.diferencia > 0 ? 'Sobrante' : 'Faltante'} v={fmtPrecio(Math.abs(r.diferencia))} b />
        </>
      )}
      {r.movimientos?.length > 0 && (
        <>
          <p className="mt-4 text-xs font-bold uppercase text-secondary">Movimientos</p>
          {r.movimientos.map((m) => <F key={m.id} l={`${m.tipo === 'ingreso' ? '+' : '−'} ${m.motivo} (${m.usuario})`} v={fmtPrecio(m.monto)} />)}
        </>
      )}
      {r.notas && <p className="mt-4 rounded-lg bg-surface-container-low p-2 text-sm">Notas: {r.notas}</p>}
    </Modal>
  );
}
