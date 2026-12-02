/**
 * Pasa los datos de la versión anterior (archivos JSON) a la base de datos SQLite.
 *
 * Antes TechShop guardaba todo en data/usuarios.json, data/productos.json y
 * data/pedidos.json. Este script los lee y los inserta en data/techshop.db
 * conservando los mismos id, para que los usuarios, productos y pedidos que ya
 * existían sigan funcionando igual.
 *
 *   npm run migrar-datos
 *
 * Solo se ejecuta una vez: si la base de datos ya tiene datos, no hace nada.
 */
const fs = require('fs');
const path = require('path');
const { abrirBaseDatos } = require('../src/db/conexion');

const carpeta = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const archivoBd = process.env.DB_FILE || path.join(carpeta, 'techshop.db');

/** Lee un archivo JSON de la versión anterior; si no existe devuelve []. */
const leerJson = (nombre) => {
  const ruta = path.join(carpeta, nombre);
  if (!fs.existsSync(ruta)) return [];
  return JSON.parse(fs.readFileSync(ruta, 'utf8'));
};

const usuarios = leerJson('usuarios.json');
const productos = leerJson('productos.json');
const pedidos = leerJson('pedidos.json');

const db = abrirBaseDatos(archivoBd);
const yaTieneDatos = ['usuarios', 'productos', 'pedidos']
  .some((tabla) => db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get().n > 0);

if (yaTieneDatos) {
  console.log('La base de datos ya tiene información; no se migró nada para no duplicarla.');
  process.exit(0);
}

const insertarUsuario = db.prepare(`
  INSERT INTO usuarios (id, usuario, contrasena_hash, rol, fecha_registro)
  VALUES (@id, @usuario, @contrasenaHash, @rol, @fechaRegistro)`);
const insertarProducto = db.prepare(`
  INSERT INTO productos (id, nombre, descripcion, precio, stock)
  VALUES (@id, @nombre, @descripcion, @precio, @stock)`);
const insertarPedido = db.prepare(`
  INSERT INTO pedidos (id, usuario_id, total, estado, fecha_creacion)
  VALUES (@id, @usuarioId, @total, @estado, @fechaCreacion)`);
const insertarLinea = db.prepare(`
  INSERT INTO detalle_pedido (pedido_id, producto_id, nombre_producto, precio_unitario, cantidad, subtotal)
  VALUES (@pedidoId, @productoId, @nombre, @precioUnitario, @cantidad, @subtotal)`);

// Todo en una transacción: si algo falla, la base queda como estaba
const migrar = db.transaction(() => {
  usuarios.forEach((u) => insertarUsuario.run({ rol: 'cliente', ...u }));
  productos.forEach((p) => insertarProducto.run({ descripcion: '', ...p }));
  pedidos.forEach((pedido) => {
    insertarPedido.run(pedido);
    pedido.items.forEach((linea) => insertarLinea.run({ pedidoId: pedido.id, ...linea }));
  });
});

migrar();
console.log(`Migración terminada: ${usuarios.length} usuarios, ${productos.length} productos y ${pedidos.length} pedidos.`);
console.log(`Base de datos: ${archivoBd}`);
console.log('Los archivos JSON anteriores no se borraron; puede guardarlos como respaldo.');
