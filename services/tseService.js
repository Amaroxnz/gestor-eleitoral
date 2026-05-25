// =============================================================================
// GESTOR ELEITORAL PRO — Servico de Integracao TSE (Dados Estatisticos)
// =============================================================================
// Simula dados historicos por zona/secao e compara com metas da campanha.
// Persiste consultas na tabela consultas_tse do schema.sql.
// =============================================================================

// Importa funcao query do pool PostgreSQL para leitura e gravacao
const { query } = require('../config/db');

// Simula dados estatisticos historicos do TSE para uma zona e secao eleitoral
function simularDadosHistoricosTSE(zonaEleitoral, secaoEleitoral) {
  // Converte zona para inteiro (padrao 1 se nao informado)
  const zona = parseInt(zonaEleitoral, 10) || 1;

  // Converte secao para inteiro (padrao 1 se nao informado)
  const secao = parseInt(secaoEleitoral, 10) || 1;

  // Calcula base deterministica a partir de zona e secao (simula padrao regional)
  const baseEleitores = 200 + (zona * 47) + (secao * 13);

  // Simula votos do candidato similar na ultima eleicao (percentual variavel por secao)
  const percentualHistorico = 35 + ((zona + secao) % 25);

  // Calcula votos historicos com base no percentual simulado
  const votosHistoricos = Math.floor(baseEleitores * (percentualHistorico / 100));

  // Retorna objeto com estatisticas simuladas do TSE
  return {
    zona_eleitoral: zona,
    secao_eleitoral: secao,
    ano_referencia: 2022,
    eleitores_aptos: baseEleitores,
    comparecimento_percentual: 78 + (secao % 12),
    votos_candidato_similar: votosHistoricos,
    percentual_votos_candidato_similar: percentualHistorico,
    fonte: 'SIMULACAO_TSE',
    observacao: 'Dados simulados para demonstracao. Integrar API oficial do TSE em producao.',
  };
}

// Busca eleitores confirmados agrupados por zona e secao no banco da campanha
async function obterEleitoresPorZonaSecao(campanhaId) {
  // SQL: agrupa eleitores por zona/secao e conta total e confirmados
  const resultado = await query(
    `SELECT
       e.zona_eleitoral,
       e.secao_eleitoral,
       COUNT(*)::int AS total_cadastrados,
       COUNT(*) FILTER (WHERE e.status_voto = 'confirmado')::int AS votos_confirmados,
       COUNT(*) FILTER (WHERE e.status_voto = 'provavel')::int AS votos_provaveis,
       COUNT(*) FILTER (WHERE e.status_voto = 'indeciso')::int AS votos_indecisos
     FROM eleitores e
     WHERE e.campanha_id = $1
       AND e.zona_eleitoral IS NOT NULL
       AND e.secao_eleitoral IS NOT NULL
     GROUP BY e.zona_eleitoral, e.secao_eleitoral
     ORDER BY e.zona_eleitoral, e.secao_eleitoral`,
    [campanhaId]
  );

  // Retorna array de linhas agrupadas por zona/secao
  return resultado.rows;
}

// Busca metas consolidadas dos apoiadores (cabos eleitorais) da campanha
async function obterMetasApoiadores(campanhaId) {
  // SQL: soma metas e realizacoes de todos os apoiadores ativos da campanha
  const resultado = await query(
    `SELECT
       COALESCE(SUM(meta_cadastros), 0)::int       AS meta_cadastros_total,
       COALESCE(SUM(meta_votos), 0)::int          AS meta_votos_total,
       COALESCE(SUM(cadastros_realizados), 0)::int AS cadastros_realizados_total,
       COALESCE(SUM(votos_confirmados), 0)::int    AS votos_confirmados_apoiadores,
       COUNT(*)::int                               AS total_apoiadores_ativos
     FROM apoiadores
     WHERE campanha_id = $1
       AND ativo = true`,
    [campanhaId]
  );

  // Retorna primeira linha com totais consolidados
  return resultado.rows[0];
}

