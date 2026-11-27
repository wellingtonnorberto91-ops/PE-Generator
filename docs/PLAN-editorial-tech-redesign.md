# PLAN: Redesign Global — Editorial Tech Moderno + Dual Theme (Carbon Steel & Modo Sala de Aula)

## Overview
Transformar a interface do PE Generator para o estilo **Editorial Tech Moderno** com tipografia `Plus Jakarta Sans` + `JetBrains Mono`, geometria orgânica unificada (`rounded-2xl`), definição completa de tokens `--color-industrial-950` a `600`, eliminação total de cores roxas/indigo (Purple Ban), shell de navegação responsivo com cabeçalho dinâmico e alternância instantânea entre **Modo Escuro (Carbon Steel)** e **Modo Claro (Sala de Aula / Projetor)**.

## Project Type
**WEB** (React 19 + TypeScript + Tailwind CSS v4)

## Success Criteria
- [x] **Tipografia & Identidade (`index.html` + `index.css`):** Carregar `Plus Jakarta Sans` e `JetBrains Mono` via Google Fonts, atualizar o título da aplicação para `PE Generator • Plataforma Pedagógica MSEP` e declarar todos os tokens `--color-industrial-950..600`, `--color-primary` (`#0ea5e9`) e `--color-accent` (`#10b981`).
- [x] **Modo Claro / Escuro Alternável (Dual Theme):** Suporte a tema claro de alto contraste (`html.theme-light`) persistido em `localStorage`, com botão de alternância rápida no cabeçalho do `AppLayout.tsx` e no `Login.tsx`.
- [x] **AppLayout Modernizado:** Sidebar Editorial Tech com navegação agrupada, indicador ativo luminoso, suporte mobile retrátil, cabeçalho com título e subtítulo dinâmicos conforme a rota ativa e badge de status do usuário.
- [x] **Dashboard & Páginas Unificadas (Purple Ban Compliance):** Atualizar `Dashboard.tsx`, `Login.tsx`, `Schedules.tsx` e `CurricularUnits.tsx` para geometria orgânica (`rounded-2xl`), sombras em camadas e substituição de todos os tons `purple`/`indigo` por `sky`/`cyan`, `emerald` e `amber`/`orange`.

## Task Breakdown
- [x] **Task 1:** Atualizar `index.html` e `src/index.css` com fontes `Plus Jakarta Sans` / `JetBrains Mono`, todos os tokens `industrial-950..600`, micro-interações e suporte completo a `html.theme-light`.
- [x] **Task 2:** Redesenhar `src/components/layout/AppLayout.tsx` e `src/pages/Login.tsx` com estética Editorial Tech Moderno, cabeçalho contextual dinâmico, drawer mobile e seletor de Tema Claro/Escuro.
- [x] **Task 3:** Redesenhar `src/pages/Dashboard.tsx`, `src/pages/Schedules.tsx` e `src/pages/CurricularUnits.tsx` unificando a geometria orgânica (`rounded-2xl`) e eliminando 100% de roxo/indigo.
- [x] **Task 4:** Executar `npm run build` para validar TypeScript e bundle CSS/JS.

## ✅ PHASE X COMPLETE
- Lint & Types: ✅ Pass
- Purple Ban: ✅ 100% Compliant
- Build: ✅ Success
- Date: 2026-11-27
