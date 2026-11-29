// --- Rota de movimentações de estoque (movimentacoes.routes.js) ---
const express = require('express');
const router = express.Router();
const { pool, resolverIdUsuario, registrarLog } = require('../config/db');

const MOTIVOS_VALIDOS = ['COMPRA', 'TRANSFERENCIA', 'TROCA'];

function calcularStatusEstoque(saldoAtual, estoqueMinimo, estoqueMaximo) {
  const saldo = Number(saldoAtual || 0);
  const min = Number(estoqueMinimo || 0);
  const max = Number(estoqueMaximo || 0);

  if (max > 0 && saldo > max) {
    return {
      status: 'EXCEDENTE',
      alerta: 'Item com estoque excedente',
      direcao: 'UP',
      cor: 'red',
    };
  }

  if (min > 0 && saldo < min) {
    return {
      status: 'ABAIXO_MINIMO',
      alerta: 'Item abaixo do estoque mínimo',
      direcao: 'DOWN',
      cor: 'red',
    };
  }

  if (min > 0 && saldo <= min * 1.2) {
    return {
      status: 'PROXIMO_MINIMO',
      alerta: 'Produto próximo de estoque mínimo',
      direcao: null,
      cor: 'yellow',
    };
  }

  return {
    status: 'NORMAL',
    alerta: null,
    direcao: null,
    cor: null,
  };
}

// GET /api/movimentacoes - Lista histórico de movimentações
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        m.id_movimentacao,
        m.id_item,
        i.codigo,
        i.nome AS item_nome,
        i.unidade_medida,
        m.id_usuario,
        m.tipo_movimentacao,
        m.motivo,
        m.quantidade,
        m.observacao,
        m.tipo_cliente,
        m.cliente_nome_razao,
        m.cliente_documento,
        m.cliente_email,
        m.cliente_telefone,
        m.data_movimentacao
      FROM movimentacao m
      INNER JOIN item i ON i.id_item = m.id_item
      ORDER BY m.data_movimentacao DESC, m.id_movimentacao DESC
      LIMIT 200
    `);

    return res.json(rows);
  } catch (error) {
    console.error('Erro ao buscar movimentações:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar movimentações.' });
  }
});

// POST /api/movimentacoes - Registra entrada ou saída de estoque
router.post('/', async (req, res) => {
  const {
    id_item,
    tipo_movimentacao,
    motivo,
    quantidade,
    observacao = null,
    tipo_cliente = null,
    cliente_nome_razao = null,
    cliente_documento = null,
    cliente_email = null,
    cliente_telefone = null,
  } = req.body;

  const idUsuario = resolverIdUsuario(req);
  const idItemNum = Number(id_item);
  const qtdNum = Number(quantidade);
  const tipoUpper = String(tipo_movimentacao || '').toUpperCase();
  const motivoUpper = String(motivo || '').toUpperCase();

  if (!idItemNum || Number.isNaN(idItemNum)) {
    return res.status(400).json({ error: 'Item inválido (id_item obrigatório).' });
  }

  if (!['ENTRADA', 'SAIDA'].includes(tipoUpper)) {
    return res.status(400).json({ error: 'Tipo de movimentação deve ser ENTRADA ou SAIDA.' });
  }

  if (!MOTIVOS_VALIDOS.includes(motivoUpper)) {
    return res.status(400).json({
      error: `Motivo inválido. Use um dos valores: ${MOTIVOS_VALIDOS.join(', ')}.`,
    });
  }

  if (!qtdNum || Number.isNaN(qtdNum) || qtdNum <= 0) {
    return res.status(400).json({ error: 'Quantidade deve ser maior que zero.' });
  }

  let tipoClienteNorm = null;
  if (tipo_cliente) {
    tipoClienteNorm = String(tipo_cliente).toUpperCase();
    if (!['PF', 'PJ'].includes(tipoClienteNorm)) {
      return res.status(400).json({ error: 'tipo_cliente deve ser PF ou PJ.' });
    }

    if (!cliente_documento || !cliente_email || !cliente_telefone) {
      return res.status(400).json({
        error:
          tipoClienteNorm === 'PF'
            ? 'Para cliente PF, informe CPF, e-mail e telefone.'
            : 'Para cliente PJ, informe CNPJ, e-mail corporativo e telefone.',
      });
    }
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [itens] = await connection.query(
      `SELECT id_item, codigo, nome, estoque_minimo, estoque_maximo, ativo
       FROM item
       WHERE id_item = ?
       FOR UPDATE`,
      [idItemNum]
    );

    if (itens.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Item não encontrado.' });
    }

    const itemAtual = itens[0];

    const [saldoRows] = await connection.query(
      `SELECT COALESCE(
         SUM(CASE WHEN tipo_movimentacao = 'ENTRADA' THEN quantidade ELSE -quantidade END),
         0
       ) AS saldo_atual
       FROM movimentacao
       WHERE id_item = ?`,
      [idItemNum]
    );

    const saldoAnterior = Number(saldoRows[0]?.saldo_atual || 0);
    const novoSaldo =
      tipoUpper === 'ENTRADA' ? saldoAnterior + qtdNum : saldoAnterior - qtdNum;

    if (tipoUpper === 'SAIDA' && novoSaldo < 0) {
      await connection.rollback();
      return res.status(400).json({
        error: `Saldo insuficiente para saída. Saldo atual: ${saldoAnterior}, saída solicitada: ${qtdNum}.`,
      });
    }

    const [insertResult] = await connection.query(
      `INSERT INTO movimentacao (
         id_item,
         id_usuario,
         tipo_movimentacao,
         motivo,
         quantidade,
         observacao,
         tipo_cliente,
         cliente_nome_razao,
         cliente_documento,
         cliente_email,
         cliente_telefone
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idItemNum,
        idUsuario,
        tipoUpper,
        motivoUpper,
        qtdNum,
        observacao || null,
        tipoClienteNorm,
        cliente_nome_razao || null,
        cliente_documento ? String(cliente_documento).trim() : null,
        cliente_email ? String(cliente_email).trim() : null,
        cliente_telefone ? String(cliente_telefone).trim() : null,
      ]
    );

    await connection.commit();

    await registrarLog(
      idUsuario,
      `MOVIMENTACAO_${tipoUpper}`,
      `Item #${idItemNum} (${itemAtual.codigo}) | Motivo: ${motivoUpper} | Qtd: ${qtdNum} | Saldo: ${saldoAnterior} -> ${novoSaldo}`
    );

    const alertaInfo = calcularStatusEstoque(
      novoSaldo,
      itemAtual.estoque_minimo,
      itemAtual.estoque_maximo
    );

    return res.status(201).json({
      message: 'Movimentação registrada com sucesso.',
      id_movimentacao: insertResult.insertId,
      id_item: idItemNum,
      tipo_movimentacao: tipoUpper,
      motivo: motivoUpper,
      quantidade: qtdNum,
      saldo_anterior: saldoAnterior,
      saldo_atual: novoSaldo,
      ...alertaInfo,
    });
  } catch (error) {
    await connection.rollback();
    console.error('Erro ao registrar movimentação:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar movimentação.' });
  } finally {
    connection.release();
  }
});

module.exports = router;