// =============================================================================
// GESTOR ELEITORAL PRO — Servico de Integracao WhatsApp (Evolution API)
// =============================================================================
// Envia mensagens individuais ou em massa via axios, com modo simulacao.
// Persiste registros na tabela mensagens_whatsapp do schema.sql.
// =============================================================================

// Importa axios para realizar requisicoes HTTP a Evolution API
const axios = require('axios');

// Importa funcao query do pool PostgreSQL para gravar historico de mensagens
const { query } = require('../config/db');

// URL base da Evolution API definida no arquivo .env
const EVOLUTION_API_URL = process.env.EVOLUTION_API_URL || 'http://localhost:8080';

// Nome da instancia WhatsApp na Evolution API
const EVOLUTION_API_INSTANCE = process.env.EVOLUTION_API_INSTANCE || 'gestor-eleitoral';

// Chave de autenticacao da Evolution API (header apikey)
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY || '';

// Modo simulacao: true evita chamadas reais e retorna resposta ficticia
const SIMULATION_MODE = process.env.WHATSAPP_SIMULATION_MODE !== 'false';

// Delay entre envios em disparo em massa (ms) para evitar rate limit
const BULK_DELAY_MS = parseInt(process.env.WHATSAPP_BULK_DELAY_MS, 10) || 500;

// Normaliza numero de telefone para formato internacional (apenas digitos)
function normalizarTelefone(numero) {
  // Remove todos os caracteres que nao sao digitos (parenteses, tracos, espacos)
  const apenasDigitos = String(numero).replace(/\D/g, '');

  // Se numero ja comeca com 55 (Brasil), retorna como esta
  if (apenasDigitos.startsWith('55')) {
    return apenasDigitos;
  }

  // Adiciona codigo do pais 55 se numero tiver 10 ou 11 digitos (DDD + numero)
  if (apenasDigitos.length === 10 || apenasDigitos.length === 11) {
    return `55${apenasDigitos}`;
  }

  // Retorna digitos limpos para outros formatos
  return apenasDigitos;
}

