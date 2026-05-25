// =============================================================================
// GESTOR ELEITORAL PRO — Controller de Demandas da Populacao (Ouvidoria)
// =============================================================================
// Gerencia demandas_comunidade: criacao vinculada a eleitor, status, prioridade
// e data de conclusao (data_resolucao). Tabela: demandas_comunidade (schema.sql)
// =============================================================================

// Importa funcao query do pool PostgreSQL
const { query } = require('../config/db');

// Importa utilitarios RBAC do middleware de autenticacao
const { ehCaboEleitoral, temAcessoAmplo } = require('../middlewares/authMiddleware');

// Valores validos do ENUM prioridade_demanda no schema.sql
const PRIORIDADES_VALIDAS = ['baixa', 'media', 'alta', 'urgente'];

// Valores validos do ENUM status_demanda no schema.sql
const STATUS_VALIDOS = ['aberta', 'em_analise', 'em_andamento', 'resolvida', 'cancelada'];

// Campos retornados nas consultas SELECT de demandas
const CAMPOS_DEMANDA = `
  d.id,
  d.campanha_id,
  d.eleitor_id,
  d.responsavel_id,
  d.titulo,
  d.descricao,
  d.categoria,
  d.prioridade,
  d.status,
  d.bairro,
  d.endereco_referencia,
  d.data_prazo,
  d.data_resolucao,
  d.anotacoes_internas,
  d.created_at,
  d.updated_at
`;

// Monta clausulas WHERE dinamicas para listagem e verificacao de acesso RBAC
function montarCondicoesDemanda(usuario, filtros) {
  // Array de fragmentos SQL AND
  const condicoes = [];

  // Array de parametros parametrizados
  const parametros = [];

  // Indice do proximo placeholder $N
  let indice = 1;

  // Multi-tenant: isolamento total por campanha_id
  condicoes.push(`d.campanha_id = $${indice}`);
  parametros.push(usuario.campanha_id);
  indice += 1;

  // Cabo Eleitoral: ve demandas de seus eleitores ou onde ele e responsavel
  if (ehCaboEleitoral(usuario)) {
    // Condicao: eleitor vinculado ao Cabo OU responsavel_id = usuario logado
    condicoes.push(`(
      d.responsavel_id = $${indice}
      OR d.eleitor_id IN (
        SELECT e.id FROM eleitores e
        WHERE e.cadastrado_por = $${indice}
           OR e.apoiador_id IN (
             SELECT id FROM apoiadores WHERE usuario_id = $${indice}
           )
      )
    )`);
    // Parametro: UUID do usuario Cabo Eleitoral
    parametros.push(usuario.id);
    // Incrementa indice
    indice += 1;
  }

  // Filtro opcional por status da demanda
  if (filtros.status) {
    // Condicao: status igual ao filtro informado
    condicoes.push(`d.status = $${indice}::status_demanda`);
    // Parametro: valor do ENUM status_demanda
    parametros.push(filtros.status);
    // Incrementa indice
    indice += 1;
  }

  // Filtro opcional por prioridade
  if (filtros.prioridade) {
    // Condicao: prioridade igual ao filtro
    condicoes.push(`d.prioridade = $${indice}::prioridade_demanda`);
    // Parametro: valor do ENUM prioridade_demanda
    parametros.push(filtros.prioridade);
    // Incrementa indice
    indice += 1;
  }

  // Filtro opcional por bairro
  if (filtros.bairro) {
    // Condicao: busca parcial no bairro (ILIKE)
    condicoes.push(`d.bairro ILIKE $${indice}`);
    // Parametro: texto com wildcards
    parametros.push(`%${filtros.bairro}%`);
    // Incrementa indice
    indice += 1;
  }

  // Monta clausula WHERE completa ou string vazia
  const clausulaWhere = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : '';

  // Retorna clausula, parametros e proximo indice
  return { clausulaWhere, parametros, indice };
}

// Verifica se usuario tem acesso a uma demanda especifica pelo ID
async function verificarAcessoDemanda(usuario, demandaId) {
  // Monta condicoes RBAC sem filtros extras
  const { clausulaWhere, parametros } = montarCondicoesDemanda(usuario, {});

  // SQL: busca demanda pelo ID respeitando escopo RBAC
  const sql = `
    SELECT ${CAMPOS_DEMANDA},
           el.nome AS eleitor_nome,
           u.nome  AS responsavel_nome
    FROM demandas_comunidade d
    LEFT JOIN eleitores el ON d.eleitor_id = el.id
    LEFT JOIN usuarios u   ON d.responsavel_id = u.id
    ${clausulaWhere}
    ${clausulaWhere ? 'AND' : 'WHERE'} d.id = $${parametros.length + 1}
  `;

  // Executa query com parametros RBAC + ID da demanda
  const resultado = await query(sql, [...parametros, demandaId]);

  // Retorna registro ou null se nao autorizado
  return resultado.rows[0] || null;
}

