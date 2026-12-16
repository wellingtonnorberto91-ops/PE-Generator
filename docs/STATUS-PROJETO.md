# Status Atual do Projeto — PE Generator (Checkpoint)

**Última atualização:** 15/12/2026  
**Branch ativa:** `release/audit-stabilization`  
**Tag de rollback de produção:** `backup-pre-audit-2026-12-15` (commit `b93067e`)  
**Deploy anterior estável em produção (`main`):** `dpl_BPHQvP6Bc885nab566G3dPTwuewU` (`https://pe-generator-pearl.vercel.app`)

---

## Checklist de Implantação (Go-Live)
- [x] **Etapa 0:** Estabilização Sprints 1–3 + Sentry AI Evergreen v2 (`gemini-4-hydrogen` / `gemini-3.8-flash`)
- [x] **Etapa 1:** Push para GitHub (`release/audit-stabilization` + tag `backup-pre-audit-2026-12-15`)
- [x] **Etapa 2:** `GEMINI_API_KEY` (`sensitive`) cadastrada na Vercel (Production/Preview/Development)
- [x] **Etapa 3:** `firestore.rules` (Multi-Admin + CRUD próprio por autor + `security_incidents`) e `firestore.indexes.json` publicados no Firebase `pe-generator-a7f2f`
- [x] **Extras Concluídos:**
  - Botão **Esqueci minha senha** + erros claros do Firebase Auth em `Login.tsx`
  - **Multi-Admin RBAC** (Super Admin imutável + Admins Delegados + gestão completa de usuários)
  - **Sentinela de Conteúdo Malicioso** (Motor Híbrido + `/api/ai/moderate` + auto-suspensão + Central de Incidentes no `/admin` + Varredura de Base)
  - **White-Label completo** (0 menções visíveis a SENAI/MSEP mantendo 100% da metodologia por competências)
  - **Caixas Suspensas de Orientação (`HelpTooltip`)** ao passar o mouse em todas as telas principais
  - **Entregáveis Gerados:**
    - Sumário Técnico Detalhado v2: `docs/SUMARIO-TECNICO-DETALHADO-V2.md`
    - Manual do Docente em PDF: `docs/MANUAL-DOCENTE-PE-GENERATOR.pdf`
    - Vídeo de Validação v2 (local + artefatos): `pe-generator-validacao-v2.webm`
- [ ] **Etapa 4 (Aguardando validação final do usuário no Preview):**
  - URL Preview: `https://pe-generator-git-release-audit-stabilization-karudao-ops.vercel.app`
- [ ] **Etapa 5 (Go-Live em Produção):**
  - Merge `release/audit-stabilization` → `main` e validação de `https://pe-generator-pearl.vercel.app`

---

## Como Retomar na Próxima Sessão
Basta dizer: **"Pode avançar para a Etapa 5 (Go-Live em produção)"** (ou apontar qualquer ajuste visto no Preview).
