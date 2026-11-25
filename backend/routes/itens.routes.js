// --- Rotas de itens (routes/itens.routes.js) ---
const { Router } = require('express');
const {
  listarItens,
  buscarItemPorId,
  criarItem,
  atualizarItem,
  removerItem
} = require('../controllers/itens.controller');

const router = Router();

router.get('/', listarItens);
router.get('/:id', buscarItemPorId);
router.post('/', criarItem);
router.put('/:id', atualizarItem);
router.delete('/:id', removerItem);

module.exports = router;
// --- Fim routes/itens.routes.js ---