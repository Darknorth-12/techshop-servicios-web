-- ============================================================
-- Base de datos de TechShop (SQLite)
-- Se ejecuta cada vez que arranca el servidor; "IF NOT EXISTS"
-- hace que solo cree lo que falta y nunca borre datos.
-- ============================================================

-- Usuarios de la tienda: clientes y administradores
CREATE TABLE IF NOT EXISTS usuarios (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  contrasena_hash TEXT    NOT NULL,                       -- nunca la contraseña en texto plano (bcrypt)
  rol             TEXT    NOT NULL DEFAULT 'cliente'
                          CHECK (rol IN ('cliente', 'admin')),
  fecha_registro  TEXT    NOT NULL                         -- fecha ISO 8601
);

-- Catálogo de productos
CREATE TABLE IF NOT EXISTS productos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT    NOT NULL,
  descripcion TEXT    NOT NULL DEFAULT '',
  precio      REAL    NOT NULL CHECK (precio > 0),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)
);

-- Pedidos (encabezado): quién compró, total y estado
CREATE TABLE IF NOT EXISTS pedidos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id     INTEGER NOT NULL REFERENCES usuarios (id),
  total          REAL    NOT NULL CHECK (total >= 0),
  estado         TEXT    NOT NULL DEFAULT 'pendiente'
                         CHECK (estado IN ('pendiente', 'enviado', 'entregado', 'cancelado')),
  fecha_creacion TEXT    NOT NULL
);

-- Detalle de cada pedido: un registro por producto comprado.
-- Nombre y precio se copian al momento de la compra para que un cambio
-- posterior en el catálogo no altere los pedidos ya hechos. Por eso
-- producto_id no tiene llave foránea: el producto se puede eliminar del
-- catálogo y el pedido debe seguir mostrando lo que se compró.
CREATE TABLE IF NOT EXISTS detalle_pedido (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id       INTEGER NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  producto_id     INTEGER NOT NULL,
  nombre_producto TEXT    NOT NULL,
  precio_unitario REAL    NOT NULL CHECK (precio_unitario > 0),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  subtotal        REAL    NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS idx_pedidos_usuario ON pedidos (usuario_id);
CREATE INDEX IF NOT EXISTS idx_detalle_pedido ON detalle_pedido (pedido_id);
