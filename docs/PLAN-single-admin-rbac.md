# PLAN: Administrador Único (`Wellington.norberto91@gmail.com`), Isolamento por Docente & Fluxo de Aprovação

## Overview
Implementar controle de acesso onde `Wellington.norberto91@gmail.com` é o único Administrador Mestre do sistema, com auto-cadastro de docentes sujeito à aprovação do administrador (com envio de pré-cadastro por e-mail e notificações multiplataforma de aprovação via WhatsApp, SMS, E-mail e Telefone), isolamento de dados (`createdByUid`) e bloqueio de edição sem autorização do Administrador.

## Project Type
**WEB** (React 19 + TypeScript + Firebase Auth & Firestore + RBAC)

## Success Criteria
- [x] **Administrador Único Hard-Locked:** Apenas `wellington.norberto91@gmail.com` possui permissão `admin` no frontend (`config.ts`, `useAdmin.ts`, `AppLayout.tsx`) e nas regras de segurança (`firestore.rules`). Nenhum outro usuário pode ser criado ou promovido para `admin`.
- [x] **Auto-Cadastro com Aprovação Obrigatória e E-mail de Pré-Cadastro:** Novos usuários podem se cadastrar em `Login.tsx` (Nome, E-mail, WhatsApp, Área e Senha), ficando com `status: 'pending'` e disparando o pré-cadastro por e-mail para `Wellington.norberto91@gmail.com`.
- [x] **Painel do Administrador (`/admin`) & Aviso Multiplataforma:** Lista usuários Pendentes, Aprovados e Bloqueados; permite Aprovar/Bloquear/Excluir e alternar **Permissão de Edição (`canEdit`)** em 1 clique, além de abrir a Central de Notificação Multiplataforma (WhatsApp, SMS, E-mail, Telefone e Copiar Mensagem).
- [x] **Isolamento de Dados por Usuário & Edição sob Autorização do Admin:** As turmas ficam visíveis apenas para o docente criador (ou legado) e para o Admin (`wellington.norberto91@gmail.com`), sem possibilidade de edição pelo docente sem autorização do Administrador (`canEdit` por usuário ou `editAuthorized` por turma).

## Task Breakdown
- [x] **Task 1:** Configurar `SUPER_ADMIN_EMAIL = 'wellington.norberto91@gmail.com'`, instância secundária de Auth e perfil de acesso (`status`, `canEdit`) em `config.ts`, `roleService.ts` e `useAdmin.ts`.
- [x] **Task 2:** Atualizar `Login.tsx` com fluxo de Pré-Cadastro (`pending`), envio por e-mail para `Wellington.norberto91@gmail.com` e bloqueio de login para contas ainda não aprovadas.
- [x] **Task 3:** Modernizar `AdminDashboard.tsx`, `UserForm.tsx`, `UserTable.tsx`, `AdminRoute.tsx` e `AppLayout.tsx` (com central de disparo via WhatsApp, SMS, E-mail e Telefone).
- [x] **Task 4:** Aplicar visibilidade `canUserViewPlan` e bloqueio de edição sem autorização `canUserEditPlan` nas páginas de dados (`Classes.tsx`, `ClassEditor.tsx`, `Dashboard.tsx`, `TeachingPlans.tsx`, `TeachingPlanEditor.tsx`, `CurricularUnits.tsx`, `Schedules.tsx`, `EvaluationPanel.tsx`).
- [x] **Task 5:** Atualizar `firestore.rules` e validar build completo (`npm run build`).

## ✅ PHASE X COMPLETE
- Lint & Types: ✅ Pass
- Security Rules: ✅ Configured (`firestore.rules`)
- Build: ✅ Success
- Date: 2026-11-26
