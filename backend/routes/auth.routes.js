// --- Rotas de autenticacao (routes/auth.routes.js) ---
const { Router } = require('express');
const { login } = require('../controllers/auth.controller');

const router = Router();

router.post('/login', login);

module.exports = router;
// --- Fim routes/auth.routes.js ---