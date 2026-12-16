# Sumário Técnico Detalhado — PE Generator (v2.0 — Pós-Estabilização, Multi-Admin & Sentinela)

**Data:** 15/12/2026  
**Branch de Release:** `release/audit-stabilization` (Rollback seguro via tag `backup-pre-audit-2026-12-15`)  
**Repositório:** `https://github.com/wellingtonnorberto91-ops/PE-Generator`  
**Firebase (Auth + Firestore):** `pe-generator-a7f2f` (`firestore.rules` e `firestore.indexes.json` publicados)  
**Vercel Preview:** `https://pe-generator-git-release-audit-stabilization-karudao-ops.vercel.app`  
**Produção Atual (`main`):** `https://pe-generator-pearl.vercel.app` *(intocada até aprovação do Go-Live)*

---

## 1. Visão Geral da Arquitetura Atual

O **PE Generator** é uma plataforma web de gestão pedagógica estruturada em **Educação Profissional por Competências** (situações de aprendizagem contextualizadas, capacidades técnicas e socioemocionais, conhecimentos, critérios críticos/desejáveis e rubricas objetivas — 100% white-label, sem menções institucionais externas), com foco em produtividade docente, segurança de dados e operação offline-first de interface.

| Camada | Stack & Implementação |
|---|---|
| **Frontend** | React 19, TypeScript `~5.8.3`, Vite 8 (Rolldown), React Router v7, Tailwind CSS v4 (`@tailwindcss/vite`, tema claro Google Stitch `#b70011` / `#894900`), ícones locais tree-shaken (`lucide-react` via `AppIcon.tsx`), tooltips contextuais (`HelpTooltip.tsx`). |
| **Autenticação & Banco** | Firebase Auth (E-mail/Senha + redefinição de senha integrada) + Cloud Firestore com **RBAC Multi-Admin**, escuta em tempo real (`onSnapshot`), consultas escopadas por proprietário (`src/services/firestoreAccess.ts`) e regras granulares sem wildcard (`firestore.rules`). |
| **Backend Serverless (IA & Moderação)** | Vercel Serverless Functions (`api/ai/_auth.ts`, `api/ai/models.ts`, `api/ai/generate.ts`, `api/ai/moderate.ts`) usando `@google/genai ^3.9.0`, com validação obrigatória de `Authorization: Bearer <firebase_id_token>` contra o Firebase Identity Toolkit e chave `GEMINI_API_KEY` armazenada exclusivamente no servidor (`sensitive`, sem prefixo `VITE_`). |
| **Motor de IA** | **Sentry AI Evergreen v2**: descoberta dinâmica de modelos ativos no Google AI, exclusão automática de gerações legadas (`1.5`/`2.0`/`2.5`) e modelos incompatíveis (`*-live`/`*-tts`/`*-image`), cadeia de fallback anti-depreciação (`gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-4-neon` → `gemini-3.6-flash` → `gemini-3.5-flash-lite`) e auto-migração de configurações salvas. |
| **Segurança & Moderação** | **Sentinela de Segurança (Motor Híbrido)**: Camada 1 determinística (XSS, SQL/NoSQL/Command Injection, links maliciosos/phishing, Prompt Injection, abuso grave) + Camada 2 contextual via IA (`/api/ai/moderate`) para eliminar falsos positivos em aulas técnicas; suspensão imediata (`status: 'suspended'`), registro imutável em `security_incidents` e Central de Incidentes em tempo real no `/admin`. |
| **Logística & Exportação** | Motor puro de cálculo de cronogramas/feriados (`src/utils/scheduleEngine.ts`), exportação `.xlsx` carregada sob demanda (`exceljs` + `jszip` em chunk lazy) e templates dedicados de impressão A4. |

---

## 2. Evolução Consolidada (Auditoria → Release Atual)

