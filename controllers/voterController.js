// =============================================================================
// GESTOR ELEITORAL PRO — Controller de Gerenciamento de Eleitores
// =============================================================================
// CRUD de eleitores com paginacao, filtros e RBAC por nivel de acesso.
// Tabela: eleitores (schema.sql)
// Cabo Eleitoral (operador): ve/cadastra apenas eleitores vinculados ao seu ID.
// Admin/Coordenador: ve todos os eleitores da campanha.
// =============================================================================

// Importa funcao query do pool PostgreSQL para executar SQL parametrizado
const { query } = require('../config/db');

// Importa utilitarios RBAC para identificar Cabo Eleitoral e acesso amplo
const { ehCaboEleitoral, temAcessoAmplo } = require('../middlewares/authMiddleware');

// Lista de valores validos do ENUM status_voto definido no schema.sql
const STATUS_VOTO_VALIDOS = [
  'nao_identificado',
  'indeciso',
  'provavel',
  'confirmado',
  'oposicao',
  'abstencao',
];

// Campos retornados nas consultas SELECT (exclui dados sensiveis desnecessarios)
const CAMPOS_ELEITOR = `
  e.id,
  e.campanha_id,
  e.apoiador_id,
  e.cadastrado_por,
  e.nome,
  e.cpf,
  e.titulo_eleitor,
  e.data_nascimento,
  e.telefone,
  e.whatsapp,
  e.email,
  e.endereco,
  e.bairro,
  e.cidade,
  e.uf,
  e.cep,
  e.zona_eleitoral,
  e.secao_eleitoral,
  e.status_voto,
  e.observacoes,
  e.created_at,
  e.updated_at
`;

// Busca o UUID do registro apoiador vinculado ao usuario Cabo Eleitoral
async function obterApoiadorIdDoUsuario(usuarioId) {
  // SQL: localiza apoiador ativo cujo usuario_id corresponde ao usuario logado
  const resultado = await query(
    `SELECT id
     FROM apoiadores
     WHERE usuario_id = $1
       AND ativo = true
     LIMIT 1`,
    [usuarioId]
  );

  // Retorna UUID do apoiador ou null se o usuario nao possui vinculo de apoiador
  return resultado.rows[0]?.id || null;
}

// Monta clausulas WHERE dinamicas conforme RBAC, filtros e paginacao
function montarCondicoesConsulta(usuario, filtros) {
  // Array que acumula fragmentos SQL da clausula WHERE
  const condicoes = [];

  // Array que acumula valores parametrizados ($1, $2, ...) para evitar SQL injection
  const parametros = [];

  // Indice do proximo placeholder parametrizado ($1, $2, ...)
  let indice = 1;

  // Multi-tenant: SEMPRE filtra pela campanha do usuario (admin nao cruza tenants)
  condicoes.push(`e.campanha_id = $${indice}`);
  parametros.push(usuario.campanha_id);
  indice += 1;

  // Cabo Eleitoral (operador): restringe a eleitores cadastrados por ele ou vinculados ao seu apoiador
  if (ehCaboEleitoral(usuario)) {
    // Condicao: cadastrado_por OU apoiador_id vinculado ao usuario_id do Cabo
    condicoes.push(`(
      e.cadastrado_por = $${indice}
      OR e.apoiador_id IN (
        SELECT id FROM apoiadores WHERE usuario_id = $${indice}
      )
    )`);
    // Parametro: UUID do usuario Cabo Eleitoral logado
    parametros.push(usuario.id);
    // Incrementa indice do placeholder
    indice += 1;
  }

  // Filtro opcional por bairro (busca parcial case-insensitive)
  if (filtros.bairro) {
    // Condicao: bairro contem o texto informado (ILIKE para ignorar maiusculas/minusculas)
    condicoes.push(`e.bairro ILIKE $${indice}`);
    // Parametro: texto do bairro com wildcards para busca parcial
    parametros.push(`%${filtros.bairro}%`);
    // Incrementa indice
    indice += 1;
  }

  // Filtro opcional por secao eleitoral (coluna secao_eleitoral no schema)
  if (filtros.secao) {
    // Condicao: secao eleitoral exatamente igual ao valor informado
    condicoes.push(`e.secao_eleitoral = $${indice}`);
    // Parametro: numero da secao eleitoral convertido para inteiro
    parametros.push(parseInt(filtros.secao, 10));
    // Incrementa indice
    indice += 1;
  }

  // Filtro opcional por status de voto (ENUM status_voto)
  if (filtros.status_voto) {
    // Condicao: status de voto igual ao valor do filtro
    condicoes.push(`e.status_voto = $${indice}::status_voto`);
    // Parametro: valor do ENUM status_voto (ex.: confirmado, indeciso)
    parametros.push(filtros.status_voto);
    // Incrementa indice
    indice += 1;
  }

  // Monta string WHERE: vazio se nenhuma condicao, ou condicoes unidas por AND
  const clausulaWhere = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : '';

  // Retorna clausula WHERE, parametros e proximo indice disponivel
  return { clausulaWhere, parametros, indice };
}