// Valida se o eleitor informado existe e pertence ao escopo do usuario
async function validarEleitorVinculado(usuario, eleitorId) {
  // Retorna true se eleitor_id nao foi informado (campo opcional no schema)
  if (!eleitorId) return true;

  // Monta condicoes base de campanha
  const condicoes = ['e.id = $1'];
  const parametros = [eleitorId];
  let indice = 2;

  condicoes.push(`e.campanha_id = $${indice}`);
  parametros.push(usuario.campanha_id);
  indice += 1;

  // Cabo Eleitoral: eleitor deve ser de sua carteira
  if (ehCaboEleitoral(usuario)) {
    // Condicao: eleitor cadastrado pelo Cabo ou via apoiador vinculado
    condicoes.push(`(
      e.cadastrado_por = $${indice}
      OR e.apoiador_id IN (
        SELECT id FROM apoiadores WHERE usuario_id = $${indice}
      )
    )`);
    // Parametro: ID do usuario Cabo
    parametros.push(usuario.id);
  }

  // SQL: verifica existencia e permissao sobre o eleitor
  const resultado = await query(
    `SELECT id FROM eleitores e WHERE ${condicoes.join(' AND ')}`,
    parametros
  );

  // Retorna true se eleitor encontrado e autorizado
  return resultado.rows.length > 0;
}

// GET /api/demands — Lista demandas com paginacao e filtros
async function listar(req, res, next) {
  try {
    // Pagina atual (minimo 1)
    const pagina = Math.max(1, parseInt(req.query.page, 10) || 1);

    // Limite por pagina (maximo 100)
    const limite = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    // Offset para SQL LIMIT/OFFSET
    const offset = (pagina - 1) * limite;

    // Objeto de filtros da query string
    const filtros = {
      status: req.query.status || null,
      prioridade: req.query.prioridade || null,
      bairro: req.query.bairro || null,
    };

    // Valida status se informado
    if (filtros.status && !STATUS_VALIDOS.includes(filtros.status)) {
      return res.status(400).json({ erro: 'Status invalido.', status_validos: STATUS_VALIDOS });
    }

    // Valida prioridade se informada
    if (filtros.prioridade && !PRIORIDADES_VALIDAS.includes(filtros.prioridade)) {
      return res.status(400).json({ erro: 'Prioridade invalida.', prioridades_validas: PRIORIDADES_VALIDAS });
    }

    // Monta WHERE dinamico com RBAC
    const { clausulaWhere, parametros, indice } = montarCondicoesDemanda(req.usuario, filtros);

    // SQL: conta total de demandas para paginacao
    const resultadoCount = await query(
      `SELECT COUNT(*) AS total FROM demandas_comunidade d ${clausulaWhere}`,
      parametros
    );

    // Total de registros
    const total = parseInt(resultadoCount.rows[0].total, 10);

    // SQL: lista demandas com JOIN em eleitor e responsavel
    const resultadoLista = await query(
      `SELECT ${CAMPOS_DEMANDA},
              el.nome AS eleitor_nome,
              u.nome  AS responsavel_nome
       FROM demandas_comunidade d
       LEFT JOIN eleitores el ON d.eleitor_id = el.id
       LEFT JOIN usuarios u   ON d.responsavel_id = u.id
       ${clausulaWhere}
       ORDER BY
         CASE d.prioridade
           WHEN 'urgente' THEN 1
           WHEN 'alta'     THEN 2
           WHEN 'media'    THEN 3
           WHEN 'baixa'    THEN 4
         END,
         d.created_at DESC
       LIMIT $${indice} OFFSET $${indice + 1}`,
      [...parametros, limite, offset]
    );

    // Retorna lista paginada
    return res.status(200).json({
      dados: resultadoLista.rows,
      paginacao: { pagina, limite, total, total_paginas: Math.ceil(total / limite) },
      filtros_aplicados: filtros,
    });
  } catch (erro) {
    next(erro);
  }
}

// GET /api/demands/:id — Busca demanda por UUID
async function buscarPorId(req, res, next) {
  try {
    // Verifica acesso RBAC a demanda
    const demanda = await verificarAcessoDemanda(req.usuario, req.params.id);

    // Retorna 404 se nao encontrada ou sem permissao
    if (!demanda) {
      return res.status(404).json({ erro: 'Demanda nao encontrada ou acesso negado.' });
    }

    // Retorna demanda com dados do eleitor e responsavel
    return res.status(200).json({ demanda });
  } catch (erro) {
    next(erro);
  }
}

