/**
 * Repositorio de pedidos (capa de acceso a datos) — tablas `pedidos` y `detalle_pedido`.
 *
 * Hacia el resto de la API cada pedido tiene la forma:
 * { id, usuarioId, items: [{productoId, nombre, precioUnitario, cantidad, subtotal}],
 *   total, estado, fechaCreacion }
 *
 * En la base de datos el pedido se guarda en dos tablas: el encabezado en
 * `pedidos` y un registro por producto en `detalle_pedido`. El nombre y el
 * precio de cada producto se copian (copia histórica), así un cambio posterior
 * en el catálogo no altera los pedidos ya hechos.
 */

/** Une la fila del pedido con sus líneas de detalle. */
const aPedido = (fila, lineas) => (fila ? {
  id: fila.id,
  usuarioId: fila.usuario_id,
  items: lineas.map((linea) => ({
    productoId: linea.producto_id,
    nombre: linea.nombre_producto,
    precioUnitario: linea.precio_unitario,
    cantidad: linea.cantidad,
    subtotal: linea.subtotal,
  })),
  total: fila.total,
  estado: fila.estado,
  fechaCreacion: fila.fecha_creacion,
} : null);

/**
 * @param {import('better-sqlite3').Database} db Conexión abierta con abrirBaseDatos().
 */
const crearRepositorioPedidos = (db) => {
  const consultas = {
    listar: db.prepare(`
      SELECT * FROM pedidos
       WHERE (@usuarioId IS NULL OR usuario_id = @usuarioId)
         AND (@estado IS NULL OR estado = @estado)
       ORDER BY id`),
    porId: db.prepare('SELECT * FROM pedidos WHERE id = ?'),
    detalle: db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ? ORDER BY id'),
    insertar: db.prepare(`
      INSERT INTO pedidos (usuario_id, total, estado, fecha_creacion)
      VALUES (@usuarioId, @total, @estado, @fechaCreacion)`),
    insertarLinea: db.prepare(`
      INSERT INTO detalle_pedido (pedido_id, producto_id, nombre_producto, precio_unitario, cantidad, subtotal)
      VALUES (@pedidoId, @productoId, @nombre, @precioUnitario, @cantidad, @subtotal)`),
    actualizar: db.prepare('UPDATE pedidos SET total = @total, estado = @estado WHERE id = @id'),
  };

  const conDetalle = (fila) => aPedido(fila, fila ? consultas.detalle.all(fila.id) : []);

  /**
   * Lista pedidos, opcionalmente solo los de un usuario y/o con un estado.
   * @param {{usuarioId?: number, estado?: string}} filtros
   */
  const listar = ({ usuarioId, estado } = {}) => consultas.listar
    .all({
      usuarioId: usuarioId === undefined ? null : usuarioId,
      estado: estado === undefined ? null : estado,
    })
    .map(conDetalle);

  const obtenerPorId = (id) => conDetalle(consultas.porId.get(id));

  // Encabezado y detalle se guardan en una transacción: o se guarda todo o nada
  const insertarConDetalle = db.transaction((pedido) => {
    const pedidoId = Number(consultas.insertar.run(pedido).lastInsertRowid);
    pedido.items.forEach((linea) => consultas.insertarLinea.run({ pedidoId, ...linea }));
    return pedidoId;
  });

  /**
   * Inserta (sin id) o actualiza (con id) un pedido.
   * Al actualizar solo cambian el estado y el total: las líneas de un pedido
   * no se modifican después de creado.
   */
  const guardar = (pedido) => {
    if (!pedido.id) {
      return { ...pedido, id: insertarConDetalle(pedido) };
    }

    const { changes } = consultas.actualizar.run(pedido);
    return changes === 0 ? null : pedido;
  };

  return { listar, obtenerPorId, guardar };
};

module.exports = { crearRepositorioPedidos };
