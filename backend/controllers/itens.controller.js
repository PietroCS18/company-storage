// --- Controller CRUD de itens (controllers/itens.controller.js) ---
const { pool, resolverIdUsuario, registrarLog } = require('../config/db');

function normalizarImagemUrl(valor) {
  if (typeof valor !== 'string') return null;
  const limpa = valor.trim();
  return limpa ? limpa : null;
}

// Consulta itens ativos com categoria e saldo calculado na tabela movimentacao
async function listarItens(req, res) {
  const busca = typeof req.query.busca === 'string' ? req.query.busca.trim() : '';

  try {
    let sql = `
      SELECT
        i.id_item,
        i.id_categoria,
        c.nome AS categoria_nome,
        i.codigo,
        i.nome,
        i.descricao,
        i.imagem_url,
        i.unidade_medida,
        i.estoque_minimo,
        i.estoque_maximo,
        i.ativo,
        i.data_cadastro,
        COALESCE(m.saldo_atual, 0) AS saldo_atual
      FROM item i
      LEFT JOIN categoria c ON c.id_categoria = i.id_categoria
      LEFT JOIN (
        SELECT
          id_item,
          SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END) AS saldo_atual
        FROM movimentacao
        GROUP BY id_item
      ) m ON m.id_item = i.id_item
      WHERE i.ativo = TRUE
    `;
    const params = [];

    if (busca) {
      sql += ` AND (i.codigo LIKE ? OR i.nome LIKE ? OR i.descricao LIKE ? OR c.nome LIKE ?)`;
      params.push(`%${busca}%`, `%${busca}%`, `%${busca}%`, `%${busca}%`);
    }

    sql += ` ORDER BY i.id_item ASC`;

    const [rows] = await pool.query(sql, params);
    return res.json(rows);
  } catch (err) {
    console.error('Erro no itens.controller.listarItens:', err);
    return res.status(500).json({ erro: 'Erro ao consultar itens.' });
  }
}

// Busca item específico por ID com categoria e saldo atual
async function buscarItemPorId(req, res) {
  const idItem = Number(req.params.id);
  if (!Number.isInteger(idItem) || idItem <= 0) {
    return res.status(400).json({ erro: 'ID de item inválido.' });
  }

  try {
    const [rows] = await pool.query(
      `
      SELECT
        i.id_item,
        i.id_categoria,
        c.nome AS categoria_nome,
        i.codigo,
        i.nome,
        i.descricao,
        i.imagem_url,
        i.unidade_medida,
        i.estoque_minimo,
        i.estoque_maximo,
        i.ativo,
        i.data_cadastro,
        COALESCE(m.saldo_atual, 0) AS saldo_atual
      FROM item i
      LEFT JOIN categoria c ON c.id_categoria = i.id_categoria
      LEFT JOIN (
        SELECT
          id_item,
          SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END) AS saldo_atual
        FROM movimentacao
        WHERE id_item = ?
        GROUP BY id_item
      ) m ON m.id_item = i.id_item
      WHERE i.id_item = ?
      LIMIT 1
      `,
      [idItem, idItem]
    );

    if (!rows[0]) {
      return res.status(404).json({ erro: 'Item não encontrado.' });
    }

    return res.json(rows[0]);
  } catch (err) {
    console.error('Erro no itens.controller.buscarItemPorId:', err);
    return res.status(500).json({ erro: 'Erro ao buscar item.' });
  }
}

