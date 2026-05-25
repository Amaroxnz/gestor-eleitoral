# Deploy do frontend (GitHub Pages)

## Uma vez no GitHub

1. Envie este repositório para `https://github.com/DuRocha08/GESTOR-ELEITORAL`
2. **Settings → Pages → Build and deployment → Source:** escolha **GitHub Actions**
3. (Opcional) Quando o backend estiver online, crie a variável de repositório:
   - **Settings → Secrets and variables → Actions → Variables**
   - Nome: `VITE_API_URL`
   - Valor: `https://sua-api.onrender.com/api`

## Sempre que atualizar o site

```bash
git add .
git commit -m "sua mensagem"
git push origin main
```

O workflow `.github/workflows/deploy-frontend.yml` faz automaticamente:

- `npm ci` na pasta `frontend`
- `npm run build:ghpages` (base `/GESTOR-ELEITORAL/`, `404.html` para o React Router)
- publicação em **https://durocha08.github.io/GESTOR-ELEITORAL/**

Acompanhe em **Actions** no GitHub. O site pode demorar 1–2 minutos após o push.

## Desenvolvimento local

```bash
cd frontend
npm install
npm run dev
```

Pré-visualizar como no GitHub Pages:

```bash
npm run build:ghpages
npm run preview:ghpages
```

## Se o nome do repositório mudar

Altere `/GESTOR-ELEITORAL/` em `frontend/vite.config.js` (constante `BASE_GITHUB_PAGES`).
