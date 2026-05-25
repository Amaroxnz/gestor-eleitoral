// =============================================================================
// GESTOR ELEITORAL PRO — Componente Raiz com Sistema de Rotas
// =============================================================================

import React from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from 'react-router-dom';

import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import VotersList from './pages/VotersList.jsx';
import Navbar from './components/Navbar.jsx';

import { CHAVE_USUARIO, estaAutenticado } from './utils/authStorage.js';
import { ROUTER_BASENAME } from './config/appConfig.js';

// Wrapper: exige JWT no localStorage
function RotaProtegida() {
  if (estaAutenticado()) {
    return <Outlet />;
  }
  return <Navigate to="/login" replace />;
}

// Wrapper: redireciona se ja autenticado
function RotaPublica({ children }) {
  if (estaAutenticado()) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

// Layout com Navbar lateral + area de conteudo (Outlet renderiza pagina filha)
function LayoutPrincipal() {
  // Le usuario do localStorage para passar ao Navbar (RBAC do menu)
  const usuarioJson = localStorage.getItem(CHAVE_USUARIO);
  const usuario = usuarioJson ? JSON.parse(usuarioJson) : null;

  return (
    <div className="min-h-screen flex bg-platinum-100">
      {/* Navbar: barra lateral com menu adaptado ao nivel de acesso */}
      <Navbar usuario={usuario} />

      {/* main: area onde React monta Dashboard, VotersList, etc. via Outlet */}
      <main className="flex-1 lg:ml-0 min-h-screen overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}

// Placeholder financeiro (rota existe no menu para coordenador/admin)
function FinanceiroPlaceholder() {
  return (
    <div className="p-8 lg:p-10 max-w-5xl mx-auto">
      <header className="gov-page-header mb-6">
        <p className="gov-section-title mb-2">Gestor Eleitoral Pro</p>
        <h1>Controle de receitas e despesas</h1>
        <p>Auditoria de fluxo de caixa — disponivel para administracao e coordenacao</p>
      </header>
      <div className="gov-card p-8 text-sm text-slate-600">Em implantacao na proxima release.</div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter basename={ROUTER_BASENAME}>
      <Routes>
        <Route
          path="/login"
          element={
            <RotaPublica>
              <Login />
            </RotaPublica>
          }
        />

        <Route
          path="/register"
          element={
            <RotaPublica>
              <Register />
            </RotaPublica>
          }
        />

        <Route element={<RotaProtegida />}>
          <Route element={<LayoutPrincipal />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/eleitores" element={<VotersList />} />
            <Route path="/financeiro" element={<FinanceiroPlaceholder />} />
          </Route>
        </Route>

        <Route
          path="/"
          element={
            <Navigate to={estaAutenticado() ? '/dashboard' : '/login'} replace />
          }
        />

        <Route
          path="*"
          element={
            <Navigate to={estaAutenticado() ? '/dashboard' : '/login'} replace />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
