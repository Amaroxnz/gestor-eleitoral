// =============================================================================
// GESTOR ELEITORAL PRO — Lista de Eleitores Cadastrados
// =============================================================================
// Tabela com filtros por bairro e disparo WhatsApp via API de integracao.
// =============================================================================

// Importa React e hooks para estado, efeito e referencia ao montar/atualizar DOM
import React, { useState, useEffect, useCallback } from 'react';

import { apiGet, apiPost } from '../utils/api.js';
import { BadgeStatus } from '../components/ui/ExecutiveUI.jsx';

// Componente principal da pagina de listagem de eleitores
function VotersList() {
  // useState: array de eleitores retornados pela API GET /api/voters
  const [eleitores, setEleitores] = useState([]);

  // useState: valor do filtro por bairro digitado pelo usuario
  const [filtroBairro, setFiltroBairro] = useState('');

  // useState: texto aplicado na ultima busca (evita buscar a cada tecla)
  const [bairroAplicado, setBairroAplicado] = useState('');

  // useState: controla loading da tabela
  const [carregando, setCarregando] = useState(true);

  // useState: mensagem de erro da API
  const [erro, setErro] = useState('');

  // useState: objeto paginacao retornado pelo backend
  const [paginacao, setPaginacao] = useState({ pagina: 1, total: 0, total_paginas: 0 });

  // useState: ID do eleitor com envio WhatsApp em andamento (desabilita botao)
  const [enviandoId, setEnviandoId] = useState(null);

  // useState: feedback de sucesso/erro do disparo WhatsApp
  const [feedbackWhatsapp, setFeedbackWhatsapp] = useState('');

  // useCallback: funcao memoizada que busca eleitores na API
  const carregarEleitores = useCallback(async (pagina = 1, bairro = bairroAplicado) => {
    // Ativa indicador de carregamento na tabela
    setCarregando(true);
    setErro('');

    try {
      // Monta query string com paginacao e filtro opcional de bairro
      const params = new URLSearchParams({
        page: String(pagina),
        limit: '20',
      });

      // Adiciona filtro bairro apenas se informado (backend usa ILIKE)
      if (bairro.trim()) {
        params.append('bairro', bairro.trim());
      }

      // GET /api/voters?page=&limit=&bairro= — lista eleitores com RBAC
      const dados = await apiGet(`/voters?${params.toString()}`);

      // Atualiza state eleitores — React re-renderiza a tabela no DOM
      setEleitores(dados.dados || []);

      // Atualiza metadados de paginacao
      setPaginacao(dados.paginacao || { pagina: 1, total: 0, total_paginas: 0 });
    } catch (err) {
      setErro(err.message || 'Erro ao carregar eleitores.');
      setEleitores([]);
    } finally {
      setCarregando(false);
    }
  }, [bairroAplicado]);

  // useEffect: carrega eleitores ao montar componente e quando filtro aplicado muda
  useEffect(() => {
    carregarEleitores(1, bairroAplicado);
  }, [bairroAplicado, carregarEleitores]);

  // Aplica filtro de bairro ao clicar em Buscar ou pressionar Enter
  function handleFiltrar(evento) {
    evento.preventDefault();
    setBairroAplicado(filtroBairro);
  }

  // Limpa filtro e recarrega lista completa
  function handleLimparFiltro() {
    setFiltroBairro('');
    setBairroAplicado('');
  }

  // Dispara mensagem WhatsApp para um eleitor via POST /api/integrations/whatsapp/send
  async function handleDispararWhatsapp(eleitor) {
    // Obtem telefone: prioriza whatsapp, senao telefone
    const telefone = eleitor.whatsapp || eleitor.telefone;

    // Valida se eleitor possui numero para envio
    if (!telefone) {
      setFeedbackWhatsapp(`Eleitor ${eleitor.nome} nao possui WhatsApp ou telefone cadastrado.`);
      return;
    }

    // Solicita texto da mensagem ao usuario via prompt nativo do navegador
    const texto = window.prompt(
      `Mensagem para ${eleitor.nome}:`,
      'Ola! Estamos entrando em contato em nome da nossa campanha eleitoral.'
    );

    // Cancela se usuario fechou prompt sem texto
    if (!texto || !texto.trim()) {
      return;
    }

    // Marca eleitor como "enviando" — desabilita botao na linha da tabela
    setEnviandoId(eleitor.id);
    setFeedbackWhatsapp('');

    try {
      // POST /api/integrations/whatsapp/send — integracao Evolution API (simulada ou real)
      const resultado = await apiPost('/integrations/whatsapp/send', {
        telefone,
        texto: texto.trim(),
        eleitor_id: eleitor.id,
      });

      // Exibe feedback de sucesso no DOM
      setFeedbackWhatsapp(
        resultado.simulado
          ? `Mensagem simulada enviada para ${eleitor.nome} com sucesso.`
          : `Mensagem enviada para ${eleitor.nome} com sucesso.`
      );
    } catch (err) {
      setFeedbackWhatsapp(err.message || 'Falha ao enviar mensagem via WhatsApp.');
    } finally {
      // Libera botao de envio
      setEnviandoId(null);
    }
  }

  // Renderiza pagina completa no DOM
  return (
    <div className="p-6 lg:p-10 max-w-[1400px] mx-auto">
      <header className="gov-page-header mb-6">
        <p className="gov-section-title mb-2">Base territorial</p>
        <h1>Registro de eleitores</h1>
        <p>{paginacao.total.toLocaleString('pt-BR')} registro(s) consolidados</p>
      </header>

      {/* Feedback do disparo WhatsApp */}
      {feedbackWhatsapp && (
        <div
          role="status"
          className="mb-4 p-4 bg-blue-50 border border-blue-200 text-blue-800 rounded-lg text-sm flex justify-between items-center"
        >
          <span>{feedbackWhatsapp}</span>
          <button
            type="button"
            onClick={() => setFeedbackWhatsapp('')}
            className="text-blue-600 hover:text-blue-800 font-bold ml-4"
            aria-label="Fechar mensagem"
          >
            ×
          </button>
        </div>
      )}

      {/* Formulario de filtro por bairro */}
      <form
        onSubmit={handleFiltrar}
        className="mb-6 flex flex-col sm:flex-row gap-3 gov-card p-4"
      >
        <div className="flex-1">
          <label htmlFor="bairro" className="block text-sm font-medium text-gray-700 mb-1">
            Filtrar por bairro
          </label>
          {/* input controlado: value ligado a filtroBairro, onChange atualiza state */}
          <input
            id="bairro"
            type="text"
            value={filtroBairro}
            onChange={(e) => setFiltroBairro(e.target.value)}
            placeholder="Ex.: Centro, Vila Nova..."
            className="gov-input"
          />
        </div>
        <div className="flex gap-2 items-end">
          <button
            type="submit"
            className="gov-btn-primary w-auto px-5"
          >
            Buscar
          </button>
          <button
            type="button"
            onClick={handleLimparFiltro}
            className="gov-btn-secondary px-5 py-2.5"
          >
            Limpar
          </button>
        </div>
      </form>

      {/* Mensagem de erro da API */}
      {erro && (
        <div role="alert" className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg text-sm">
          {erro}
        </div>
      )}

      {/* Container da tabela — overflow-x-auto permite scroll horizontal em mobile */}
      <div className="gov-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="gov-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Bairro</th>
                <th>Zona/Secao</th>
                <th>Status</th>
                <th>Contato</th>
                <th className="text-right">Acoes</th>
              </tr>
            </thead>
            <tbody>
              {/* Estado de carregamento: uma linha com skeleton */}
              {carregando && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-400">
                    Carregando eleitores...
                  </td>
                </tr>
              )}

              {/* Lista vazia apos carregar */}
              {!carregando && eleitores.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-400">
                    Nenhum eleitor encontrado.
                  </td>
                </tr>
              )}

              {/* map() itera array eleitores e cria uma <tr> por registro no DOM */}
              {!carregando &&
                eleitores.map((eleitor) => (
                  <tr key={eleitor.id}>
                    <td className="font-medium">{eleitor.nome}</td>
                    <td>{eleitor.bairro || '—'}</td>
                    <td className="font-mono text-xs">
                      {eleitor.zona_eleitoral ?? '—'} / {eleitor.secao_eleitoral ?? '—'}
                    </td>
                    <td>
                      <BadgeStatus status={eleitor.status_voto} />
                    </td>
                    <td className="font-mono text-xs">
                      {eleitor.whatsapp || eleitor.telefone || '—'}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => handleDispararWhatsapp(eleitor)}
                        disabled={enviandoId === eleitor.id}
                        className="gov-btn-secondary disabled:opacity-50"
                        title="Enviar mensagem via WhatsApp"
                      >
                        {enviandoId === eleitor.id ? 'Enviando...' : 'WhatsApp'}
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Paginacao — botoes manipulam pagina via carregarEleitores */}
        {paginacao.total_paginas > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex justify-between items-center bg-platinum-50">
            <span className="text-sm text-gray-500">
              Pagina {paginacao.pagina} de {paginacao.total_paginas}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={paginacao.pagina <= 1}
                onClick={() => carregarEleitores(paginacao.pagina - 1)}
                className="px-3 py-1 text-sm border rounded-lg disabled:opacity-40 hover:bg-white"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={paginacao.pagina >= paginacao.total_paginas}
                onClick={() => carregarEleitores(paginacao.pagina + 1)}
                className="px-3 py-1 text-sm border rounded-lg disabled:opacity-40 hover:bg-white"
              >
                Proxima
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default VotersList;