// POST /api/demands — Cria demanda vinculada a um eleitor (opcional)
async function criar(req, res, next) {
  try {
    // Visualizador nao pode criar demandas
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem criar demandas.' });
    }

    // Extrai campos do corpo JSON
    const {
      eleitor_id,
      titulo,
      descricao,
      categoria,
      prioridade,
      bairro,
      endereco_referencia,
      data_prazo,
      anotacoes_internas,
    } = req.body;

    // Valida campos obrigatorios NOT NULL no schema (titulo, descricao)
    if (!titulo || !titulo.trim() || !descricao || !descricao.trim()) {
      return res.status(400).json({ erro: 'Titulo e descricao sao obrigatorios.' });
    }

    // Prioridade padrao 'media' conforme schema
    const prioridadeFinal = prioridade || 'media';

    // Valida prioridade informada
    if (!PRIORIDADES_VALIDAS.includes(prioridadeFinal)) {
      return res.status(400).json({ erro: 'Prioridade invalida.', prioridades_validas: PRIORIDADES_VALIDAS });
    }

    // Valida se eleitor_id pertence ao escopo do usuario (Cabo so seus eleitores)
    const eleitorValido = await validarEleitorVinculado(req.usuario, eleitor_id);

    // Retorna 403 se eleitor nao autorizado ou inexistente
    if (!eleitorValido) {
      return res.status(403).json({ erro: 'Eleitor nao encontrado ou sem permissao para vincular.' });
    }

    // Campanha sempre a do usuario autenticado
    const campanhaId = req.usuario.campanha_id;

    // Responsavel inicial: Cabo Eleitoral recebe a si mesmo; coordenador/admin podem definir no body
    const responsavelId = req.body.responsavel_id
      || (ehCaboEleitoral(req.usuario) ? req.usuario.id : null);

    // SQL: INSERT na tabela demandas_comunidade (status padrao 'aberta')
    const resultado = await query(
      `INSERT INTO demandas_comunidade (
         campanha_id, eleitor_id, responsavel_id, titulo, descricao, categoria,
         prioridade, status, bairro, endereco_referencia, data_prazo, anotacoes_internas
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7::prioridade_demanda, 'aberta'::status_demanda,
         $8, $9, $10, $11
       )
       RETURNING *`,
      [
        campanhaId,
        eleitor_id || null,
        responsavelId,
        titulo.trim(),
        descricao.trim(),
        categoria || null,
        prioridadeFinal,
        bairro || null,
        endereco_referencia || null,
        data_prazo || null,
        anotacoes_internas || null,
      ]
    );

    // Retorna 201 com demanda criada
    return res.status(201).json({
      mensagem: 'Demanda registrada com sucesso na ouvidoria.',
      demanda: resultado.rows[0],
    });
  } catch (erro) {
    // FK invalida (eleitor_id ou responsavel_id inexistente)
    if (erro.code === '23503') {
      return res.status(400).json({ erro: 'Referencia invalida (eleitor ou responsavel).' });
    }
    next(erro);
  }
}

// PATCH /api/demands/:id/status — Atualiza status e registra data de conclusao se resolvida
async function atualizarStatus(req, res, next) {
  try {
    // Visualizador nao pode alterar status
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem alterar status.' });
    }

    // Novo status enviado no corpo
    const { status } = req.body;

    // Valida se status foi informado
    if (!status) {
      return res.status(400).json({ erro: 'O campo status e obrigatorio.' });
    }

    // Valida valor contra ENUM status_demanda
    if (!STATUS_VALIDOS.includes(status)) {
      return res.status(400).json({ erro: 'Status invalido.', status_validos: STATUS_VALIDOS });
    }

    // Verifica acesso a demanda antes de atualizar
    const demandaExistente = await verificarAcessoDemanda(req.usuario, req.params.id);

    // Retorna 404 se nao encontrada
    if (!demandaExistente) {
      return res.status(404).json({ erro: 'Demanda nao encontrada ou acesso negado.' });
    }

    // Cabo Eleitoral so pode alterar demandas onde e responsavel
    if (ehCaboEleitoral(req.usuario) && demandaExistente.responsavel_id !== req.usuario.id) {
      return res.status(403).json({ erro: 'Cabo Eleitoral so pode alterar demandas atribuidas a ele.' });
    }

    // Define data_resolucao: preenchida automaticamente quando status = resolvida
    const dataResolucao = status === 'resolvida' ? new Date() : null;

    // SQL: atualiza status; se resolvida grava data_resolucao, senao limpa data_resolucao
    const resultado = await query(
      `UPDATE demandas_comunidade SET
         status         = $2::status_demanda,
         data_resolucao = CASE
           WHEN $2::text = 'resolvida' THEN COALESCE($3::timestamptz, NOW())
           ELSE NULL
         END
       WHERE id = $1
       RETURNING *`,
      [req.params.id, status, dataResolucao]
    );

    // Retorna demanda atualizada
    return res.status(200).json({
      mensagem: 'Status da demanda atualizado com sucesso.',
      demanda: resultado.rows[0],
    });
  } catch (erro) {
    next(erro);
  }
}

