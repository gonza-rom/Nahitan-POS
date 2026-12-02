-- Faltaban permisos de escritura para abrir/cerrar caja y registrar ventas.
drop policy if exists crear on turnos_caja;
drop policy if exists editar on turnos_caja;
drop policy if exists crear on cobros;
create policy crear  on turnos_caja for insert to authenticated with check (es_caja());
create policy editar on turnos_caja for update to authenticated using (es_caja());
create policy crear  on cobros      for insert to authenticated with check (es_caja());
