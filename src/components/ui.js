'use client';
// Componentes visuales compartidos con el estilo de Nahitan Burger's.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const VARIANTES = {
  primary: 'bg-primary text-white border-primary shadow-hard-sm hover:bg-primary-container',
  secondary: 'bg-secondary-container text-primary border-primary shadow-hard-sm hover:brightness-105',
  success: 'bg-success text-white border-primary shadow-hard-sm hover:brightness-110',
  danger: 'bg-error text-white border-primary shadow-hard-sm hover:brightness-110',
  ghost: 'bg-surface text-on-surface border-outline-variant hover:border-primary hover:bg-surface-container-low',
  quiet: 'bg-transparent text-on-surface-variant border-transparent hover:bg-surface-container',
};
const TAMANOS = {
  sm: 'px-3 py-1.5 text-sm gap-1.5 rounded-lg',
  md: 'px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-5 py-3.5 text-base gap-2 rounded-xl',
  xl: 'px-6 py-4 text-lg gap-2.5 rounded-2xl',
};

export function Btn({ variant = 'primary', size = 'md', className = '', children, ...props }) {
  return (
    <button
      {...props}
      className={`btn-press inline-flex items-center justify-center whitespace-nowrap border-2 font-bold disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTES[variant]} ${TAMANOS[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', children, ...props }) {
  return (
    <div {...props} className={`rounded-2xl border-2 border-primary bg-white shadow-hard ${className}`}>
      {children}
    </div>
  );
}

export function Titulo({ children, sub, accion }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight text-primary sm:text-3xl">{children}</h1>
        {sub && <p className="mt-1 text-sm text-on-surface-variant">{sub}</p>}
      </div>
      {accion}
    </div>
  );
}

export function Chip({ activo, children, className = '', ...props }) {
  return (
    <button
      {...props}
      className={`shrink-0 rounded-full border-2 px-4 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
        activo
          ? 'border-primary bg-primary text-white'
          : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export const inputCls =
  'w-full rounded-xl border-2 border-outline-variant bg-white px-3.5 py-2.5 text-on-surface outline-none transition-colors placeholder:text-outline focus:border-primary';

export function Campo({ label, ayuda, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-on-surface-variant">{label}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-outline">{ayuda}</span>}
    </label>
  );
}

export function Switch({ activo, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      disabled={disabled}
      onClick={() => onChange(!activo)}
      className="inline-flex items-center gap-2 disabled:opacity-50"
    >
      <span className={`relative h-6 w-11 rounded-full border-2 border-primary transition-colors ${activo ? 'bg-success' : 'bg-surface-container-highest'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full border-2 border-primary bg-white transition-all ${activo ? 'left-5' : 'left-0.5'}`} />
      </span>
      {label && <span className="text-sm font-semibold">{label}</span>}
    </button>
  );
}

export function Badge({ tono = 'neutro', children, className = '' }) {
  const tonos = {
    neutro: 'bg-surface-container-high text-on-surface-variant',
    marca: 'bg-secondary-container text-primary',
    oscuro: 'bg-primary text-white',
    exito: 'bg-success-container text-success',
    error: 'bg-error-container text-error',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${tonos[tono]} ${className}`}>
      {children}
    </span>
  );
}

export function Modal({ titulo, onClose, children, pie, ancho = 'max-w-lg' }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-primary/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <section
        role="dialog"
        onClick={(e) => e.stopPropagation()}
        className={`animate-aparecer flex max-h-[94dvh] w-full ${ancho} flex-col overflow-hidden rounded-t-3xl border-2 border-primary bg-surface shadow-hard-lg sm:rounded-3xl`}
      >
        <header className="flex items-center justify-between gap-3 border-b-2 border-primary bg-white px-5 py-4">
          <h2 className="font-display text-xl font-bold text-primary">{titulo}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-primary hover:bg-surface-container" aria-label="Cerrar">
            <X size={22} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {pie && <footer className="pb-safe flex flex-wrap justify-end gap-2 border-t-2 border-primary bg-white px-5 pt-3">{pie}</footer>}
      </section>
    </div>
  );
}

// Modal que pide un texto (ej. motivo de anulación) antes de confirmar.
export function ModalMotivo({ titulo, mensaje, etiqueta = 'Motivo', confirmar = 'Confirmar', onConfirm, onClose }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function ok() {
    setOcupado(true);
    try { await onConfirm(motivo.trim()); } finally { setOcupado(false); }
  }
  return (
    <Modal
      titulo={titulo}
      onClose={onClose}
      pie={
        <>
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn variant="danger" disabled={!motivo.trim() || ocupado} onClick={ok}>{ocupado ? 'Procesando…' : confirmar}</Btn>
        </>
      }
    >
      {mensaje && <p className="mb-4 text-on-surface-variant">{mensaje}</p>}
      <Campo label={etiqueta}>
        <input autoFocus className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: error de carga, cliente se fue…" />
      </Campo>
    </Modal>
  );
}

export function Vacio({ icono: Icono, titulo, children }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-outline-variant px-6 py-10 text-center">
      {Icono && <Icono size={40} className="mb-3 text-outline-variant" />}
      <p className="font-display font-bold text-on-surface-variant">{titulo}</p>
      {children && <div className="mt-1 text-sm text-outline">{children}</div>}
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }) {
  return <div className="grid min-h-[40vh] place-items-center font-display text-outline">{texto}</div>;
}

// ---------------------------------------------------------------- Avisos (toasts)
const ToastCtx = createContext(() => {});
export const useAviso = () => useContext(ToastCtx);

export function AvisosProvider({ children }) {
  const [avisos, setAvisos] = useState([]);
  const avisar = useCallback((texto, tipo = 'ok') => {
    const id = Math.random();
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'error' ? 6000 : 3500);
  }, []);
  const iconos = { ok: CheckCircle2, error: AlertTriangle, info: Info };
  const colores = { ok: 'bg-success text-white', error: 'bg-error text-white', info: 'bg-primary text-white' };
  return (
    <ToastCtx.Provider value={avisar}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
        {avisos.map((a) => {
          const I = iconos[a.tipo];
          return (
            <div key={a.id} className={`animate-aparecer pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border-2 border-primary px-4 py-3 font-semibold shadow-hard ${colores[a.tipo]}`}>
              <I size={20} className="mt-0.5 shrink-0" /> <span>{a.texto}</span>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
