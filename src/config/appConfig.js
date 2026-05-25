// Configuração de URLs — desenvolvimento (/) vs GitHub Pages (/GESTOR-ELEITORAL/)

/** Base do React Router (sem barra final) */
export const ROUTER_BASENAME = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '';

/**
 * URL da API:
 * - Local (dev): /api  →  proxy do Vite encaminha para http://localhost:3001
 * - Produção   : VITE_API_URL DEVE ser definida no build (ex.: https://sua-api.onrender.com/api)
 *
 * ATENÇÃO: sem VITE_API_URL em produção as chamadas vão para o GitHub Pages
 * que não tem backend e responde com HTTP 405 (Method Not Allowed).
 */
const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

// Em produção (não-dev) sem VITE_API_URL definida: avisa no console e usa fallback
// que produzirá erros visíveis em vez de falhas silenciosas.
if (!import.meta.env.DEV && !apiUrl) {
  console.error(
    '[appConfig] VITE_API_URL não definida!\n' +
    'Configure a variável de ambiente VITE_API_URL no build de produção.\n' +
    'Exemplo: VITE_API_URL=https://sua-api.onrender.com/api\n' +
    'Sem isso, todas as requisições à API retornarão HTTP 405.'
  );
}

export const API_BASE = apiUrl || (import.meta.env.DEV ? '/api' : '');
