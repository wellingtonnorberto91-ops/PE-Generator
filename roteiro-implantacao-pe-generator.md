# Roteiro de Implantação & Estabilização — PE-Generator

> **Base:** Auditoria Técnica (`b93067e`)  
> **Escopo:** Correção dos bloqueadores P0/P1/P2 + Deploy Seguro em Produção (**Vercel** + **Firebase `pe-generator-a7f2f`**) com estratégia de rollback validada.

---

## 1. Visão Geral do Pipeline de Implantação

```mermaid
flowchart LR
    F0["0. Preparação & Backup"] --> F1["1. Sprint P0: CSS, Build, Testes, Higiene"]
    F1 --> F2["2. Sprint Segurança: Firestore RBAC, Auth Guard, Proxy IA"]
    F2 --> F3["3. Sprint Performance: Code-Split, ESLint, Testes, Docs"]
    F3 --> F4["4. Staging / Preview Deploy (Vercel + Firebase Rules)"]
    F4 --> F5["5. Go-Live Produção & Verificação (5m / 15m / 1h)"]
    F5 -->|"Falha Crítica"| RB["Rollback Imediato (Vercel Promote / Rules Backup)"]
```

---

## 2. Pré-Requisitos & Backup Inicial (Fase 0)

Antes de alterar qualquer arquivo ou publicar regras:

- [ ] **Criar branch de trabalho isolada:** `git checkout -b release/audit-stabilization` -> **Verify:** `git branch --show-current` retorna `release/audit-stabilization`.
- [ ] **Registrar ponto de rollback (tag):** `git tag backup-pre-audit-2026-12-15` -> **Verify:** `git tag -l` lista a tag criada.
- [ ] **Backup das regras Firestore e deploy atual:** salvar cópia de `firestore.rules` e anotar o ID do deploy estável atual na Vercel (`dpl_BPHQvP6Bc885nab566G3dPTwuewU`).
- [ ] **Preparar `.env.local`:** preencher as 6 variáveis `VITE_FIREBASE_*` + `VITE_GEMINI_API_KEY` (para testes locais antes da migração para proxy backend) a partir de `.env.example`.

---

## 3. Fase 1 — Estabilização Crítica & Quick Wins (P0)

**Objetivo:** Restaurar o visual Google Stitch, destravar `npm run build` e `npm test`, limpar código morto/dependências e habilitar roteamento SPA na Vercel.

| # | Tarefa Executável | Arquivos Alvo | Critério de Verificação |
| :---: | :--- | :--- | :--- |
| **1.1** | **Eliminar vazamento global de CSS:** remover import de `admin.css`, excluir o arquivo e limpar override `.text-white { color: #1a1b22 !important; }` usando tokens semânticos do `@theme`. | `src/pages/AdminDashboard.tsx`, `src/styles/admin.css`, `src/index.css` | Botões inativos não ficam vermelho-laranja (`#ff2d00`); `/admin` perde moldura preta; contraste legível em todas as 9 rotas. |
| **1.2** | **Corrigir `npm run build` (`tsc -b`):** ajustar compatibilidade `date-fns@4.1.0` × TypeScript (fixar TS `5.8.x` ou adicionar ambient module typing) e tipar `(day: Date)` nos 3 callbacks de calendário. | `package.json`, `src/pages/Calendars.tsx` | `npm run build` conclui com **exit code 0** e 0 erros TypeScript. |
| **1.3** | **Corrigir suíte de testes atual:** atualizar mock de `isAdmin` para incluir `email: 'wellington.norberto91@gmail.com'` e adicionar teste negativo para `role: 'admin'` com outro e-mail. | `src/firebase/config.test.ts` | `npm test` passa **100% (6+/6+)** sem erros de Firebase Auth no console. |
| **1.4** | **Criar `vercel.json` para SPA:** adicionar rewrite `/(.*) -> /index.html` (excluindo `/api/(.*)`). | `vercel.json` (novo) | Reload (`F5`) direto em `/classes`, `/admin` e `/evaluation` no Preview da Vercel retorna HTTP 200 (sem 404). |
| **1.5** | **Higiene de `package.json` & código morto:** renomear `"temp_vite"` -> `"pe-generator"`, remover `puppeteer` de `dependencies`, declarar `jszip` explicitamente, rodar `npm audit fix` e deletar arquivos órfãos (`src/api`, `src/middleware`, `Students.tsx`, `Dossier.tsx`, `RequireAdmin.tsx`, `App.css`, `tailwind.config.js`). | `package.json`, `tsconfig.app.json`, arquivos órfãos | `npm install` sem download de Chromium; vulnerabilidades críticas/altas reduzidas; `npm run build` continua verde. |

---

## 4. Fase 2 — Blindagem de Segurança, RBAC Real & Proxy IA (P0 / P1)

**Objetivo:** Garantir isolamento real de docentes no Firestore, bloquear acesso não autenticado ao shell e retirar a chave Gemini do bundle público.

