-- Esquema del POS Nahitan
-- Flujo: el mozo crea un pedido para una mesa -> la caja lo ve en tiempo real,
-- imprime la comanda (estado en_cocina) -> al final se cobra la mesa (estado cobrado).

create table if not exists categorias (
  id     text primary key,
  nombre text not null,
  orden  int  not null default 0
);

create table if not exists productos (
  id           text primary key,
  categoria_id text not null references categorias(id),
  nombre       text not null,
  descripcion  text,
  ingredientes text[] not null default '{}',
  imagen       text,
  variantes    jsonb not null,           -- [{"nombre":"Simple","precio":12000}, ...]
  activo       boolean not null default true,
  orden        int not null default 0
);

create table if not exists mesas (
  id     text primary key,
  nombre text not null,
  orden  int  not null default 0,
  activa boolean not null default true
);

create table if not exists cobros (
  id          bigint generated always as identity primary key,
  mesa_id     text not null references mesas(id),
  subtotal    int  not null,
  descuento   int  not null default 0,
  total       int  not null,
  metodo_pago text not null,
  paga_con    int,
  cajero      text,
  creado_at   timestamptz not null default now()
);

create table if not exists pedidos (
  id                 bigint generated always as identity primary key,
  mesa_id            text not null references mesas(id),
  mozo               text,
  notas              text,
  estado             text not null default 'nuevo'
                     check (estado in ('nuevo', 'en_cocina', 'cobrado', 'anulado')),
  total              int not null default 0,
  creado_at          timestamptz not null default now(),
  comanda_impresa_at timestamptz,
  cobro_id           bigint references cobros(id)
);
create index if not exists pedidos_abiertos_idx on pedidos (mesa_id) where estado in ('nuevo', 'en_cocina');

create table if not exists pedido_items (
  id          bigint generated always as identity primary key,
  pedido_id   bigint not null references pedidos(id) on delete cascade,
  producto_id text references productos(id),
  nombre      text not null,
  variante    text,                       -- null si el producto tiene un solo precio
  precio      int  not null,
  cantidad    int  not null check (cantidad > 0),
  notas       text
);
create index if not exists pedido_items_pedido_idx on pedido_items (pedido_id);

-- Seguridad: solo usuarios logueados (personal del local) acceden.
alter table categorias   enable row level security;
alter table productos    enable row level security;
alter table mesas        enable row level security;
alter table cobros       enable row level security;
alter table pedidos      enable row level security;
alter table pedido_items enable row level security;

do $$
declare t text;
begin
  foreach t in array array['categorias','productos','mesas','cobros','pedidos','pedido_items'] loop
    execute format('drop policy if exists personal on %I', t);
    execute format('create policy personal on %I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
grant usage on schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tiempo real: la caja escucha los pedidos nuevos.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'pedidos') then
    alter publication supabase_realtime add table pedidos;
  end if;
end $$;

-- Nombre del usuario logueado (metadata "nombre" o la parte antes de la @).
create or replace function usuario_actual() returns text
language sql stable as $$
  select coalesce(auth.jwt() -> 'user_metadata' ->> 'nombre', split_part(auth.jwt() ->> 'email', '@', 1));
$$;

-- Crea un pedido con sus ítems. Los precios se toman de la base, no del celular.
-- p_items: [{"producto_id":"nahitan","variante":"Doble","cantidad":2,"notas":"sin cebolla"}]
create or replace function crear_pedido(p_mesa text, p_items jsonb, p_notas text default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  v_id bigint;
  v_total int := 0;
  v_cant int;
  v_precio int;
  v_variante text;
  it jsonb;
  p productos;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido está vacío';
  end if;

  insert into pedidos (mesa_id, mozo, notas)
  values (p_mesa, usuario_actual(), nullif(trim(p_notas), ''))
  returning id into v_id;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from productos where id = it ->> 'producto_id' and activo;
    if not found then
      raise exception 'Producto no disponible: %', it ->> 'producto_id';
    end if;

    v_cant := (it ->> 'cantidad')::int;
    if v_cant is null or v_cant < 1 then
      raise exception 'Cantidad inválida para %', p.nombre;
    end if;

    v_precio := null;
    if jsonb_array_length(p.variantes) = 1 then
      v_variante := null;
      v_precio := (p.variantes -> 0 ->> 'precio')::int;
    else
      v_variante := it ->> 'variante';
      select (v ->> 'precio')::int into v_precio
      from jsonb_array_elements(p.variantes) v where v ->> 'nombre' = v_variante;
    end if;
    if v_precio is null then
      raise exception 'Elegí la variante de %', p.nombre;
    end if;

    insert into pedido_items (pedido_id, producto_id, nombre, variante, precio, cantidad, notas)
    values (v_id, p.id, p.nombre, v_variante, v_precio, v_cant, nullif(trim(it ->> 'notas'), ''));
    v_total := v_total + v_precio * v_cant;
  end loop;

  update pedidos set total = v_total where id = v_id;
  return v_id;
end $$;

-- Cobra todos los pedidos abiertos de una mesa y devuelve el id del cobro.
create or replace function cobrar_mesa(p_mesa text, p_metodo text, p_descuento int default 0, p_paga_con int default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  v_subtotal int;
  v_cobro bigint;
begin
  perform 1 from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina')
  for update;

  select sum(total) into v_subtotal from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina');

  if v_subtotal is null then
    raise exception 'La mesa no tiene pedidos para cobrar';
  end if;
  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then
    raise exception 'Descuento inválido';
  end if;

  insert into cobros (mesa_id, subtotal, descuento, total, metodo_pago, paga_con, cajero)
  values (p_mesa, v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0),
          p_metodo, p_paga_con, usuario_actual())
  returning id into v_cobro;

  update pedidos set estado = 'cobrado', cobro_id = v_cobro
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina');

  return v_cobro;
end $$;

revoke execute on function crear_pedido(text, jsonb, text) from public, anon;
revoke execute on function cobrar_mesa(text, text, int, int) from public, anon;
grant execute on function crear_pedido(text, jsonb, text) to authenticated;
grant execute on function cobrar_mesa(text, text, int, int) to authenticated;