// Compara dados simulados do TSE com eleitores confirmados e metas da campanha
function compararComMetas(dadosTSE, dadosCampanha, metasApoiadores) {
  // Extrai votos confirmados cadastrados na campanha para esta zona/secao
  const confirmadosCampanha = dadosCampanha?.votos_confirmados || 0;

  // Extrai votos historicos simulados do TSE para a regiao
  const votosHistoricosTSE = dadosTSE.votos_candidato_similar;

  // Calcula diferenca absoluta entre meta atual e historico TSE
  const diferencaVsHistorico = confirmadosCampanha - votosHistoricosTSE;

  // Calcula percentual de alcance em relacao ao historico TSE (evita divisao por zero)
  const percentualAlcanceHistorico = votosHistoricosTSE > 0
    ? Math.round((confirmadosCampanha / votosHistoricosTSE) * 100)
    : 0;

  // Calcula percentual de alcance da meta total de votos dos apoiadores
  const metaVotos = metasApoiadores?.meta_votos_total || 0;
  const percentualAlcanceMeta = metaVotos > 0
    ? Math.round((confirmadosCampanha / metaVotos) * 100)
    : 0;

  // Define status analitico com base no alcance da meta
  let statusMeta = 'abaixo_meta';
  if (percentualAlcanceMeta >= 100) statusMeta = 'meta_atingida';
  else if (percentualAlcanceMeta >= 70) statusMeta = 'proximo_meta';

  // Retorna objeto de comparacao consolidado
  return {
    votos_confirmados_campanha: confirmadosCampanha,
    votos_historicos_tse: votosHistoricosTSE,
    diferenca_vs_historico: diferencaVsHistorico,
    percentual_alcance_historico: percentualAlcanceHistorico,
    meta_votos_apoiadores: metaVotos,
    votos_confirmados_apoiadores: metasApoiadores?.votos_confirmados_apoiadores || 0,
    percentual_alcance_meta: percentualAlcanceMeta,
    status_meta: statusMeta,
  };
}