// Cadastra novo item ou reativa item inativo com o mesmo código
async function criarItem(req, res) {
  const {
    id_categoria,
    codigo,
    nome,
    descricao = null,
    imagem_url = null,
    unidade_medida,
    estoque_minimo = 0,
    estoque_maximo = 0
  } = req.body;

  const idCategoriaNum = Number(id_categoria);
  if (!Number.isInteger(idCategoriaNum) || idCategoriaNum <= 0) {
    return res.status(400).json({ erro: 'O campo id_categoria é obrigatório e deve ser válido.' });
  }

  if (!codigo || typeof codigo !== 'string' || !codigo.trim()) {
    return res.status(400).json({ erro: 'O campo codigo é obrigatório.' });
  }

  if (!nome || typeof nome !== 'string' || !nome.trim()) {
    return res.status(400).json({ erro: 'O campo nome é obrigatório.' });
  }

  if (!unidade_medida || typeof unidade_medida !== 'string' || !unidade_medida.trim()) {
    return res.status(400).json({ erro: 'O campo unidade_medida é obrigatório.' });
  }

  const minVal = Number(estoque_minimo);
  const maxVal =
    estoque_maximo === null || estoque_maximo === '' || estoque_maximo === undefined
      ? 0
      : Number(estoque_maximo);

  if (Number.isNaN(minVal) || minVal < 0) {
    return res.status(400).json({ erro: 'estoque_minimo deve ser um número maior ou igual a 0.' });
  }

  if (Number.isNaN(maxVal) || maxVal < 0) {
    return res.status(400).json({ erro: 'estoque_maximo deve ser um número maior ou igual a 0.' });
  }

  if (maxVal > 0 && maxVal < minVal) {
    return res.status(400).json({ erro: 'estoque_maximo deve ser maior ou igual ao estoque_minimo.' });
  }

  const codigoLimpo = codigo.trim();
  const nomeLimpo = nome.trim();
  const unidadeLimpa = unidade_medida.trim();
  const descricaoLimpa =
    typeof descricao === 'string' && descricao.trim() ? descricao.trim() : null;
  const imagemLimpa = normalizarImagemUrl(imagem_url);

  try {
    const [existenteRows] = await pool.query(
      `SELECT id_item, ativo, imagem_url FROM item WHERE LOWER(codigo) = LOWER(?) LIMIT 1`,
      [codigoLimpo]
    );

    if (existenteRows[0]) {
      if (existenteRows[0].ativo) {
        return res.status(409).json({ erro: 'Já existe um item cadastrado com este código.' });
      }

      const idReativado = existenteRows[0].id_item;
      const imagemParaReativar =
        imagemLimpa !== null ? imagemLimpa : existenteRows[0].imagem_url || null;

      await pool.query(
        `
        UPDATE item
        SET
          id_categoria = ?,
          codigo = ?,
          nome = ?,
          descricao = ?,
          imagem_url = ?,
          unidade_medida = ?,
          estoque_minimo = ?,
          estoque_maximo = ?,
          ativo = TRUE
        WHERE id_item = ?
        `,
        [
          idCategoriaNum,
          codigoLimpo,
          nomeLimpo,
          descricaoLimpa,
          imagemParaReativar,
          unidadeLimpa,
          minVal,
          maxVal,
          idReativado
        ]
      );

      await registrarLog(
        resolverIdUsuario(req),
        'REATIVAR_ITEM',
        `Item reativado: ID ${idReativado} (${codigoLimpo} - ${nomeLimpo})`
      );

      const [reativado] = await pool.query(
        `
        SELECT
          i.*,
          c.nome AS categoria_nome,
          COALESCE(m.saldo_atual, 0) AS saldo_atual
        FROM item i
        LEFT JOIN categoria c ON c.id_categoria = i.id_categoria
        LEFT JOIN (
          SELECT
            id_item,
            SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END) AS saldo_atual
          FROM movimentacao
          WHERE id_item = ?
          GROUP BY id_item
        ) m ON m.id_item = i.id_item
        WHERE i.id_item = ?
        `,
        [idReativado, idReativado]
      );

      return res.status(201).json({
        mensagem: 'Item reativado com sucesso.',
        item: reativado[0]
      });
    }

    const [result] = await pool.query(
      `
      INSERT INTO item
        (id_categoria, codigo, nome, descricao, imagem_url, unidade_medida, estoque_minimo, estoque_maximo, ativo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)
      `,
      [
        idCategoriaNum,
        codigoLimpo,
        nomeLimpo,
        descricaoLimpa,
        imagemLimpa,
        unidadeLimpa,
        minVal,
        maxVal
      ]
    );

    const idCriado = result.insertId;
    await registrarLog(
      resolverIdUsuario(req),
      'CRIAR_ITEM',
      `Item criado: ID ${idCriado} (${codigoLimpo} - ${nomeLimpo})`
    );

    const [criado] = await pool.query(
      `
      SELECT
        i.*,
        c.nome AS categoria_nome,
        0 AS saldo_atual
      FROM item i
      LEFT JOIN categoria c ON c.id_categoria = i.id_categoria
      WHERE i.id_item = ?
      `,
      [idCriado]
    );

    return res.status(201).json({
      mensagem: 'Item cadastrado com sucesso.',
      item: criado[0]
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ erro: 'Já existe um item cadastrado com este código.' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ erro: 'A categoria informada (id_categoria) não existe.' });
    }
    console.error('Erro no itens.controller.criarItem:', err);
    return res.status(500).json({ erro: 'Erro ao cadastrar item.' });
  }
}

