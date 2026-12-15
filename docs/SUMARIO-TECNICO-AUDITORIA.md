# Auditoria Geral & Sumário Técnico — PE-Generator

> **Data da Auditoria:** 15/12/2026  
> **Repositório:** `wellingtonnorberto91-ops/PE-Generator` (branch `main`)  
> **Commit Auditado:** `b93067e` (*feat(ai): implement Sentry AI Evergreen auto-discovery, fallback chain, live context, and admin governance*)  
> **Validação ao Vivo:** `http://localhost:5173` (9/9 rotas verificadas)  
> **Vídeo de Validação:** `pe-generator-validacao.webm`

---

## 1. Resumo Executivo & Scorecard de Saúde

O **PE-Generator** é uma plataforma web de gestão pedagógica voltada à **Metodologia SENAI de Educação Profissional (MSEP)**, combinando extração de documentos e geração de planos de ensino via **Google Gemini (Sentry AI Evergreen)**, motor logístico de cronogramas Gantt, chamada inteligente por QR Code, dossiê digital com reconhecimento de voz, exportação Excel (`.xlsx`) / impressão A4 e controle de acesso de **Administrador Único** sobre **Firebase Auth + Firestore**.

O projeto evoluiu rapidamente em escopo funcional (**17.868 linhas de código em `src/`**), mas acumulou **bloqueadores críticos de build, testes, segurança de regras Firestore, regressão visual global de CSS e dívida arquitetural** que devem ser endereçados antes da próxima entrega em produção.

| Dimensão Auditada | Status | Evidência Verificada |
| :--- | :---: | :--- |
| **Escopo Funcional & UI** | Parcial | 9/9 rotas renderizam sem crash, porém `src/styles/admin.css` corrompe todos os `<button>` e tokens do tema Stitch globalmente. |
| **Compilação & Tipagem (`npm run build`)** | Quebrado | `tsc -b` falha com **10 erros** (`TS7016`/`TS7006` com `date-fns@4.1.0` + TS `~6.0.2`). `vite build` isolado compila em 4,48s. |
| **Qualidade Estática (`npm run lint`)** | Quebrado | **84 ocorrências** (**79 erros**, **5 warnings**) — maioria `no-explicit-any` e `react-hooks/set-state-in-effect`. |
| **Testes Automatizados (`npm test`)** | Quebrado | **1 falha / 5 acertos** (6 testes no total em apenas 2 arquivos — cobertura ~0,7% da base). |
| **Segurança & RBAC (Firebase/IA)** | Crítico | Queries sem filtro `where('createdByUid', ...)` conflitam com `firestore.rules`; regra coringa `/{document=**}` excessivamente permissiva; chave Gemini exposta no client-side. |
| **Performance & Bundle** | Atenção | Chunk único `index-*.js` de **2,51 MB** (**663,9 kB gzip**), sem `React.lazy` nem code-splitting. |
| **Dependências (`npm audit`)** | Atenção | **39 vulnerabilidades** (2 críticas, 17 altas, 19 moderadas, 1 baixa); `puppeteer` em `dependencies`; `jszip` como dependência fantasma. |
| **Infraestrutura & Deploy (Vercel + Firebase)** | Atenção | Produção Vercel (`pe-generator-pearl.vercel.app`) está `READY`, mas **sem `vercel.json`** (risco de 404 em SPA refresh) e **sem `VITE_GEMINI_API_KEY`** configurada. |

---

## 2. Arquitetura Geral do Sistema

```mermaid
flowchart TD
    User["Docente / Admin Único (Browser)"] --> Router["React 19 + React Router v7 (SPA)"]
    Router --> Layout["AppLayout (Shell Stitch + Sidebar + Badge Sentry AI)"]
    Layout --> Pages["Páginas Modulares (Dashboard BI, Turmas, UCs, Planos, Gantt, Calendário, Avaliações, Admin)"]
    Pages --> Auth["Firebase Authentication + RBAC Admin Único"]
    Pages --> DB["Firebase Firestore (teaching_plans, students, assessments_formativa, evaluation_data, attendance_records, calendars, users, system_config)"]
    Pages --> AI["Sentry AI Evergreen (src/features/ai-core/gemini.ts)"]
    Pages --> Logistics["Motor Logístico (src/features/calendar/engine.ts)"]
    Pages --> Export["Exportação ExcelJS (.xlsx) + Print A4 CSS"]
    AI --> GeminiAPI["Google GenAI API (v1beta/models + Fallback Chain)"]
    Auth -.->|"Pré-cadastro"| FormSubmit["FormSubmit.co Webhook (Client-side)"]
    Router -.->|"Deploy"| Hosting["Vercel (pe-generator-pearl.vercel.app) & Firebase Hosting (pe-generator-a7f2f.web.app)"]
```

