'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { LogIn, ShieldAlert } from 'lucide-react';
import { supabase, EMAIL_DOMAIN } from '@/lib/supabase';
import { AvisosProvider, Btn, inputCls, Cargando } from '@/components/ui';
import AppShell from '@/components/AppShell';

const UserCtx = createContext(null);
export const useUsuario = () => useContext(UserCtx);

export const ROLES = {
  admin: { nombre: 'Administrador', desc: 'Todo: estadísticas, ventas, menú, empleados y caja' },
  cajero: { nombre: 'Cajero', desc: 'Caja, comandas, cobros, cierre de caja y ventas del día' },
  mozo: { nombre: 'Mozo', desc: 'Toma pedidos de las mesas desde el celular' },
};

export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined);
  const [perfil, setPerfil] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return setPerfil(session === null ? null : undefined);
    supabase
      .from('perfiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data }) => setPerfil(data || null));
  }, [session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (session === undefined || (session && perfil === undefined)) return <Cargando />;
  if (!session) return <Login />;
  if (!perfil || !perfil.activo) return <SinAcceso />;

  const usuario = {
    ...perfil,
    esAdmin: perfil.rol === 'admin',
    esCaja: perfil.rol === 'admin' || perfil.rol === 'cajero',
    salir: () => supabase.auth.signOut(),
  };
  return (
    <UserCtx.Provider value={usuario}>
      <AvisosProvider>
        <AppShell>{children}</AppShell>
      </AvisosProvider>
    </UserCtx.Provider>
  );
}

// Envuelve una página para que solo la vean ciertos roles.
export function Solo({ roles, children }) {
  const u = useUsuario();
  if (!roles.includes(u.rol)) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <ShieldAlert size={48} className="mx-auto mb-3 text-outline" />
        <p className="font-display text-xl font-bold text-primary">No tenés acceso a esta sección</p>
        <Link href="/" className="mt-4 inline-block font-bold text-secondary underline">Volver al inicio</Link>
      </div>
    );
  }
  return children;
}

function SinAcceso() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <ShieldAlert size={48} className="mx-auto mb-3 text-error" />
        <p className="font-display text-xl font-bold text-primary">Tu usuario no tiene acceso</p>
        <p className="mt-1 text-on-surface-variant">Pedile al administrador que lo active.</p>
        <Btn className="mt-5" onClick={() => supabase.auth.signOut()}>Salir</Btn>
      </div>
    </main>
  );
}

function Login() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setError('');
    setCargando(true);
    const u = usuario.trim().toLowerCase();
    const email = u.includes('@') ? u : `${u}@${EMAIL_DOMAIN}`;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setCargando(false);
    if (error) setError('Usuario o contraseña incorrectos');
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-primary p-5">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-5 rounded-3xl border-2 border-primary bg-surface p-8 shadow-[8px_8px_0_0_#feaa2d]">
        <div className="flex flex-col items-center gap-3 text-center">
          <img src="/logo-nahitan.jpeg" alt="" className="h-24 w-24 rounded-full border-2 border-primary object-cover shadow-hard" />
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-primary">Nahitan Burger's</h1>
            <p className="text-sm font-semibold uppercase tracking-widest text-secondary">Sistema de pedidos</p>
          </div>
        </div>
        <input className={inputCls + ' py-3 text-lg'} placeholder="Usuario" autoCapitalize="none" autoComplete="username"
          value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
        <input className={inputCls + ' py-3 text-lg'} placeholder="Contraseña" type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="rounded-lg bg-error-container px-3 py-2 text-center text-sm font-bold text-error">{error}</p>}
        <Btn size="xl" className="w-full" disabled={cargando}>
          <LogIn size={20} /> {cargando ? 'Entrando…' : 'Entrar'}
        </Btn>
      </form>
    </main>
  );
}