// Verifica se o usuario autenticado tem permissao para acessar um eleitor especifico
async function verificarAcessoEleitor(usuario, eleitorId) {
  // Monta condicoes RBAC sem filtros adicionais (bairro, secao, status)
  const { clausulaWhere, parametros } = montarCondicoesConsulta(usuario, {});

  // SQL: busca eleitor pelo ID respeitando restricoes RBAC do usuario
  const sql = `
    SELECT ${CAMPOS_ELEITOR}
    FROM eleitores e
    ${clausulaWhere}
    ${clausulaWhere ? 'AND' : 'WHERE'} e.id = $${parametros.length + 1}
  `;

  // Executa query com parametros RBAC + UUID do eleitor
  const resultado = await query(sql, [...parametros, eleitorId]);

  // Retorna registro do eleitor se encontrado e autorizado, ou null se acesso negado
  return resultado.rows[0] || null;
}

// Atualiza contadores de metas do apoiador (cadastros_realizados e votos_confirmados)
async function atualizarContadoresApoiador(apoiadorId, deltaCadastros, deltaVotos) {
  // Ignora se nao houver apoiador vinculado ao eleitor
  if (!apoiadorId) return;

  // SQL: incrementa/decrementa contadores garantindo que nunca fiquem negativos (GREATEST)
  await query(
    `UPDATE apoiadores
     SET cadastros_realizados = GREATEST(0, cadastros_realizados + $2),
         votos_confirmados    = GREATEST(0, votos_confirmados + $3),
         updated_at           = NOW()
     WHERE id = $1`,
    [apoiadorId, deltaCadastros, deltaVotos]
  );
}

// GET /api/voters — Lista eleitores com paginacao e filtros
async function listar(req, res, next) {
  try {
    // Extrai parametros de paginacao da query string (?page=1&limit=20)
    const pagina = Math.max(1, parseInt(req.query.page, 10) || 1);

    // Limite de registros por pagina (maximo 100 para evitar sobrecarga)
    const limite = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    // Calcula offset SQL: (pagina - 1) * limite
    const offset = (pagina - 1) * limite;

    // Monta objeto de filtros a partir dos query params da URL
    const filtros = {
      bairro: req.query.bairro || null,
      secao: req.query.secao || null,
      status_voto: req.query.status_voto || null,
    };

    // Valida status_voto se informado no filtro
    if (filtros.status_voto && !STATUS_VOTO_VALIDOS.includes(filtros.status_voto)) {
      // Retorna 400 se o status informado nao existe no ENUM do schema
      return res.status(400).json({
        erro: 'Status de voto invalido.',
        status_validos: STATUS_VOTO_VALIDOS,
      });
    }

    // Monta clausulas WHERE dinamicas com RBAC e filtros
    const { clausulaWhere, parametros, indice } = montarCondicoesConsulta(req.usuario, filtros);

    // SQL: conta total de registros que atendem aos filtros (para paginacao)
    const sqlCount = `
      SELECT COUNT(*) AS total
      FROM eleitores e
      ${clausulaWhere}
    `;

    // Executa query de contagem com os mesmos parametros de filtro/RBAC
    const resultadoCount = await query(sqlCount, parametros);

    // Extrai total de registros encontrados
    const total = parseInt(resultadoCount.rows[0].total, 10);

    // SQL: seleciona eleitores paginados com JOIN no apoiador para exibir nome
    const sqlLista = `
      SELECT ${CAMPOS_ELEITOR},
             a.nome AS apoiador_nome
      FROM eleitores e
      LEFT JOIN apoiadores a ON e.apoiador_id = a.id
      ${clausulaWhere}
      ORDER BY e.created_at DESC
      LIMIT $${indice} OFFSET $${indice + 1}
    `;

    // Executa query de listagem com parametros + limite + offset
    const resultadoLista = await query(sqlLista, [...parametros, limite, offset]);

    // Retorna 200 com dados paginados e metadados de paginacao
    return res.status(200).json({
      dados: resultadoLista.rows,
      paginacao: {
        pagina,
        limite,
        total,
        total_paginas: Math.ceil(total / limite),
      },
      filtros_aplicados: filtros,
      escopo: ehCaboEleitoral(req.usuario) ? 'proprios' : 'campanha',
    });
  } catch (erro) {
    // Repassa erros inesperados ao middleware global
    next(erro);
  }
}