### Stack Tecnológica Detectada
- **Frontend:** React `19.2.6`, TypeScript `~6.0.2`, Vite `8.0.12` (Rolldown), React Router `7.15.1`, Tailwind CSS `4.3.0` (`@tailwindcss/vite`), Lucide React `1.16.0` + Google Material Symbols (via CDN).
- **Backend as a Service (BaaS):** Firebase `12.13.0` (Auth, Firestore, Analytics, Hosting).
- **Inteligência Artificial:** `@google/genai` `2.3.0` com motor próprio **Sentry AI Evergreen** (descoberta dinâmica via `v1beta/models`, cadeia de fallback anti-depreciação, injeção de contexto institucional vivo e governança via `system_config/ai_settings`).
- **Documentos & Utilidades:** `exceljs` `4.4.0`, `jszip` (transitivo/fantasma), `date-fns` `4.1.0`, `react-dropzone` `15.0.0`, `clsx` + `tailwind-merge`.
- **Qualidade & Testes:** Vitest `4.1.7`, Testing Library React `16.3.2`, jsdom `29.1.1`, ESLint `10.3.0` (`typescript-eslint` `8.59.2`, `eslint-plugin-react-hooks` `7.1.1`).

---

## 3. Inventário de Código, Rotas & Complexidade

A base em `src/` possui **39 arquivos** totalizando **17.868 linhas de código (LOC)**.

### Mapa de Rotas Ativas (`src/App.tsx`)
| Rota | Componente | LOC | Responsabilidade Principal |
| :--- | :--- | :---: | :--- |
| `/login` | `src/pages/Login.tsx` | 432 | Autenticação Firebase + Pré-cadastro docente (`status: pending`) com disparo via FormSubmit/mailto |
| `/` | `src/pages/Dashboard.tsx` | 1.362 | Painel BI Estratégico (visão macro/micro, alertas de risco, scatter plot, gargalos MSEP) |
| `/classes` | `src/pages/Classes.tsx` + `src/components/classes/StudentsAndDossier.tsx` | 747 + 750 | Criação/importação de turmas via IA, matrícula de alunos e Dossiê Digital com voz |
| `/classes/edit/:id` | `src/pages/ClassEditor.tsx` | 1.183 | Edição completa da turma, módulos, matriz MSEP e cronograma |
| `/classes/:classId/modules/:moduleIndex/teaching-plan` | `src/pages/TeachingPlanEditor.tsx` | 1.245 | Editor inline de Plano de Ensino por módulo + geração IA + exportação Excel/PDF A4 |
| `/units` | `src/pages/CurricularUnits.tsx` + `src/components/Admin/TeachingPlanCreator.tsx` | 319 + 1.360 | Visualização de capacidades técnicas/socioemocionais e modal de criação de plano formativo |
| `/teaching-plans` | `src/pages/TeachingPlans.tsx` | 230 | Central consolidada de progresso dos planos de ensino por turma/módulo |
| `/schedules` | `src/pages/Schedules.tsx` | 1.472 | Cronograma Gantt interativo com exceções (`scheduleOverrides`), Analytics MSEP e Chamada QR Code |
| `/calendars` | `src/pages/Calendars.tsx` | 727 | Gestão de feriados, recessos e anotações escolares (Semana/Mês/Semestre) com importação IA |
| `/evaluation` | `src/pages/EvaluationPanel.tsx` | 2.350 | Hub de 6 abas: Desafios Práticos, Grade de Notas, KPIs, Relatórios A4, Matriz Pedagógica e Scanner IA |
| `/admin` | `src/pages/AdminDashboard.tsx` + `src/components/Admin/AIGovernanceCard.tsx` | 273 + 279 | Governança de Admin Único, aprovação/bloqueio/edição de docentes, notificação multiplataforma e Governança Sentry AI |

