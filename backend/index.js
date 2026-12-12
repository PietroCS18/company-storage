// --- Ponto de entrada da API (index.js) ---
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth.routes');
const itensRoutes = require('./routes/itens.routes');
const movimentacoesRoutes = require('./routes/movimentacoes.routes');
const categoriasRoutes = require('./routes/categorias.routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ limit: '5mb', extended: true }));

app.get('/ping', (req, res) => {
  res.json({ mensagem: 'Company Storage API funcionando!' });
});

app.use('/api', authRoutes);
app.use('/api/itens', itensRoutes);
app.use('/api/movimentacoes', movimentacoesRoutes);
app.use('/api/categorias', categoriasRoutes);

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
// --- Fim index.js ---