// GET /api/voters/:id — Busca um eleitor especifico por UUID
async function buscarPorId(req, res, next) {
  try {
    // Extrai UUID do eleitor dos parametros da rota
    const { id } = req.params;

    // Verifica RBAC: retorna eleitor apenas se o usuario tem permissao
    const eleitor = await verificarAcessoEleitor(req.usuario, id);

    // Retorna 404 se eleitor nao existe ou usuario nao tem acesso
    if (!eleitor) {
      return res.status(404).json({ erro: 'Eleitor nao encontrado ou acesso negado.' });
    }

    // Retorna 200 com dados completos do eleitor
    return res.status(200).json({ eleitor });
  } catch (erro) {
    next(erro);
  }
}

// POST /api/voters — Cadastra novo eleitor
async function criar(req, res, next) {
  try {
    // Visualizador nao pode cadastrar — apenas consulta
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem cadastrar eleitores.' });
    }

    // Extrai campos do corpo JSON da requisicao
    const {
      nome,
      cpf,
      titulo_eleitor,
      data_nascimento,
      telefone,
      whatsapp,
      email,
      endereco,
      bairro,
      cidade,
      uf,
      cep,
      zona_eleitoral,
      secao_eleitoral,
      status_voto,
      observacoes,
    } = req.body;

    // Valida campo obrigatorio nome (NOT NULL no schema)
    if (!nome || !nome.trim()) {
      return res.status(400).json({ erro: 'O campo nome e obrigatorio.' });
    }

    // Define status de voto: usa o informado ou padrao 'nao_identificado'
    const statusFinal = status_voto || 'nao_identificado';

    // Valida se status informado pertence ao ENUM status_voto
    if (!STATUS_VOTO_VALIDOS.includes(statusFinal)) {
      return res.status(400).json({
        erro: 'Status de voto invalido.',
        status_validos: STATUS_VOTO_VALIDOS,
      });
    }

    // Campanha e sempre a do usuario autenticado (impede cadastro em outra campanha)
    const campanhaId = req.usuario.campanha_id;

    // Usuario logado e registrado como cadastrado_por (FK usuarios.id)
    const cadastradoPor = req.usuario.id;

    // Resolve apoiador_id: Cabo Eleitoral usa vinculo automatico; admin/coordenador pode informar no body
    let apoiadorId = req.body.apoiador_id || null;

    // Se Cabo Eleitoral, forca vinculo ao apoiador associado ao seu usuario_id
    if (ehCaboEleitoral(req.usuario)) {
      // Busca apoiador vinculado ao usuario Cabo
      apoiadorId = await obterApoiadorIdDoUsuario(req.usuario.id);
    }

    // SQL: insere novo eleitor na tabela eleitores com RETURNING
    const resultado = await query(
      `INSERT INTO eleitores (
         campanha_id, apoiador_id, cadastrado_por, nome, cpf, titulo_eleitor,
         data_nascimento, telefone, whatsapp, email, endereco, bairro, cidade,
         uf, cep, zona_eleitoral, secao_eleitoral, status_voto, observacoes
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
       )
       RETURNING *`,
      [
        campanhaId,
        apoiadorId,
        cadastradoPor,
        nome.trim(),
        cpf || null,
        titulo_eleitor || null,
        data_nascimento || null,
        telefone || null,
        whatsapp || null,
        email || null,
        endereco || null,
        bairro || null,
        cidade || null,
        uf || null,
        cep || null,
        zona_eleitoral || null,
        secao_eleitoral || null,
        statusFinal,
        observacoes || null,
      ]
    );

    // Extrai eleitor recém-criado
    const eleitorCriado = resultado.rows[0];

    // Incrementa contador cadastros_realizados do apoiador vinculado
    await atualizarContadoresApoiador(apoiadorId, 1, 0);

    // Se status inicial for confirmado, incrementa votos_confirmados do apoiador
    if (statusFinal === 'confirmado') {
      await atualizarContadoresApoiador(apoiadorId, 0, 1);
    }

    // Retorna 201 Created com dados do eleitor cadastrado
    return res.status(201).json({
      mensagem: 'Eleitor cadastrado com sucesso.',
      eleitor: eleitorCriado,
    });
  } catch (erro) {
    // Trata violacao de UNIQUE no CPF (codigo PostgreSQL 23505)
    if (erro.code === '23505') {
      return res.status(409).json({ erro: 'CPF ja cadastrado no sistema.' });
    }
    next(erro);
  }
}

