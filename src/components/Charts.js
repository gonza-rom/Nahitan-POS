'use client';
// Gráficos simples de una sola serie (HTML + CSS), con tooltip y vista de tabla.
import { useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';

const BARRA = '#855400'; // secondary de la marca (contraste ≥ 3:1 sobre el fondo)

function ticks(max) {
  if (max <= 0) return [0];
  const paso = Math.pow(10, Math.floor(Math.log10(max)));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * paso).find((s) => max / s <= 4) || paso * 10;
  const out = [];
  for (let v = 0; v <= max + nice * 0.001; v += nice) out.push(v);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + nice);
  return out;
}

// Columnas verticales. data: [{ label, value, detalle? }]
export function Columnas({ data, formato = (v) => v, formatoEje = formato, alto = 220, etiquetaCada = 1 }) {
  const [hover, setHover] = useState(null);
  const [tabla, setTabla] = useState(false);
  const t = ticks(Math.max(0, ...data.map((d) => d.value)));
  const tope = t[t.length - 1] || 1;
  const maxIdx = data.reduce((mi, d, i) => (d.value > (data[mi]?.value ?? -1) ? i : mi), 0);

  if (!data.length) return <p className="py-10 text-center text-sm text-outline">Sin datos en este período</p>;

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button onClick={() => setTabla((v) => !v)} className="flex items-center gap-1 text-xs font-bold text-on-surface-variant hover:text-primary">
          {tabla ? <><BarChart3 size={14} /> Ver gráfico</> : <><Table2 size={14} /> Ver tabla</>}
        </button>
      </div>
      {tabla ? (
        <TablaDatos filas={data.map((d) => [d.label, formato(d.value), d.detalle || ''])} />
      ) : (
        <div className="flex gap-2">
          {/* Eje Y */}
          <div className="relative w-14 shrink-0" style={{ height: alto }}>
            {t.map((v) => (
              <span key={v} className="absolute right-0 -translate-y-1/2 font-price text-[11px] tabular-nums text-outline" style={{ bottom: `${(v / tope) * 100}%` }}>
                {formatoEje(v)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="relative" style={{ height: alto }}>
              {t.map((v) => (
                <div key={v} className="absolute inset-x-0 border-t border-surface-container-highest" style={{ bottom: `${(v / tope) * 100}%` }} />
              ))}
              <div className="absolute inset-0 flex items-end gap-[2px]">
                {data.map((d, i) => (
                  <div
                    key={i}
                    className="relative flex h-full flex-1 cursor-default items-end justify-center"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    aria-label={`${d.label}: ${formato(d.value)}`}
                  >
                    {hover === i && <div className="absolute inset-0 rounded bg-surface-container/70" />}
                    <div
                      className="relative w-full max-w-6 rounded-t"
                      style={{ height: `${(d.value / tope) * 100}%`, background: BARRA, minHeight: d.value > 0 ? 2 : 0 }}
                    />
                    {i === maxIdx && d.value > 0 && hover == null && (
                      <span className="absolute whitespace-nowrap font-price text-[11px] font-bold text-on-surface" style={{ bottom: `calc(${(d.value / tope) * 100}% + 4px)` }}>
                        {formatoEje(d.value)}
                      </span>
                    )}
                    {hover === i && (
                      <div className="absolute z-10 whitespace-nowrap rounded-lg border-2 border-primary bg-white px-2.5 py-1.5 text-xs shadow-hard-sm"
                        style={{ bottom: `calc(${Math.min((d.value / tope) * 100, 80)}% + 8px)` }}>
                        <p className="font-bold">{d.label}</p>
                        <p className="font-price">{formato(d.value)}</p>
                        {d.detalle && <p className="text-on-surface-variant">{d.detalle}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-1 flex gap-[2px]">
              {data.map((d, i) => (
                <span key={i} className="flex-1 truncate text-center text-[11px] text-on-surface-variant">
                  {i % etiquetaCada === 0 ? d.label : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Barras horizontales con valor y porcentaje. items: [{ label, value, extra? }]
export function Barras({ items, formato = (v) => v, max: maxFijo, mostrarPct = true }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const max = maxFijo || Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-6 text-center text-sm text-outline">Sin datos en este período</p>;
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label} title={`${it.label}: ${formato(it.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold">{it.label}</span>
            <span className="shrink-0 font-price tabular-nums">
              <b>{formato(it.value)}</b>
              {mostrarPct && total > 0 && <span className="ml-1.5 text-on-surface-variant">{Math.round((it.value / total) * 100)}%</span>}
              {it.extra && <span className="ml-1.5 text-on-surface-variant">· {it.extra}</span>}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-container-high">
            <div className="h-full rounded-full" style={{ width: `${(it.value / max) * 100}%`, background: BARRA }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TablaDatos({ encabezados, filas }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        {encabezados && (
          <thead>
            <tr className="border-b-2 border-primary text-left text-xs uppercase tracking-wide text-on-surface-variant">
              {encabezados.map((h, i) => <th key={i} className={`py-2 pr-3 ${i > 0 ? 'text-right' : ''}`}>{h}</th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-b border-surface-container-highest">
              {f.map((c, j) => <td key={j} className={`py-1.5 pr-3 ${j > 0 ? 'text-right font-price tabular-nums' : ''}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
