-- Cobrar solo algunos pedidos de una mesa (ej. cada pedido del Mostrador por separado,
-- o dividir la cuenta de una mesa). Sin p_pedidos se cobra toda la mesa, como antes.
drop function if exists cobrar_mesa(text, text, int, int);
drop function if exists cobrar_mesa(text, text, int, int, bigint[]);

create function cobrar_mesa(p_mesa text, p_metodo text, p_descuento int default 0, p_paga_con int default null,
                            p_pedidos bigint[] default null)
returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_subtotal int; v_cobro bigint; v_turno bigint; v_cant int;
begin
  if not es_caja() then raise exception 'Solo caja o administrador pueden cobrar'; end if;
  v_turno := turno_abierto();
  if v_turno is null then raise exception 'Abrí la caja antes de cobrar'; end if;

  perform 1 from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos))
  for update;
  select sum(total), count(*) into v_subtotal, v_cant from pedidos
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos));
  if v_subtotal is null then raise exception 'No hay pedidos para cobrar'; end if;
  if p_pedidos is not null and v_cant <> cardinality(array(select distinct unnest(p_pedidos))) then
    raise exception 'Algún pedido ya fue cobrado o anulado. Actualizá la pantalla.';
  end if;
  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then raise exception 'Descuento inválido'; end if;

  insert into cobros (mesa_id, subtotal, descuento, total, metodo_pago, paga_con, cajero, turno_id)
  values (p_mesa, v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0),
          p_metodo, p_paga_con, usuario_actual(), v_turno)
  returning id into v_cobro;

  update pedidos set estado = 'cobrado', cobro_id = v_cobro
  where mesa_id = p_mesa and estado in ('nuevo', 'en_cocina') and (p_pedidos is null or id = any(p_pedidos));
  return v_cobro;
end $$;

revoke execute on function cobrar_mesa(text, text, int, int, bigint[]) from public, anon;
grant execute on function cobrar_mesa(text, text, int, int, bigint[]) to authenticated;