| # | Tarefa Executável | Arquivos Alvo | Critério de Verificação |
| :---: | :--- | :--- | :--- |
| **2.1** | **Alinhar queries Firestore ao RBAC:** criar helper `fetchVisibleTeachingPlans(access)` que consulta sem filtro para Admin Único e usa `where('createdByUid', '==', access.uid)` (ou índice composto `createdByUid + startDate`) para docentes. Aplicar em todas as páginas, incluindo `StudentsAndDossier.tsx`. | `src/services/plansService.ts` (novo), `Dashboard`, `Classes`, `TeachingPlans`, `CurricularUnits`, `Schedules`, `EvaluationPanel`, `src/components/classes/StudentsAndDossier.tsx` | Login com conta de docente aprovado carrega apenas suas turmas **sem** `Missing or insufficient permissions`. |
| **2.2** | **Endurecer `firestore.rules` e vincular no `firebase.json`:** substituir `match /{document=**}` por regras explícitas por coleção (`students`, `assessments_formativa`, `evaluation_data`, `attendance_records`, `calendars`, `calendar_notes`) e adicionar bloco `"firestore": { "rules": "firestore.rules" }`. | `firestore.rules`, `firebase.json` | Validação das regras no Firebase aprovada sem alertas. |
| **2.3** | **Auth Guard completo + Modo Mock resiliente:** redirecionar `!loading && !profile` para `/login` em `AppLayout.tsx` quando `hasValidConfig === true`, e proteger chamadas `collection(db, ...)` no Modo Mock para evitar os 22 erros de console locais. | `src/components/layout/AppLayout.tsx`, `src/firebase/config.ts` | Visitante anônimo em `/` é redirecionado para `/login`; navegação local sem `.env` roda com **0 erros** no console. |
| **2.4** | **Migrar Sentry AI para Proxy Backend:** criar Vercel Serverless Functions `api/ai/generate.ts` e `api/ai/models.ts` validando Firebase ID Token e consumindo `GEMINI_API_KEY` (variável server-side sem prefixo `VITE_`). Atualizar `gemini.ts` para chamar `/api/ai/*`. | `api/ai/generate.ts`, `api/ai/models.ts`, `src/features/ai-core/gemini.ts` | Busca por `AIza` ou `GEMINI_API_KEY` no `dist/` retorna 0 ocorrências; botão *Sincronizar Catálogo Google & Testar IA* em `/admin` retorna latência real. |

---

## 5. Fase 3 — Performance, Qualidade & Manutenibilidade (P1 / P2)

**Objetivo:** Reduzir o bundle inicial em >65%, zerar o ESLint, ampliar cobertura de testes e atualizar documentação.

| # | Tarefa Executável | Arquivos Alvo | Critério de Verificação |
| :---: | :--- | :--- | :--- |
| **3.1** | **Code-Splitting de Rotas & ExcelJS:** converter rotas em `React.lazy` + `<Suspense>` no `App.tsx` e usar `import('../features/export/excelExport')` sob demanda nos botões de exportação. | `src/App.tsx`, `src/pages/TeachingPlanEditor.tsx`, `src/pages/Schedules.tsx` | Chunk inicial `dist/assets/index-*.js` cai de **2,51 MB** para **< 500 kB** (sem warning do Vite). |
| **3.2** | **Centralizar tipos & zerar ESLint:** criar `src/types/pedagogical.ts`, padronizar campos PT/EN, corrigir `no-explicit-any`, `set-state-in-effect`, `no-case-declarations` e `only-export-components`. | `src/types/pedagogical.ts`, `src/components/layout/SentryCopilot.tsx`, `src/components/ui/Toast.tsx` e páginas | `npm run lint` retorna **0 erros e 0 warnings**. |
| **3.3** | **Expandir testes unitários:** criar suítes Vitest para cálculo de cronograma/feriados/overrides e regras de acesso/notificação. | `src/features/calendar/engine.test.ts`, `src/services/roleService.test.ts` | `npm test` passa 100% cobrindo motor logístico e RBAC. |
| **3.4** | **Polimento visual & offline-ready:** substituir `Material Symbols` via CDN por `lucide-react` (ou fonte local), corrigir corte dos KPIs em `/admin`, typo `recesses` -> `recessos` em `/calendars`, placeholder nos `<select>` vazios e barras `0%` no gráfico longitudinal. | `index.html`, `src/components/layout/AppLayout.tsx`, `src/pages/AdminDashboard.tsx`, `src/pages/Calendars.tsx`, `src/pages/Dashboard.tsx` | Ícones renderizam mesmo sem acesso ao Google Fonts; 0 recortes visuais em 1280×720 e mobile. |
| **3.5** | **Atualizar documentação oficial:** reescrever `README.md` (setup, arquitetura, variáveis, deploy) e atualizar `MEMORIAL.md` até o commit atual. | `README.md`, `MEMORIAL.md` | Novo desenvolvedor consegue subir o projeto seguindo apenas o `README.md`. |

---

