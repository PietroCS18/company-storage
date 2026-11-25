// --- Controller de autenticacao (controllers/auth.controller.js) ---
const bcrypt = require('bcryptjs');
const { pool, registrarLog } = require('../config/db');

async function login(req, res) {
  const { login: loginUsuario, senha } = req.body;

  if (!loginUsuario || typeof loginUsuario !== 'string' || !loginUsuario.trim()) {
    return res.status(400).json({ erro: 'O campo login é obrigatório.' });
  }

  if (!senha || typeof senha !== 'string') {
    return res.status(400).json({ erro: 'O campo senha é obrigatório.' });
  }

  try {
    const loginLimpo = loginUsuario.trim();

    const [rows] = await pool.query(
      `
      SELECT
        u.id_usuario,
        u.nome,
        u.login,
        u.senha_hash,
        u.ativo,
        p.id_perfil,
        p.nome AS perfil,
        p.descricao AS perfil_descricao
      FROM usuario u
      JOIN perfil p ON p.id_perfil = u.id_perfil
      WHERE u.login = ?
      LIMIT 1
      `,
      [loginLimpo]
    );

    const usuario = rows[0];

    if (!usuario) {
      return res.status(401).json({ erro: 'Login ou senha inválidos.' });
    }

    if (!usuario.ativo) {
      return res.status(403).json({ erro: 'Usuário inativo. Contate o gerente.' });
    }

    const senhaConfere = await bcrypt.compare(senha, usuario.senha_hash);
    if (!senhaConfere) {
      return res.status(401).json({ erro: 'Login ou senha inválidos.' });
    }

    await registrarLog(
      usuario.id_usuario,
      'LOGIN',
      `Login efetuado com sucesso (perfil: ${usuario.perfil})`
    );

    return res.status(200).json({
      mensagem: 'Autenticado com sucesso.',
      usuario: {
        id_usuario: usuario.id_usuario,
        nome: usuario.nome,
        login: usuario.login,
        id_perfil: usuario.id_perfil,
        perfil: usuario.perfil,
        perfil_descricao: usuario.perfil_descricao
      }
    });
  } catch (err) {
    console.error('Erro no auth.controller.login:', err);
    return res.status(500).json({ erro: 'Erro interno ao processar o login.' });
  }
}

module.exports = { login };
// --- Fim controllers/auth.controller.js ---