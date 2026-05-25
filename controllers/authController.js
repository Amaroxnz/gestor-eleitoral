// GESTOR ELEITORAL PRO — Autenticação e cadastro multi-tenant
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query, getClient } = require('../config/db');
const { NIVEIS_VALIDOS } = require('../middlewares/authMiddleware');
const {
  CARGOS_POLITICOS,
  ROTULOS_CARGO,
  cargoValido,
  rotuloCargo,
} = require('../constants/cargosPoliticos');
const { gerarTenantSlug } = require('../utils/tenant');

const BCRYPT_ROUNDS = 10;
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = parseInt(process.env.JWT_EXPIRES_IN, 10) || 86400;
const NIVEL_PADRAO_CADASTRO_PUBLICO = 'operador';

const SQL_USUARIO_LOGIN = `
  SELECT u.id, u.campanha_id, u.nivel, u.nome, u.email, u.senha_hash, u.telefone, u.ativo,
         c.cargo_politico, c.modo_sistema, c.nome_candidato, c.nome_exibicao, c.municipio, c.uf, c.tenant_slug
  FROM usuarios u
  INNER JOIN campanhas c ON c.id = u.campanha_id
  WHERE u.email = $1
`;

function montarUsuarioResposta(row) {
  return {
    id: row.id,
    campanha_id: row.campanha_id,
    nivel: row.nivel,
    nome: row.nome,
    email: row.email,
    telefone: row.telefone,
    cargo_politico: row.cargo_politico,
    modo_sistema: row.modo_sistema,
    nome_candidato: row.nome_candidato,
    nome_exibicao: row.nome_exibicao || row.nome_candidato,
    municipio: row.municipio,
    uf: row.uf,
    tenant_slug: row.tenant_slug,
    cargo_rotulo: rotuloCargo(row.cargo_politico),
  };
}

async function login(req, res, next) {
  try {
    const { email, senha } = req.body;
    if (!email || !senha) {
      return res.status(400).json({ erro: 'E-mail e senha sao obrigatorios.' });
    }

    const resultado = await query(SQL_USUARIO_LOGIN, [email.toLowerCase().trim()]);
    if (resultado.rows.length === 0) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    const usuario = resultado.rows[0];
    if (!usuario.ativo) {
      return res.status(403).json({ erro: 'Conta desativada. Contate o administrador.' });
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha_hash);
    if (!senhaValida) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    await query(`UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = $1`, [usuario.id]);

    const payloadToken = {
      id: usuario.id,
      campanha_id: usuario.campanha_id,
      nivel: usuario.nivel,
      email: usuario.email,
      cargo_politico: usuario.cargo_politico,
    };

    const token = jwt.sign(payloadToken, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    const usuarioPublico = montarUsuarioResposta(usuario);

    return res.status(200).json({
      mensagem: 'Login realizado com sucesso.',
      token,
      usuario: usuarioPublico,
      expira_em_segundos: JWT_EXPIRES_IN,
    });
  } catch (erro) {
    next(erro);
  }
}

function listarCargosPoliticos(req, res) {
  const dados = CARGOS_POLITICOS.map((valor) => ({
    valor,
    rotulo: ROTULOS_CARGO[valor],
  }));
  return res.status(200).json({ dados });
}

async function registrarNovaConta(req, res, next) {
  const client = await getClient();

  try {
    const {
      nome,
      nome_candidato,
      email,
      senha,
      telefone,
      cargo_politico,
      municipio,
      uf,
      ano_eleicao,
      modo_sistema,
    } = req.body;

    if (!nome?.trim() || !nome_candidato?.trim() || !email?.trim() || !senha || !cargo_politico) {
      return res.status(400).json({
        erro: 'Campos obrigatorios: nome, nome_candidato, email, senha e cargo_politico.',
      });
    }

    if (!cargoValido(cargo_politico)) {
      return res.status(400).json({
        erro: 'Cargo politico invalido.',
        cargos_validos: CARGOS_POLITICOS,
      });
    }

    if (senha.length < 6) {
      return res.status(400).json({ erro: 'A senha deve ter no minimo 6 caracteres.' });
    }

    const ano = parseInt(ano_eleicao, 10) || new Date().getFullYear() + (new Date().getMonth() >= 6 ? 2 : 0);
    const emailNorm = email.toLowerCase().trim();
    const slug = gerarTenantSlug(nome_candidato, cargo_politico);
    const cargoLegado = ROTULOS_CARGO[cargo_politico];
    const modo = modo_sistema === 'gabinete' ? 'gabinete' : 'campanha';

    const emailExiste = await query(`SELECT id FROM usuarios WHERE email = $1`, [emailNorm]);
    if (emailExiste.rows.length > 0) {
      return res.status(409).json({ erro: 'E-mail ja cadastrado. Faca login ou recupere sua conta.' });
    }

    const senhaHash = await bcrypt.hash(senha, BCRYPT_ROUNDS);

    await client.query('BEGIN');

    const campanhaInsert = await client.query(
      `INSERT INTO campanhas (
         nome_candidato, nome_exibicao, cargo, cargo_politico, municipio, uf,
         ano_eleicao, status, modo_sistema, tenant_slug
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ativa', $8, $9)
       RETURNING id, cargo_politico, modo_sistema, nome_candidato, tenant_slug`,
      [
        nome_candidato.trim(),
        nome_candidato.trim(),
        cargoLegado,
        cargo_politico,
        municipio?.trim() || null,
        uf?.trim()?.toUpperCase()?.slice(0, 2) || null,
        ano,
        modo,
        slug,
      ]
    );

    const campanha = campanhaInsert.rows[0];

    const usuarioInsert = await client.query(
      `INSERT INTO usuarios (campanha_id, nivel, nome, email, senha_hash, telefone)
       VALUES ($1, 'admin', $2, $3, $4, $5)
       RETURNING id, campanha_id, nivel, nome, email, telefone`,
      [campanha.id, nome.trim(), emailNorm, senhaHash, telefone?.trim() || null]
    );

    const usuario = usuarioInsert.rows[0];

    await client.query(
      `UPDATE campanhas SET proprietario_usuario_id = $1 WHERE id = $2`,
      [usuario.id, campanha.id]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      mensagem: 'Conta institucional criada com sucesso. Voce e o Administrador desta instancia isolada.',
      tenant: {
        campanha_id: campanha.id,
        tenant_slug: campanha.tenant_slug,
        cargo_politico: campanha.cargo_politico,
        modo_sistema: campanha.modo_sistema,
      },
      usuario: {
        ...usuario,
        cargo_politico: campanha.cargo_politico,
        cargo_rotulo: rotuloCargo(campanha.cargo_politico),
        nome_candidato: campanha.nome_candidato,
      },
    });
  } catch (erro) {
    await client.query('ROLLBACK').catch(() => {});

    if (erro.code === '23505') {
      return res.status(409).json({ erro: 'E-mail ou instancia ja cadastrados.' });
    }
    if (erro.code === '42703') {
      return res.status(500).json({
        erro: 'Banco desatualizado. Execute database/migrations/002_multi_tenant_cargos.sql no pgAdmin.',
      });
    }
    next(erro);
  } finally {
    client.release();
  }
}

