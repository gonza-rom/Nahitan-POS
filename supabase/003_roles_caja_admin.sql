-- Roles (admin / cajero / mozo), turnos de caja con cierre, anulación de ventas,
-- estadísticas, edición del menú y gestión de empleados.

-- ============================================================ Perfiles y roles
create table if not exists perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  usuario   text not null unique,
  nombre    text not null,
  rol       text not null check (rol in ('admin', 'cajero', 'mozo')),
  activo    boolean not null default true,
  creado_at timestamptz not null default now()
);

-- Usuarios ya existentes: "caja" queda como cajero, el resto como mozo.
insert into perfiles (id, usuario, nombre, rol)
select u.id,
       split_part(u.email, '@', 1),
       coalesce(u.raw_user_meta_data ->> 'nombre', split_part(u.email, '@', 1)),
       case when split_part(u.email, '@', 1) = 'caja' then 'cajero' else 'mozo' end
from auth.users u
where u.email like '%@nahitan.local'
on conflict (id) do nothing;

create or replace function mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo;
$$;

create or replace function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() = 'admin', false);
$$;

create or replace function es_caja() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() in ('admin', 'cajero'), false);
$$;

create or replace function es_personal() returns boolean
language sql stable security definer set search_path = public as $$
  select mi_rol() is not null;
$$;

create or replace function usuario_actual() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nombre from perfiles where id = auth.uid()),
                  split_part(auth.jwt() ->> 'email', '@', 1));
$$;

-- ============================================================ Turnos de caja
create table if not exists turnos_caja (
  id                bigint generated always as identity primary key,
  abierto_por       text not null,
  abierto_at        timestamptz not null default now(),
  monto_inicial     int not null default 0 check (monto_inicial >= 0),
  cerrado_por       text,
  cerrado_at        timestamptz,
  efectivo_esperado int,
  efectivo_contado  int,
  diferencia        int,
  resumen           jsonb,
  notas             text
);
-- Una sola caja abierta a la vez.
create unique index if not exists turnos_caja_uno_abierto on turnos_caja ((true)) where cerrado_at is null;

create table if not exists movimientos_caja (
  id        bigint generated always as identity primary key,
  turno_id  bigint not null references turnos_caja(id),
  tipo      text not null check (tipo in ('ingreso', 'egreso')),
  monto     int not null check (monto > 0),
  motivo    text not null,
  usuario   text,
  creado_at timestamptz not null default now()
);

alter table cobros add column if not exists turno_id     bigint references turnos_caja(id);
alter table cobros add column if not exists anulado_at   timestamptz;
alter table cobros add column if not exists anulado_por  text;
alter table cobros add column if not exists motivo_anulacion text;
alter table pedidos add column if not exists motivo_anulacion text;
create index if not exists cobros_fecha_idx on cobros (creado_at);
create index if not exists cobros_turno_idx on cobros (turno_id);

-- Borrar un producto del menú no rompe el historial (las ventas guardan el nombre).
alter table pedido_items drop constraint if exists pedido_items_producto_id_fkey;
alter table pedido_items add constraint pedido_items_producto_id_fkey
  foreign key (producto_id) references productos(id) on delete set null;

-- ============================================================ Permisos (RLS)
alter table perfiles         enable row level security;
alter table turnos_caja      enable row level security;
alter table movimientos_caja enable row level security;

