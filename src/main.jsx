// Importa React 18 API para montar a aplicacao no DOM
import React from 'react';

// Importa createRoot do React DOM (API moderna de renderizacao)
import ReactDOM from 'react-dom/client';

// Importa componente raiz com sistema de rotas
import App from './App.jsx';

// Importa estilos globais com directives do Tailwind CSS
import './index.css';

// Seleciona o elemento HTML onde o React sera montado (definido no index.html)
const elementoRoot = document.getElementById('root');

// Cria a raiz React 18 vinculada ao elemento #root
const root = ReactDOM.createRoot(elementoRoot);

// Renderiza o componente App dentro da raiz React
root.render(
  // StrictMode ativa verificacoes extras de desenvolvimento do React
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
