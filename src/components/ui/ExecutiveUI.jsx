import { NOME_SISTEMA } from '../../constants/cargosPoliticos.js';

// Componentes visuais — Gestor Eleitoral Pro

export function BadgeStatus({ status }) {
  const mapa = {
    confirmado: { rotulo: 'Confirmado', dot: 'bg-olive-600', bg: 'bg-olive-50 text-olive-700 border-olive-200' },
    provavel: { rotulo: 'Provavel', dot: 'bg-navy-600', bg: 'bg-navy-50 text-navy-800 border-navy-200' },
    indeciso: { rotulo: 'Pendente', dot: 'bg-amber-500', bg: 'bg-amber-50 text-amber-800 border-amber-200' },
    oposicao: { rotulo: 'Oposicao', dot: 'bg-red-600', bg: 'bg-red-50 text-red-800 border-red-200' },
    abstencao: { rotulo: 'Abstencao', dot: 'bg-slate-400', bg: 'bg-slate-50 text-slate-600 border-slate-200' },
    nao_identificado: { rotulo: 'Nao identificado', dot: 'bg-slate-400', bg: 'bg-slate-50 text-slate-600 border-slate-200' },
    aberta: { rotulo: 'Aberta', dot: 'bg-amber-500', bg: 'bg-amber-50 text-amber-800 border-amber-200' },
    em_analise: { rotulo: 'Em analise', dot: 'bg-amber-500', bg: 'bg-amber-50 text-amber-800 border-amber-200' },
    em_andamento: { rotulo: 'Em andamento', dot: 'bg-navy-500', bg: 'bg-navy-50 text-navy-800 border-navy-200' },
  };

  const cfg = mapa[status] || mapa.nao_identificado;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium border rounded ${cfg.bg}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.rotulo}
    </span>
  );
}

export function BadgeNivel({ nivel }) {
  const mapa = {
    admin: { rotulo: 'Administrador', cls: 'bg-navy-900 text-white border-navy-950' },
    coordenador: { rotulo: 'Coordenador', cls: 'bg-navy-100 text-navy-900 border-navy-200' },
    operador: { rotulo: 'Operador de Campo', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    visualizador: { rotulo: 'Visualizador', cls: 'bg-platinum-200 text-slate-600 border-slate-300' },
  };

  const cfg = mapa[nivel] || { rotulo: nivel, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

  return (
    <span className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide border rounded ${cfg.cls}`}>
      {cfg.rotulo}
    </span>
  );
}

export function KpiCard({ titulo, valor, subtitulo, tendencia, carregando, destaque }) {
  return (
    <article
      className={`gov-card p-5 border-l-4 ${
        destaque === 'positivo'
          ? 'border-l-olive-600'
          : destaque === 'alerta'
            ? 'border-l-amber-500'
            : 'border-l-navy-800'
      }`}
    >
      <p className="gov-section-title">{titulo}</p>
      {carregando ? (
        <div className="h-8 w-28 bg-slate-200 rounded mt-3 animate-pulse" />
      ) : (
        <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums tracking-tight">{valor}</p>
      )}
      {subtitulo && <p className="text-xs text-slate-500 mt-1">{subtitulo}</p>}
      {tendencia && !carregando && (
        <p className="text-xs font-medium text-olive-700 mt-2">{tendencia}</p>
      )}
    </article>
  );
}

export function AuthBrandPanel({ titulo, descricao, itens = [] }) {
  return (
    <div className="hidden lg:flex lg:w-[42%] bg-navy-950 text-white flex-col justify-between border-r border-navy-900">
      <div className="px-12 pt-14">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 border border-navy-700 bg-navy-900 flex items-center justify-center rounded-md">
            <span className="text-xs font-bold tracking-widest">GEP</span>
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight">{NOME_SISTEMA}</p>
            <p className="text-[10px] uppercase tracking-[0.15em] text-slate-400 mt-0.5">Plataforma GovTech</p>
          </div>
        </div>
        <h1 className="text-3xl font-semibold leading-tight tracking-tight">{titulo}</h1>
        <p className="text-slate-400 text-sm leading-relaxed mt-4 max-w-md">{descricao}</p>
        {itens.length > 0 && (
          <ul className="mt-10 space-y-3 border-t border-navy-800 pt-8">
            {itens.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-slate-300">
                <span className="w-1 h-1 mt-2 bg-olive-500 rounded-full shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="px-12 py-6 border-t border-navy-800 text-[10px] text-slate-500 uppercase tracking-wider">
        Plataforma analitica · Campanhas majoritarias · Uso institucional
      </div>
    </div>
  );
}

export function AlertBox({ tipo, children }) {
  const estilos = {
    erro: 'bg-red-50 border-red-200 text-red-800',
    aviso: 'bg-amber-50 border-amber-200 text-amber-900',
    sucesso: 'bg-olive-50 border-olive-200 text-olive-800',
  };
  return (
    <div role="alert" className={`mb-5 p-3 text-sm border rounded-md ${estilos[tipo]}`}>
      {children}
    </div>
  );
}
