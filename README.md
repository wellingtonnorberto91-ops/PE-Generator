# PE-Generator — Liderança Educacional por Competências

Plataforma web de gestão pedagógica voltada à **Educação Profissional por Competências**, integrando geração assistida por IA (**Sentry AI Evergreen**), motor logístico de cronogramas Gantt, chamada inteligente por QR Code, dossiê digital com reconhecimento de voz, exportação Excel (`.xlsx`) / impressão A4, controle de acesso **Multi-Admin RBAC** e **Sentinela Híbrida de Segurança**.

---

## Arquitetura Atual

- **Frontend:** React 19, TypeScript (`~5.8.3`), Vite 8 (code-splitting por rota com `React.lazy` + `<Suspense>` e carregamento sob demanda de `exceljs`/`jszip`), React Router v7, Tailwind CSS v4 (`@tailwindcss/vite`, tokens semânticos Google Stitch) e ícones offline-first em `lucide-react`.
- **Autenticação & Banco de Dados (Firebase):** Firebase Auth + Firestore com **RBAC de Administrador Único** (`wellington.norberto91@gmail.com`), consultas escopadas por proprietário (`src/services/firestoreAccess.ts`), regras granulares sem wildcard ([firestore.rules](firestore.rules)) e índices compostos ([firestore.indexes.json](firestore.indexes.json)).
- **Inteligência Artificial (Sentry AI Evergreen):** Proxy backend em Vercel Serverless Functions ([api/ai/generate.ts](api/ai/generate.ts) e [api/ai/models.ts](api/ai/models.ts)) com validação server-side do header `Authorization: Bearer <firebase_id_token>` ([api/ai/_auth.ts](api/ai/_auth.ts)), descoberta dinâmica de modelos Gemini, cadeia de fallback anti-depreciação e governança remota em `/admin`.
- **Motor Logístico & Tipos Centralizados:** Cálculos puros de datas, feriados e exceções em [src/utils/scheduleEngine.ts](src/utils/scheduleEngine.ts) e contratos unificados em `src/types/` (`pedagogical.ts`, `schedule.ts`, `user.ts`).

---

## Variáveis de Ambiente

Crie `.env.local` a partir de `.env.example` para desenvolvimento local e configure as variáveis abaixo no painel da **Vercel** (`Project Settings → Environment Variables`):

| Variável | Escopo | Obrigatória | Descrição |
| :--- | :--- | :---: | :--- |
| `VITE_FIREBASE_API_KEY` | Client (Vite) | Sim | API Key pública do projeto Firebase Web |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client (Vite) | Sim | Domínio de autenticação (`*.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Client (Vite) | Sim | ID do projeto Firebase (`pe-generator-a7f2f`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client (Vite) | Sim | Bucket Storage do projeto Firebase |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Client (Vite) | Sim | Sender ID do Firebase |
| `VITE_FIREBASE_APP_ID` | Client (Vite) | Sim | App ID Web do Firebase |
| `GEMINI_API_KEY` *(Sensitive)* | **Server-only (Vercel)** | Sim | Chave da API Google Gemini usada exclusivamente por `/api/ai/*` (**nunca usar prefixo `VITE_`**) |
| `FIREBASE_API_KEY` | Server (Vercel) | Recomendada | Validação de tokens Firebase no proxy (fallback para `VITE_FIREBASE_API_KEY`) |
| `FIREBASE_PROJECT_ID` | Server (Vercel) | Recomendada | Validação de `aud`/`iss` do JWT no proxy (fallback para `VITE_FIREBASE_PROJECT_ID`) |

> **Modo Mock Local:** sem `.env.local`, a aplicação opera em modo pedagógico local seguro (`db = null`) sem disparar erros do Firestore no console.

---

## Comandos Principais

```bash
# Instalar dependências
npm install

# Servidor de desenvolvimento local (http://localhost:5173)
npm run dev

# Validação estática (ESLint — meta: 0 erros e 0 warnings)
npm run lint

# Suíte de testes unitários (Vitest)
npm test

# Verificação estrita de tipos (src + api) e build de produção
npm run build

# Pré-visualização local do build de produção
npm run preview
```

---

## Deploy em Produção

### 1. Regras e Índices do Firebase Firestore
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### 2. Frontend + Proxy IA na Vercel
O arquivo [vercel.json](vercel.json) preserva as funções serverless em `/api/*` e reescreve todas as demais rotas SPA para `/index.html`.
- Push/PR em branches gera **Preview Deploy** automático na Vercel.
- Merge na branch `main` publica automaticamente em produção.
