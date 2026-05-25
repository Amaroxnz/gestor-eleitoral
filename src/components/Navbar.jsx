import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { CHAVE_TOKEN, CHAVE_USUARIO } from '../utils/authStorage.js';
import { BadgeNivel } from './ui/ExecutiveUI.jsx';
import { NOME_SISTEMA } from '../constants/cargosPoliticos.js';

const ITENS_MENU = [
  { rotulo: 'Painel Executivo', caminho: '/dashboard', niveisPermitidos: ['admin', 'coordenador', 'operador', 'visualizador'] },
  { rotulo: 'Base de Eleitores', caminho: '/eleitores', niveisPermitidos: ['admin', 'coordenador', 'operador', 'visualizador'] },
  { rotulo: 'Financeiro', caminho: '/financeiro', niveisPermitidos: ['admin', 'coordenador'] },
];

function Navbar({ usuario }) {
  const [menuAberto, setMenuAberto] = useState(false);
  const navigate = useNavigate();

  const itensVisiveis = ITENS_MENU.filter((item) =>
    item.niveisPermitidos.includes(usuario?.nivel)
  );

  function handleLogout() {
    localStorage.removeItem(CHAVE_TOKEN);
    localStorage.removeItem(CHAVE_USUARIO);
    setMenuAberto(false);
    navigate('/login', { replace: true });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setMenuAberto(!menuAberto)}
        className="lg:hidden fixed top-4 left-4 z-50 bg-navy-900 text-white px-3 py-2 rounded-md border border-navy-800 text-sm font-medium"
        aria-label="Menu"
      >
        Menu
      </button>

      {menuAberto && (
        <div
          className="lg:hidden fixed inset-0 bg-slate-900/40 z-40"
          onClick={() => setMenuAberto(false)}
          role="presentation"
        />
      )}

      <aside
        className={`
          fixed lg:static inset-y-0 left-0 z-40
          w-64 bg-navy-950 text-white flex flex-col border-r border-navy-900
          transform transition-transform duration-200
          ${menuAberto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="px-5 py-5 border-b border-navy-800">
          <h1 className="text-sm font-semibold leading-tight">{NOME_SISTEMA}</h1>
          <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500 mt-1">Instancia privada</p>
        </div>

        {usuario && (
          <div className="px-5 py-4 border-b border-navy-800">
            <p className="text-sm font-medium truncate text-slate-100">{usuario.nome}</p>
            <div className="mt-2">
              <BadgeNivel nivel={usuario.nivel} />
            </div>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {itensVisiveis.map((item) => (
            <NavLink
              key={item.caminho}
              to={item.caminho}
              onClick={() => setMenuAberto(false)}
              className={({ isActive }) =>
                `block px-3 py-2.5 text-sm rounded-md border transition-colors ${
                  isActive
                    ? 'bg-navy-800 text-white border-navy-700 font-medium'
                    : 'text-slate-400 border-transparent hover:bg-navy-900 hover:text-slate-200'
                }`
              }
            >
              {item.rotulo}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-navy-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-4 py-2 text-sm font-medium text-slate-300 border border-navy-700 rounded-md hover:bg-navy-900 transition-colors"
          >
            Encerrar sessao
          </button>
        </div>
      </aside>
    </>
  );
}

export default Navbar;
