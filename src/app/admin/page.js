'use client';
import { useEffect, useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, Minus, Printer, Download, Trophy } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, fmtCompacto, fmtNumero, fmtFecha, rangoAnterior } from '@/lib/format';
import { imprimirDoc } from '@/lib/printer';
import { descargarCSV, fmtFechaHora } from '@/lib/format';
import { Solo } from '@/components/AuthGate';
import { Card, Titulo, Btn, Chip, Cargando, useAviso } from '@/components/ui';
import SelectorRango, { rangoInicial } from '@/components/SelectorRango';
import { Columnas, Barras, TablaDatos } from '@/components/Charts';

const DIAS = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function AdminPage() {
  return <Solo roles={['admin']}><Resumen /></Solo>;
}

function Resumen() {
  const avisar = useAviso();
  const [r, setR] = useState(() => rangoInicial('hoy'));
  const [est, setEst] = useState(null);
  const [prev, setPrev] = useState(null);
  const [topPor, setTopPor] = useState('cantidad');

  useEffect(() => {
    let vivo = true;
    setEst(null);
    const ant = rangoAnterior(r);
    Promise.all([
      supabase.rpc('estadisticas', { p_desde: r.desde.toISOString(), p_hasta: r.hasta.toISOString() }),
      supabase.rpc('estadisticas', { p_desde: ant.desde.toISOString(), p_hasta: ant.hasta.toISOString() }),
    ]).then(([a, b]) => {
      if (!vivo) return;
      if (a.error) return avisar(a.error.message, 'error');
      setEst(a.data);
      setPrev(b.data);
    });
    return () => { vivo = false; };
  }, [r, avisar]);

  const dias = Math.round((r.hasta - r.desde) / 864e5);

  // Completa los días sin ventas para que el gráfico no tenga huecos.
  const porDia = useMemo(() => {
    if (!est) return [];
    const map = Object.fromEntries(est.por_dia.map((d) => [d.dia, d]));
    const out = [];
    for (let d = new Date(r.desde); d < r.hasta; d.setDate(d.getDate() + 1)) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const x = map[k];
      out.push({ label: dias > 14 ? String(d.getDate()) : `${DIAS[((d.getDay() + 6) % 7) + 1]} ${d.getDate()}`, value: x?.total || 0, detalle: `${x?.tickets || 0} ventas` });
    }
    return out;
  }, [est, r, dias]);

  const porHora = useMemo(() => {
    if (!est?.por_hora.length) return [];
    const horas = est.por_hora.map((h) => h.hora);
    const map = Object.fromEntries(est.por_hora.map((h) => [h.hora, h]));
    const out = [];
    for (let h = Math.min(...horas); h <= Math.max(...horas); h++) {
      out.push({ label: `${h}h`, value: map[h]?.total || 0, detalle: `${map[h]?.tickets || 0} ventas` });
    }
    return out;
  }, [est]);

  const porDiaSemana = useMemo(() => {
    if (!est) return [];
    const map = Object.fromEntries(est.por_dia_semana.map((d) => [d.dow, d]));
    return [1, 2, 3, 4, 5, 6, 7].map((d) => ({ label: DIAS[d], value: map[d]?.total || 0, detalle: `${map[d]?.tickets || 0} ventas` }));
  }, [est]);

  async function imprimirInforme() {
    const titulo = r.id === 'hoy' ? 'HOY' : `${fmtFecha(r.desde)} al ${fmtFecha(r.hasta - 1)}`;
    const ops = [
      { t: 'header' }, { t: 'sep' },
      { t: 'text', v: 'INFORME DE VENTAS', align: 'center', bold: true, h: 2 },
      { t: 'text', v: titulo, align: 'center' }, { t: 'sep' },
      { t: 'lr', l: 'Ventas', r: fmtPrecio(est.ventas), bold: true },
      { t: 'lr', l: 'Cantidad de ventas', r: String(est.tickets) },
      { t: 'lr', l: 'Ticket promedio', r: fmtPrecio(est.tickets ? est.ventas / est.tickets : 0) },
      { t: 'lr', l: 'Productos vendidos', r: String(est.unidades) },
      { t: 'lr', l: 'Descuentos', r: fmtPrecio(est.descuentos) },
      { t: 'lr', l: 'Ventas anuladas', r: String(est.anuladas) },
      { t: 'sep' }, { t: 'text', v: 'MEDIOS DE PAGO', bold: true },
      ...est.por_metodo.map((m) => ({ t: 'lr', l: `${m.metodo} (${m.tickets})`, r: fmtPrecio(m.total) })),
      { t: 'sep' }, { t: 'text', v: 'MAS VENDIDOS', bold: true },
      ...est.productos.slice(0, 15).map((p) => ({ t: 'lr', l: `${p.cantidad} x ${p.nombre}`, r: fmtPrecio(p.total) })),
      { t: 'sep' }, { t: 'text', v: `Impreso ${fmtFechaHora(new Date())}`, align: 'center' },
    ];
    try { await imprimirDoc(ops); avisar('Informe impreso'); } catch (e) { avisar(e.message, 'error'); }
  }

  async function csvVentas() {
    const { data, error } = await supabase.from('cobros').select('*')
      .gte('creado_at', r.desde.toISOString()).lt('creado_at', r.hasta.toISOString()).order('creado_at');
    if (error) return avisar(error.message, 'error');
    descargarCSV(`ventas_${fmtFecha(r.desde).replaceAll('/', '-')}.csv`, [
      ['Venta', 'Fecha', 'Mesa', 'Cajero', 'Medio de pago', 'Subtotal', 'Descuento', 'Total', 'Anulada', 'Motivo anulación'],
      ...data.map((c) => [c.id, fmtFechaHora(c.creado_at), c.mesa_id, c.cajero, c.metodo_pago, c.subtotal, c.descuento, c.total,
        c.anulado_at ? 'Sí' : 'No', c.motivo_anulacion || '']),
    ]);
  }

  function csvProductos() {
    descargarCSV(`productos_${fmtFecha(r.desde).replaceAll('/', '-')}.csv`, [
      ['Producto', 'Cantidad', 'Total'], ...est.productos.map((p) => [p.nombre, p.cantidad, p.total]),
    ]);
  }

  const ticket = est?.tickets ? est.ventas / est.tickets : 0;
  const ticketPrev = prev?.tickets ? prev.ventas / prev.tickets : 0;
  const top = est ? [...est.productos].sort((a, b) => (topPor === 'cantidad' ? b.cantidad - a.cantidad : b.total - a.total)).slice(0, 10) : [];

  return (
    <div className="p-4 sm:p-6">
      <Titulo
        sub="Estadísticas de ventas para informes"
        accion={est && (
          <div className="flex flex-wrap gap-2">
            <Btn variant="ghost" onClick={imprimirInforme}><Printer size={18} /> Imprimir informe</Btn>
            <Btn variant="ghost" onClick={csvVentas}><Download size={18} /> Ventas (Excel)</Btn>
            <Btn variant="ghost" onClick={csvProductos}><Download size={18} /> Productos (Excel)</Btn>
          </div>
        )}
      >
        Resumen
      </Titulo>
      <div className="mb-6"><SelectorRango valor={r} onChange={setR} /></div>

      {!est ? <Cargando /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Tile label="Vendido" valor={fmtPrecio(est.ventas)} actual={est.ventas} anterior={prev?.ventas} />
            <Tile label="Ventas (tickets)" valor={fmtNumero(est.tickets)} actual={est.tickets} anterior={prev?.tickets} />
            <Tile label="Ticket promedio" valor={fmtPrecio(ticket)} actual={ticket} anterior={ticketPrev} />
            <Tile label="Productos vendidos" valor={fmtNumero(est.unidades)} actual={est.unidades} anterior={prev?.unidades} />
          </div>
          {(est.descuentos > 0 || est.anuladas > 0) && (
            <p className="text-sm text-on-surface-variant">
              Descuentos otorgados: <b className="font-price">{fmtPrecio(est.descuentos)}</b> · Ventas anuladas: <b>{est.anuladas}</b> (no se suman)
            </p>
          )}

          <div className="grid gap-6 xl:grid-cols-3">
            <Panel titulo={dias <= 1 ? 'Ventas por hora' : 'Ventas por día'} className="xl:col-span-2">
              <Columnas data={dias <= 1 ? porHora : porDia} formato={fmtPrecio} formatoEje={fmtCompacto}
                etiquetaCada={dias > 31 ? 5 : dias > 14 ? 2 : 1} />
            </Panel>
            <Panel titulo="Medios de pago">
              <Barras items={est.por_metodo.map((m) => ({ label: m.metodo, value: m.total, extra: `${m.tickets} ventas` }))} formato={fmtPrecio} />
            </Panel>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Panel
              titulo="Más vendidos"
              className="xl:col-span-2"
              accion={
                <div className="flex gap-1.5">
                  <Chip activo={topPor === 'cantidad'} onClick={() => setTopPor('cantidad')}>Unidades</Chip>
                  <Chip activo={topPor === 'total'} onClick={() => setTopPor('total')}>Facturación</Chip>
                </div>
              }
            >
              {top.length === 0 ? <p className="py-6 text-center text-sm text-outline">Sin datos en este período</p> : (
                <ol className="space-y-3">
                  {top.map((p, i) => {
                    const v = topPor === 'cantidad' ? p.cantidad : p.total;
                    const max = topPor === 'cantidad' ? top[0].cantidad : top[0].total;
                    return (
                      <li key={p.nombre} className="flex items-center gap-3">
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-primary font-display font-bold ${i < 3 ? 'bg-secondary-container text-primary' : 'bg-white text-on-surface-variant'}`}>
                          {i === 0 ? <Trophy size={15} /> : i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex justify-between gap-2 text-sm">
                            <span className="truncate font-semibold">{p.nombre}</span>
                            <span className="shrink-0 font-price"><b>{p.cantidad}</b> u · {fmtPrecio(p.total)}</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-surface-container-high">
                            <div className="h-full rounded-full bg-secondary" style={{ width: `${(v / max) * 100}%` }} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>
            <Panel titulo="Por categoría">
              <Barras items={est.por_categoria.map((c) => ({ label: c.categoria, value: c.total, extra: `${c.cantidad} u` }))} formato={fmtPrecio} />
            </Panel>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            {dias > 1 && (
              <Panel titulo="Horarios con más ventas">
                <Columnas data={porHora} formato={fmtPrecio} formatoEje={fmtCompacto} alto={160} etiquetaCada={2} />
              </Panel>
            )}
            {dias >= 7 && (
              <Panel titulo="Por día de la semana">
                <Columnas data={porDiaSemana} formato={fmtPrecio} formatoEje={fmtCompacto} alto={160} />
              </Panel>
            )}
            <Panel titulo="Equipo">
              <p className="mb-1 text-xs font-bold uppercase text-secondary">Mozos (lo que cargaron)</p>
              <TablaDatos encabezados={['Mozo', 'Productos', 'Total']}
                filas={est.por_mozo.map((m) => [<span key="n" className="capitalize">{m.nombre}</span>, m.unidades, fmtPrecio(m.total)])} />
              <p className="mb-1 mt-4 text-xs font-bold uppercase text-secondary">Cajeros (lo que cobraron)</p>
              <TablaDatos encabezados={['Cajero', 'Ventas', 'Total']}
                filas={est.por_cajero.map((m) => [<span key="n" className="capitalize">{m.nombre}</span>, m.tickets, fmtPrecio(m.total)])} />
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function Panel({ titulo, accion, className = '', children }) {
  return (
    <Card className={`p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold uppercase text-primary">{titulo}</h2>
        {accion}
      </div>
      {children}
    </Card>
  );
}

function Tile({ label, valor, actual, anterior }) {
  let delta = null;
  if (anterior > 0) delta = Math.round(((actual - anterior) / anterior) * 100);
  const Icono = delta == null || delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown;
  return (
    <Card className="p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
      <p className="mt-1 font-price text-2xl font-bold text-primary sm:text-3xl">{valor}</p>
      <p className={`mt-1 flex items-center gap-1 text-xs font-bold ${delta == null || delta === 0 ? 'text-outline' : delta > 0 ? 'text-success' : 'text-error'}`}>
        <Icono size={14} />
        {delta == null ? 'Sin datos del período anterior' : `${delta > 0 ? '+' : ''}${delta}% vs período anterior`}
      </p>
    </Card>
  );
}