// Persiste consulta TSE na tabela consultas_tse para auditoria
async function registrarConsultaTSE(dados) {
  // SQL: INSERT na tabela consultas_tse com parametros e resposta em JSONB
  const resultado = await query(
    `INSERT INTO consultas_tse (
       campanha_id, consultado_por, tipo_consulta, parametros, resposta, sucesso, mensagem_erro
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      dados.campanha_id,
      dados.consultado_por || null,
      dados.tipo_consulta,
      JSON.stringify(dados.parametros || {}),
      JSON.stringify(dados.resposta || {}),
      dados.sucesso !== false,
      dados.mensagem_erro || null,
    ]
  );

  // Retorna registro da consulta gravada
  return resultado.rows[0];
}

// Gera relatorio estatistico completo da campanha (todas as zonas/secoes)
async function gerarRelatorioCampanha(campanhaId, usuarioId) {
  // Busca eleitores agrupados por zona e secao no banco
  const eleitoresPorZona = await obterEleitoresPorZonaSecao(campanhaId);

  // Busca metas consolidadas dos apoiadores
  const metasApoiadores = await obterMetasApoiadores(campanhaId);

  // Array que acumula analise de cada zona/secao
  const analisesPorRegiao = [];

  // Totais gerais da campanha para o resumo executivo
  let totalConfirmados = 0;
  let totalCadastrados = 0;

  // Itera cada combinacao zona/secao encontrada no banco
  for (const registro of eleitoresPorZona) {
    // Simula dados historicos do TSE para esta zona e secao
    const dadosTSE = simularDadosHistoricosTSE(
      registro.zona_eleitoral,
      registro.secao_eleitoral
    );

    // Compara TSE simulado com dados reais da campanha e metas
    const comparacao = compararComMetas(dadosTSE, registro, metasApoiadores);

    // Soma confirmados e cadastrados aos totais gerais
    totalConfirmados += registro.votos_confirmados;
    totalCadastrados += registro.total_cadastrados;

    // Adiciona bloco de analise regional ao array
    analisesPorRegiao.push({
      zona_eleitoral: registro.zona_eleitoral,
      secao_eleitoral: registro.secao_eleitoral,
      campanha: registro,
      tse_simulado: dadosTSE,
      comparacao,
    });
  }

  // Monta resumo executivo da campanha inteira
  const resumoExecutivo = {
    total_regioes_analisadas: analisesPorRegiao.length,
    total_eleitores_cadastrados: totalCadastrados,
    total_votos_confirmados: totalConfirmados,
    meta_votos_apoiadores: metasApoiadores?.meta_votos_total || 0,
    percentual_meta_geral: metasApoiadores?.meta_votos_total > 0
      ? Math.round((totalConfirmados / metasApoiadores.meta_votos_total) * 100)
      : 0,
    metas_apoiadores: metasApoiadores,
  };

  // Objeto final do relatorio
  const relatorio = {
    campanha_id: campanhaId,
    gerado_em: new Date().toISOString(),
    resumo_executivo: resumoExecutivo,
    regioes: analisesPorRegiao,
  };

  // Grava consulta no historico TSE
  await registrarConsultaTSE({
    campanha_id: campanhaId,
    consultado_por: usuarioId,
    tipo_consulta: 'relatorio_campanha_completo',
    parametros: { campanha_id: campanhaId },
    resposta: relatorio,
    sucesso: true,
  });

  // Retorna relatorio completo
  return relatorio;
}

// Gera relatorio estatistico para uma zona e secao especificas
async function gerarRelatorioZonaSecao(campanhaId, zonaEleitoral, secaoEleitoral, usuarioId) {
  // Simula dados historicos do TSE para a zona/secao informada
  const dadosTSE = simularDadosHistoricosTSE(zonaEleitoral, secaoEleitoral);

  // SQL: busca totais de eleitores da campanha nesta zona e secao
  const resultadoCampanha = await query(
    `SELECT
       COUNT(*)::int AS total_cadastrados,
       COUNT(*) FILTER (WHERE status_voto = 'confirmado')::int AS votos_confirmados,
       COUNT(*) FILTER (WHERE status_voto = 'provavel')::int AS votos_provaveis
     FROM eleitores
     WHERE campanha_id = $1
       AND zona_eleitoral = $2
       AND secao_eleitoral = $3`,
    [campanhaId, zonaEleitoral, secaoEleitoral]
  );

  // Extrai dados da campanha para a regiao (ou zeros se vazio)
  const dadosCampanha = resultadoCampanha.rows[0] || {
    total_cadastrados: 0,
    votos_confirmados: 0,
    votos_provaveis: 0,
  };

  // Busca metas globais dos apoiadores para comparacao
  const metasApoiadores = await obterMetasApoiadores(campanhaId);

  // Executa comparacao entre TSE simulado, campanha e metas
  const comparacao = compararComMetas(
    dadosTSE,
    { votos_confirmados: dadosCampanha.votos_confirmados },
    metasApoiadores
  );

  // Monta relatorio regional
  const relatorio = {
    campanha_id: campanhaId,
    zona_eleitoral: parseInt(zonaEleitoral, 10),
    secao_eleitoral: parseInt(secaoEleitoral, 10),
    gerado_em: new Date().toISOString(),
    tse_simulado: dadosTSE,
    campanha: dadosCampanha,
    comparacao,
    metas_apoiadores: metasApoiadores,
  };

  // Persiste consulta no historico
  await registrarConsultaTSE({
    campanha_id: campanhaId,
    consultado_por: usuarioId,
    tipo_consulta: 'relatorio_zona_secao',
    parametros: { zona_eleitoral: zonaEleitoral, secao_eleitoral: secaoEleitoral },
    resposta: relatorio,
    sucesso: true,
  });

  // Retorna relatorio da regiao
  return relatorio;
}

// Exporta funcoes do servico TSE para uso nas rotas de integracao
module.exports = {
  simularDadosHistoricosTSE,
  gerarRelatorioCampanha,
  gerarRelatorioZonaSecao,
  obterEleitoresPorZonaSecao,
  obterMetasApoiadores,
};
