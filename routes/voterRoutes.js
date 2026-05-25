// =============================================================================
// GESTOR ELEITORAL PRO — Rotas de Gerenciamento de Eleitores
// =============================================================================
// Endpoints REST protegidos por JWT em /api/voters
// =============================================================================

// Importa Router do Express para agrupar rotas do modulo de eleitores
const { Router } = require('express');

// Importa handlers do controller com logica CRUD e RBAC
const {
  listar,
  buscarPorId,
  criar,
  atualizar,
  excluir,
} = require('../controllers/voterController');

// Importa middleware que valida JWT e anexa req.usuario (id, nivel, campanha_id)
const { autenticar } = require('../middlewares/authMiddleware');

// Cria instancia do Router para /api/voters
const router = Router();

// Aplica autenticacao JWT em TODAS as rotas deste modulo
router.use(autenticar);

// GET /api/voters — Lista eleitores com paginacao e filtros (bairro, secao, status_voto)
router.get('/', listar);

// GET /api/voters/:id — Busca eleitor especifico por UUID
router.get('/:id', buscarPorId);

// POST /api/voters — Cadastra novo eleitor (Cabo vincula automaticamente ao seu ID)
router.post('/', criar);

// PUT /api/voters/:id — Atualiza dados de um eleitor existente
router.put('/:id', atualizar);

// DELETE /api/voters/:id — Exclui eleitor (somente admin/coordenador)
router.delete('/:id', excluir);

// Exporta router para montagem no server.js
module.exports = router;
