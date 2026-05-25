const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET;
const NIVEIS_VALIDOS = ['admin', 'coordenador', 'operador', 'visualizador'];
const HIERARQUIA_NIVEIS = {
  visualizador: 1,
  operador: 2,
  coordenador: 3,
  admin: 4,
};

const SQL_USUARIO_COM_CAMPANHA = `
  SELECT
    u.id,
    u.campanha_id,
    u.nivel,
    u.nome,
    u.email,
    u.telefone,
    u.ativo,
    c.cargo_politico,
    c.cargo AS cargo_legado,
    c.modo_sistema,
    c.nome_candidato,
    c.nome_exibicao,
    c.municipio,
    c.uf,
    c.ano_eleicao,
    c.tenant_slug
  FROM usuarios u
  INNER JOIN campanhas c ON c.id = u.campanha_id
  WHERE u.id = $1
`;

function montarUsuarioSessao(row) {
  return {
    id: row.id,
    campanha_id: row.campanha_id,
    nivel: row.nivel,
    nome: row.nome,
    email: row.email,
    telefone: row.telefone,
    cargo_politico: row.cargo_politico,
    cargo_legado: row.cargo_legado,
    modo_sistema: row.modo_sistema,
    nome_candidato: row.nome_candidato,
    nome_exibicao: row.nome_exibicao || row.nome_candidato,
    municipio: row.municipio,
    uf: row.uf,
    ano_eleicao: row.ano_eleicao,
    tenant_slug: row.tenant_slug,
  };
}

async function autenticar(req, res, next) {
  try {
    const cabecalhoAuth = req.headers.authorization;
    if (!cabecalhoAuth) {
      return res.status(401).json({ erro: 'Token de autenticacao nao fornecido.' });
    }

    const [tipo, token] = cabecalhoAuth.split(' ');
    if (tipo !== 'Bearer' || !token) {
      return res.status(401).json({ erro: 'Formato de token invalido. Use: Bearer <token>' });
    }

    const payload = jwt.verify(token, JWT_SECRET);
    const resultado = await query(SQL_USUARIO_COM_CAMPANHA, [payload.id]);

    if (resultado.rows.length === 0) {
      return res.status(401).json({ erro: 'Usuario nao encontrado. Faca login novamente.' });
    }

    const usuario = resultado.rows[0];
    if (!usuario.ativo) {
      return res.status(403).json({ erro: 'Conta de usuario desativada. Contate o administrador.' });
    }

    req.usuario = montarUsuarioSessao(usuario);
    next();
  } catch (erro) {
    if (erro.name === 'TokenExpiredError') {
      return res.status(401).json({ erro: 'Token expirado. Faca login novamente.' });
    }
    if (erro.name === 'JsonWebTokenError') {
      return res.status(401).json({ erro: 'Token invalido.' });
    }
    next(erro);
  }
}

async function autenticarOpcional(req, res, next) {
  const cabecalhoAuth = req.headers.authorization;
  if (!cabecalhoAuth) return next();

  try {
    const [tipo, token] = cabecalhoAuth.split(' ');
    if (tipo !== 'Bearer' || !token) return next();

    const payload = jwt.verify(token, JWT_SECRET);
    const resultado = await query(SQL_USUARIO_COM_CAMPANHA, [payload.id]);

    if (resultado.rows.length > 0 && resultado.rows[0].ativo) {
      req.usuario = montarUsuarioSessao(resultado.rows[0]);
    }
  } catch {
    /* cadastro publico */
  }

  next();
}

function autorizarNiveis(...niveisPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ erro: 'Usuario nao autenticado.' });
    }
    if (!niveisPermitidos.includes(req.usuario.nivel)) {
      return res.status(403).json({
        erro: 'Acesso negado. Nivel de permissao insuficiente.',
        nivel_requerido: niveisPermitidos,
        nivel_atual: req.usuario.nivel,
      });
    }
    next();
  };
}

function autorizarNivelMinimo(nivelMinimo) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ erro: 'Usuario nao autenticado.' });
    }
    const nivelUsuario = HIERARQUIA_NIVEIS[req.usuario.nivel] || 0;
    const nivelExigido = HIERARQUIA_NIVEIS[nivelMinimo] || 0;
    if (nivelUsuario < nivelExigido) {
      return res.status(403).json({
        erro: 'Acesso negado. Nivel minimo insuficiente.',
        nivel_minimo: nivelMinimo,
        nivel_atual: req.usuario.nivel,
      });
    }
    next();
  };
}

function ehCaboEleitoral(usuario) {
  return usuario.nivel === 'operador';
}

function temAcessoAmplo(usuario) {
  return usuario.nivel === 'coordenador' || usuario.nivel === 'admin';
}

module.exports = {
  autenticar,
  autenticarOpcional,
  autorizarNiveis,
  autorizarNivelMinimo,
  ehCaboEleitoral,
  temAcessoAmplo,
  NIVEIS_VALIDOS,
  HIERARQUIA_NIVEIS,
};
