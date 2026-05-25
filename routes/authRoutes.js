// =============================================================================
// GESTOR ELEITORAL PRO — Rotas de Autenticacao
// =============================================================================
// Endpoints REST para login, registro e consulta de perfil do usuario autenticado.
// Base path: /api/auth (montado no server.js)
// =============================================================================

// Importa Router do Express para criar um grupo de rotas modular
const { Router } = require('express');

// Importa funcoes do controller que contem a logica de negocio de autenticacao
const {
  login,
  registrar,
  perfil,
  listarCampanhasCadastro,
  listarCargosPoliticos,
} = require('../controllers/authController');

// Importa middlewares de autenticacao JWT e controle de acesso RBAC
const { autenticar, autenticarOpcional } = require('../middlewares/authMiddleware');

// Cria instancia do Router para agrupar todas as rotas de /api/auth
const router = Router();

// --- ROTAS PUBLICAS (nao exigem token JWT) ---

// POST /api/auth/login — Autentica usuario por e-mail/senha e retorna token JWT
router.post('/login', login);

// GET /api/auth/cargos — Lista cargos politicos para cadastro (publico)
router.get('/cargos', listarCargosPoliticos);

// GET /api/auth/campanhas — Apenas admin da propria instancia
router.get('/campanhas', autenticar, listarCampanhasCadastro);

// POST /api/auth/register — Cadastro publico ou por admin autenticado (JWT opcional)
router.post('/register', autenticarOpcional, registrar);

// --- ROTAS PROTEGIDAS (exigem token JWT valido) ---

// GET /api/auth/me — Retorna perfil do usuario autenticado (qualquer nivel logado)
router.get(
  '/me',
  autenticar,                        // Middleware: valida token JWT
  perfil                             // Handler: retorna req.usuario
);

// Exporta o router para ser montado no server.js em app.use('/api/auth', authRoutes)
module.exports = router;
