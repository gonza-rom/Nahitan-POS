'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Users, KeyRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Solo, ROLES, useUsuario } from '@/components/AuthGate';
import { Titulo, Card, Btn, Badge, Modal, Campo, Switch, Cargando, Vacio, inputCls, useAviso } from '@/components/ui';

export default function EmpleadosPage() {
  return <Solo roles={['admin']}><Empleados /></Solo>;
}

const TONO_ROL = { admin: 'oscuro', cajero: 'marca', mozo: 'neutro' };

function Empleados() {
  const avisar = useAviso();
  const yo = useUsuario();
  const [lista, setLista] = useState(null);
  const [editando, setEditando] = useState(null); // perfil | 'nuevo'

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('perfiles').select('*').order('activo', { ascending: false }).order('nombre');
    if (error) return avisar(error.message, 'error');
    setLista(data);
  }, [avisar]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!lista) return <Cargando />;
  return (
    <div className="p-4 sm:p-6">
      <Titulo sub="Cada empleado entra con su usuario y contraseña. Lo que hace queda registrado con su nombre."
        accion={<Btn variant="secondary" onClick={() => setEditando('nuevo')}><Plus size={18} /> Nuevo empleado</Btn>}>
        Empleados
      </Titulo>
      {lista.length === 0 ? <Vacio icono={Users} titulo="No hay empleados" /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => (
            <Card key={p.id} className={`flex items-center gap-3 p-4 ${p.activo ? '' : 'opacity-60'}`}>
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-primary bg-secondary-container font-display text-xl font-extrabold uppercase text-primary">
                {p.nombre.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold capitalize">{p.nombre} {p.id === yo.id && <span className="text-xs font-normal text-outline">(vos)</span>}</p>
                <p className="text-sm text-on-surface-variant">Usuario: <b>{p.usuario}</b></p>
                <div className="mt-1 flex gap-1.5">
                  <Badge tono={TONO_ROL[p.rol]}>{ROLES[p.rol].nombre}</Badge>
                  {!p.activo && <Badge tono="error">Desactivado</Badge>}
                </div>
              </div>
              <button onClick={() => setEditando(p)} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container hover:text-primary" title="Editar">
                <Pencil size={18} />
              </button>
            </Card>
          ))}
        </div>
      )}
      {editando && (
        <EditorEmpleado perfil={editando === 'nuevo' ? null : editando} esYo={editando !== 'nuevo' && editando.id === yo.id}
          onClose={() => setEditando(null)} onGuardado={() => { setEditando(null); cargar(); }} />
      )}
    </div>
  );
}

function EditorEmpleado({ perfil, esYo, onClose, onGuardado }) {
  const avisar = useAviso();
  const [nombre, setNombre] = useState(perfil?.nombre || '');
  const [usuario, setUsuario] = useState(perfil?.usuario || '');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState(perfil?.rol || 'mozo');
  const [activo, setActivo] = useState(perfil?.activo ?? true);
  const [ocupado, setOcupado] = useState(false);

  const valido = nombre.trim() && (perfil || (/^[a-z0-9._-]{2,30}$/.test(usuario) && password.length >= 6)) && (!password || password.length >= 6);

  async function guardar() {
    setOcupado(true);
    const { error } = perfil
      ? await supabase.rpc('admin_actualizar_usuario', { p_id: perfil.id, p_nombre: nombre, p_rol: rol, p_activo: activo, p_password: password || null })
      : await supabase.rpc('admin_crear_usuario', { p_usuario: usuario, p_password: password, p_nombre: nombre, p_rol: rol });
    setOcupado(false);
    if (error) return avisar(error.message, 'error');
    avisar(perfil ? 'Empleado actualizado' : `Empleado creado. Entra con usuario "${usuario}"`);
    onGuardado();
  }

  return (
    <Modal
      titulo={perfil ? `Editar · ${perfil.nombre}` : 'Nuevo empleado'}
      onClose={onClose}
      pie={<><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn onClick={guardar} disabled={!valido || ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</Btn></>}
    >
      <div className="space-y-4">
        <Campo label="Nombre"><input className={inputCls} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Juan" /></Campo>
        {!perfil && (
          <Campo label="Usuario" ayuda="Con esto entra a la app. Solo minúsculas, números, punto o guion.">
            <input className={inputCls} value={usuario} autoCapitalize="none"
              onChange={(e) => setUsuario(e.target.value.toLowerCase().replace(/\s/g, ''))} placeholder="Ej: juan" />
          </Campo>
        )}
        <Campo label={perfil ? 'Nueva contraseña (opcional)' : 'Contraseña'} ayuda="Mínimo 6 caracteres.">
          <div className="relative">
            <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
            <input className={inputCls + ' pl-9'} value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={perfil ? 'Dejar vacío para no cambiarla' : ''} />
          </div>
        </Campo>
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Rol</p>
          <div className="space-y-2">
            {Object.entries(ROLES).map(([id, r]) => (
              <button key={id} type="button" disabled={esYo && id !== 'admin'} onClick={() => setRol(id)}
                className={`w-full rounded-xl border-2 p-3 text-left disabled:opacity-40 ${rol === id ? 'border-primary bg-secondary-container shadow-hard-sm' : 'border-outline-variant bg-white'}`}>
                <p className="font-bold">{r.nombre}</p>
                <p className="text-xs text-on-surface-variant">{r.desc}</p>
              </button>
            ))}
          </div>
        </div>
        {perfil && !esYo && (
          <Switch activo={activo} onChange={setActivo} label={activo ? 'Activo (puede entrar)' : 'Desactivado (no puede entrar)'} />
        )}
      </div>
    </Modal>
  );
}