## 6. Fase 4 — Procedimento de Go-Live em Produção (5 Fases)

> **Regra de Ouro:** Não publicar diretamente em `main` sem passar pelo **Preview Deploy** da Vercel e pela validação das regras Firestore. Evitar deploy no fim de sexta-feira sem janela de acompanhamento.

### 1. Preparar (Gate Obrigatório Pré-Deploy)
- [ ] `npm run lint` -> **0 erros**
- [ ] `npm test` -> **100% aprovado**
- [ ] `npm run build` -> **exit code 0**, chunk principal < 500 kB
- [ ] Variáveis de ambiente conferidas na **Vercel** (`Project Settings -> Environment Variables`):
  - Manter as 6 chaves `VITE_FIREBASE_*`
  - Adicionar `GEMINI_API_KEY` (somente server-side, marcada como Sensitive)
  - Remover `PUPPETEER_SKIP_DOWNLOAD` após retirar `puppeteer` das `dependencies`
- [ ] Definir estratégia de **Vercel SSO Protection** (atualmente `all_except_custom_domains`): se docentes externos acessarem via `*.vercel.app`, configurar domínio customizado ou desabilitar SSO Protection no projeto para não exigir conta Vercel dos docentes.

### 2. Backup
- [ ] Confirmar tag Git `backup-pre-audit-2026-12-15` publicada.
- [ ] Confirmar deploy de produção anterior íntegro na Vercel (`dpl_BPHQvP6Bc885nab566G3dPTwuewU`).
- [ ] Exportar/backup de segurança das coleções críticas do Firestore (`teaching_plans`, `users`, `assessments_formativa`) no Console Firebase.

### 3. Deploy em Staging (Preview) -> Produção
1. Abrir Pull Request `release/audit-stabilization` -> `main` para gerar **Vercel Preview URL**.
2. Publicar regras Firestore (`firebase deploy --only firestore:rules`) e criar índices compostos necessários (caso solicitados pelo query `createdByUid + startDate`).
3. Validar todos os fluxos no Preview (ver checklist abaixo).
4. Aprovar e fazer merge em `main` (dispara produção automática em `pe-generator-pearl.vercel.app`) e, caso mantenha espelho no Firebase Hosting, executar `firebase deploy --only hosting`.

### 4. Verificação Pós-Deploy (Smoke Test & Janela de Monitoramento)
Validar imediatamente nos **primeiros 5 minutos**, revalidar em **15 minutos** e fechar em **1 hora**:
- [ ] **Roteamento SPA:** recarregar (`F5`) diretamente em `/classes`, `/schedules`, `/evaluation?tab=kpis` e `/admin` -> HTTP 200.
- [ ] **Autenticação & RBAC:**
  - Visitante anônimo em `/` -> redireciona para `/login`.
  - Login como Admin Único (`wellington.norberto91@gmail.com`) -> acessa `/admin` e vê todas as turmas.
  - Login como Docente Aprovado -> vê apenas suas turmas (sem erro `permission-denied`) e respeita bloqueio `canEdit`.
  - Pré-cadastro de novo docente -> entra como `pending` e aparece no topo de `/admin`.
- [ ] **Motor Sentry AI Evergreen:** em `/admin`, clicar em **Sincronizar Catálogo Google & Testar IA** -> confirma modelo ativo e latência sem expor chave na aba Network.
- [ ] **Exportação & Impressão:** exportar um plano `.xlsx` e testar visualização de impressão A4.
- [ ] **Observabilidade:** conferir *Runtime Logs* e *Runtime Errors* na Vercel (0 erros 5xx nas Functions `/api/ai/*`).

### 5. Plano de Rollback Imediato
Acionar imediatamente em caso de erro crítico de login/permissão, quebra de IA ou tela branca:
1. **Frontend / Functions (Vercel):** promover instantaneamente o deploy anterior (`dpl_BPHQvP6Bc885nab566G3dPTwuewU`) via painel Vercel (*Instant Rollback*) ou `vercel rollback`.
2. **Regras Firestore:** restaurar a versão anterior de `firestore.rules` pelo histórico do Console Firebase (*Firestore -> Rules -> Releases -> Restore*) ou `git checkout backup-pre-audit-2026-12-15 -- firestore.rules` + `firebase deploy --only firestore:rules`.
3. **Pós-incidente:** diagnosticar em ambiente de Preview antes de nova tentativa — nunca corrigir às pressas em produção.

---

## 7. Critério Final de Conclusão (Done When)
- [ ] Build (`tsc -b && vite build`), Lint (`eslint .`) e Testes (`vitest run`) 100% verdes.
- [ ] Visual Google Stitch restaurado sem vazamento de `admin.css` em todas as 9 rotas.
- [ ] Isolamento de docentes funcionando em produção real no Firestore sem erros de permissão.
- [ ] `GEMINI_API_KEY` protegida via backend proxy com latência validada em `/admin`.
- [ ] Produção publicada, monitorada por 1 hora sem erros e documentada no `MEMORIAL.md`.