// PATCH /api/demands/:id/priority — Altera prioridade da demanda
async function atualizarPrioridade(req, res, next) {
  try {
    // Apenas coordenador e admin podem alterar prioridade (regra de negocio ouvidoria)
    if (!temAcessoAmplo(req.usuario)) {
      return res.status(403).json({
        erro: 'Apenas coordenador ou admin podem alterar a prioridade da demanda.',
      });
    }

    // Nova prioridade do corpo JSON
    const { prioridade } = req.body;

    // Valida se prioridade foi informada
    if (!prioridade) {
      return res.status(400).json({ erro: 'O campo prioridade e obrigatorio.' });
    }

    // Valida contra ENUM prioridade_demanda
    if (!PRIORIDADES_VALIDAS.includes(prioridade)) {
      return res.status(400).json({ erro: 'Prioridade invalida.', prioridades_validas: PRIORIDADES_VALIDAS });
    }

    // Verifica acesso a demanda
    const demandaExistente = await verificarAcessoDemanda(req.usuario, req.params.id);

    // Retorna 404 se nao encontrada
    if (!demandaExistente) {
      return res.status(404).json({ erro: 'Demanda nao encontrada ou acesso negado.' });
    }

    // SQL: atualiza coluna prioridade
    const resultado = await query(
      `UPDATE demandas_comunidade SET
         prioridade = $2::prioridade_demanda
       WHERE id = $1
       RETURNING *`,
      [req.params.id, prioridade]
    );

    // Retorna demanda com prioridade atualizada
    return res.status(200).json({
      mensagem: 'Prioridade da demanda atualizada com sucesso.',
      demanda: resultado.rows[0],
    });
  } catch (erro) {
    next(erro);
  }
}

// PUT /api/demands/:id — Atualizacao geral da demanda
async function atualizar(req, res, next) {
  try {
    // Visualizador nao pode editar
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem editar demandas.' });
    }

    // Verifica acesso
    const demandaExistente = await verificarAcessoDemanda(req.usuario, req.params.id);

    if (!demandaExistente) {
      return res.status(404).json({ erro: 'Demanda nao encontrada ou acesso negado.' });
    }

    // Valida eleitor_id se informado na edicao
    if (req.body.eleitor_id) {
      const eleitorValido = await validarEleitorVinculado(req.usuario, req.body.eleitor_id);
      if (!eleitorValido) {
        return res.status(403).json({ erro: 'Eleitor nao encontrado ou sem permissao.' });
      }
    }

    // Apenas coordenador/admin podem reatribuir responsavel
    let responsavelId = demandaExistente.responsavel_id;
    if (temAcessoAmplo(req.usuario) && req.body.responsavel_id !== undefined) {
      responsavelId = req.body.responsavel_id;
    }

    // SQL: atualiza campos editaveis
    const resultado = await query(
      `UPDATE demandas_comunidade SET
         eleitor_id          = COALESCE($2, eleitor_id),
         responsavel_id      = $3,
         titulo              = COALESCE($4, titulo),
         descricao           = COALESCE($5, descricao),
         categoria           = COALESCE($6, categoria),
         bairro              = COALESCE($7, bairro),
         endereco_referencia = COALESCE($8, endereco_referencia),
         data_prazo          = COALESCE($9, data_prazo),
         anotacoes_internas  = COALESCE($10, anotacoes_internas)
       WHERE id = $1
       RETURNING *`,
      [
        req.params.id,
        req.body.eleitor_id || null,
        responsavelId,
        req.body.titulo || null,
        req.body.descricao || null,
        req.body.categoria || null,
        req.body.bairro || null,
        req.body.endereco_referencia || null,
        req.body.data_prazo || null,
        req.body.anotacoes_internas || null,
      ]
    );

    return res.status(200).json({
      mensagem: 'Demanda atualizada com sucesso.',
      demanda: resultado.rows[0],
    });
  } catch (erro) {
    next(erro);
  }
}

// Exporta handlers do controller de demandas
module.exports = {
  listar,
  buscarPorId,
  criar,
  atualizarStatus,
  atualizarPrioridade,
  atualizar,
};