// PUT /api/voters/:id — Atualiza dados de um eleitor existente
async function atualizar(req, res, next) {
  try {
    // Visualizador nao pode editar registros
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem editar eleitores.' });
    }

    // UUID do eleitor a ser editado
    const { id } = req.params;

    // Verifica se o usuario tem permissao RBAC para acessar este eleitor
    const eleitorExistente = await verificarAcessoEleitor(req.usuario, id);

    // Retorna 404 se eleitor nao encontrado ou acesso negado ao Cabo Eleitoral
    if (!eleitorExistente) {
      return res.status(404).json({ erro: 'Eleitor nao encontrado ou acesso negado.' });
    }

    // Extrai campos editaveis do corpo da requisicao
    const {
      nome,
      cpf,
      titulo_eleitor,
      data_nascimento,
      telefone,
      whatsapp,
      email,
      endereco,
      bairro,
      cidade,
      uf,
      cep,
      zona_eleitoral,
      secao_eleitoral,
      status_voto,
      observacoes,
    } = req.body;

    // Valida status_voto se foi informado na edicao
    if (status_voto && !STATUS_VOTO_VALIDOS.includes(status_voto)) {
      return res.status(400).json({
        erro: 'Status de voto invalido.',
        status_validos: STATUS_VOTO_VALIDOS,
      });
    }

    // Cabo Eleitoral nao pode reatribuir eleitor a outro apoiador
    let apoiadorId = eleitorExistente.apoiador_id;

    // Admin e coordenador podem alterar apoiador_id via body
    if (temAcessoAmplo(req.usuario) && req.body.apoiador_id !== undefined) {
      apoiadorId = req.body.apoiador_id;
    }

    // SQL: atualiza campos do eleitor (updated_at e atualizado via trigger no schema)
    const resultado = await query(
      `UPDATE eleitores SET
         nome             = COALESCE($2, nome),
         cpf              = COALESCE($3, cpf),
         titulo_eleitor   = COALESCE($4, titulo_eleitor),
         data_nascimento  = COALESCE($5, data_nascimento),
         telefone         = COALESCE($6, telefone),
         whatsapp         = COALESCE($7, whatsapp),
         email            = COALESCE($8, email),
         endereco         = COALESCE($9, endereco),
         bairro           = COALESCE($10, bairro),
         cidade           = COALESCE($11, cidade),
         uf               = COALESCE($12, uf),
         cep              = COALESCE($13, cep),
         zona_eleitoral   = COALESCE($14, zona_eleitoral),
         secao_eleitoral  = COALESCE($15, secao_eleitoral),
         status_voto      = COALESCE($16::status_voto, status_voto),
         observacoes      = COALESCE($17, observacoes),
         apoiador_id      = $18
       WHERE id = $1
       RETURNING *`,
      [
        id,
        nome || null,
        cpf || null,
        titulo_eleitor || null,
        data_nascimento || null,
        telefone || null,
        whatsapp || null,
        email || null,
        endereco || null,
        bairro || null,
        cidade || null,
        uf || null,
        cep || null,
        zona_eleitoral || null,
        secao_eleitoral || null,
        status_voto || null,
        observacoes || null,
        apoiadorId,
      ]
    );

    // Eleitor atualizado retornado pelo RETURNING
    const eleitorAtualizado = resultado.rows[0];

    // Ajusta contador votos_confirmados se status_voto mudou para/de confirmado
    const statusAnterior = eleitorExistente.status_voto;
    const statusNovo = eleitorAtualizado.status_voto;

    // Se mudou de nao-confirmado para confirmado, incrementa votos_confirmados
    if (statusAnterior !== 'confirmado' && statusNovo === 'confirmado') {
      await atualizarContadoresApoiador(apoiadorId, 0, 1);
    }

    // Se mudou de confirmado para outro status, decrementa votos_confirmados
    if (statusAnterior === 'confirmado' && statusNovo !== 'confirmado') {
      await atualizarContadoresApoiador(apoiadorId, 0, -1);
    }

    // Retorna 200 com eleitor atualizado
    return res.status(200).json({
      mensagem: 'Eleitor atualizado com sucesso.',
      eleitor: eleitorAtualizado,
    });
  } catch (erro) {
    if (erro.code === '23505') {
      return res.status(409).json({ erro: 'CPF ja cadastrado no sistema.' });
    }
    next(erro);
  }
}

