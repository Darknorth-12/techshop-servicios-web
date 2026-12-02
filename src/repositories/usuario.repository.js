/**
 * Repositorio de usuarios (capa de acceso a datos) — tabla `usuarios`.
 *
 * Hacia el resto de la API cada usuario tiene la forma:
 * { id, usuario, contrasenaHash, rol, fechaRegistro }
 * donde rol es 'cliente' (por defecto) o 'admin'.
 */

/** Pasa una fila de la tabla (nombres_con_guion) al objeto que usa la API (camelCase). */
const aUsuario = (fila) => (fila ? {
  id: fila.id,
  usuario: fila.usuario,
  contrasenaHash: fila.contrasena_hash,
  rol: fila.rol,
  fechaRegistro: fila.fecha_registro,
} : null);

/**
 * @param {import('better-sqlite3').Database} db Conexión abierta con abrirBaseDatos().
 */
const crearRepositorioUsuarios = (db) => {
  const consultas = {
    porUsuario: db.prepare('SELECT * FROM usuarios WHERE minusculas(usuario) = minusculas(?)'),
    porId: db.prepare('SELECT * FROM usuarios WHERE id = ?'),
    insertar: db.prepare(`
      INSERT INTO usuarios (usuario, contrasena_hash, rol, fecha_registro)
      VALUES (@usuario, @contrasenaHash, @rol, @fechaRegistro)`),
  };

  /** Busca por nombre de usuario sin distinguir mayúsculas de minúsculas. */
  const buscarPorUsuario = (usuario) => aUsuario(consultas.porUsuario.get(usuario.trim()));

  const buscarPorId = (id) => aUsuario(consultas.porId.get(id));

  /**
   * Guarda un usuario nuevo; la base de datos le asigna el id.
   * @returns {object} El usuario guardado (incluye el hash de la contraseña).
   */
  const guardar = ({ usuario, contrasenaHash, rol = 'cliente' }) => {
    const nuevo = {
      usuario: usuario.trim(),
      contrasenaHash,
      rol,
      fechaRegistro: new Date().toISOString(),
    };
    const { lastInsertRowid } = consultas.insertar.run(nuevo);
    return { id: Number(lastInsertRowid), ...nuevo };
  };

  return { buscarPorUsuario, buscarPorId, guardar };
};

module.exports = { crearRepositorioUsuarios };
