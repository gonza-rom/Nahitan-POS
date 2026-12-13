-- Nombre del cliente en el pedido ("Juan", "Chica de rojo"...), para organizar mostrador y mesas.
alter table pedidos add column if not exists cliente text;
-- La venta guarda los nombres de los pedidos que se cobraron, para buscarla en el historial.
alter table cobros add column if not exists cliente text;

-- crear_pedido con nombre opcional (sin p_cliente funciona igual que antes).
drop function if exists crear_pedido(text, jsonb, text);
drop function if exists crear_pedido(text, jsonb, text, text);
create function crear_pedido(p_mesa text, p_items jsonb, p_notas text default null, p_cliente text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint; v_total int := 0; v_cant int; v_precio int; v_variante text; it jsonb; p productos;
begin
  if not es_personal() then raise exception 'Usuario sin permisos'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'El pedido está vacío'; end if;

  insert into pedidos (mesa_id, mozo, notas, cliente)
  values (p_mesa, usuario_actual(), nullif(trim(p_notas), ''), left(nullif(trim(p_cliente), ''), 40))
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

-- Cambiar el nombre de un pedido pendiente: caja/admin cualquiera, el mozo solo los suyos.
create or replace function nombrar_pedido(p_pedido bigint, p_cliente text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_personal() then raise exception 'Usuario sin permisos'; end if;
  update pedidos set cliente = left(nullif(trim(p_cliente), ''), 40)
  where id = p_pedido and estado in ('nuevo', 'en_cocina')
    and (es_caja() or mozo = usuario_actual());
  if not found then raise exception 'No se puede renombrar este pedido (ya se cobró o no es tuyo)'; end if;
end $$;

-- cobrar_mesa: además copia los nombres de los pedidos a la venta.
create or replace function cobrar_mesa(p_mesa text, p_metodo text, p_descuento int default 0, p_paga_con int default null,
                                       p_pedidos bigint[] default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_subtotal int; v_cobro bigint; v_turno bigint; v_cant int; v_cliente text;
begin
  if not es_caja() then raise exception 'Solo caja o administrador pueden cobrar'; end if;
  v_turno := turno_abierto();
  if v_turno is null then raise exception 'Abrí la caja antes de cobrar'; end if;

  perform 1 from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos))
  for update;
  select sum(total), count(*), string_agg(distinct cliente, ', ') into v_subtotal, v_cant, v_cliente from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos));
  if v_subtotal is null then raise exception 'No hay pedidos para cobrar'; end if;
  if p_pedidos is not null and v_cant <> cardinality(array(select distinct unnest(p_pedidos))) then
    raise exception 'Algún pedido ya fue cobrado o anulado. Actualizá la pantalla.';
  end if;
  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then raise exception 'Descuento inválido'; end if;

  insert into cobros (mesa_id, subtotal, descuento, total, metodo_pago, paga_con, cajero, turno_id, cliente)
  values (p_mesa, v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0),
          p_metodo, p_paga_con, usuario_actual(), v_turno, v_cliente)
  returning id into v_cobro;

  update pedidos set estado = 'cobrado', cobro_id = v_cobro
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos));
  return v_cobro;
end $$;

revoke execute on function crear_pedido(text, jsonb, text, text) from public, anon;
grant execute on function crear_pedido(text, jsonb, text, text) to authenticated;
revoke execute on function nombrar_pedido(bigint, text) from public, anon;
grant execute on function nombrar_pedido(bigint, text) to authenticated;