### Concentração em Monolitos & Código Morto
- **7 arquivos concentram 61% da base (~10.900 LOC):** `EvaluationPanel.tsx` (2.350), `gemini.ts` (1.928), `Schedules.tsx` (1.472), `Dashboard.tsx` (1.362), `TeachingPlanCreator.tsx` (1.360), `TeachingPlanEditor.tsx` (1.245) e `ClassEditor.tsx` (1.183).
- **1.081 LOC de código morto/órfão mantido no repositório:**
  - `src/middleware/authAdmin.ts` (25 LOC) — importa `express` (inexistente) e chama `getAuth().verifyIdToken()` (API de `firebase-admin`, não do SDK web); mascarado via `"exclude": ["src/api", "src/middleware"]` no `tsconfig.app.json`.
  - `src/api/admin/users.ts` (39 LOC) — cópia legada de `src/services/roleService.ts` sem instância secundária do Firebase Auth.
  - `src/components/RequireAdmin.tsx` (40 LOC) — substituído por `src/components/AdminRoute.tsx`.
  - `src/pages/Dossier.tsx` (567 LOC) e `src/pages/Students.tsx` (226 LOC) — não montados em `App.tsx` (substituídos por `StudentsAndDossier.tsx`), porém ainda escaneados pelo ESLint.
  - `src/App.css` (184 LOC), `README.md`, `src/assets/hero.png`, `react.svg`, `vite.svg` e `tailwind.config.js` (sintaxe inválida sem chave `theme:` e ignorado pelo Tailwind v4 CSS-first).
- **Duplicação de tipos:** Interfaces `TeachingPlan`, `Module`, `MSEP` e `Student` são redeclaradas com campos divergentes (misturando português e inglês, ex.: `technicalCapabilities` vs `capacidadesTecnicas`) em ~10 arquivos distintos, sem um módulo central `src/types/`.

---

## 4. Achados Técnicos Priorizados (P0 -> P2)

### P0 — Críticos (Impedem Produção Saudável / Quebram Fluxos)

1. **Vazamento Global de CSS em `src/styles/admin.css` Sabotando o Tema Google Stitch**
   - **Causa-raiz:** `src/pages/AdminDashboard.tsx` (linha 24) importa `../styles/admin.css` estaticamente. Como não há code-splitting, ele é injetado no CSS global **fora de `@layer`**, superando todas as utilidades `@layer utilities` do Tailwind v4:
     - Sobrescreve `--color-primary: #ff2d00` e `--color-accent: #ffd700` no `:root` (destruindo `#b70011` / `#894900` do Stitch).
     - Aplica `button { background: var(--color-primary); color: #fff; }` e `button:hover { background: var(--color-accent); color: #000; }` a **todos os `<button>` da aplicação**, tornando filtros ativos/inativos indistinguíveis e quebrando contraste (ícones escuros sobre vermelho-laranja, texto branco sobre amarelo).
     - Aplica `.admin-dashboard { background-color: #0a0a0a; }` gerando uma moldura preta sólida em volta dos cards claros em `/admin`.
   - **Agravante:** `src/index.css` (linhas 173–175) contém `.text-white { color: #1a1b22 !important; }`, causando texto escuro em botões/badges coloridos que não constam na lista manual de exceções.
   - **Ação:** Remover `src/styles/admin.css` (e seu import), substituir overrides `!important` de `src/index.css` por tokens semânticos nativos do `@theme`.

2. **Conflito Crítico entre Consultas Firestore e Regras de Isolamento (`firestore.rules`)**
   - **Causa-raiz:** As regras de `teaching_plans` (linhas 66–73) restringem `read` ao criador (`resource.data.createdByUid == request.auth.uid`) ou ao Admin Único. Contudo, **todas** as páginas (`Dashboard`, `Classes`, `TeachingPlans`, `CurricularUnits`, `Schedules`, `EvaluationPanel`, `StudentsAndDossier`) executam `getDocs(query(collection(db, 'teaching_plans'), orderBy('startDate', 'desc')))` sem cláusula `where('createdByUid', '==', uid)` e filtram apenas no frontend.
   - **Impacto:** No Firestore, *security rules não filtram queries*; qualquer docente aprovado (não-admin) receberá `FirebaseError: Missing or insufficient permissions` assim que existir 1 turma de outro docente na coleção. Além disso, `StudentsAndDossier.tsx` sequer aplica `canUserViewPlan`.
   - **Agravante de Segurança:** `firestore.rules` (linhas 84–87) possui `match /{document=**} { allow read, write: if isApprovedUser(); }`, liberando acesso irrestrito a `students`, `assessments_formativa`, `evaluation_data`, `attendance_records` e `calendars` para qualquer usuário aprovado. E `firebase.json` não vincula `"firestore": { "rules": "firestore.rules" }`.

3. **Build Oficial Quebrado (`npm run build` / `tsc -b`)**
   - **Causa-raiz:** `tsc -b` falha com **10 erros** (`TS7016` em `date-fns` e `date-fns/locale`, mais 3 `TS7006` em `src/pages/Calendars.tsx`) devido à incompatibilidade de resolução de exports entre `typescript@~6.0.2` e `date-fns@4.1.0` com `moduleResolution: "bundler"`.
   - **Ação:** Fixar TypeScript em `5.8.x` (ou atualizar/tipar declaração de módulo de `date-fns`) e tipar explicitamente `(day: Date)` em `Calendars.tsx`.

