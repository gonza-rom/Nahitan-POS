'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, ArrowUp, ArrowDown, Percent, FolderCog, ImagePlus, X, UtensilsCrossed } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtPrecio, normalizar } from '@/lib/format';
import { Solo } from '@/components/AuthGate';
import { Titulo, Card, Btn, Chip, Badge, Modal, Campo, Switch, Vacio, Cargando, inputCls, useAviso } from '@/components/ui';

export default function MenuPage() {
  return <Solo roles={['admin']}><EditorMenu /></Solo>;
}

const slug = (s) => normalizar(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function EditorMenu() {
  const avisar = useAviso();
  const [categorias, setCategorias] = useState(null);
  const [productos, setProductos] = useState([]);
  const [cat, setCat] = useState('todas');
  const [q, setQ] = useState('');
  const [soloPausados, setSoloPausados] = useState(false);
  const [editando, setEditando] = useState(null); // producto | 'nuevo'
  const [modal, setModal] = useState(null); // 'categorias' | 'precios'

  const cargar = useCallback(async () => {
    const [c, p] = await Promise.all([
      supabase.from('categorias').select('*').order('orden'),
      supabase.from('productos').select('*').order('orden'),
    ]);
    if (c.error || p.error) return avisar((c.error || p.error).message, 'error');
    setCategorias(c.data);
    setProductos(p.data);
  }, [avisar]);
  useEffect(() => { cargar(); }, [cargar]);

  const filtrados = useMemo(() => {
    const nq = normalizar(q);
    return productos.filter((p) =>
      (cat === 'todas' || p.categoria_id === cat) &&
      (!soloPausados || !p.activo) &&
      (!nq || normalizar(p.nombre + ' ' + p.ingredientes.join(' ') + ' ' + (p.descripcion || '')).includes(nq)));
  }, [productos, cat, q, soloPausados]);

  async function toggleActivo(p) {
    setProductos((ps) => ps.map((x) => (x.id === p.id ? { ...x, activo: !p.activo } : x)));
    const { error } = await supabase.from('productos').update({ activo: !p.activo }).eq('id', p.id);
    if (error) { avisar(error.message, 'error'); cargar(); return; }
    avisar(p.activo ? `${p.nombre} pausado: los mozos no lo ven` : `${p.nombre} disponible otra vez`, 'info');
  }

  async function mover(p, dir) {
    const lista = productos.filter((x) => x.categoria_id === p.categoria_id);
    const i = lista.findIndex((x) => x.id === p.id);
    const otro = lista[i + dir];
    if (!otro) return;
    const a = p.orden === otro.orden ? otro.orden + dir : otro.orden;
    await Promise.all([
      supabase.from('productos').update({ orden: a }).eq('id', p.id),
      supabase.from('productos').update({ orden: p.orden }).eq('id', otro.id),
    ]);
    cargar();
  }

  async function borrar(p) {
    if (!confirm(`¿Eliminar "${p.nombre}" del menú?\n\nLas ventas anteriores no se pierden. Si solo no hay stock, mejor pausalo.`)) return;
    const { error } = await supabase.from('productos').delete().eq('id', p.id);
    if (error) return avisar(error.message, 'error');
    avisar(`${p.nombre} eliminado`);
    cargar();
  }

  if (!categorias) return <Cargando />;
  const nombreCat = (id) => categorias.find((c) => c.id === id)?.nombre || '—';
  const pausados = productos.filter((p) => !p.activo).length;

  return (
    <div className="p-4 sm:p-6">
      <Titulo
        sub={`${productos.length} productos · ${pausados} pausados`}
        accion={
          <div className="flex flex-wrap gap-2">
            <Btn variant="ghost" onClick={() => setModal('categorias')}><FolderCog size={18} /> Categorías</Btn>
            <Btn variant="ghost" onClick={() => setModal('precios')}><Percent size={18} /> Actualizar precios</Btn>
            <Btn variant="secondary" onClick={() => setEditando('nuevo')}><Plus size={18} /> Nuevo producto</Btn>
          </div>
        }
      >
        Menú
      </Titulo>

      <div className="mb-5 space-y-3">
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto o ingrediente" className={inputCls + ' pl-9'} />
        </div>
        <div className="scrollbar-hide flex gap-2 overflow-x-auto">
          <Chip activo={cat === 'todas'} onClick={() => setCat('todas')}>Todas</Chip>
          {categorias.map((c) => <Chip key={c.id} activo={cat === c.id} onClick={() => setCat(c.id)}>{c.nombre}</Chip>)}
          <Chip activo={soloPausados} onClick={() => setSoloPausados((v) => !v)}>Pausados ({pausados})</Chip>
        </div>
      </div>

      {filtrados.length === 0 ? <Vacio icono={UtensilsCrossed} titulo="No hay productos con estos filtros" /> : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filtrados.map((p) => (
            <Card key={p.id} className={`flex flex-col overflow-hidden ${p.activo ? '' : 'opacity-70'}`}>
              <div className="flex gap-3 p-3">
                <img src={p.imagen || '/sin-imagen.png'} alt="" className="h-20 w-20 shrink-0 rounded-xl border-2 border-primary bg-surface-container object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold leading-tight text-primary">{p.nombre}</h3>
                    {!p.activo && <Badge tono="error">Pausado</Badge>}
                  </div>
                  <p className="text-xs font-bold uppercase text-secondary">{nombreCat(p.categoria_id)}</p>
                  <p className="line-clamp-2 text-xs text-on-surface-variant">{p.ingredientes.join(' · ') || p.descripcion}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 px-3 pb-3">
                {p.variantes.map((v) => (
                  <span key={v.nombre} className="rounded-lg border-2 border-outline-variant bg-surface-container-low px-2 py-0.5 text-xs">
                    <b>{v.nombre}</b> <span className="font-price">{fmtPrecio(v.precio)}</span>
                  </span>
                ))}
              </div>
              <div className="mt-auto flex items-center gap-1 border-t-2 border-dashed border-outline-variant px-3 py-2">
                <Switch activo={p.activo} onChange={() => toggleActivo(p)} label={p.activo ? 'Disponible' : 'Pausado'} />
                <div className="ml-auto flex">
                  <IconBtn title="Subir" onClick={() => mover(p, -1)}><ArrowUp size={16} /></IconBtn>
                  <IconBtn title="Bajar" onClick={() => mover(p, 1)}><ArrowDown size={16} /></IconBtn>
                  <IconBtn title="Editar" onClick={() => setEditando(p)}><Pencil size={16} /></IconBtn>
                  <IconBtn title="Eliminar" peligro onClick={() => borrar(p)}><Trash2 size={16} /></IconBtn>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {editando && (
        <EditorProducto
          producto={editando === 'nuevo' ? null : editando}
          categorias={categorias}
          categoriaInicial={cat !== 'todas' ? cat : categorias[0]?.id}
          ordenSiguiente={Math.max(0, ...productos.map((p) => p.orden)) + 1}
          onClose={() => setEditando(null)}
          onGuardado={() => { setEditando(null); cargar(); }}
        />
      )}
      {modal === 'categorias' && <Categorias categorias={categorias} productos={productos} onClose={() => setModal(null)} onCambio={cargar} />}
      {modal === 'precios' && <ActualizarPrecios categorias={categorias} productos={productos} onClose={() => setModal(null)} onListo={() => { setModal(null); cargar(); }} />}
    </div>
  );
}

function IconBtn({ children, peligro, ...props }) {
  return (
    <button {...props} className={`rounded-lg p-2 text-on-surface-variant ${peligro ? 'hover:bg-error-container hover:text-error' : 'hover:bg-surface-container hover:text-primary'}`}>
      {children}
    </button>
  );
}

// Achica la foto antes de subirla (las del celular pesan mucho).
async function achicarImagen(file, max = 900) {
  const img = await createImageBitmap(file);
  const escala = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala);
  c.height = Math.round(img.height * escala);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
}

function EditorProducto({ producto, categorias, categoriaInicial, ordenSiguiente, onClose, onGuardado }) {
  const avisar = useAviso();
  const [f, setF] = useState(() => ({
    nombre: producto?.nombre || '',
    categoria_id: producto?.categoria_id || categoriaInicial,
    descripcion: producto?.descripcion || '',
    ingredientes: producto?.ingredientes || [],
    imagen: producto?.imagen || '',
    variantes: producto?.variantes?.length ? producto.variantes.map((v) => ({ ...v })) : [{ nombre: 'Único', precio: '' }],
    activo: producto?.activo ?? true,
  }));
  const [ingrediente, setIngrediente] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  function agregarIngrediente() {
    const v = ingrediente.trim();
    if (v) set('ingredientes', [...f.ingredientes, v]);
    setIngrediente('');
  }

  async function subirFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    try {
      const blob = await achicarImagen(file);
      const path = `${slug(f.nombre || 'producto')}-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from('productos').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      set('imagen', supabase.storage.from('productos').getPublicUrl(path).data.publicUrl);
    } catch (err) {
      avisar('No se pudo subir la foto: ' + err.message, 'error');
    }
    setSubiendo(false);
  }

  const variantesOk = f.variantes.length > 0 && f.variantes.every((v) => v.nombre.trim() && parseInt(v.precio) > 0) &&
    new Set(f.variantes.map((v) => v.nombre.trim().toLowerCase())).size === f.variantes.length;
  const valido = f.nombre.trim() && f.categoria_id && variantesOk;

  async function guardar() {
    setGuardando(true);
    const datos = {
      nombre: f.nombre.trim(),
      categoria_id: f.categoria_id,
      descripcion: f.descripcion.trim() || null,
      ingredientes: f.ingredientes,
      imagen: f.imagen || null,
      variantes: f.variantes.map((v) => ({ nombre: v.nombre.trim(), precio: parseInt(v.precio) })),
      activo: f.activo,
    };
    const { error } = producto
      ? await supabase.from('productos').update(datos).eq('id', producto.id)
      : await supabase.from('productos').insert({ ...datos, id: `${slug(datos.nombre)}-${Date.now().toString(36).slice(-4)}`, orden: ordenSiguiente });
    setGuardando(false);
    if (error) return avisar(error.message, 'error');
    avisar(`${datos.nombre} ${producto ? 'actualizado' : 'agregado al menú'}`);
    onGuardado();
  }

  return (
    <Modal
      titulo={producto ? `Editar · ${producto.nombre}` : 'Nuevo producto'}
      onClose={onClose}
      ancho="max-w-2xl"
      pie={<><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn onClick={guardar} disabled={!valido || guardando || subiendo}>{guardando ? 'Guardando…' : 'Guardar'}</Btn></>}
    >
      <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-2xl border-2 border-primary bg-surface-container">
            <img src={f.imagen || '/sin-imagen.png'} alt="" className="h-full w-full object-cover" />
            {f.imagen && (
              <button onClick={() => set('imagen', '')} className="absolute right-1 top-1 rounded-full border-2 border-primary bg-white p-1" title="Quitar foto"><X size={14} /></button>
            )}
          </div>
          <label className="btn-press mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-outline-variant bg-white py-2 text-sm font-bold hover:border-primary">
            <ImagePlus size={16} /> {subiendo ? 'Subiendo…' : 'Subir foto'}
            <input type="file" accept="image/*" className="hidden" onChange={subirFoto} disabled={subiendo} />
          </label>
        </div>

        <div className="space-y-4">
          <Campo label="Nombre"><input className={inputCls} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej: Burger Doble Bacon" /></Campo>
          <Campo label="Categoría">
            <select className={inputCls} value={f.categoria_id} onChange={(e) => set('categoria_id', e.target.value)}>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo label="Descripción / qué incluye"><textarea rows={3} className={inputCls + ' resize-y'} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder="Ej: Triple cheddar, medallón 120gr, panceta, mayo. Con papas y dip de mayo." /><span className="mt-1 block text-xs text-on-surface-variant">Separá con comas: en la comanda de cocina sale una línea por cada cosa.</span></Campo>
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Ingredientes</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {f.ingredientes.map((ing, i) => (
            <span key={i} className="flex items-center gap-1 rounded-full border-2 border-outline-variant bg-white py-0.5 pl-3 pr-1 text-sm">
              {ing}
              <button onClick={() => set('ingredientes', f.ingredientes.filter((_, j) => j !== i))} className="rounded-full p-0.5 hover:bg-error-container hover:text-error"><X size={14} /></button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input className={inputCls} value={ingrediente} onChange={(e) => setIngrediente(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarIngrediente(); } }} placeholder="Escribí y apretá Enter" />
          <Btn variant="ghost" onClick={agregarIngrediente}><Plus size={18} /></Btn>
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Tamaños y precios</p>
        <div className="space-y-2">
          {f.variantes.map((v, i) => (
            <div key={i} className="flex gap-2">
              <input className={inputCls} value={v.nombre} placeholder="Ej: Simple"
                onChange={(e) => set('variantes', f.variantes.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
              <input className={inputCls + ' w-40! font-price'} type="number" inputMode="numeric" value={v.precio} placeholder="$ precio"
                onChange={(e) => set('variantes', f.variantes.map((x, j) => (j === i ? { ...x, precio: e.target.value } : x)))} />
              <Btn variant="quiet" disabled={f.variantes.length === 1} onClick={() => set('variantes', f.variantes.filter((_, j) => j !== i))}><Trash2 size={18} /></Btn>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn variant="ghost" size="sm" onClick={() => set('variantes', [...f.variantes, { nombre: '', precio: '' }])}><Plus size={16} /> Agregar tamaño</Btn>
          {f.variantes.length === 1 && f.variantes[0].nombre === 'Único' && (
            <Btn variant="ghost" size="sm" onClick={() => set('variantes', ['Simple', 'Doble', 'Triple'].map((n) => ({ nombre: n, precio: '' })))}>Usar Simple / Doble / Triple</Btn>
          )}
        </div>
        <p className="mt-1 text-xs text-outline">Si tiene un solo precio, dejá un único tamaño (el mozo lo agrega con un toque).</p>
      </div>

      <div className="mt-5"><Switch activo={f.activo} onChange={(v) => set('activo', v)} label={f.activo ? 'Disponible para pedir' : 'Pausado (no aparece a los mozos)'} /></div>
    </Modal>
  );
}

function Categorias({ categorias, productos, onClose, onCambio }) {
  const avisar = useAviso();
  const [nueva, setNueva] = useState('');
  const [nombres, setNombres] = useState(() => Object.fromEntries(categorias.map((c) => [c.id, c.nombre])));
  const cuenta = (id) => productos.filter((p) => p.categoria_id === id).length;

  async function crear() {
    const nombre = nueva.trim();
    if (!nombre) return;
    const { error } = await supabase.from('categorias').insert({ id: `${slug(nombre)}-${Date.now().toString(36).slice(-3)}`, nombre, orden: categorias.length + 1 });
    if (error) return avisar(error.message, 'error');
    setNueva('');
    onCambio();
  }
  async function renombrar(c) {
    const nombre = nombres[c.id]?.trim();
    if (!nombre || nombre === c.nombre) return;
    const { error } = await supabase.from('categorias').update({ nombre }).eq('id', c.id);
    if (error) return avisar(error.message, 'error');
    avisar('Categoría renombrada');
    onCambio();
  }
  async function mover(i, dir) {
    const a = categorias[i], b = categorias[i + dir];
    if (!b) return;
    await Promise.all([
      supabase.from('categorias').update({ orden: b.orden }).eq('id', a.id),
      supabase.from('categorias').update({ orden: a.orden === b.orden ? b.orden + dir : a.orden }).eq('id', b.id),
    ]);
    onCambio();
  }
  async function borrar(c) {
    if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return;
    const { error } = await supabase.from('categorias').delete().eq('id', c.id);
    if (error) return avisar(error.message, 'error');
    onCambio();
  }

  return (
    <Modal titulo="Categorías" onClose={onClose}>
      <ul className="mb-5 space-y-2">
        {categorias.map((c, i) => (
          <li key={c.id} className="flex items-center gap-1">
            <input className={inputCls + ' py-2'} value={nombres[c.id] ?? c.nombre}
              onChange={(e) => setNombres((n) => ({ ...n, [c.id]: e.target.value }))} onBlur={() => renombrar(c)} />
            <span className="w-14 shrink-0 text-center text-xs text-on-surface-variant">{cuenta(c.id)} prod.</span>
            <IconBtn title="Subir" onClick={() => mover(i, -1)}><ArrowUp size={16} /></IconBtn>
            <IconBtn title="Bajar" onClick={() => mover(i, 1)}><ArrowDown size={16} /></IconBtn>
            <IconBtn title={cuenta(c.id) ? 'Tiene productos: movelos antes de borrarla' : 'Eliminar'} peligro disabled={cuenta(c.id) > 0} onClick={() => borrar(c)}>
              <Trash2 size={16} />
            </IconBtn>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className={inputCls} value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Nueva categoría (ej: Postres)"
          onKeyDown={(e) => e.key === 'Enter' && crear()} />
        <Btn onClick={crear} disabled={!nueva.trim()}><Plus size={18} /> Agregar</Btn>
      </div>
    </Modal>
  );
}

function ActualizarPrecios({ categorias, productos, onClose, onListo }) {
  const avisar = useAviso();
  const [cat, setCat] = useState('todas');
  const [pct, setPct] = useState('');
  const [redondeo, setRedondeo] = useState(100);
  const [ocupado, setOcupado] = useState(false);
  const p = parseFloat(pct) || 0;
  const afectados = productos.filter((x) => cat === 'todas' || x.categoria_id === cat);
  const nuevo = (precio) => Math.max(redondeo, Math.round((precio * (1 + p / 100)) / redondeo) * redondeo);
  const ejemplo = afectados[0];

  async function aplicar() {
    if (!confirm(`¿Aplicar ${p > 0 ? '+' : ''}${p}% a ${afectados.length} productos?`)) return;
    setOcupado(true);
    const res = await Promise.all(afectados.map((x) =>
      supabase.from('productos').update({ variantes: x.variantes.map((v) => ({ ...v, precio: nuevo(v.precio) })) }).eq('id', x.id)));
    setOcupado(false);
    const err = res.find((r) => r.error);
    if (err) return avisar(err.error.message, 'error');
    avisar(`Precios actualizados en ${afectados.length} productos`);
    onListo();
  }

  return (
    <Modal
      titulo="Actualizar precios"
      onClose={onClose}
      pie={<><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn onClick={aplicar} disabled={!p || !afectados.length || ocupado}>{ocupado ? 'Aplicando…' : `Aplicar a ${afectados.length} productos`}</Btn></>}
    >
      <p className="mb-4 text-sm text-on-surface-variant">Sube (o baja, con número negativo) todos los precios de una vez. Útil cuando hay aumento de costos.</p>
      <div className="space-y-4">
        <Campo label="¿Qué productos?">
          <select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="todas">Todo el menú</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Porcentaje">
          <div className="flex gap-2">
            <input className={inputCls + ' font-price text-xl'} type="number" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="Ej: 10" />
            {[5, 10, 15, 20].map((x) => <Btn key={x} variant="ghost" size="sm" onClick={() => setPct(String(x))}>{x}%</Btn>)}
          </div>
        </Campo>
        <Campo label="Redondear a">
          <div className="flex gap-2">
            {[10, 50, 100, 500].map((r) => <Chip key={r} activo={redondeo === r} onClick={() => setRedondeo(r)}>${r}</Chip>)}
          </div>
        </Campo>
        {ejemplo && p !== 0 && (
          <div className="rounded-xl border-2 border-dashed border-secondary bg-surface-container-low p-3 text-sm">
            <p className="mb-1 font-bold">Ejemplo: {ejemplo.nombre}</p>
            {ejemplo.variantes.map((v) => (
              <p key={v.nombre} className="font-price">{v.nombre}: {fmtPrecio(v.precio)} → <b>{fmtPrecio(nuevo(v.precio))}</b></p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
