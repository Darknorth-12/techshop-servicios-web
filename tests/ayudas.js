/**
 * Funciones de apoyo compartidas por las pruebas de la API.
 *
 * Cada archivo de pruebas levanta su propio servidor en un puerto libre y
 * usa una carpeta temporal con su propia base de datos SQLite, de modo que no
 * tocan los datos reales ni interfieren entre sí.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { crearApp } = require('../src/app');
const { abrirBaseDatos } = require('../src/db/conexion');
const { crearRepositorioUsuarios } = require('../src/repositories/usuario.repository');
const { crearRepositorioProductos } = require('../src/repositories/producto.repository');
const { crearRepositorioPedidos } = require('../src/repositories/pedido.repository');
const { crearServicioAuth } = require('../src/services/auth.service');

const SECRETO_PRUEBAS = 'secreto-solo-para-pruebas';
// Costo bajo de bcrypt para que las pruebas corran rápido
const RONDAS_PRUEBA = 4;

/** Crea una carpeta temporal vacía para la base de datos de prueba. */
const crearCarpetaTemporal = () => fs.mkdtempSync(path.join(os.tmpdir(), 'techshop-'));

/** Ruta de la base de datos de prueba dentro de la carpeta temporal. */
const rutaBaseDatos = (carpeta) => path.join(carpeta, 'techshop.db');

/** Levanta la API sobre la base de datos de la carpeta indicada, en un puerto libre. */
const iniciarServidor = (carpeta) => new Promise((resolve) => {
  const db = abrirBaseDatos(rutaBaseDatos(carpeta));
  const app = crearApp({
    repositorios: {
      usuarios: crearRepositorioUsuarios(db),
      productos: crearRepositorioProductos(db),
      pedidos: crearRepositorioPedidos(db),
    },
    secretoJwt: SECRETO_PRUEBAS,
    rondas: RONDAS_PRUEBA,
  });
  const servidor = app.listen(0, () => resolve(servidor));
});

/**
 * Devuelve una función para llamar a la API:
 *   api(metodo, ruta, cuerpo, token) -> { estado, cuerpo }
 * Si el cuerpo es texto se envía tal cual (sirve para probar JSON mal formado).
 */
const crearCliente = (baseUrl) => async (metodo, ruta, cuerpo, token) => {
  const encabezados = { 'Content-Type': 'application/json' };
  if (token) encabezados.Authorization = `Bearer ${token}`;

  const respuesta = await fetch(`${baseUrl}${ruta}`, {
    method: metodo,
    headers: encabezados,
    body: cuerpo === undefined ? undefined : (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)), // eslint-disable-line no-nested-ternary
  });
  const texto = await respuesta.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch (error) {
    json = null;
  }
  return { estado: respuesta.status, cuerpo: json, texto };
};

/** Registra un cliente, inicia sesión y devuelve su token. */
const registrarYEntrar = async (api, usuario, contrasena = 'Clave1234') => {
  await api('POST', '/api/registro', { usuario, contrasena });
  const { cuerpo } = await api('POST', '/api/login', { usuario, contrasena });
  return cuerpo.token;
};

/**
 * Crea un administrador directamente en la base de datos (como lo hace
 * npm run crear-admin) y devuelve su token.
 */
const crearAdminYEntrar = async (api, carpeta, usuario = 'admin.test', contrasena = 'Admin1234') => {
  const servicio = crearServicioAuth(
    crearRepositorioUsuarios(abrirBaseDatos(rutaBaseDatos(carpeta))),
    RONDAS_PRUEBA,
  );
  await servicio.registrar(usuario, contrasena, 'admin');
  const { cuerpo } = await api('POST', '/api/login', { usuario, contrasena });
  return cuerpo.token;
};

module.exports = {
  SECRETO_PRUEBAS,
  rutaBaseDatos,
  crearCarpetaTemporal,
  iniciarServidor,
  crearCliente,
  registrarYEntrar,
  crearAdminYEntrar,
};
