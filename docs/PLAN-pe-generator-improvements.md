# PLAN: PE Generator — Pacote Completo de Melhorias (1 a 5)

## Overview
Unificar os fluxos de Plano de Ensino no Firestore, conectar o Dashboard a dados reais de avaliações e frequência, habilitar edição inline + exportação `.xlsx` no Editor de Plano de Ensino, persistir a Chamada Inteligente por data de aula, e aprimorar a UX com extração nativa de `.docx` e sistema de notificações Toast.

## Project Type
**WEB** (React 19 + TypeScript + Vite + Tailwind CSS v4 + Firebase Firestore + Gemini AI + ExcelJS)

## Success Criteria
- [x] **Fluxo Unificado de Plano de Ensino:** Salvar um plano em `TeachingPlanEditor.tsx` ou `TeachingPlanCreator.tsx` sincroniza automaticamente `teaching_plans.modules[i].teachingPlan` e a coleção `assessments_formativa`, liberando o Cronograma em `Schedules.tsx`.
- [x] **Dashboard com Dados Reais:** `Dashboard.tsx` calcula notas a partir de `evaluation_data` / `assessments_formativa` e frequência a partir de `attendance_records` (exibindo `0%` / `0 pts` estritamente quando uma turma ainda não possui lançamentos).
- [x] **Edição Inline & Exportação Excel (`.xlsx`):** `TeachingPlanEditor.tsx` permite editar textos/critérios/estratégias gerados pela IA antes de salvar e exportar o Plano/Cronograma em `.xlsx` via `ExcelJS`.
- [x] **Chamada Inteligente Persistente:** `Schedules.tsx` permite selecionar a data da aula, alternar presença manualmente ou via QR Code, e salvar na coleção `attendance_records` do Firestore.
- [x] **Extração `.docx` & Sistema de Toasts:** `gemini.ts` extrai o conteúdo XML real de arquivos `.docx` (ZIP) sem corromper caracteres, e um provedor global de Toast substitui os `window.alert()` críticos.

## Tech Stack
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend / BaaS:** Firebase Firestore (`teaching_plans`, `assessments_formativa`, `evaluation_data`, `attendance_records`, `students`)
- **Documentos & Planilhas:** `ExcelJS` + `JSZip` (`word/document.xml`)
- **IA:** `@google/genai` (Gemini 2.5 Flash)

## File Structure (Arquivos Alvo em `PE-Generator/src`)
```plaintext
PE-Generator/src/
├── components/
│   ├── ui/
│   │   └── Toast.tsx                    # [NEW] Sistema global de notificações Toast
│   └── Admin/
│       └── TeachingPlanCreator.tsx      # [EDIT] Sincronização bidirecional com teaching_plans
├── features/
│   ├── ai-core/
│   │   └── gemini.ts                    # [EDIT] Parser real de .docx (word/document.xml)
│   └── export/
│       └── excelExport.ts               # [NEW] Exportador .xlsx MSEP (Plano + Cronograma Gantt)
├── pages/
│   ├── Dashboard.tsx                    # [EDIT] Integração com evaluation_data e attendance_records
│   ├── TeachingPlans.tsx                # [EDIT] Status unificado (teachingPlan + assessments_formativa)
│   ├── TeachingPlanEditor.tsx           # [EDIT] Edição inline + sincronização + botão Exportar Excel
│   └── Schedules.tsx                    # [EDIT] Persistência real da chamada por data + exportação .xlsx
└── App.tsx                              # [EDIT] Inclusão do ToastViewport
```

## Task Breakdown
- [x] Task 1: Sistema Global de Toast & Extração Limpa de `.docx`
- [x] Task 2: Unificação dos Fluxos de Plano de Ensino (`teaching_plans` ↔ `assessments_formativa`)
- [x] Task 3: Edição Inline no `TeachingPlanEditor` + Exportação Excel (`.xlsx`)
- [x] Task 4: Persistência Real da Chamada Inteligente em `Schedules.tsx`
- [x] Task 5: Conectar `Dashboard.tsx` a Dados Reais de Avaliação e Frequência

## ✅ PHASE X COMPLETE
- Lint & Types: ✅ Pass
- Build: ✅ Success
- Date: 2026-11-26
