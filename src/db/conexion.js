/**
 * Conexión a la base de datos SQLite de TechShop.
 *
 * Elegí SQLite porque guarda toda la base en un solo archivo (data/techshop.db):
 * el proyecto se instala con `npm install` y arranca con `npm start`, sin tener
 * que instalar ni encender un servidor de base de datos aparte.
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const RUTA_ESQUEMA = path.join(__dirname, 'esquema.sql');

/**
 * Abre (o crea) la base de datos y se asegura de que existan las tablas.
 * @param {string} rutaArchivo Ruta del archivo .db
 * @returns {import('better-sqlite3').Database}
 */
const abrirBaseDatos = (rutaArchivo) => {
  fs.mkdirSync(path.dirname(rutaArchivo), { recursive: true });
  const db = new Database(rutaArchivo);

  db.pragma('journal_mode = WAL'); // mejor rendimiento al leer y escribir a la vez
  db.pragma('foreign_keys = ON'); // SQLite trae las llaves foráneas apagadas por defecto

  // Para buscar sin importar mayúsculas, también con tildes (Á/á), igual que en JavaScript
  db.function('minusculas', { deterministic: true }, (texto) => (texto === null ? null : String(texto).toLowerCase()));

  db.exec(fs.readFileSync(RUTA_ESQUEMA, 'utf8'));
  return db;
};

module.exports = { abrirBaseDatos };
