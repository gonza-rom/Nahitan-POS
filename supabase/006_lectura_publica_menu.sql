-- La web pública (sin login) necesita leer el menú para mostrarlo a los clientes.
-- Solo lectura, y solo de categorias/productos (nada de mesas, pedidos, cobros).
-- Los productos pausados (activo = false) no se muestran en la web.
grant select on categorias, productos to anon;

drop policy if exists "web lee categorias" on categorias;
create policy "web lee categorias" on categorias for select to anon using (true);

drop policy if exists "web lee productos" on productos;
create policy "web lee productos" on productos for select to anon using (activo);
