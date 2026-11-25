// --- Conexao MySQL e auditoria (config/db.js) ---
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'company_storage',
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true
});

function resolverIdUsuario(req) {
  const bruto = req.body?.id_usuario ?? req.headers['x-user-id'];
  const numero = Number(bruto);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

async function registrarLog(idUsuario, operacao, descricao) {
  try {
    await pool.query(
      `INSERT INTO log_sistema (id_usuario, operacao, descricao) VALUES (?, ?, ?)`,
      [idUsuario, operacao, descricao]
    );
  } catch (err) {
    console.error('Falha ao gravar log_sistema:', err.message);
  }
}

module.exports = {
  pool,
  resolverIdUsuario,
  registrarLog
};
// --- Fim config/db.js ---