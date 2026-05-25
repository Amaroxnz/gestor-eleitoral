// =============================================================================
// GESTOR ELEITORAL PRO — Configuracao de Conexao com PostgreSQL
// =============================================================================
// Este modulo exporta um pool de conexoes reutilizavel para todo o backend.
// O pool gerencia multiplas conexoes simultaneas de forma eficiente.
// =============================================================================

// Importa o modulo 'dotenv' para carregar variaveis do arquivo .env no process.env
require('dotenv').config();

// Importa a classe Pool do pacote 'pg' (driver oficial PostgreSQL para Node.js)
const { Pool } = require('pg');

// Cria uma instancia do pool de conexoes com as credenciais lidas do .env
const pool = new Pool({
  // Endereco do servidor PostgreSQL (ex.: localhost, IP ou hostname)
  host: process.env.DB_HOST,

  // Porta TCP do PostgreSQL (padrao: 5432)
  port: Number(process.env.DB_PORT),

  // Nome do banco de dados onde o schema.sql foi executado
  database: process.env.DB_NAME,

  // Usuario autenticado no PostgreSQL
  user: process.env.DB_USER,

  // Senha do usuario do PostgreSQL
  password: process.env.DB_PASSWORD,

  // Numero maximo de conexoes abertas simultaneamente no pool
  max: 20,

  // Tempo (ms) que uma conexao ociosa permanece aberta antes de ser fechada
  idleTimeoutMillis: 30000,

  // Tempo maximo (ms) para aguardar uma conexao disponivel antes de falhar
  connectionTimeoutMillis: 5000,
});

// Registra listener de erro no pool para evitar crash silencioso da aplicacao
pool.on('error', (err) => {
  // Exibe erro de conexao no console para diagnostico em producao
  console.error('[DB] Erro inesperado no pool de conexoes PostgreSQL:', err.message);
});

// Extrai mensagem legivel de erros do pg (inclui AggregateError sem .message)
function mensagemErroDb(erro) {
  if (!erro) return 'Erro desconhecido';
  if (erro.message) return erro.message;
  if (erro.code) return erro.code;
  if (Array.isArray(erro.errors) && erro.errors[0]?.message) {
    return erro.errors.map((e) => e.message).join(' | ');
  }
  return String(erro);
}

// Funcao auxiliar que testa a conexao com o banco ao iniciar o servidor
async function testarConexao() {
  let client;

  try {
    // Obtem uma conexao do pool para executar uma query de verificacao
    client = await pool.connect();

    // Executa query simples para confirmar que o PostgreSQL responde
    const resultado = await client.query('SELECT NOW() AS data_servidor');

    // Exibe data/hora retornada pelo servidor PostgreSQL no console
    console.log('[DB] Conexao PostgreSQL estabelecida com sucesso em:', resultado.rows[0].data_servidor);

    // Retorna true indicando que a conexao foi bem-sucedida
    return true;
  } catch (erro) {
    // Exibe mensagem de erro caso a conexao falhe (host, porta, senha, banco inexistente)
    console.error('[DB] Falha ao conectar ao PostgreSQL:', mensagemErroDb(erro));
    console.error('[DB] Verifique .env → DB_HOST, DB_PORT (5432), DB_USER, DB_PASSWORD, DB_NAME');

    // Retorna false indicando falha na conexao
    return false;
  } finally {
    // Libera a conexao de volta ao pool (obrigatorio apos pool.connect())
    if (client) client.release();
  }
}

// Funcao wrapper para executar queries SQL usando o pool (usada pelos models)
async function query(textoSql, parametros = []) {
  // Delega a execucao da query ao pool, que gerencia conexoes automaticamente
  return pool.query(textoSql, parametros);
}

async function getClient() {
  return pool.connect();
}

module.exports = {
  pool,
  query,
  getClient,
  testarConexao,
};
