import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages: https://durocha08.github.io/GESTOR-ELEITORAL/
const BASE_GITHUB_PAGES = '/GESTOR-ELEITORAL/';

export default defineConfig(({ mode }) => {
  const isGitHubPages = mode === 'ghpages';

  return {
    plugins: [react()],
    base: isGitHubPages ? BASE_GITHUB_PAGES : '/',
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
      },
    },
  };
});
