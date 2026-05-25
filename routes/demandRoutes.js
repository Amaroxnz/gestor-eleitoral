// Rotas REST de demandas (ouvidoria) — protegidas por JWT
const { Router } = require('express');
const {
  listar,
  buscarPorId,
  criar,
  atualizarStatus,
  atualizarPrioridade,
  atualizar,
} = require('../controllers/demandController');
const { autenticar } = require('../middlewares/authMiddleware');

const router = Router();
router.use(autenticar);

router.get('/', listar);
router.get('/:id', buscarPorId);
router.post('/', criar);
router.patch('/:id/status', atualizarStatus);
router.patch('/:id/priority', atualizarPrioridade);
router.put('/:id', atualizar);

module.exports = router;
