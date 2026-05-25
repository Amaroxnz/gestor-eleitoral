import React, { useState, useEffect } from 'react';
import { apiGet } from '../utils/api.js';
import { CHAVE_USUARIO } from '../utils/authStorage.js';
import { KpiCard, BadgeStatus, BadgeNivel } from '../components/ui/ExecutiveUI.jsx';
import { obterConfigDashboard } from '../utils/dashboardKpis.js';
import { NOME_SISTEMA } from '../constants/cargosPoliticos.js';

function formatarMoeda(valor) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor ?? 0);
}

function Dashboard() {
  const [totalEleitores, setTotalEleitores] = useState(0);
  const [votosConfirmados, setVotosConfirmados] = useState(0);
  const [demandasPendentes, setDemandasPendentes] = useState(0);
  const [saldoCampanha, setSaldoCampanha] = useState(null);
  const [ultimosEleitores, setUltimosEleitores] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [usuario, setUsuario] = useState(null);

  const config = obterConfigDashboard(usuario?.cargo_politico, usuario?.modo_sistema);

  useEffect(() => {
    const usuarioJson = localStorage.getItem(CHAVE_USUARIO);
    if (usuarioJson) setUsuario(JSON.parse(usuarioJson));
    carregarIndicadores();
  }, []);

  async function carregarIndicadores() {
    setCarregando(true);
    setErro('');

    try {
      const usuarioAtual = JSON.parse(localStorage.getItem(CHAVE_USUARIO) || 'null');
      const exibirFinanceiro =
        usuarioAtual?.nivel === 'admin' || usuarioAtual?.nivel === 'coordenador';

      const promessas = [
        apiGet('/voters?limit=1'),
        apiGet('/voters?status_voto=confirmado&limit=1'),
        apiGet('/demands?status=aberta&limit=1'),
        apiGet('/demands?status=em_analise&limit=1'),
        apiGet('/demands?status=em_andamento&limit=1'),
        apiGet('/voters?limit=8'),
      ];

      if (exibirFinanceiro) promessas.push(apiGet('/finance/balance'));

      const resultados = await Promise.all(promessas);

      setTotalEleitores(resultados[0].paginacao?.total ?? 0);
      setVotosConfirmados(resultados[1].paginacao?.total ?? 0);
      setDemandasPendentes(
        (resultados[2].paginacao?.total ?? 0) +
        (resultados[3].paginacao?.total ?? 0) +
        (resultados[4].paginacao?.total ?? 0)
      );
      setUltimosEleitores(resultados[5].dados || []);

      if (exibirFinanceiro && resultados[6]) {
        setSaldoCampanha(resultados[6].saldo_consolidado ?? 0);
      } else {
        setSaldoCampanha(null);
      }
    } catch (err) {
      console.error('[DASHBOARD]', err);
      setErro(err.message || 'Erro ao consolidar indicadores.');
    } finally {
      setCarregando(false);
    }
  }

  const exibirSaldo = usuario?.nivel === 'admin' || usuario?.nivel === 'coordenador';
  const percentualMeta =
    totalEleitores > 0 ? Math.round((votosConfirmados / totalEleitores) * 100) : 0;

  return (
    <div className="p-6 lg:p-10 max-w-[1400px] mx-auto">
      <header className="gov-page-header mb-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="gov-section-title mb-2">{NOME_SISTEMA}</p>
          <h1>{config.tituloPainel}</h1>
          <p>{config.subtituloPainel}</p>
          {usuario?.nome_exibicao && (
            <p className="text-xs text-navy-700 mt-2 font-medium">
              Instancia: {usuario.nome_exibicao}
              {usuario.cargo_rotulo ? ` · ${usuario.cargo_rotulo}` : ''}
              {usuario.uf ? ` · ${usuario.uf}` : ''}
            </p>
          )}
        </div>
        {usuario && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900">{usuario.nome}</p>
              <p className="text-xs text-slate-500">{usuario.email}</p>
            </div>
            <BadgeNivel nivel={usuario.nivel} />
          </div>
        )}
      </header>

      {erro && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-md text-sm flex justify-between items-center">
          <span>{erro}</span>
          <button type="button" onClick={carregarIndicadores} className="gov-btn-secondary">Reprocessar</button>
        </div>
      )}

      <section className="gov-kpi-grid mb-8" aria-label="KPIs">
        <KpiCard
          titulo={config.kpiEleitores.titulo}
          valor={totalEleitores.toLocaleString('pt-BR')}
          subtitulo={config.kpiEleitores.subtitulo}
          carregando={carregando}
        />
        <KpiCard
          titulo={config.kpiConfirmados.titulo}
          valor={votosConfirmados.toLocaleString('pt-BR')}
          subtitulo={`${percentualMeta}% · ${config.kpiConfirmados.subtitulo}`}
          destaque="positivo"
          carregando={carregando}
        />
        <KpiCard
          titulo={config.kpiDemandas.titulo}
          valor={demandasPendentes.toLocaleString('pt-BR')}
          subtitulo={config.kpiDemandas.subtitulo}
          destaque="alerta"
          carregando={carregando}
        />
        {exibirSaldo ? (
          <KpiCard
            titulo={config.kpiFinanceiro.titulo}
            valor={formatarMoeda(saldoCampanha)}
            subtitulo={config.kpiFinanceiro.subtitulo}
            carregando={carregando}
          />
        ) : (
          <KpiCard
            titulo="Financeiro"
            valor="Restrito"
            subtitulo="Coordenacao e administracao"
            carregando={carregando}
          />
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="gov-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">{config.biTerritorial}</h2>
          <p className="text-xs text-slate-500 mb-4">Dados isolados da sua instancia — BI em integracao</p>
          <div className="h-52 border border-slate-200 rounded-md bg-platinum-50 flex items-center justify-center">
            <p className="text-xs text-slate-500 text-center px-6">
              Grafico por regiao conforme cargo ({usuario?.cargo_rotulo || '—'})
            </p>
          </div>
        </div>
        <div className="gov-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Funil de demandas</h2>
          <p className="text-xs text-slate-500 mb-4">Somente demandas da sua campanha/gabinete</p>
          <div className="h-52 border border-slate-200 rounded-md bg-platinum-50 flex items-center justify-center">
            <p className="text-xs text-slate-500 text-center px-6">Aberta → Em analise → Resolvida</p>
          </div>
        </div>
      </section>

      <section className="gov-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Ultimos cadastros</h2>
            <p className="text-xs text-slate-500">Dados privados — nao compartilhados entre clientes</p>
          </div>
          <a href="/eleitores" className="gov-btn-secondary">Base completa</a>
        </div>
        <div className="overflow-x-auto">
          <table className="gov-table">
            <thead>
              <tr>
                <th>Eleitor</th>
                <th>Bairro</th>
                <th>Zona / Secao</th>
                <th>Status</th>
                <th>Telefone</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={5} className="text-center py-8 text-slate-400">Carregando...</td></tr>
              ) : ultimosEleitores.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-8 text-slate-400">Nenhum eleitor na sua instancia</td></tr>
              ) : (
                ultimosEleitores.map((e) => (
                  <tr key={e.id}>
                    <td className="font-medium">{e.nome}</td>
                    <td>{e.bairro || '—'}</td>
                    <td className="font-mono text-xs">{e.zona_eleitoral ?? '—'} / {e.secao_eleitoral ?? '—'}</td>
                    <td><BadgeStatus status={e.status_voto} /></td>
                    <td className="font-mono text-xs">{e.telefone || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