do $$
declare t text;
begin
  foreach t in array array['categorias','productos','mesas','cobros','pedidos','pedido_items',
                           'perfiles','turnos_caja','movimientos_caja'] loop
    execute format('drop policy if exists personal on %I', t);
    execute format('drop policy if exists leer on %I', t);
    execute format('drop policy if exists crear on %I', t);
    execute format('drop policy if exists editar on %I', t);
    execute format('drop policy if exists borrar on %I', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;

-- Menú y mesas: todo el personal lee, solo admin modifica.
create policy leer   on categorias for select to authenticated using (es_personal());
create policy crear  on categorias for insert to authenticated with check (es_admin());
create policy editar on categorias for update to authenticated using (es_admin());
create policy borrar on categorias for delete to authenticated using (es_admin());
create policy leer   on productos  for select to authenticated using (es_personal());
create policy crear  on productos  for insert to authenticated with check (es_admin());
create policy editar on productos  for update to authenticated using (es_admin());
create policy borrar on productos  for delete to authenticated using (es_admin());
create policy leer   on mesas      for select to authenticated using (es_personal());
create policy crear  on mesas      for insert to authenticated with check (es_admin());
create policy editar on mesas      for update to authenticated using (es_admin());
create policy borrar on mesas      for delete to authenticated using (es_admin());

-- Pedidos: todos los ven (el mozo ve sus mesas); caja/admin los actualizan; solo admin borra.
create policy leer   on pedidos      for select to authenticated using (es_personal());
create policy crear  on pedidos      for insert to authenticated with check (es_personal());
create policy editar on pedidos      for update to authenticated using (es_caja());
create policy borrar on pedidos      for delete to authenticated using (es_admin());
create policy leer   on pedido_items for select to authenticated using (es_personal());
create policy crear  on pedido_items for insert to authenticated with check (es_personal());
create policy editar on pedido_items for update to authenticated using (es_admin());
create policy borrar on pedido_items for delete to authenticated using (es_admin());

-- Ventas: caja y admin las ven; se crean por cobrar_mesa; solo admin anula o borra.
create policy leer   on cobros for select to authenticated using (es_caja());
create policy editar on cobros for update to authenticated using (es_admin());
create policy borrar on cobros for delete to authenticated using (es_admin());

-- Caja: cajero y admin.
create policy leer  on turnos_caja      for select to authenticated using (es_caja());
create policy leer  on movimientos_caja for select to authenticated using (es_caja());
create policy crear on movimientos_caja for insert to authenticated with check (es_caja());

-- Perfiles: cada uno ve el suyo; admin ve todos. Se modifican solo por funciones de admin.
create policy leer on perfiles for select to authenticated using (id = auth.uid() or es_admin());

-- Tiempo real para la caja.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'cobros') then
    alter publication supabase_realtime add table cobros;
  end if;
end $$;