// Aguarda um intervalo em milissegundos (usado entre envios em massa)
function aguardar(ms) {
  // Retorna Promise que resolve apos o tempo informado
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Envia uma mensagem de texto via Evolution API (ou simula o envio)
async function enviarViaEvolutionAPI(telefone, texto) {
  // Monta URL do endpoint sendText da Evolution API v2
  const url = `${EVOLUTION_API_URL}/message/sendText/${EVOLUTION_API_INSTANCE}`;

  // Monta corpo da requisicao conforme documentacao da Evolution API
  const corpo = {
    number: telefone,  // Numero destino no formato internacional
    text: texto,       // Conteudo da mensagem de texto
  };

  // Se modo simulacao ativo, retorna resposta ficticia sem chamar API externa
  if (SIMULATION_MODE) {
    // Gera ID externo simulado com timestamp para rastreamento
    const idSimulado = `sim_${Date.now()}_${telefone}`;

    // Retorna objeto no mesmo formato esperado de uma resposta real
    return {
      simulado: true,
      status: 'enviada',
      id_externo: idSimulado,
      telefone_destino: telefone,
      mensagem: 'Envio simulado com sucesso (WHATSAPP_SIMULATION_MODE=true)',
    };
  }

  // Executa POST HTTP para Evolution API usando axios
  const resposta = await axios.post(url, corpo, {
    // Timeout de 15 segundos para evitar requisicao pendente indefinidamente
    timeout: 15000,
    // Headers de autenticacao e tipo de conteudo JSON
    headers: {
      'Content-Type': 'application/json',
      apikey: EVOLUTION_API_KEY,
    },
  });

  // Retorna dados da resposta HTTP da Evolution API
  return {
    simulado: false,
    status: 'enviada',
    id_externo: resposta.data?.key?.id || resposta.data?.messageId || null,
    dados_api: resposta.data,
  };
}

// Persiste registro de mensagem na tabela mensagens_whatsapp
async function registrarMensagemNoBanco(dados) {
  // SQL: INSERT na tabela mensagens_whatsapp com RETURNING do registro criado
  const resultado = await query(
    `INSERT INTO mensagens_whatsapp (
       campanha_id, eleitor_id, apoiador_id, enviado_por,
       telefone_destino, conteudo, status_envio, id_externo, enviado_em
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     RETURNING *`,
    [
      dados.campanha_id,      // $1: UUID da campanha
      dados.eleitor_id || null,   // $2: UUID do eleitor destinatario (opcional)
      dados.apoiador_id || null,  // $3: UUID do apoiador destinatario (opcional)
      dados.enviado_por || null,  // $4: UUID do usuario que disparou
      dados.telefone_destino,     // $5: telefone normalizado
      dados.conteudo,             // $6: texto da mensagem
      dados.status_envio,         // $7: status (enviada, falha, pendente)
      dados.id_externo || null,   // $8: ID retornado pela Evolution API
    ]
  );

  // Retorna registro completo gravado no banco
  return resultado.rows[0];
}

// Envia mensagem individual para um unico numero
async function enviarMensagemIndividual(telefone, texto, metadados = {}) {
  // Normaliza telefone para formato internacional antes do envio
  const telefoneNormalizado = normalizarTelefone(telefone);

  // Valida se telefone possui quantidade minima de digitos
  if (telefoneNormalizado.length < 10) {
    // Lanca erro com status 400 para tratamento nas rotas
    const erro = new Error('Numero de telefone invalido.');
    erro.status = 400;
    throw erro;
  }

  // Valida se texto da mensagem foi informado
  if (!texto || !String(texto).trim()) {
    const erro = new Error('O texto da mensagem e obrigatorio.');
    erro.status = 400;
    throw erro;
  }

  try {
    // Chama Evolution API (ou simulacao) para enviar a mensagem
    const resultadoEnvio = await enviarViaEvolutionAPI(telefoneNormalizado, texto.trim());

    // Grava historico da mensagem no banco de dados
    const mensagemSalva = await registrarMensagemNoBanco({
      campanha_id: metadados.campanha_id,
      eleitor_id: metadados.eleitor_id,
      apoiador_id: metadados.apoiador_id,
      enviado_por: metadados.enviado_por,
      telefone_destino: telefoneNormalizado,
      conteudo: texto.trim(),
      status_envio: resultadoEnvio.status,
      id_externo: resultadoEnvio.id_externo,
    });

    // Retorna resultado consolidado do envio e registro no banco
    return {
      sucesso: true,
      simulado: resultadoEnvio.simulado,
      mensagem: mensagemSalva,
      detalhes_api: resultadoEnvio,
    };
  } catch (erro) {
    // Em caso de falha, tenta registrar mensagem com status 'falha' no banco
    if (metadados.campanha_id) {
      await registrarMensagemNoBanco({
        campanha_id: metadados.campanha_id,
        eleitor_id: metadados.eleitor_id,
        apoiador_id: metadados.apoiador_id,
        enviado_por: metadados.enviado_por,
        telefone_destino: telefoneNormalizado,
        conteudo: texto.trim(),
        status_envio: 'falha',
        id_externo: null,
      });
    }

    // Relanca erro para tratamento na camada de rotas
    throw erro;
  }
}

// Envia mensagem para lista de numeros (disparo em massa)
async function enviarDisparoEmMassa(numeros, texto, metadados = {}) {
  // Valida se a lista de numeros e um array nao vazio
  if (!Array.isArray(numeros) || numeros.length === 0) {
    const erro = new Error('Informe ao menos um numero para o disparo em massa.');
    erro.status = 400;
    throw erro;
  }

  // Array que acumula resultado de cada envio individual
  const resultados = [];

  // Contadores de sucesso e falha para resumo do disparo
  let sucessos = 0;
  let falhas = 0;

  // Itera sobre cada numero da lista sequencialmente
  for (let i = 0; i < numeros.length; i += 1) {
    // Numero atual da iteracao
    const numero = numeros[i];

    try {
      // Envia mensagem individual para o numero atual
      const resultado = await enviarMensagemIndividual(numero, texto, metadados);

      // Incrementa contador de sucessos
      sucessos += 1;

      // Adiciona resultado positivo ao array de resultados
      resultados.push({
        numero,
        sucesso: true,
        id_mensagem: resultado.mensagem?.id,
        simulado: resultado.simulado,
      });
    } catch (erro) {
      // Incrementa contador de falhas
      falhas += 1;

      // Adiciona resultado negativo com mensagem de erro
      resultados.push({
        numero,
        sucesso: false,
        erro: erro.message,
      });
    }

    // Aguarda delay entre envios (exceto apos o ultimo numero)
    if (i < numeros.length - 1) {
      await aguardar(BULK_DELAY_MS);
    }
  }

  // Retorna resumo consolidado do disparo em massa
  return {
    total: numeros.length,
    sucessos,
    falhas,
    modo_simulacao: SIMULATION_MODE,
    resultados,
  };
}

// Exporta funcoes do servico WhatsApp para uso nas rotas de integracao
module.exports = {
  normalizarTelefone,
  enviarMensagemIndividual,
  enviarDisparoEmMassa,
  SIMULATION_MODE,
};