4. **Configuração de Produção na Vercel Incompleta & Chave Gemini Client-Side**
   - **Ausência de `vercel.json`:** A SPA usa `BrowserRouter` sem rewrites na Vercel; qualquer reload (F5) ou link direto em `/classes`, `/admin`, `/evaluation` retorna **404** na Vercel.
   - **`VITE_GEMINI_API_KEY` ausente na Vercel:** Verificado no projeto `pe-generator` — existem apenas as 6 chaves `VITE_FIREBASE_*` e `PUPPETEER_SKIP_DOWNLOAD=true`. Assim, a IA roda em modo simulado em produção na Vercel.
   - **Risco de Exposição:** Usar `VITE_GEMINI_API_KEY` no frontend expõe a chave no bundle JS e nas requisições `v1beta/models?key=...`. O ideal é migrar as chamadas do `@google/genai` para Vercel Functions (`/api/ai/*`) ou Firebase Cloud Functions com verificação de token Firebase Auth.

---

### P1 — Alta Prioridade (Estabilidade, Performance & Qualidade)

5. **Ausência de Guarda de Autenticação em `src/components/layout/AppLayout.tsx`:** Quando um visitante não autenticado (`profile === null` após `loading === false`) acessa `/` diretamente em produção, não há redirecionamento para `/login`.
6. **Modo Mock Quebra Chamadas Firestore Locais:** Em `src/firebase/config.ts` (linha 96), `db = {} as any` gera **22 erros de console** (`Expected first argument to collection()...`) durante o percurso pelas rotas locais sem `.env`, além de deixar `<select>` vazios sem placeholder em `/units`, `/schedules` e `/evaluation`.
7. **Bundle Monolítico de 2,51 MB (`663,9 kB` gzip):** `App.tsx` carrega todas as páginas + `exceljs` + `firebase` + `@google/genai` no chunk inicial. Implementar `React.lazy` + `Suspense` por rota e `import()` dinâmico para `excelExport.ts` reduzirá o carregamento inicial em >65%.
8. **Testes Quebrados e Cobertura Mínima (0,7%):** `src/firebase/config.test.ts` falha porque `isAdmin()` exige `isSuperAdminEmail(data?.email)` e o mock retorna apenas `{ role: 'admin' }`. O motor logístico `engine.ts`, `excelExport.ts` e `roleService.ts` não possuem testes unitários.
9. **ESLint com 84 Problemas (79 Erros / 5 Warnings):** Grande volume de `any` explícito, `react-hooks/set-state-in-effect` (React 19), `no-case-declarations` em `SentryCopilot.tsx` e `react-refresh/only-export-components` em `Toast.tsx`.
10. **Higiene de `package.json` & Segurança de Dependências:**
    - Nome do pacote ainda é `"temp_vite"`.
    - `puppeteer` (`^25.2.0`) está em `dependencies` de produção (em vez de `devDependencies` ou removido), pesando instalação e exigindo workaround `PUPPETEER_SKIP_DOWNLOAD=true` na Vercel.
    - `jszip` é importado diretamente em `src/features/ai-core/gemini.ts` sem estar declarado em `package.json` (dependência fantasma).
    - `npm audit` reporta **39 vulnerabilidades** (2 críticas, 17 altas, 19 moderadas, 1 baixa).

---

### P2 — Melhorias de UX, Manutenibilidade & Documentação

11. **Dependência Exclusiva de CDN para Ícones:** A UI mistura `lucide-react` (bundle local) com `Material Symbols Outlined` via `fonts.googleapis.com` (`index.html`). Em redes offline ou firewalls escolares, ícones degradam para texto cru (`dashboard`, `notifications`, `login`). Padronizar em `lucide-react` ou empacotar a fonte localmente elimina a falha.
12. **Pequenos Detalhes de UI/Copy Observados ao Vivo:**
    - KPIs `PENDENTES` / `APROVADOS` sofrem leve corte lateral nos badges de `/admin`.
    - Typo na legenda de `/calendars` (`recesses` em vez de `recessos`).
    - Badges do rodapé (`Sincronizado`, `Servidores Operacionais`) e cabeçalho (`Ano Letivo 2026 • Semestre Vigente`) são estáticos em `AppLayout.tsx`.
    - Gráfico longitudinal em `/` renderiza barras altas mesmo com valores `0%`.
