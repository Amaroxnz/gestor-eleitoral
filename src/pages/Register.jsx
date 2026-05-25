import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiPost } from '../utils/api.js';
import { AuthBrandPanel, AlertBox } from '../components/ui/ExecutiveUI.jsx';
import { CARGOS_POLITICOS, NOME_SISTEMA } from '../constants/cargosPoliticos.js';

const MSG_API_OFFLINE =
  'Servidor indisponivel. Inicie o backend (porta 3001) e execute a migracao SQL 002 no pgAdmin.';

function logarErroApi(contexto, err) {
  console.error(`[Register] ${contexto}`, {
    status: err.status ?? 'rede/proxy',
    mensagem: err.message,
    dados: err.dados ?? null,
  });
}

function Register() {
  const navigate = useNavigate();
  const [nome, setNome] = useState('');
  const [nomeCandidato, setNomeCandidato] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cargoPolitico, setCargoPolitico] = useState('deputado_estadual');
  const [municipio, setMunicipio] = useState('');
  const [uf, setUf] = useState('');
  const [anoEleicao, setAnoEleicao] = useState(String(new Date().getFullYear() + 2));
  const [modoSistema, setModoSistema] = useState('campanha');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  function validarFormulario() {
    if (!nome.trim()) { setErro('Informe seu nome completo (responsavel).'); return false; }
    if (!nomeCandidato.trim()) { setErro('Informe o nome do titular da conta (candidato/gabinete).'); return false; }
    if (!email.trim()) { setErro('Informe o e-mail.'); return false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErro('E-mail invalido.'); return false; }
    if (!cargoPolitico) { setErro('Selecione o cargo politico / escopo do gabinete.'); return false; }
    if (!senha || senha.length < 6) { setErro('Senha com minimo de 6 caracteres.'); return false; }
    if (senha !== confirmarSenha) { setErro('As senhas nao conferem.'); return false; }
    return true;
  }

  async function handleSubmit(evento) {
    evento.preventDefault();
    setErro('');
    setSucesso('');
    if (!validarFormulario()) return;

    setCarregando(true);
    try {
      const resposta = await apiPost('/auth/register', {
        nova_conta: true,
        nome: nome.trim(),
        nome_candidato: nomeCandidato.trim(),
        email: email.trim().toLowerCase(),
        senha,
        telefone: telefone.trim() || undefined,
        cargo_politico: cargoPolitico,
        municipio: municipio.trim() || undefined,
        uf: uf.trim().toUpperCase() || undefined,
        ano_eleicao: parseInt(anoEleicao, 10) || undefined,
        modo_sistema: modoSistema,
      });

      setSucesso(
        resposta.mensagem ||
          `Conta ${NOME_SISTEMA} criada. Instancia isolada — cargo: ${resposta.usuario?.cargo_rotulo || cargoPolitico}.`
      );
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err) {
      logarErroApi('Falha ao criar conta', err);
      let msg = err.message || 'Falha no cadastro.';
      if (err.status === 409) msg = 'E-mail ja cadastrado. Faca login.';
      else if (err.status === 500 && msg.includes('migracao')) msg = err.message;
      else if (err.status >= 500 || err.status === undefined) msg = MSG_API_OFFLINE;
      setErro(msg);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-platinum-100">
      <AuthBrandPanel
        titulo={`Nova conta — ${NOME_SISTEMA}`}
        descricao="Cada politico recebe uma instancia privada e isolada. Seus eleitores, financas e relatorios nunca serao compartilhados com outras campanhas."
        itens={[
          'Multi-tenant: ambiente exclusivo por cliente',
          'Cargo politico vinculado automaticamente',
          'Evolucao para modo Gabinete apos as eleicoes',
          'Voce sera o Administrador da sua instancia',
        ]}
      />

      <div className="flex-1 flex items-center justify-center px-8 py-12 overflow-y-auto">
        <div className="w-full max-w-lg">
          <div className="gov-card p-8">
            <header className="mb-6">
              <h2 className="text-lg font-semibold text-slate-900">Criar conta institucional</h2>
              <p className="text-sm text-slate-500 mt-1">
                Ambiente privado — {NOME_SISTEMA}
              </p>
            </header>

            {erro && <AlertBox tipo="erro">{erro}</AlertBox>}
            {sucesso && <AlertBox tipo="sucesso">{sucesso}</AlertBox>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="cargo" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Cargo politico / Escopo do gabinete *
                </label>
                <select
                  id="cargo"
                  value={cargoPolitico}
                  onChange={(e) => setCargoPolitico(e.target.value)}
                  disabled={carregando}
                  className="gov-input"
                  required
                >
                  {CARGOS_POLITICOS.map((c) => (
                    <option key={c.valor} value={c.valor}>{c.rotulo}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="modo" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Modo do sistema
                </label>
                <select id="modo" value={modoSistema} onChange={(e) => setModoSistema(e.target.value)} disabled={carregando} className="gov-input">
                  <option value="campanha">Campanha eleitoral</option>
                  <option value="gabinete">Gestao de gabinete (pos-eleicao)</option>
                </select>
              </div>

              <div>
                <label htmlFor="nomeCandidato" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Nome do titular (candidato ou gabinete) *
                </label>
                <input id="nomeCandidato" type="text" value={nomeCandidato} onChange={(e) => setNomeCandidato(e.target.value)} disabled={carregando} className="gov-input" placeholder="Ex.: Joao da Silva" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="municipio" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Municipio</label>
                  <input id="municipio" type="text" value={municipio} onChange={(e) => setMunicipio(e.target.value)} disabled={carregando} className="gov-input" />
                </div>
                <div>
                  <label htmlFor="uf" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">UF</label>
                  <input id="uf" type="text" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value)} disabled={carregando} className="gov-input" placeholder="SP" />
                </div>
              </div>

              <div>
                <label htmlFor="ano" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Ano da eleicao</label>
                <input id="ano" type="number" min="2000" max="2100" value={anoEleicao} onChange={(e) => setAnoEleicao(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <div>
                <label htmlFor="nome" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Seu nome (administrador) *</label>
                <input id="nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">E-mail *</label>
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <div>
                <label htmlFor="telefone" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Telefone</label>
                <input id="telefone" type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <div>
                <label htmlFor="senha" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Senha *</label>
                <input id="senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <div>
                <label htmlFor="confirmarSenha" className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">Confirmar senha *</label>
                <input id="confirmarSenha" type="password" value={confirmarSenha} onChange={(e) => setConfirmarSenha(e.target.value)} disabled={carregando} className="gov-input" />
              </div>

              <button type="submit" disabled={carregando} className="gov-btn-primary">
                {carregando ? 'Criando instancia privada...' : 'Criar conta institucional'}
              </button>
            </form>

            <p className="text-center text-sm text-slate-500 mt-8 pt-6 border-t border-slate-100">
              Ja possui conta?{' '}
              <Link to="/login" className="text-navy-800 font-semibold hover:underline">Acessar {NOME_SISTEMA}</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Register;
