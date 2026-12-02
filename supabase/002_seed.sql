-- Generado desde Nahitan-burgers/src/lib/menu.js
insert into categorias (id, nombre, orden) values
  ('burgers', 'Burger''s', 1),
  ('zapping', 'Zapping', 2),
  ('milas-lomos', 'Milas y Lomos', 3),
  ('bebidas', 'Bebidas', 4)
on conflict (id) do update set nombre = excluded.nombre, orden = excluded.orden;

insert into productos (id, categoria_id, nombre, descripcion, ingredientes, imagen, variantes, orden) values
  ('nahitan', 'burgers', 'Burger Nahitan', 'Con papas y dip de mayo.', array['Triple cheddar Milkau', 'Medallón 120gr', 'Panceta ahumada', 'Cebolla caramelizada', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":12000},{"nombre":"Doble","precio":14000},{"nombre":"Triple","precio":16000}]'::jsonb, 1),
  ('cheese', 'burgers', 'Burger Cheese', 'Con papas y dip de mayo.', array['Cuádruple cheddar Milkau', 'Medallón 120gr', 'Barbacoa', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":10500},{"nombre":"Doble","precio":12500},{"nombre":"Triple","precio":14500}]'::jsonb, 2),
  ('cheese-onion', 'burgers', 'Burger Cheese Onion', 'Con papas y dip de mayo.', array['Doble cheddar Milkau', 'Medallón 120gr', 'Panceta ahumada', '3 aros de cebolla rebozados', 'Mayo Nahitan']::text[], '/cheese-onion/cheese-onion.jpeg', '[{"nombre":"Simple","precio":13150},{"nombre":"Doble","precio":15150},{"nombre":"Triple","precio":17150}]'::jsonb, 3),
  ('especial', 'burgers', 'Burger Especial', 'Con papas y dip de mayo.', array['Triple queso Dambo La Paulina', 'Medallón 120gr', 'Jamón cocido Lario', 'Lechuga fresca', 'Tomate', 'Huevo', 'Mayo Nahitan']::text[], '/especial/especial.jpeg', '[{"nombre":"Simple","precio":13000},{"nombre":"Doble","precio":15000},{"nombre":"Triple","precio":17000}]'::jsonb, 4),
  ('de-lujo', 'burgers', 'Burger De Lujo', 'Con papas y dip de mayo.', array['Triple cheddar Milkau', 'Medallón 120gr', 'Panceta ahumada', 'Cebolla morada', 'Lechuga fresca', 'Tomate', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":14000},{"nombre":"Doble","precio":16000},{"nombre":"Triple","precio":18000}]'::jsonb, 5),
  ('oklahoma', 'burgers', 'Burger Oklahoma', 'Con papas y dip de mayo.', array['Triple cheddar Milkau', 'Medallón smasheado con cebolla', 'Mayo Nahitan']::text[], '/oklahoma/oklahoma.jpeg', '[{"nombre":"Simple","precio":12000},{"nombre":"Doble","precio":14000},{"nombre":"Triple","precio":16000}]'::jsonb, 6),
  ('roque', 'burgers', 'Burger Roque', 'Con papas y dip de mayo.', array['Medallón 120gr (uno smasheado c/ cebolla y roquefort, otro con Dambo)', 'Panceta ahumada', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Doble","precio":17000},{"nombre":"Triple","precio":19000}]'::jsonb, 7),
  ('crispy', 'burgers', 'Burger Crispy', 'Con papas y dip de mayo.', array['Triple cheddar Milkau', 'Medallón 120gr', 'Panceta ahumada', 'Cebolla crispy', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":12000},{"nombre":"Doble","precio":14000},{"nombre":"Triple","precio":16000}]'::jsonb, 8),
  ('cheta', 'burgers', 'Burger Cheta', 'Con pote y dip de mayo.', array['Doble queso cheddar Milkau', 'Medallón 120gr', 'Lechuga fresca', 'Tomate', 'Huevo', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":15000},{"nombre":"Doble","precio":17000}]'::jsonb, 9),
  ('muzza', 'burgers', 'Burger Muzza', 'Con pote y dip de mayo.', array['Doble queso cheddar Milkau', 'Medallón 120gr', 'Panceta ahumada', 'Bastones de muzzarella', 'Barbacoa', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Doble","precio":15000},{"nombre":"Triple","precio":17000}]'::jsonb, 10),
  ('zapping-especial', 'zapping', 'Zapping Especial', 'Con papas y dip de mayo.', array['Medallón de carne', 'Lechuga fresca', 'Tomate', 'Jamón cocido Lario', 'Queso cremoso', 'Huevo', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":15000},{"nombre":"Doble","precio":19000}]'::jsonb, 11),
  ('zapping-cheddar', 'zapping', 'Zapping Cheddar', 'Con papas y dip de mayo.', array['Medallón de carne', 'Cheddar Milkau', 'Panceta ahumada', 'Cebolla caramelizada', 'Barbacoa', 'Mayo Nahitan']::text[], '/sin-imagen.png', '[{"nombre":"Simple","precio":18500},{"nombre":"Doble","precio":22000}]'::jsonb, 12),
  ('mila-comun', 'milas-lomos', 'Mila Común', 'Con papas fritas y dip de mayo.', array['Mila de nalga', 'Mayo', 'Mostaza', 'Lechuga fresca', 'Tomate']::text[], '/mila-comun/mila-comun.jpeg', '[{"nombre":"Único","precio":15000}]'::jsonb, 13),
  ('mila-especial', 'milas-lomos', 'Mila Especial', 'Con papas fritas y dip de mayo.', array['Mila de nalga', 'Huevo', 'Queso Dambo La Paulina', 'Jamón cocido Lario', 'Lechuga fresca', 'Tomate', 'Mayo', 'Mostaza']::text[], '/mila-especial/mila-especial.jpeg', '[{"nombre":"Único","precio":18000}]'::jsonb, 14),
  ('lomo-especial', 'milas-lomos', 'Lomo Especial', 'Con papas fritas y dip de mayo.', array['Bife de lomo', 'Lechuga fresca', 'Tomate', 'Huevo', 'Queso Dambo La Paulina', 'Jamón cocido Lario', 'Mayo', 'Mostaza']::text[], '/lomo-especial/lomo-especial.jpeg', '[{"nombre":"Único","precio":18000}]'::jsonb, 15),
  ('pepsi', 'bebidas', 'Pepsi', 'Lata 354cc bien fría.', array[]::text[], '/bebidas/pepsi.jpg', '[{"nombre":"Lata","precio":2500}]'::jsonb, 16),
  ('seven-up', 'bebidas', 'Seven Up', 'Lata 354cc bien fría.', array[]::text[], '/bebidas/seven-up.webp', '[{"nombre":"Lata","precio":2500}]'::jsonb, 17),
  ('mirinda', 'bebidas', 'Mirinda', 'Lata 354cc bien fría.', array[]::text[], '/bebidas/mirinda.webp', '[{"nombre":"Lata","precio":2500}]'::jsonb, 18),
  ('secco-pomelo', 'bebidas', 'Secco Pomelo', 'Botella 500cc bien fría.', array[]::text[], '/bebidas/secco-pomelo.png', '[{"nombre":"Botella","precio":1500}]'::jsonb, 19)
on conflict (id) do nothing;

insert into mesas (id, nombre, orden) values
  ('mostrador', 'Mostrador', 0),
  ('1', 'Mesa 1', 1),
  ('2', 'Mesa 2', 2),
  ('3', 'Mesa 3', 3),
  ('4', 'Mesa 4', 4),
  ('5', 'Mesa 5', 5),
  ('6', 'Mesa 6', 6),
  ('7', 'Mesa 7', 7),
  ('8', 'Mesa 8', 8),
  ('9', 'Mesa 9', 9),
  ('10', 'Mesa 10', 10),
  ('11', 'Mesa 11', 11),
  ('12', 'Mesa 12', 12),
  ('13', 'Mesa 13', 13),
  ('14', 'Mesa 14', 14),
  ('15', 'Mesa 15', 15)
on conflict (id) do nothing;