// Atualiza dados do item preservando saldo calculado por movimentação
async function atualizarItem(req, res) {
  const idItem = Number(req.params.id);
  if (!Number.isInteger(idItem) || idItem <= 0) {
    return res.status(400).json({ erro: 'ID de item inválido.' });
  }

  try {
    const [atualRows] = await pool.query(`SELECT * FROM item WHERE id_item = ? LIMIT 1`, [idItem]);
    const atual = atualRows[0];

    if (!atual) {
      return res.status(404).json({ erro: 'Item não encontrado.' });
    }

    const idCategoria =
      req.body.id_categoria !== undefined ? Number(req.body.id_categoria) : Number(atual.id_categoria);
    const codigo = req.body.codigo !== undefined ? String(req.body.codigo).trim() : atual.codigo;
    const nome = req.body.nome !== undefined ? String(req.body.nome).trim() : atual.nome;
    const descricao =
      req.body.descricao !== undefined
        ? (typeof req.body.descricao === 'string' && req.body.descricao.trim()
            ? req.body.descricao.trim()
            : null)
        : atual.descricao;
    const imagemUrl =
      req.body.imagem_url !== undefined
        ? normalizarImagemUrl(req.body.imagem_url)
        : atual.imagem_url;
    const unidadeMedida =
      req.body.unidade_medida !== undefined ? String(req.body.unidade_medida).trim() : atual.unidade_medida;
    const estoqueMinimo =
      req.body.estoque_minimo !== undefined ? Number(req.body.estoque_minimo) : Number(atual.estoque_minimo);
    const estoqueMaximo =
      req.body.estoque_maximo !== undefined ? Number(req.body.estoque_maximo) : Number(atual.estoque_maximo);
    const ativo = req.body.ativo !== undefined ? Boolean(req.body.ativo) : Boolean(atual.ativo);

    if (!Number.isInteger(idCategoria) || idCategoria <= 0) {
      return res.status(400).json({ erro: 'id_categoria inválido.' });
    }

    if (!codigo || !nome || !unidadeMedida) {
      return res.status(400).json({ erro: 'codigo, nome e unidade_medida não podem ficar vazios.' });
    }

    if (Number.isNaN(estoqueMinimo) || estoqueMinimo < 0) {
      return res.status(400).json({ erro: 'estoque_minimo inválido.' });
    }

    if (Number.isNaN(estoqueMaximo) || estoqueMaximo < 0) {
      return res.status(400).json({ erro: 'estoque_maximo inválido.' });
    }

    if (estoqueMaximo > 0 && estoqueMaximo < estoqueMinimo) {
      return res.status(400).json({ erro: 'estoque_maximo deve ser maior ou igual ao estoque_minimo.' });
    }

    await pool.query(
      `
      UPDATE item
      SET
        id_categoria = ?,
        codigo = ?,
        nome = ?,
        descricao = ?,
        imagem_url = ?,
        unidade_medida = ?,
        estoque_minimo = ?,
        estoque_maximo = ?,
        ativo = ?
      WHERE id_item = ?
      `,
      [
        idCategoria,
        codigo,
        nome,
        descricao,
        imagemUrl,
        unidadeMedida,
        estoqueMinimo,
        estoqueMaximo,
        ativo,
        idItem
      ]
    );

    await registrarLog(
      resolverIdUsuario(req),
      'ATUALIZAR_ITEM',
      `Item atualizado: ID ${idItem} (${codigo} - ${nome})`
    );

    const [atualizado] = await pool.query(
      `
      SELECT
        i.*,
        c.nome AS categoria_nome,
        COALESCE(m.saldo_atual, 0) AS saldo_atual
      FROM item i
      LEFT JOIN categoria c ON c.id_categoria = i.id_categoria
      LEFT JOIN (
        SELECT
          id_item,
          SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END) AS saldo_atual
        FROM movimentacao
        WHERE id_item = ?
        GROUP BY id_item
      ) m ON m.id_item = i.id_item
      WHERE i.id_item = ?
      `,
      [idItem, idItem]
    );

    return res.json({
      mensagem: 'Item atualizado com sucesso.',
      item: atualizado[0]
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ erro: 'Já existe outro item com este código.' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ erro: 'A categoria informada (id_categoria) não existe.' });
    }
    console.error('Erro no itens.controller.atualizarItem:', err);
    return res.status(500).json({ erro: 'Erro ao atualizar item.' });
  }
}

