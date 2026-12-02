'use client';
import { useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio } from '@/lib/format';
import { Btn, Modal, Campo, inputCls, useAviso } from '@/components/ui';

const MOTIVOS = {
  egreso: ['Pago a proveedor', 'Compra de insumos', 'Retiro del dueño', 'Delivery / cadete', 'Gastos varios'],
  ingreso: ['Cambio / sencillo', 'Aporte del dueño', 'Otro ingreso'],
};

export default function MovimientoModal({ onClose, onListo }) {
  const avisar = useAviso();
  const [tipo, setTipo] = useState('egreso');
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const m = parseInt(monto) || 0;

  async function guardar() {
    setOcupado(true);
    const { error } = await supabase.rpc('registrar_movimiento', { p_tipo: tipo, p_monto: m, p_motivo: motivo });
    setOcupado(false);
    if (error) return avisar(error.message, 'error');
    avisar(`${tipo === 'egreso' ? 'Egreso' : 'Ingreso'} de ${fmtPrecio(m)} registrado`);
    onListo();
  }

  return (
    <Modal
      titulo="Movimiento de efectivo"
      onClose={onClose}
      pie={<><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn onClick={guardar} disabled={!m || !motivo.trim() || ocupado}>Registrar</Btn></>}
    >
      <div className="mb-4 grid grid-cols-2 gap-2">
        {[['egreso', 'Sale plata', ArrowUpCircle], ['ingreso', 'Entra plata', ArrowDownCircle]].map(([id, txt, Icon]) => (
          <button key={id} onClick={() => { setTipo(id); setMotivo(''); }}
            className={`flex flex-col items-center gap-1 rounded-xl border-2 p-3 font-bold ${tipo === id ? 'border-primary bg-secondary-container text-primary shadow-hard-sm' : 'border-outline-variant bg-white'}`}>
            <Icon /> {id === 'egreso' ? 'Egreso' : 'Ingreso'}
            <span className="text-xs font-normal">{txt}</span>
          </button>
        ))}
      </div>
      <Campo label="Monto" className="mb-4">
        <input autoFocus type="number" inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} className={inputCls + ' font-price text-xl'} placeholder="$" />
      </Campo>
      <Campo label="Motivo">
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={inputCls} placeholder="¿Para qué es?" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOTIVOS[tipo].map((x) => (
            <button key={x} onClick={() => setMotivo(x)} className="rounded-full border-2 border-outline-variant bg-white px-3 py-1 text-xs font-semibold hover:border-primary">{x}</button>
          ))}
        </div>
      </Campo>
    </Modal>
  );
}
