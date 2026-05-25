// =============================================================================
// GESTOR ELEITORAL PRO — Rotas de Integracoes Externas (WhatsApp + TSE)
// =============================================================================
// Endpoints protegidos por JWT para disparos WhatsApp e relatorios TSE.
// Base path: /api/integrations (montado no server.js)
// =============================================================================

// Importa Router do Express para agrupar rotas de integracao
const { Router } = require('express');

// Importa servico WhatsApp com funcoes de envio individual e em massa
const {
  enviarMensagemIndividual,
  enviarDisparoEmMassa,
  SIMULATION_MODE,
} = require('../services/whatsappService');

// Importa servico TSE com funcoes de relatorio estatistico
const {
  gerarRelatorioCampanha,
  gerarRelatorioZonaSecao,
} = require('../services/tseService');

// Importa middlewares JWT e RBAC para proteger endpoints
const {
  autenticar,
  autorizarNivelMinimo,
} = require('../middlewares/authMiddleware');

// Cria instancia do Router para /api/integrations
const router = Router();

// Aplica autenticacao JWT em TODAS as rotas deste modulo
router.use(autenticar);

// --- HANDLERS WHATSAPP ---

// POST /api/integrations/whatsapp/send — Envia mensagem para um unico numero
async function enviarIndividual(req, res, next) {
  try {
    // Extrai telefone e texto do corpo JSON da requisicao
    const { telefone, texto, eleitor_id, apoiador_id } = req.body;

    // Valida presenca do telefone destino
    if (!telefone) {
      return res.status(400).json({ erro: 'O campo telefone e obrigatorio.' });
    }

    // Chama servico WhatsApp com metadados do usuario logado e campanha
    const resultado = await enviarMensagemIndividual(telefone, texto, {
      campanha_id: req.usuario.campanha_id,
      enviado_por: req.usuario.id,
      eleitor_id: eleitor_id || null,
      apoiador_id: apoiador_id || null,
    });

    // Retorna 200 com dados do envio e registro no banco
    return res.status(200).json({
      mensagem: 'Mensagem enviada com sucesso.',
      modo_simulacao: SIMULATION_MODE,
      ...resultado,
    });
  } catch (erro) {
    // Retorna status customizado se definido no servico (ex.: 400)
    if (erro.status) {
      return res.status(erro.status).json({ erro: erro.message });
    }
    next(erro);
  }
}

// POST /api/integrations/whatsapp/bulk — Disparo em massa para lista de numeros
async function enviarEmMassa(req, res, next) {
  try {
    // Extrai lista de numeros e texto do corpo da requisicao
    const { numeros, texto } = req.body;

    // Valida presenca do texto da mensagem
    if (!texto || !String(texto).trim()) {
      return res.status(400).json({ erro: 'O campo texto e obrigatorio.' });
    }

    // Chama servico de disparo em massa com metadados do usuario logado
    const resultado = await enviarDisparoEmMassa(numeros, texto, {
      campanha_id: req.usuario.campanha_id,
      enviado_por: req.usuario.id,
    });

    // Retorna 200 com resumo do disparo (sucessos, falhas, detalhes)
    return res.status(200).json({
      mensagem: 'Disparo em massa concluido.',
      ...resultado,
    });
  } catch (erro) {
    if (erro.status) {
      return res.status(erro.status).json({ erro: erro.message });
    }
    next(erro);
  }
}

// --- HANDLERS TSE ---

// GET /api/integrations/tse/report — Relatorio estatistico completo da campanha
async function relatorioCampanha(req, res, next) {
  try {
    const campanhaId = req.usuario.campanha_id;

    // Gera relatorio comparando TSE simulado x eleitores confirmados x metas
    const relatorio = await gerarRelatorioCampanha(campanhaId, req.usuario.id);

    // Retorna 200 com relatorio completo
    return res.status(200).json(relatorio);
  } catch (erro) {
    next(erro);
  }
}

// GET /api/integrations/tse/zona/:zona/secao/:secao — Relatorio por zona/secao
async function relatorioZonaSecao(req, res, next) {
  try {
    // Extrai zona e secao dos parametros da URL
    const { zona, secao } = req.params;

    // Valida se zona e secao sao numeros validos
    if (!zona || !secao || isNaN(zona) || isNaN(secao)) {
      return res.status(400).json({ erro: 'Zona e secao eleitoral devem ser numericas.' });
    }

    const campanhaId = req.usuario.campanha_id;

    // Gera relatorio regional especifico
    const relatorio = await gerarRelatorioZonaSecao(
      campanhaId,
      zona,
      secao,
      req.usuario.id
    );

    // Retorna 200 com analise da zona/secao
    return res.status(200).json(relatorio);
  } catch (erro) {
    next(erro);
  }
}

// --- ROTAS WHATSAPP ---

// Envio individual: qualquer usuario autenticado (operador, coordenador, admin)
router.post('/whatsapp/send', enviarIndividual);

// Disparo em massa: exige nivel minimo operador (bloqueia visualizador)
router.post(
  '/whatsapp/bulk',
  autorizarNivelMinimo('operador'),
  enviarEmMassa
);

// --- ROTAS TSE ---

// Relatorio completo: exige nivel minimo coordenador (dados estrategicos)
router.get(
  '/tse/report',
  autorizarNivelMinimo('coordenador'),
  relatorioCampanha
);

// Relatorio por zona/secao: exige nivel minimo coordenador
router.get(
  '/tse/zona/:zona/secao/:secao',
  autorizarNivelMinimo('coordenador'),
  relatorioZonaSecao
);

// Exporta router para montagem no server.js
module.exports = router;
