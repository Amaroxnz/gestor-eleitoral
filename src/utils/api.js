// =============================================================================
// GESTOR ELEITORAL PRO — Cliente HTTP para consumo da API do backend
// =============================================================================

import { CHAVE_TOKEN } from './authStorage.js';
import { API_BASE } from '../config/appConfig.js';

// Executa requisicao autenticada com token JWT no header Authorization
export async function apiRequest(caminho, opcoes = {}) {
  // Verifica se API_BASE está configurada (evita HTTP 405 no GitHub Pages)
  if (!API_BASE) {
    throw new Error(
      'API não configurada. Defina a variável VITE_API_URL no ambiente de produção. ' +
      'Consulte o DEPLOY.md para instruções.'
    );
  }

  // Le token JWT do localStorage do navegador
  const token = localStorage.getItem(CHAVE_TOKEN);

  // Monta URL completa concatenando base e caminho do endpoint
  const url = `${API_BASE}${caminho}`;

  let resposta;
  try {
    // Executa fetch com headers padrao + Authorization Bearer
    resposta = await fetch(url, {
      ...opcoes,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opcoes.headers,
      },
    });
  } catch (erroRede) {
    // Erro de rede (servidor offline, CORS bloqueado, etc.)
    throw new Error(
      'Servidor indisponível. Verifique se o backend está em execução e se ' +
      'VITE_API_URL aponta para o endereço correto.'
    );
  }

  // HTTP 405: método não permitido — geralmente indica URL de API errada (ex.: GitHub Pages)
  if (resposta.status === 405) {
    throw new Error(
      `HTTP 405 — O servidor em "${API_BASE}" não aceita ${opcoes.method || 'GET'} nesse endpoint. ` +
      'Verifique se VITE_API_URL aponta para o backend Express correto e não para o frontend hospedado.'
    );
  }

  // Converte corpo da resposta para JSON (objeto JavaScript)
  const dados = await resposta.json().catch(() => ({}));

  // Se status HTTP indicar erro, lanca excecao com mensagem do backend
  if (!resposta.ok) {
    const mensagem =
      dados.erro ||
      dados.mensagem ||
      `Erro na requisicao a API (HTTP ${resposta.status}).`;
    const erro = new Error(mensagem);
    erro.status = resposta.status;
    erro.dados = dados;
    throw erro;
  }

  // Retorna dados JSON em caso de sucesso
  return dados;
}

// GET autenticado simplificado
export function apiGet(caminho) {
  return apiRequest(caminho, { method: 'GET' });
}

// POST autenticado com corpo JSON
export function apiPost(caminho, corpo) {
  return apiRequest(caminho, {
    method: 'POST',
    body: JSON.stringify(corpo),
  });
}

// PUT autenticado com corpo JSON
export function apiPut(caminho, corpo) {
  return apiRequest(caminho, {
    method: 'PUT',
    body: JSON.stringify(corpo),
  });
}

// PATCH autenticado com corpo JSON
export function apiPatch(caminho, corpo) {
  return apiRequest(caminho, {
    method: 'PATCH',
    body: JSON.stringify(corpo),
  });
}

// DELETE autenticado
export function apiDelete(caminho) {
  return apiRequest(caminho, { method: 'DELETE' });
}