-- ============================================================ Pedidos
create or replace function crear_pedido(p_mesa text, p_items jsonb, p_notas text default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  v_id bigint; v_total int := 0; v_cant int; v_precio int; v_variante text; it jsonb; p productos;
begin
  if not es_personal() then raise exception 'Usuario sin permisos'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'El pedido está vacío'; end if;

  insert into pedidos (mesa_id, mozo, notas)
  values (p_mesa, usuario_actual(), nullif(trim(p_notas), ''))
  returning id into v_id;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from productos where id = it ->> 'producto_id' and activo;
    if not found then raise exception 'Producto no disponible: %', it ->> 'producto_id'; end if;
    v_cant := (it ->> 'cantidad')::int;
    if v_cant is null or v_cant < 1 then raise exception 'Cantidad inválida para %', p.nombre; end if;
    v_precio := null;
    if jsonb_array_length(p.variantes) = 1 then
      v_variante := null;
      v_precio := (p.variantes -> 0 ->> 'precio')::int;
    else
      v_variante := it ->> 'variante';
      select (v ->> 'precio')::int into v_precio
      from jsonb_array_elements(p.variantes) v where v ->> 'nombre' = v_variante;
    end if;
    if v_precio is null then raise exception 'Elegí la variante de %', p.nombre; end if;
    insert into pedido_items (pedido_id, producto_id, nombre, variante, precio, cantidad, notas)
    values (v_id, p.id, p.nombre, v_variante, v_precio, v_cant, nullif(trim(it ->> 'notas'), ''));
    v_total := v_total + v_precio * v_cant;
  end loop;

  update pedidos set total = v_total where id = v_id;
  return v_id;
end $$;

create or replace function anular_pedido(p_pedido bigint, p_motivo text)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not es_caja() then raise exception 'Solo caja o administrador pueden anular pedidos'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indicá el motivo'; end if;
  update pedidos set estado = 'anulado', motivo_anulacion = trim(p_motivo) || ' (' || usuario_actual() || ')'
  where id = p_pedido and estado in ('nuevo', 'en_cocina');
  if not found then raise exception 'El pedido ya fue cobrado o anulado'; end if;
end $$;

-- ============================================================ Caja
create or replace function turno_abierto() returns bigint
language sql stable security invoker set search_path = public as $$
  select id from turnos_caja where cerrado_at is null;
$$;

create or replace function abrir_caja(p_monto_inicial int)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_id bigint;
begin
  if not es_caja() then raise exception 'Solo caja o administrador pueden abrir la caja'; end if;
  if turno_abierto() is not null then raise exception 'Ya hay una caja abierta'; end if;
  insert into turnos_caja (abierto_por, monto_inicial) values (usuario_actual(), coalesce(p_monto_inicial, 0))
  returning id into v_id;
  return v_id;
end $$;

create or replace function registrar_movimiento(p_tipo text, p_monto int, p_motivo text)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_turno bigint; v_id bigint;
begin
  if not es_caja() then raise exception 'Sin permisos'; end if;
  v_turno := turno_abierto();
  if v_turno is null then raise exception 'La caja está cerrada'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indicá el motivo'; end if;
  insert into movimientos_caja (turno_id, tipo, monto, motivo, usuario)
  values (v_turno, p_tipo, p_monto, trim(p_motivo), usuario_actual()) returning id into v_id;
  return v_id;
end $$;

-- Resumen de un turno: ventas por medio de pago, movimientos y efectivo esperado.
create or replace function resumen_turno(p_turno bigint)
returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare t turnos_caja; v jsonb;
begin
  if not es_caja() then raise exception 'Sin permisos'; end if;
  select * into t from turnos_caja where id = p_turno;
  if not found then raise exception 'Turno inexistente'; end if;
  with c as (select * from cobros where turno_id = p_turno and anulado_at is null),
  m as (select * from movimientos_caja where turno_id = p_turno)
  select jsonb_build_object(
    'turno', p_turno,
    'abierto_por', t.abierto_por,
    'abierto_at', t.abierto_at,
    'cerrado_por', t.cerrado_por,
    'cerrado_at', t.cerrado_at,
    'monto_inicial', t.monto_inicial,
    'ventas_total', coalesce((select sum(total) from c), 0),
    'ventas_cantidad', (select count(*) from c),
    'descuentos', coalesce((select sum(descuento) from c), 0),
    'anuladas', (select count(*) from cobros where turno_id = p_turno and anulado_at is not null),
    'por_metodo', coalesce((select jsonb_agg(jsonb_build_object('metodo', metodo_pago, 'total', s, 'cantidad', n) order by s desc)
                            from (select metodo_pago, sum(total) s, count(*) n from c group by metodo_pago) x), '[]'),
    'ingresos', coalesce((select sum(monto) from m where tipo = 'ingreso'), 0),
    'egresos', coalesce((select sum(monto) from m where tipo = 'egreso'), 0),
    'movimientos', coalesce((select jsonb_agg(to_jsonb(m) order by creado_at) from m), '[]'),
    'efectivo_ventas', coalesce((select sum(total) from c where metodo_pago = 'Efectivo'), 0)
  ) into v;
  v := v || jsonb_build_object('efectivo_esperado',
         t.monto_inicial + (v ->> 'efectivo_ventas')::int + (v ->> 'ingresos')::int - (v ->> 'egresos')::int);
  return v;
end $$;

create or replace function cerrar_caja(p_efectivo_contado int, p_notas text default null)
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_turno bigint; v jsonb; v_esperado int;
begin
  if not es_caja() then raise exception 'Sin permisos'; end if;
  v_turno := turno_abierto();
  if v_turno is null then raise exception 'No hay caja abierta'; end if;
  if exists (select 1 from pedidos where estado in ('nuevo', 'en_cocina')) then
    raise exception 'Hay mesas sin cobrar. Cobralas o anulá los pedidos antes de cerrar.';
  end if;
  v := resumen_turno(v_turno);
  v_esperado := (v ->> 'efectivo_esperado')::int;
  update turnos_caja set
    cerrado_por = usuario_actual(), cerrado_at = now(),
    efectivo_esperado = v_esperado, efectivo_contado = p_efectivo_contado,
    diferencia = p_efectivo_contado - v_esperado, resumen = v, notas = nullif(trim(p_notas), '')
  where id = v_turno;
  return resumen_turno(v_turno) || jsonb_build_object(
    'efectivo_contado', p_efectivo_contado, 'diferencia', p_efectivo_contado - v_esperado, 'notas', p_notas);
end $$;

-- Cobrar ahora exige caja abierta y registra el turno.
drop function if exists cobrar_mesa(text, text, int, int);
create or replace function cobrar_mesa(p_mesa text, p_metodo text, p_descuento int default 0, p_paga_con int default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_subtotal int; v_cobro bigint; v_turno bigint;
begin
  if not es_caja() then raise exception 'Solo caja o administrador pueden cobrar'; end if;
  v_turno := turno_abierto();
  if v_turno is null then raise exception 'Abrí la caja antes de cobrar'; end if;

  perform 1 from pedidos where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') for update;
  select sum(total) into v_subtotal from pedidos where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina');
  if v_subtotal is null then raise exception 'La mesa no tiene pedidos para cobrar'; end if;
  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then raise exception 'Descuento inválido'; end if;

  insert into cobros (mesa_id, subtotal, descuento, total, metodo_pago, paga_con, cajero, turno_id)
  values (p_mesa, v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0),
          p_metodo, p_paga_con, usuario_actual(), v_turno)
  returning id into v_cobro;

  update pedidos set estado = 'cobrado', cobro_id = v_cobro
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina');
  return v_cobro;
end $$;

create or replace function anular_cobro(p_cobro bigint, p_motivo text)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo el administrador puede anular ventas'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indicá el motivo'; end if;
  update cobros set anulado_at = now(), anulado_por = usuario_actual(), motivo_anulacion = trim(p_motivo)
  where id = p_cobro and anulado_at is null;
  if not found then raise exception 'La venta no existe o ya estaba anulada'; end if;
end $$;

-- ============================================================ Estadísticas (solo admin)
create or replace function estadisticas(p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare v jsonb;
begin
  if not es_admin() then raise exception 'Solo administrador'; end if;
  with c as (
    select *, creado_at at time zone 'America/Argentina/Buenos_Aires' as local
    from cobros where creado_at >= p_desde and creado_at < p_hasta and anulado_at is null
  ),
  it as (
    select i.*, p.mozo, pr.categoria_id
    from pedido_items i
    join pedidos p on p.id = i.pedido_id
    join c on c.id = p.cobro_id
    left join productos pr on pr.id = i.producto_id
  )
  select jsonb_build_object(
    'ventas', coalesce((select sum(total) from c), 0),
    'tickets', (select count(*) from c),
    'descuentos', coalesce((select sum(descuento) from c), 0),
    'unidades', coalesce((select sum(cantidad) from it), 0),
    'anuladas', (select count(*) from cobros where creado_at >= p_desde and creado_at < p_hasta and anulado_at is not null),
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'total', s, 'tickets', n) order by d)
       from (select local::date d, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', h, 'total', s, 'tickets', n) order by h)
       from (select extract(hour from local)::int h, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_dia_semana', coalesce((select jsonb_agg(jsonb_build_object('dow', d, 'total', s, 'tickets', n) order by d)
       from (select extract(isodow from local)::int d, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_metodo', coalesce((select jsonb_agg(jsonb_build_object('metodo', metodo_pago, 'total', s, 'tickets', n) order by s desc)
       from (select metodo_pago, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_mesa', coalesce((select jsonb_agg(jsonb_build_object('mesa', mesa_id, 'total', s, 'tickets', n) order by s desc)
       from (select mesa_id, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_cajero', coalesce((select jsonb_agg(jsonb_build_object('nombre', cajero, 'total', s, 'tickets', n) order by s desc)
       from (select cajero, sum(total) s, count(*) n from c group by 1) x), '[]'),
    'por_mozo', coalesce((select jsonb_agg(jsonb_build_object('nombre', mozo, 'total', s, 'unidades', u) order by s desc)
       from (select coalesce(mozo, '-') mozo, sum(precio * cantidad) s, sum(cantidad) u from it group by 1) x), '[]'),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('nombre', n, 'cantidad', q, 'total', s) order by q desc, s desc)
       from (select nombre || coalesce(' ' || variante, '') n, sum(cantidad) q, sum(precio * cantidad) s from it group by 1) x), '[]'),
    'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', coalesce(cat.nombre, 'Sin categoría'), 'cantidad', q, 'total', s) order by s desc)
       from (select categoria_id, sum(cantidad) q, sum(precio * cantidad) s from it group by 1) x
       left join categorias cat on cat.id = x.categoria_id), '[]')
  ) into v;
  return v;