async function registrarMembroEquipe(req, res, next) {
  try {
    const { campanha_id, nome, email, senha, nivel, telefone } = req.body;
    const ehAdminLogado = req.usuario?.nivel === 'admin';

    if (!ehAdminLogado) {
      return res.status(403).json({ erro: 'Apenas o administrador da conta pode convidar membros.' });
    }

    if (!nome?.trim() || !email?.trim() || !senha) {
      return res.status(400).json({ erro: 'Campos obrigatorios: nome, email e senha.' });
    }

    if (campanha_id && campanha_id !== req.usuario.campanha_id) {
      return res.status(403).json({
        erro: 'Nao e permitido cadastrar usuarios em outra instancia (tenant).',
      });
    }

    const campanhaId = req.usuario.campanha_id;
    let nivelAcesso = nivel && NIVEIS_VALIDOS.includes(nivel) ? nivel : NIVEL_PADRAO_CADASTRO_PUBLICO;

    if (nivelAcesso === 'admin') {
      return res.status(403).json({
        erro: 'Novos administradores devem criar conta propria em /register.',
      });
    }

    if (senha.length < 6) {
      return res.status(400).json({ erro: 'A senha deve ter no minimo 6 caracteres.' });
    }

    const emailNorm = email.toLowerCase().trim();
    const emailExiste = await query(`SELECT id FROM usuarios WHERE email = $1`, [emailNorm]);
    if (emailExiste.rows.length > 0) {
      return res.status(409).json({ erro: 'E-mail ja cadastrado.' });
    }

    const senhaHash = await bcrypt.hash(senha, BCRYPT_ROUNDS);

    const novoUsuario = await query(
      `INSERT INTO usuarios (campanha_id, nivel, nome, email, senha_hash, telefone)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, campanha_id, nivel, nome, email, telefone, ativo`,
      [campanhaId, nivelAcesso, nome.trim(), emailNorm, senhaHash, telefone || null]
    );

    return res.status(201).json({
      mensagem: 'Membro da equipe cadastrado na sua instancia.',
      usuario: novoUsuario.rows[0],
      registrado_por: req.usuario.id,
    });
  } catch (erro) {
    if (erro.code === '23505') {
      return res.status(409).json({ erro: 'E-mail ja cadastrado.' });
    }
    next(erro);
  }
}

async function registrar(req, res, next) {
  try {
    const { nova_conta, campanha_id, cargo_politico, nome_candidato } = req.body;

    const ehCadastroInstitucional =
      nova_conta === true ||
      (!req.usuario && cargo_politico && nome_candidato && !campanha_id);

    if (ehCadastroInstitucional) {
      return registrarNovaConta(req, res, next);
    }

    if (req.usuario) {
      return registrarMembroEquipe(req, res, next);
    }

    return res.status(400).json({
      erro: 'Cadastro publico de equipe desativado. Crie sua conta institucional ou solicite convite ao administrador.',
      dica: 'Use o formulario de nova conta com cargo politico.',
    });
  } catch (erro) {
    next(erro);
  }
}

async function listarCampanhasCadastro(req, res, next) {
  try {
    if (!req.usuario || req.usuario.nivel !== 'admin') {
      return res.status(403).json({
        erro: 'Listagem de campanhas restrita. Cadastre nova conta institucional em /register.',
      });
    }

    const resultado = await query(
      `SELECT id, nome_candidato, cargo_politico, municipio, uf, ano_eleicao, tenant_slug
       FROM campanhas
       WHERE id = $1`,
      [req.usuario.campanha_id]
    );

    return res.status(200).json({ dados: resultado.rows });
  } catch (erro) {
    next(erro);
  }
}

async function perfil(req, res, next) {
  try {
    return res.status(200).json({ usuario: req.usuario });
  } catch (erro) {
    next(erro);
  }
}

module.exports = {
  login,
  registrar,
  registrarNovaConta,
  perfil,
  listarCampanhasCadastro,
  listarCargosPoliticos,
};