| Frente | Estado Inicial (Auditoria) | Estado Atual (Release `release/audit-stabilization`) |
|---|---|---|
| **Build Oficial (`tsc -b && vite build`)** | Quebrado (`TS7016` `date-fns`, `TS7006` `Calendars.tsx`) | ✅ **0 erros TypeScript**, build em ~3,2s |
| **Qualidade Estática (`npm run lint`)** | 84+ erros/warnings ESLint | ✅ **0 erros e 0 warnings** |
| **Testes Automatizados (`npm test`)** | 1 suíte quebrada | ✅ **6 suítes • 35/35 testes passando** |
| **Bundle Principal (`index-*.js`)** | 2.507 kB (exceljs/páginas no entry) | ✅ **~92 kB (~31 kB gzip)** — redução de **96,3%**; `React.lazy` por rota + `exceljs` sob demanda |
| **Tema Visual & UX** | Conflito `admin.css` + `!important` globais + ícones CDN falhando offline | ✅ Tema claro Google Stitch íntegro, ícones 100% locais (`lucide-react`) e **caixas suspensas de orientação (`HelpTooltip`)** ao passar o mouse |
| **Segurança da Chave Gemini** | `VITE_GEMINI_API_KEY` exposta no bundle client | ✅ **0 referências no bundle** (`dist/`); chave exclusivamente server-side em `/api/ai/*` |
| **RBAC & Firestore Rules** | Regra coringa `/{document=**}` + bloqueio de edição própria | ✅ Regras granulares por coleção publicadas + **Multi-Admin** (Super Admin imutável + Admins Delegados) + **CRUD próprio por docente** |
| **Proteção contra Conteúdo Malicioso** | Inexistente | ✅ **Sentinela Híbrida** em 7 fluxos + `/api/ai/moderate` + auto-suspensão + Central de Incidentes + Varredura de Base |
| **Roteamento SPA na Vercel** | 404 ao recarregar rotas internas (`F5`) | ✅ `vercel.json` com rewrite SPA preservando `/api/*` |
| **White-Label Metodológico** | Menções a instituições externas em telas/impressões/prompts | ✅ **0 menções visíveis**, mantendo 100% da metodologia por competências |

---

## 3. Mapa de Segurança, RBAC & Governança

### 3.1 Matriz de Permissões (`firestore.rules` + `src/firebase/config.ts`)
| Perfil | Visualizar Dados | Criar / Editar / Excluir Dados | Gerenciar Docentes | Promover / Rebaixar Admin | Central de Incidentes |
|---|---|---|---|---|---|
| **Super Admin** (`wellington.norberto91@gmail.com`) | Todos | Todos | Todos (exceto si mesmo) | ✅ **Exclusivo** (imutável) | ✅ Total |
| **Admin Delegado** (`role: 'admin'`, `approved`) | Todos | Todos | Docentes comuns | ❌ Restrito ao Super Admin | ✅ Total |
| **Docente Aprovado** (`role: 'user'`, `approved`) | Apenas os próprios (`createdByUid == uid`) | Apenas os próprios (`createdByUid == uid`) | ❌ | ❌ | ❌ |
| **Pendente / Suspenso / Bloqueado** | ❌ Redirecionado para `/login` | ❌ Bloqueado no cliente e Firestore | ❌ | ❌ | ❌ |

### 3.2 Fluxo da Sentinela de Segurança
1. Docente envia conteúdo em Turmas, Editor de Turmas, Planos de Ensino, Calendário, Dossiê, Avaliações ou Sentry Copilot.
2. `enforceContentSafety()` executa Camada 1 determinística e, quando há sinal suspeito, consulta `/api/ai/moderate` (Camada 2 Gemini Evergreen) para validar contexto pedagógico.
3. Confirmado conteúdo malicioso:
   - Salvamento é bloqueado imediatamente (nada malicioso persiste no Firestore).
   - Evidência sanitizada é gravada em `security_incidents` (`status: 'open'`).
   - Perfil do usuário é atualizado para `status: 'suspended'` com motivo e timestamp.
   - Sessão é encerrada na hora (`signOut`), exibindo aviso na tela `/login`.
   - Badge vermelho pulsante aparece no menu **Configurações & Admin** (`AppLayout.tsx`) e alerta é disparado ao Super Admin.
   - Na Central de Incidentes (`/admin`), o Admin decide em 1 clique: **Reativar Conta (Falso Positivo)**, **Bloquear Definitivamente** ou **Excluir Conta**.

---

## 4. Variáveis de Ambiente e Infraestrutura

| Ambiente | Variáveis / Artefatos | Status |
|---|---|---|
| **Vercel (`pe-generator`)** | 6x `VITE_FIREBASE_*` (`pe-generator-a7f2f`) + `GEMINI_API_KEY` (`sensitive`, Production/Preview/Development) | ✅ Configurado |
| **Firebase (`pe-generator-a7f2f`)** | `firestore.rules` + 6 índices compostos (`firestore.indexes.json`, incluindo `security_incidents`) | ✅ Publicado |
| **GitHub (`origin`)** | Branch `release/audit-stabilization` + Tag de rollback `backup-pre-audit-2026-12-15` (`b93067e`) | ✅ Sincronizado |

---

## 5. Critérios de Go-Live (Etapa Final)
1. Validar Preview (`https://pe-generator-git-release-audit-stabilization-karudao-ops.vercel.app`) com conta Admin e Docente (tooltips, upload de Plano de Curso, Calendário, Atividades, Sentinela).
2. Executar merge `release/audit-stabilization` → `main` para promoção em produção (`https://pe-generator-pearl.vercel.app`).
3. Em caso de contingência, rollback imediato disponível via deployment `dpl_BPHQvP6Bc885nab566G3dPTwuewU` na Vercel e tag `backup-pre-audit-2026-12-15` no Git.