end $$;

-- ============================================================ Empleados (solo admin)
create or replace function admin_crear_usuario(p_usuario text, p_password text, p_nombre text, p_rol text)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid := gen_random_uuid(); v_email text;
begin
  if not es_admin() then raise exception 'Solo administrador'; end if;
  p_usuario := lower(trim(p_usuario));
  if p_usuario !~ '^[a-z0-9._-]{2,30}$' then raise exception 'Usuario inválido: usá letras, números, punto o guion (sin espacios)'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
  if p_rol not in ('admin', 'cajero', 'mozo') then raise exception 'Rol inválido'; end if;
  v_email := p_usuario || '@nahitan.local';
  if exists (select 1 from auth.users where email = v_email) then raise exception 'Ese usuario ya existe'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
    jsonb_build_object('nombre', trim(p_nombre)), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  insert into perfiles (id, usuario, nombre, rol) values (v_id, p_usuario, trim(p_nombre), p_rol);
  return v_id;
end $$;

create or replace function admin_actualizar_usuario(p_id uuid, p_nombre text, p_rol text, p_activo boolean, p_password text default null)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not es_admin() then raise exception 'Solo administrador'; end if;
  if p_id = auth.uid() and (p_rol <> 'admin' or not p_activo) then
    raise exception 'No podés quitarte el rol de administrador ni desactivarte a vos mismo';
  end if;
  if p_rol not in ('admin', 'cajero', 'mozo') then raise exception 'Rol inválido'; end if;
  update perfiles set nombre = trim(p_nombre), rol = p_rol, activo = p_activo where id = p_id;
  if not found then raise exception 'Usuario inexistente'; end if;
  update auth.users set
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || jsonb_build_object('nombre', trim(p_nombre)),
    banned_until = case when p_activo then null else 'infinity'::timestamptz end,
    updated_at = now()
  where id = p_id;
  if coalesce(p_password, '') <> '' then
    if length(p_password) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
    update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')) where id = p_id;
  end if;
