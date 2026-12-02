'use client';
import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { RANGOS, rango, rangoPersonalizado, aInputFecha } from '@/lib/format';
import { Chip, inputCls } from '@/components/ui';

export const rangoInicial = (id = 'hoy') => ({ id, ...rango(id) });

// Botones de período + rango personalizado.
export default function SelectorRango({ valor, onChange, opciones = RANGOS }) {
  const [custom, setCustom] = useState(valor.id === 'custom');
  const [d, setD] = useState(aInputFecha(valor.desde));
  const [h, setH] = useState(aInputFecha(new Date(valor.hasta.getTime() - 1)));

  function aplicar(desde, hasta) {
    if (desde && hasta && desde <= hasta) onChange({ id: 'custom', ...rangoPersonalizado(desde, hasta) });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {opciones.map((r) => (
        <Chip key={r.id} activo={valor.id === r.id} onClick={() => { setCustom(false); onChange({ id: r.id, ...rango(r.id) }); }}>
          {r.nombre}
        </Chip>
      ))}
      <Chip activo={valor.id === 'custom' || custom} onClick={() => setCustom(true)}>
        <span className="flex items-center gap-1"><CalendarDays size={14} /> Elegir fechas</span>
      </Chip>
      {custom && (
        <div className="flex items-center gap-2">
          <input type="date" value={d} max={h} onChange={(e) => { setD(e.target.value); aplicar(e.target.value, h); }} className={inputCls + ' w-auto! py-1.5'} />
          <span className="text-sm text-on-surface-variant">a</span>
          <input type="date" value={h} min={d} onChange={(e) => { setH(e.target.value); aplicar(d, e.target.value); }} className={inputCls + ' w-auto! py-1.5'} />
        </div>
      )}
    </div>
  );
}