// DELETE /api/voters/:id — Remove um eleitor do sistema
async function excluir(req, res, next) {
  try {
    // Visualizador nao pode excluir registros
    if (req.usuario.nivel === 'visualizador') {
      return res.status(403).json({ erro: 'Visualizadores nao podem excluir eleitores.' });
    }

    // UUID do eleitor a ser excluido
    const { id } = req.params;

    // Verifica permissao RBAC antes de excluir
    const eleitorExistente = await verificarAcessoEleitor(req.usuario, id);

    // Retorna 404 se nao encontrado ou sem permissao
    if (!eleitorExistente) {
      return res.status(404).json({ erro: 'Eleitor nao encontrado ou acesso negado.' });
    }

    // Apenas admin e coordenador podem excluir; Cabo Eleitoral nao exclui (regra de negocio)
    if (ehCaboEleitoral(req.usuario)) {
      return res.status(403).json({
        erro: 'Cabo Eleitoral nao tem permissao para excluir eleitores. Contate o coordenador.',
      });
    }

    // SQL: remove eleitor da tabela (historico_status_voto e CASCADE conforme schema)
    await query(
      `DELETE FROM eleitores WHERE id = $1`,
      [id]
    );

    // Decrementa cadastros_realizados do apoiador vinculado
    await atualizarContadoresApoiador(eleitorExistente.apoiador_id, -1, 0);

    // Se eleitor excluido tinha voto confirmado, decrementa votos_confirmados
    if (eleitorExistente.status_voto === 'confirmado') {
      await atualizarContadoresApoiador(eleitorExistente.apoiador_id, 0, -1);
    }

    // Retorna 200 confirmando exclusao
    return res.status(200).json({
      mensagem: 'Eleitor excluido com sucesso.',
      id,
    });
  } catch (erro) {
    next(erro);
  }
}

// Exporta handlers do controller para uso nas rotas
module.exports = {
  listar,
  buscarPorId,
  criar,
  atualizar,
  excluir,
};
