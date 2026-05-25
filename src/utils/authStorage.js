// Chave do localStorage para o token JWT retornado pelo backend
export const CHAVE_TOKEN = 'gestor_eleitoral_token';

// Chave do localStorage para os dados do usuario logado (JSON)
export const CHAVE_USUARIO = 'gestor_eleitoral_usuario';

// Verifica se existe token JWT salvo no navegador
export function estaAutenticado() {
  const token = localStorage.getItem(CHAVE_TOKEN);
  return Boolean(token && token.trim().length > 0);
}
