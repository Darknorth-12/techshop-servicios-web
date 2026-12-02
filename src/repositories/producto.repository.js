/**
 * Repositorio de productos (capa de acceso a datos) — tabla `productos`.
 *
 * Cada producto tiene la forma:
 * { id, nombre, descripcion, precio, stock }
 * (la misma entidad Producto de los módulos Java, Android y web del proyecto).
 */

/**
 * @param {import('better-sqlite3').Database} db Conexión abierta con abrirBaseDatos().
 */
const crearRepositorioProductos = (db) => {
  const COLUMNAS = 'id, nombre, descripcion, precio, stock';
  // La búsqueda es "contiene", sin importar mayúsculas: instr() devuelve 0 si no está
  const FILTRO = "(? = '' OR instr(minusculas(nombre), minusculas(?)) > 0)";

  const consultas = {
    contar: db.prepare(`SELECT COUNT(*) AS total FROM productos WHERE ${FILTRO}`),
    pagina: db.prepare(`SELECT ${COLUMNAS} FROM productos WHERE ${FILTRO} ORDER BY id LIMIT ? OFFSET ?`),
    porId: db.prepare(`SELECT ${COLUMNAS} FROM productos WHERE id = ?`),
    insertar: db.prepare(`
      INSERT INTO productos (nombre, descripcion, precio, stock)
      VALUES (@nombre, @descripcion, @precio, @stock)`),
    actualizar: db.prepare(`
      UPDATE productos
         SET nombre = @nombre, descripcion = @descripcion, precio = @precio, stock = @stock
       WHERE id = @id`),
    eliminar: db.prepare('DELETE FROM productos WHERE id = ?'),
  };

  /**
   * Lista productos con búsqueda por nombre y paginación.
   * @param {{buscar?: string, pagina?: number, limite?: number}} opciones
   * @returns {{total: number, items: object[]}} Total de coincidencias y la página pedida.
   */
  const listar = ({ buscar = '', pagina = 1, limite = 10 } = {}) => {
    const texto = buscar.trim();
    const { total } = consultas.contar.get(texto, texto);
    const items = consultas.pagina.all(texto, texto, limite, (pagina - 1) * limite);
    return { total, items };
  };

  const obtenerPorId = (id) => consultas.porId.get(id) || null;

  /**
   * Inserta (sin id) o actualiza (con id) un producto.
   * @returns {object|null} El producto guardado, o null si el id a actualizar no existe.
   */
  const guardar = (producto) => {
    if (!producto.id) {
      const { lastInsertRowid } = consultas.insertar.run(producto);
      return { ...producto, id: Number(lastInsertRowid) };
    }

    const { changes } = consultas.actualizar.run(producto);
    return changes === 0 ? null : producto;
  };

  /** @returns {boolean} true si el producto existía y fue eliminado. */
  const eliminar = (id) => consultas.eliminar.run(id).changes > 0;

  return {
    listar, obtenerPorId, guardar, eliminar,
  };
};

module.exports = { crearRepositorioProductos };