13. **Documentação Desatualizada:** `README.md` ainda é o boilerplate padrão do Vite e `MEMORIAL.md` parou no commit `16d87c7` (junho/2026), omitindo as 4 entregas de novembro/2026 (RBAC Admin Único, Stitch UI e Sentry AI Evergreen).

---

## 5. Validação ao Vivo no Navegador (9/9 Rotas)

| Rota | Seção | Status Visual/Funcional | Observações |
| :--- | :--- | :--- | :--- |
| `/` | Visão Geral / Painel | Renderizado OK (estado vazio) | Botões e filtros afetados por `admin.css` |
| `/classes` | Turmas & Matrículas | Renderizado OK | Sub-abas `Turmas Planejadas` e `Alunos & Dossiê Digital` + toggle `+ Nova Turma` funcionais |
| `/units` | Unidades Curriculares | Renderizado OK | `<select>` vazio sem placeholder quando sem dados |
| `/teaching-plans` | Planos de Ensino | Renderizado OK | Botão `Ver Cronogramas Gantt` com contraste afetado por `admin.css` |
| `/schedules` | Cronogramas & Diário | Renderizado OK | Sub-aba `Chamada Inteligente (QR Code)` funcional |
| `/calendars` | Calendário Escolar | Renderizado OK | Troca de views Semana/Mês/Semestre e modal de dia funcionais; typo `recesses` |
| `/evaluation` | Desempenho & Avaliações | Renderizado OK | 5 sub-abas (`atividades`, `lancamentos`, `kpis`, `plano`, `scanner`) funcionais |
| `/admin` | Configurações & Admin | Renderizado OK | Card `Motor Sentry AI Evergreen` e tabela de auditoria visíveis; moldura preta de `admin.css` |
| `/login` | Login / Pré-Cadastro | Renderizado OK (0 erros console) | Alternância entre Login e Pré-Cadastro funcional; contraste de abas afetado por `admin.css` |

---

## 6. Roadmap Recomendado para Retomada

### Sprint 1 — Estabilização Imediata (Quick Wins de Alto Impacto)
1. **Corrigir UI/CSS Global:** Remover `src/styles/admin.css` (e seu import em `AdminDashboard.tsx`) e limpar os overrides `!important` de `.text-white` em `src/index.css`.
2. **Consertar Build & Testes:** Resolver compatibilidade `date-fns` / TypeScript no `tsc -b`, tipar `Calendars.tsx` e atualizar `src/firebase/config.test.ts` para a regra de Admin Único.
3. **Adicionar `vercel.json` (SPA rewrite)** e revisar variáveis de ambiente na Vercel (`VITE_GEMINI_API_KEY` ou proxy backend).
4. **Limpeza de Dependências e Código Morto:** Mover/remover `puppeteer` de `dependencies`, adicionar `jszip` explícito, renomear `package.json` para `pe-generator` e remover arquivos órfãos (`src/api`, `src/middleware`, `Students.tsx`, `Dossier.tsx`, `RequireAdmin.tsx`, `App.css`, `tailwind.config.js`).

### Sprint 2 — Blindagem de Segurança & RBAC Real
5. **Corrigir Queries vs. `firestore.rules`:** Ajustar todas as consultas de `teaching_plans` para usar `where('createdByUid', '==', uid)` para não-admins (e filtrar `StudentsAndDossier.tsx`), restringir a regra coringa `match /{document=**}` por coleção/propriedade e registrar `firestore.rules` no `firebase.json`.
6. **Adicionar Auth Guard completo em `AppLayout.tsx`** redirecionando `profile === null` para `/login`.
7. **Migrar Chamadas Gemini para Backend Proxy** (`/api/ai/*` na Vercel ou Firebase Functions) para proteger a `GEMINI_API_KEY` fora do bundle público.

### Sprint 3 — Performance, Modularização & Testes
8. **Code-Splitting no `App.tsx`:** Adotar `React.lazy` por rota e import dinâmico para `excelExport.ts` (meta: reduzir chunk inicial de 2,51 MB para <450 kB).
9. **Refatoração dos Monolitos & `src/types/`:** Extrair tipos compartilhados (unificando nomes PT/EN) e quebrar `EvaluationPanel.tsx`, `gemini.ts`, `Schedules.tsx` e `Dashboard.tsx` em subcomponentes/serviços coesos.
10. **Zerar ESLint (84 -> 0) e Expandir Suíte Vitest:** Cobrir `engine.ts` (cálculo de datas/feriados/overrides), `roleService.ts` e fluxos críticos de UI.
