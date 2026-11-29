// --- Rotas de categorias (routes/categorias.routes.js) ---
const { Router } = require('express');
const { pool, resolverIdUsuario, registrarLog } = require('../config/db');

const router = Router();

// GET /api/categorias - Lista categorias para o <select> do front-end
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id_categoria, nome
      FROM categoria
      ORDER BY nome ASC
    `);
    return res.json(rows);
  } catch (error) {
    console.error('Erro ao buscar categorias:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar categorias.' });
  }
});

// POST /api/categorias - Cadastra nova categoria (Gerente / Supervisor)
router.post('/', async (req, res) => {
  const nome = String(req.body?.nome || '').trim();
  const idUsuario = resolverIdUsuario(req);

  if (!nome) {
    return res.status(400).json({ error: 'O nome da categoria é obrigatório.' });
  }

  try {
    const [existente] = await pool.query(
      `SELECT id_categoria FROM categoria WHERE LOWER(nome) = LOWER(?)`,
      [nome]
    );

    if (existente.length > 0) {
      return res.status(409).json({ error: 'Já existe uma categoria com esse nome.' });
    }

    const [result] = await pool.query(
      `INSERT INTO categoria (nome) VALUES (?)`,
      [nome]
    );

    await registrarLog(
      idUsuario,
      'CATEGORIA_CRIADA',
      `Categoria #${result.insertId} (${nome}) cadastrada`
    );

    return res.status(201).json({
      id_categoria: result.insertId,
      nome
    });
  } catch (error) {
    console.error('Erro ao criar categoria:', error);
    return res.status(500).json({ error: 'Erro interno ao criar categoria.' });
  }
});

module.exports = router;
// --- Fim routes/categorias.routes.js ---