// Desativa o item via soft delete, zera o saldo ativo via movimentação e registra log
async function removerItem(req, res) {
  const idItem = Number(req.params.id);
  if (!Number.isInteger(idItem) || idItem <= 0) {
    return res.status(400).json({ erro: 'ID de item inválido.' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id_item, codigo, nome, ativo FROM item WHERE id_item = ? LIMIT 1`,
      [idItem]
    );
    const itemEncontrado = rows[0];

    if (!itemEncontrado) {
      return res.status(404).json({ erro: 'Item não encontrado.' });
    }

    const [saldoRows] = await pool.query(
      `
      SELECT
        COALESCE(SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END), 0) AS saldo_atual
      FROM movimentacao
      WHERE id_item = ?
      `,
      [idItem]
    );

    const saldoAtual = Number(saldoRows[0]?.saldo_atual ?? 0);

    if (saldoAtual !== 0) {
      const tipoCompensacao = saldoAtual > 0 ? 'SAIDA' : 'ENTRADA';
      const qtdCompensacao = Math.abs(saldoAtual);

      await pool.query(
        `
        INSERT INTO movimentacao
          (id_item, tipo_movimentacao, motivo, quantidade, observacao)
        VALUES (?, ?, 'TRANSFERENCIA', ?, 'Saldo zerado na exclusão do item')
        `,
        [idItem, tipoCompensacao, qtdCompensacao]
      );
    }

    await pool.query(`UPDATE item SET ativo = FALSE WHERE id_item = ?`, [idItem]);

    await registrarLog(
      resolverIdUsuario(req),
      'EXCLUIR_ITEM',
      `Item desativado (soft delete) e estoque zerado: ID ${idItem} (${itemEncontrado.codigo} - ${itemEncontrado.nome})`
    );

    return res.json({
      mensagem: 'Item removido (desativado) e estoque zerado com sucesso.',
      id_item: idItem,
      saldo_atual: 0
    });
  } catch (err) {
    console.error('Erro no itens.controller.removerItem:', err);
    return res.status(500).json({ erro: 'Erro ao remover item.' });
  }
}

module.exports = {
  listarItens,
  buscarItemPorId,
  criarItem,
  atualizarItem,
  removerItem
};
// --- Fim controllers/itens.controller.js ---