// =============================================================================
// GESTOR ELEITORAL PRO — Script de teste de conexao PostgreSQL
// =============================================================================
// Rode isolado: node test-db.js
// Nao sobe o Express — apenas valida .env + banco + tabelas.
// =============================================================================

require('dotenv').config();
const { Pool } = require('pg');

// Lista variaveis obrigatorias do .env
const VARIAVEIS = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];

console.log('=== TESTE DE CONEXAO — Gestor Eleitoral Pro ===\n');

// 1) Verifica se .env foi carregado
console.log('1) Variaveis do .env:');
let faltando = false;
VARIAVEIS.forEach((nome) => {
  const valor = process.env[nome];
  if (!valor) {
    console.log(`   [X] ${nome} — NAO DEFINIDA`);
    faltando = true;
  } else {
    const exibir = nome === 'DB_PASSWORD' ? '****' : valor;
    console.log(`   [OK] ${nome} = ${exibir}`);
  }
});

if (faltando) {
  console.error('\nCorrija o arquivo backend/.env antes de continuar.');
  process.exit(1);
}

// Alerta se porta nao for a padrao do PostgreSQL
if (String(process.env.DB_PORT) !== '5432') {
  console.warn(`\n   [!] DB_PORT=${process.env.DB_PORT} — padrao do PostgreSQL e 5432. Porta errada causa ECONNREFUSED.`);
}

// 2) Tenta conectar
console.log('\n2) Conectando ao PostgreSQL...');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionTimeoutMillis: 5000,
});

async function executarTestes() {
  let client;

  try {
    client = await pool.connect();
    console.log('   [OK] Conexao estabelecida.\n');

    // 3) Hora do servidor
    const agora = await client.query('SELECT NOW() AS agora');
    console.log('3) Servidor respondeu:', agora.rows[0].agora);

    // 4) Contagem de tabelas principais
    console.log('\n4) Tabelas e registros:');
    const tabelas = [
      'campanhas',
      'usuarios',
      'eleitores',
      'apoiadores',
      'demandas_comunidade',
      'movimentacoes_financeiras',
    ];

    for (const tabela of tabelas) {
      try {
        const r = await client.query(`SELECT COUNT(*)::int AS total FROM ${tabela}`);
        console.log(`   [OK] ${tabela}: ${r.rows[0].total} registro(s)`);
      } catch (e) {
        console.log(`   [X] ${tabela}: ${e.message} (schema.sql foi executado?)`);
      }
    }

    // 5) Aviso se nao houver campanha/usuario para login
    const campanhas = await client.query('SELECT COUNT(*)::int AS n FROM campanhas');
    const usuarios = await client.query('SELECT COUNT(*)::int AS n FROM usuarios');

    console.log('\n5) Login no sistema:');
    if (campanhas.rows[0].n === 0) {
      console.log('   [!] Nenhuma campanha — insira uma linha em campanhas para cadastrar usuarios.');
    }
    if (usuarios.rows[0].n === 0) {
      console.log('   [!] Nenhum usuario — crie conta em /register ou POST /api/auth/register.');
    } else {
      const emails = await client.query('SELECT email, nivel, ativo FROM usuarios LIMIT 5');
      emails.rows.forEach((u) => {
        console.log(`   [OK] ${u.email} (${u.nivel}) ativo=${u.ativo}`);
      });
    }

    console.log('\n=== SUCESSO: Node consegue conversar com o PostgreSQL ===\n');
    console.log('Proximo passo: node server.js');
  } catch (erro) {
    console.error('\n=== FALHA NA CONEXAO ===\n');
    console.error(`   Codigo PostgreSQL: ${erro.code || 'N/A'}`);
    console.error(`   Usuario tentado: ${process.env.DB_USER}`);
    console.error(`   Host: ${process.env.DB_HOST}:${process.env.DB_PORT}`);
    console.error(`   Banco: ${process.env.DB_NAME}`);
    if (erro.message) console.error(`   Mensagem: ${erro.message}`);

    if (erro.code === 'ECONNREFUSED') {
      console.error('Causa provavel: PostgreSQL parado OU DB_PORT errada no .env.');
      console.error('Solucao: use DB_PORT=5432 e inicie o servico PostgreSQL no Windows.');
    } else if (erro.code === '28P01') {
      console.error('Causa: SENHA ERRADA para o usuario no .env (nao e falta de campanhas/tabelas).');
      console.error('Solucao: abra pgAdmin, conecte no servidor e use a MESMA senha em DB_PASSWORD.');
      console.error('        Se usa usuario "postgres", DB_USER=postgres e a senha da instalacao.');
    } else if (erro.code === '3D000') {
      console.error('Causa: banco DB_NAME nao existe. Crie gestor_eleitoral no pgAdmin.');
    } else {
      console.error('Erro:', erro.message || erro.code || erro);
    }

    if (erro.errors) {
      erro.errors.forEach((e, i) => console.error(`  detalhe[${i}]:`, e.message));
    }

    process.exit(1);
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

executarTestes();
