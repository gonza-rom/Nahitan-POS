'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, EMAIL_DOMAIN } from '@/lib/supabase';

const UserCtx = createContext(null);
export const useUsuario = () => useContext(UserCtx);

export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return <div className="grid min-h-dvh place-items-center text-stone-400">Cargando…</div>;
  }
  if (!session) return <Login />;

  const u = session.user;
  const usuario = {
    id: u.id,
    nombre: u.user_metadata?.nombre || u.email.split('@')[0],
    salir: () => supabase.auth.signOut(),
  };
  return <UserCtx.Provider value={usuario}>{children}</UserCtx.Provider>;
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
    const email = usuario.includes('@') ? usuario.trim() : `${usuario.trim().toLowerCase()}@${EMAIL_DOMAIN}`;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setCargando(false);
    if (error) setError('Usuario o contraseña incorrectos');
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-xl">
        <div className="flex flex-col items-center gap-3">
          <img src="/logo-nahitan.jpeg" alt="" className="h-20 w-20 rounded-full object-cover" />
          <h1 className="text-2xl font-bold">Nahitan POS</h1>
        </div>
        <input
          className="w-full rounded-xl border border-stone-300 px-4 py-3 text-lg outline-none focus:border-marca"
          placeholder="Usuario"
          autoCapitalize="none"
          autoComplete="username"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          required
        />
        <input
          className="w-full rounded-xl border border-stone-300 px-4 py-3 text-lg outline-none focus:border-marca"
          placeholder="Contraseña"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p className="text-center text-sm font-medium text-red-600">{error}</p>}
        <button
          disabled={cargando}
          className="w-full rounded-xl bg-marca py-3 text-lg font-bold text-white active:bg-marca-oscuro disabled:opacity-60"
        >
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
