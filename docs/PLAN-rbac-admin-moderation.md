# Plano Técnico: Multi-Admin RBAC, Propriedade Total do Autor e Sentinela de Segurança

## Objetivos Confirmados (Socratic Gate)
1. **Hierarquia Multi-Admin:**
   - **Super Admin imutável** (`wellington.norberto91@gmail.com`): nunca pode ser rebaixado, suspenso, bloqueado ou excluído; é o único que promove (`user` → `admin`) e rebaixa (`admin` → `user`) outros usuários.
   - **Admins Delegados** (`users/{uid}.role == 'admin'` e `status == 'approved'`): visualizam, editam e excluem todos os conteúdos pedagógicos de todos os usuários, gerenciam docentes comuns (aprovar, suspender, bloquear, excluir) e operam a Central de Incidentes.
2. **Propriedade do Usuário Comum (Docente):**
   - Todo docente com `status == 'approved'` pode **criar, editar e excluir livremente apenas os registros criados por ele** (`createdByUid == uid`), sem depender de autorização manual `canEdit`.
   - Registros criados por outros docentes permanecem invisíveis e protegidos tanto nas queries quanto nas `firestore.rules`.
3. **Sentinela Híbrida de Conteúdo Malicioso:**
   - **Camada 1 (Instantânea):** Detector determinístico em `src/services/contentModeration.ts` (XSS, scripts, SQL/NoSQL/command injection, phishing/links maliciosos, prompt injection, discurso abusivo/ofensivo).
   - **Camada 2 (Contextual IA):** Endpoint Vercel Serverless `api/ai/moderate.ts` (Gemini Evergreen v2) para confirmar casos suspeitos e evitar falsos positivos em aulas técnicas.
   - **Resposta Automática:** Bloqueia salvamento → registra em `security_incidents` → suspende perfil imediatamente (`status: 'suspended'`) → desloga usuário com aviso claro → notifica Admins em tempo real (badge no `AppLayout` + `SecurityIncidentCenter` no `/admin` + alerta e-mail/WhatsApp) com ações: **Reativar**, **Bloquear definitivamente** ou **Excluir conta**, além de **Varredura Sob Demanda** na base.

## Arquitetura de Arquivos
- **Tipos:** `src/types/user.ts`, `src/types/security.ts`, `src/types/index.ts`
- **Auth & RBAC:** `src/firebase/config.ts`, `src/hooks/useAdmin.ts`, `src/services/roleService.ts`, `firestore.rules`, `firestore.indexes.json`
- **Moderação & IA:** `src/services/contentModeration.ts`, `api/ai/moderate.ts`, `api/ai/generate.ts`
- **UI & Integração:** `src/pages/Login.tsx`, `src/components/layout/AppLayout.tsx`, `src/components/layout/SentryCopilot.tsx`, `src/pages/AdminDashboard.tsx`, `src/components/Admin/UserTable.tsx`, `src/components/Admin/UserForm.tsx`, `src/components/Admin/SecurityIncidentCenter.tsx`, `src/pages/Classes.tsx`, `src/pages/ClassEditor.tsx`, `src/pages/Schedules.tsx`, `src/pages/TeachingPlanEditor.tsx`, `src/pages/EvaluationPanel.tsx`, `src/pages/Calendars.tsx`, `src/components/classes/StudentsAndDossier.tsx`
- **Testes:** `src/firebase/config.test.ts`, `src/services/roleService.test.ts`, `src/services/contentModeration.test.ts`

## Critérios de Verificação
- `npm run lint` → 0 erros / 0 warnings
- `npm test` → 100% passando (incluindo testes de Multi-Admin, propriedade e detecção maliciosa)
- `npm run build` → 0 erros TypeScript + bundle enxuto
- `firebase_validate_security_rules` → `OK: No errors detected.`
- Deploy de `firestore.rules` + `firestore.indexes.json` em `pe-generator-a7f2f` e novo Preview Deploy na Vercel.
