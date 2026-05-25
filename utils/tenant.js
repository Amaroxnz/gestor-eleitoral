// Utilitários multi-tenant — isolamento obrigatório por campanha_id (tenant)

function exigirCampanhaId(usuario) {
  if (!usuario?.campanha_id) {
    const erro = new Error('Contexto de campanha (tenant) não encontrado no usuário autenticado.');
    erro.status = 403;
    throw erro;
  }
  return usuario.campanha_id;
}

function aplicarFiltroTenant(aliasTabela, usuario, parametros, indiceInicial = 1) {
  const campanhaId = exigirCampanhaId(usuario);
  const condicao = `${aliasTabela}.campanha_id = $${indiceInicial}`;
  return {
    condicao,
    parametros: [campanhaId],
    proximoIndice: indiceInicial + 1,
  };
}

function gerarTenantSlug(nome, cargo) {
  const base = `${nome}-${cargo}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  const sufixo = Date.now().toString(36);
  return `${base}-${sufixo}`;
}

module.exports = {
  exigirCampanhaId,
  aplicarFiltroTenant,
  gerarTenantSlug,
};
