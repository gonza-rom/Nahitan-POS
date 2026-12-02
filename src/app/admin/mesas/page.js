'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, LayoutGrid } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Solo } from '@/components/AuthGate';
import { Titulo, Card, Btn, Switch, Cargando, Vacio, inputCls, useAviso } from '@/components/ui';

export default function MesasPage() {
  return <Solo roles={['admin']}><Mesas /></Solo>;
}

function Mesas() {
  const avisar = useAviso();
  const [mesas, setMesas] = useState(null);
  const [nombres, setNombres] = useState({});
  const [cantidad, setCantidad] = useState('1');

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('mesas').select('*').order('orden');
    if (error) return avisar(error.message, 'error');
    setMesas(data);
    setNombres(Object.fromEntries(data.map((m) => [m.id, m.nombre])));
  }, [avisar]);
  useEffect(() => { cargar(); }, [cargar]);

  async function agregar() {
    const n = Math.min(Math.max(parseInt(cantidad) || 1, 1), 30);
    const numeros = mesas.map((m) => parseInt(m.id)).filter((x) => !isNaN(x));
    let siguiente = (numeros.length ? Math.max(...numeros) : 0) + 1;
    const maxOrden = Math.max(0, ...mesas.map((m) => m.orden));
    const nuevas = Array.from({ length: n }, (_, i) => ({ id: String(siguiente + i), nombre: `Mesa ${siguiente + i}`, orden: maxOrden + i + 1 }));
    const { error } = await supabase.from('mesas').insert(nuevas);
    if (error) return avisar(error.message, 'error');
    avisar(`${n} mesa(s) agregada(s)`);
    cargar();
  }

  async function renombrar(m) {
    const nombre = nombres[m.id]?.trim();
    if (!nombre || nombre === m.nombre) return;
    const { error } = await supabase.from('mesas').update({ nombre }).eq('id', m.id);
    if (error) return avisar(error.message, 'error');
    avisar('Nombre actualizado');
    cargar();
  }

  async function toggle(m) {
    const { error } = await supabase.from('mesas').update({ activa: !m.activa }).eq('id', m.id);
    if (error) return avisar(error.message, 'error');
    cargar();
  }

  async function borrar(m) {
    if (!confirm(`¿Eliminar ${m.nombre}?`)) return;
    const { error } = await supabase.from('mesas').delete().eq('id', m.id);
    if (error) return avisar('Esta mesa ya tiene ventas registradas: desactivala en lugar de borrarla.', 'error');
    cargar();
  }

  if (!mesas) return <Cargando />;
  return (
    <div className="p-4 sm:p-6">
      <Titulo
        sub="Las mesas desactivadas no aparecen al tomar pedidos. Podés renombrarlas (ej: Barra 1, Vereda 2)."
        accion={
          <div className="flex gap-2">
            <input type="number" min="1" max="30" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={inputCls + ' w-20!'} />
            <Btn variant="secondary" onClick={agregar}><Plus size={18} /> Agregar mesas</Btn>
          </div>
        }
      >
        Mesas
      </Titulo>
      {mesas.length === 0 ? <Vacio icono={LayoutGrid} titulo="No hay mesas" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {mesas.map((m) => (
            <Card key={m.id} className={`flex items-center gap-2 p-3 ${m.activa ? '' : 'opacity-60'}`}>
              <input value={nombres[m.id] ?? ''} onChange={(e) => setNombres((n) => ({ ...n, [m.id]: e.target.value }))}
                onBlur={() => renombrar(m)} className={inputCls + ' py-2 font-bold'} />
              <Switch activo={m.activa} onChange={() => toggle(m)} />
              {m.id !== 'mostrador' && (
                <button onClick={() => borrar(m)} className="rounded-lg p-2 text-on-surface-variant hover:bg-error-container hover:text-error" title="Eliminar">
                  <Trash2 size={16} />
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
