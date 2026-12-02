/**
 * Punto de entrada: crea los repositorios, la aplicación y pone el servidor
 * a escuchar. Se configura con variables de entorno opcionales:
 *   PORT        -> puerto (por defecto 3000)
 *   DB_FILE     -> archivo de la base de datos SQLite (por defecto ./data/techshop.db)
 *   JWT_SECRET  -> clave para firmar los tokens (OBLIGATORIA en producción)
 *   NODE_ENV    -> 'production' exige definir JWT_SECRET
 */
const path = require('path');
const { crearApp } = require('./app');
const { abrirBaseDatos } = require('./db/conexion');
const { crearRepositorioUsuarios } = require('./repositories/usuario.repository');
const { crearRepositorioProductos } = require('./repositories/producto.repository');
const { crearRepositorioPedidos } = require('./repositories/pedido.repository');

const PUERTO = process.env.PORT || 3000;
const ARCHIVO_BD = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'techshop.db');
const SECRETO_DESARROLLO = 'secreto-solo-para-desarrollo-techshop';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.error('Falta la variable de entorno JWT_SECRET (obligatoria en producción).');
  process.exit(1);
}

const db = abrirBaseDatos(ARCHIVO_BD);

const app = crearApp({
  repositorios: {
    usuarios: crearRepositorioUsuarios(db),
    productos: crearRepositorioProductos(db),
    pedidos: crearRepositorioPedidos(db),
  },
  secretoJwt: process.env.JWT_SECRET || SECRETO_DESARROLLO,
});

app.listen(PUERTO, () => {
  console.log(`Servicios web TechShop escuchando en http://localhost:${PUERTO}`);
  console.log(`Documentación interactiva en http://localhost:${PUERTO}/api/docs`);
  console.log(`Base de datos SQLite: ${ARCHIVO_BD}`);
});