end $$;

-- ============================================================ Imágenes del menú
insert into storage.buckets (id, name, public) values ('productos', 'productos', true)
on conflict (id) do nothing;
drop policy if exists "productos admin sube" on storage.objects;
drop policy if exists "productos admin edita" on storage.objects;
drop policy if exists "productos admin borra" on storage.objects;
create policy "productos admin sube"  on storage.objects for insert to authenticated with check (bucket_id = 'productos' and public.es_admin());
create policy "productos admin edita" on storage.objects for update to authenticated using (bucket_id = 'productos' and public.es_admin());
create policy "productos admin borra" on storage.objects for delete to authenticated using (bucket_id = 'productos' and public.es_admin());

-- ============================================================ Ejecutar funciones
do $$
declare f text;
begin
  foreach f in array array[
    'crear_pedido(text, jsonb, text)', 'anular_pedido(bigint, text)', 'turno_abierto()', 'abrir_caja(int)',
    'registrar_movimiento(text, int, text)', 'resumen_turno(bigint)', 'cerrar_caja(int, text)',
    'cobrar_mesa(text, text, int, int)', 'anular_cobro(bigint, text)', 'estadisticas(timestamptz, timestamptz)',
    'admin_crear_usuario(text, text, text, text)', 'admin_actualizar_usuario(uuid, text, text, boolean, text)',
    'mi_rol()', 'es_admin()', 'es_caja()', 'es_personal()', 'usuario_actual()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
