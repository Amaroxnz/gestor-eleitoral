import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { CHAVE_TOKEN, CHAVE_USUARIO } from '../utils/authStorage.js';
import { AuthBrandPanel, AlertBox } from '../components/ui/ExecutiveUI.jsx';
import { NOME_SISTEMA } from '../constants/cargosPoliticos.js';
import { apiPost } from '../utils/api.js';

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (localStorage.getItem(CHAVE_TOKEN)) {
      navigate('/dashboard', { replace: true });
    }
  }, [navigate]);

  async function handleSubmit(evento) {
    evento.preventDefault();
    setErro('');

    if (!email.trim()) {
      setErro('Informe seu e-mail institucional.');
      return;
    }
    if (!senha) {
      setErro('Informe sua senha de acesso.');
      return;
    }

    setCarregando(true);

    try {
      // Usa apiPost (centralizado) em vez de fetch direto — garante tratamento de 405
      const dados = await apiPost('/auth/login', {
        email: email.trim().toLowerCase(),
        senha,
      });

      localStorage.setItem(CHAVE_TOKEN, dados.token);
      localStorage.setItem(CHAVE_USUARIO, JSON.stringify(dados.usuario));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('[LOGIN] Falha API', { status: err.status, mensagem: err.message });
      setErro(err.message || `Falha ao autenticar.`);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-platinum-100">
      <AuthBrandPanel
        titulo={NOME_SISTEMA}
        descricao="Plataforma analitica multi-tenant para Governadores, Senadores e Deputados. Cada conta possui ambiente isolado — seus dados nunca sao compartilhados com outros politicos."
        itens={[
          'Painel executivo com KPIs consolidados',
          'Gestao territorial por municipio, zona e secao',
          'Auditoria financeira e ouvidoria integradas',
          'Isolamento de dados por campanha (multi-tenant)',
        ]}
      />

      <div className="flex-1 flex items-center justify-center px-8 py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8 pb-6 border-b border-slate-200">
            <p className="gov-section-title">{NOME_SISTEMA}</p>
            <h1 className="text-xl font-semibold text-slate-900 mt-1">Acesso Institucional</h1>
          </div>

          <div className="gov-card p-8">
            <header className="mb-8">
              <h2 className="text-lg font-semibold text-slate-900">Autenticacao</h2>
              <p className="text-sm text-slate-500 mt-1">Informe suas credenciais de acesso seguro</p>
            </header>

            {erro && <AlertBox tipo="erro">{erro}</AlertBox>}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  E-mail
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={carregando}
                  className="gov-input"
                  placeholder="usuario@campanha.gov.br"
                />
              </div>

              <div>
                <label htmlFor="senha" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Senha
                </label>
                <input
                  id="senha"
                  type="password"
                  autoComplete="current-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  disabled={carregando}
                  className="gov-input"
                  placeholder="••••••••"
                />
              </div>

              <button type="submit" disabled={carregando} className="gov-btn-primary flex items-center justify-center gap-2">
                {carregando && (
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {carregando ? 'Validando credenciais...' : 'Acessar plataforma'}
              </button>
            </form>

            <p className="text-center text-sm text-slate-500 mt-8 pt-6 border-t border-slate-100">
              Novo cliente (Governador, Senador, Deputado)?{' '}
              <Link to="/register" className="text-navy-800 font-semibold hover:underline">
                Criar conta institucional
              </Link>
            </p>
          </div>

          <p className="text-center text-[10px] text-slate-400 mt-6 uppercase tracking-wider">
            {NOME_SISTEMA} · {new Date().getFullYear()}
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
