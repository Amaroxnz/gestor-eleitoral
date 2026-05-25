// =============================================================================
// GESTOR ELEITORAL PRO — Servidor Principal (Entry Point)
// =============================================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { testarConexao } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const voterRoutes = require('./routes/voterRoutes');
const integrationRoutes = require('./routes/integrationRoutes');
const demandRoutes = require('./routes/demandRoutes');
const financeRoutes = require('./routes/financeRoutes');

const app = express();
const PORT = process.env.PORT || 3001;

// --- CONFIGURACAO DE CORS ---
// Lê origens permitidas da variável de ambiente CORS_ORIGINS (vírgula separada)
// Fallback: origens locais de desenvolvimento
const origensPermitidas = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
  : ['http://localhost:5173', 'http://localhost:3000'];

console.log('[CORS] Origens permitidas:', origensPermitidas);

app.use(cors({
  origin: function (origem, callback) {
    // Permite requisições sem origem (ex: curl, Postman, mobile apps)
    if (!origem) return callback(null, true);

    if (origensPermitidas.includes(origem)) {
      return callback(null, true);
    }

    console.warn(`[CORS] Origem bloqueada: ${origem}`);
    callback(new Error(`Origem não permitida pelo CORS: ${origem}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Responde imediatamente às requisições OPTIONS (preflight CORS)
app.options('*', cors());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- ROTAS ---
app.use('/api/auth', authRoutes);
app.use('/api/voters', voterRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/demands', demandRoutes);
app.use('/api/finance', financeRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'online',
    servico: 'Gestor Eleitoral Pro API',
    versao: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    erro: 'Rota nao encontrada',
    metodo: req.method,
    url: req.originalUrl,
  });
});

// Tratamento global de erros
app.use((err, req, res, next) => {
  console.error('[ERRO]', err.message);
  res.status(err.status || 500).json({
    erro: err.message || 'Erro interno do servidor',
  });
});

// --- INICIALIZACAO ---
async function iniciarServidor() {
  const bancoConectado = await testarConexao();
  if (!bancoConectado) {
    console.error('[SERVIDOR] Encerrando: impossivel conectar ao PostgreSQL.');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`[SERVIDOR] Gestor Eleitoral Pro API rodando em http://localhost:${PORT}`);
    console.log(`[SERVIDOR] Health check disponivel em http://localhost:${PORT}/api/health`);
  });
}

function logErroFatal(erro) {
  const msg = erro?.message
    || erro?.code
    || (Array.isArray(erro?.errors) ? erro.errors.map((e) => e.message).join(' | ') : null)
    || String(erro);
  console.error('[SERVIDOR] Erro fatal ao iniciar:', msg);
  if (erro?.stack) console.error(erro.stack);
}

iniciarServidor().catch((erro) => {
  logErroFatal(erro);
  process.exit(1);
});
