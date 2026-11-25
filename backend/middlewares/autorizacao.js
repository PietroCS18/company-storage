// --- Middleware de verificacao de perfil (middlewares/autorizacao.js) ---
const { pool } = require('../config/db');

function exigirPerfil(...perfisPermitidos) {
  return async (req, res, next) => {
    const idBruto = req.headers['x-user-id'] ?? req.body?.id_usuario;
    const idUsuario = Number(idBruto);

    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      return res.status(401).json({ erro: 'Usuário não identificado para esta operação.' });
    }

    try {
      const [rows] = await pool.query(
        `
        SELECT u.id_usuario, u.nome, u.ativo, p.nome AS perfil
        FROM usuario u
        JOIN perfil p ON p.id_perfil = u.id_perfil
        WHERE u.id_usuario = ?
        LIMIT 1
        `,
        [idUsuario]
      );

      const usuario = rows[0];
      if (!usuario || !usuario.ativo) {
        return res.status(401).json({ erro: 'Usuário inválido ou inativo.' });
      }

      if (!perfisPermitidos.includes(usuario.perfil)) {
        return res.status(403).json({
          erro: `Acesso negado. Perfil necessário: ${perfisPermitidos.join(' ou ')}.`
        });
      }

      req.usuarioAutenticado = usuario;
      return next();
    } catch (err) {
      console.error('Erro no middleware exigirPerfil:', err);
      return res.status(500).json({ erro: 'Erro ao validar permissões.' });
    }
  };
}

module.exports = { exigirPerfil };
// --- Fim middlewares/autorizacao.js ---