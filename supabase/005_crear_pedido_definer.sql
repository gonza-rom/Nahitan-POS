-- El mozo no tiene permiso de UPDATE sobre pedidos, así que crear_pedido no podía
-- guardar el total. La función corre como su dueño y valida el rol ella misma.
alter function crear_pedido(text, jsonb, text) security definer;
alter function crear_pedido(text, jsonb, text) set search_path = public;

-- Corrige pedidos que hayan quedado con total 0.
update pedidos p set total = s.total
from (select pedido_id, sum(precio * cantidad)::int total from pedido_items group by pedido_id) s
where s.pedido_id = p.id and p.total = 0 and s.total > 0;
