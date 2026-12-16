import { AppIcon } from '../ui/AppIcon';
import { HelpTooltip } from '../ui/HelpTooltip';
import { useState, useEffect } from 'react';
import { Outlet, Navigate, useNavigate, NavLink, useLocation } from 'react-router-dom';
import { auth, hasValidConfig, SUPER_ADMIN_EMAIL } from '../../firebase/config';
import { signOut } from 'firebase/auth';
import { useAuthAccess } from '../../hooks/useAdmin';
import { subscribeToActiveModel, discoverAvailableGeminiModels, DEFAULT_PRIMARY_MODEL } from '../../features/ai-core/gemini';
import { subscribeToSecurityIncidents, SUSPENSION_NOTICE_STORAGE_KEY } from '../../services/contentModeration';

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, isSuperAdmin, profile, loading, email } = useAuthAccess();
  const [isEvaluationOpen, setIsEvaluationOpen] = useState(location.pathname.startsWith('/evaluation'));
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeAiModel, setActiveAiModel] = useState(DEFAULT_PRIMARY_MODEL);
  const [openIncidentsCount, setOpenIncidentsCount] = useState(0);
  const effectiveEvaluationOpen = isEvaluationOpen || location.pathname.startsWith('/evaluation');

  useEffect(() => {
    const unsub = subscribeToActiveModel(setActiveAiModel);
    discoverAvailableGeminiModels(false).catch(() => {});
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeToSecurityIncidents((incidents) => {
      setOpenIncidentsCount(incidents.filter((i) => i.status === 'open').length);
    });
    return () => unsub();
  }, [isAdmin]);

  useEffect(() => {
    if (!profile || isAdmin || profile.status !== 'suspended') return;
    try {
      window.sessionStorage.setItem(
        SUSPENSION_NOTICE_STORAGE_KEY,
        JSON.stringify({
          email: profile.email,
          reason:
            profile.suspensionReason ||
            'Conta suspensa pela Sentinela de Segurança para análise administrativa.',
          suspendedAt: profile.suspendedAt || new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage errors
    }
    if (hasValidConfig && auth) {
      signOut(auth).catch(() => {});
    }
  }, [profile, isAdmin]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-dark');
    root.classList.remove('theme-light');
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 text-on-surface">
        <div className="w-9 h-9 border-2 border-primary/25 border-t-primary rounded-full animate-spin" />
        <span className="font-label-sm text-secondary uppercase tracking-wider">
          Verificando autenticação...
        </span>
      </div>
    );
  }

  if (
    !profile ||
    (!isAdmin &&
      (profile.status === 'pending' ||
        profile.status === 'blocked' ||
        profile.status === 'suspended'))
  ) {
    return <Navigate to="/login" replace />;
  }

  const isSubTabActive = (tabName: string) => {
    const searchParams = new URLSearchParams(location.search);
    const currentTab = searchParams.get('tab') || 'atividades';
    return location.pathname === '/evaluation' && currentTab === tabName;
  };

  const handleLogout = async () => {
    try {
      if (hasValidConfig && auth) {
        await signOut(auth);
      } else if (auth?.signOut) {
        await auth.signOut();
      }
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Erro ao sair:', error);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    const term = searchTerm.toLowerCase();
    if (term.includes('turma') || term.includes('aluno')) navigate('/classes');
    else if (term.includes('plano')) navigate('/teaching-plans');
    else if (term.includes('cronograma') || term.includes('chamada')) navigate('/schedules');
    else if (term.includes('avalia') || term.includes('nota')) navigate('/evaluation');
    else if (term.includes('unidade') || term.includes('uc')) navigate('/units');
    else if (term.includes('admin') && isAdmin) navigate('/admin');
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-space-sm px-space-sm py-2 rounded-lg transition-all ${
      isActive
        ? 'bg-primary-container text-on-primary-container font-semibold shadow-sm'
        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
    }`;

  const displayName = profile?.name || (isAdmin ? 'Administrador' : (email ? email.split('@')[0] : 'Docente'));
  const roleSubtitle = isSuperAdmin
    ? 'Diretoria Geral • Super Admin'
    : isAdmin
      ? 'Coordenação • Admin Delegado'
      : 'Docente • Próprios Registros';

  return (
    <div className="bg-surface font-body-md text-on-surface antialiased min-h-screen">
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-40 lg:hidden print:hidden"
        />
      )}

      {/* SIDEBAR GOOGLE STITCH */}
      <aside
        className={`fixed left-0 top-0 h-full w-64 bg-surface-container-lowest border-r border-outline-variant/30 z-50 flex flex-col justify-between select-none transition-transform duration-300 print:hidden ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          {/* Brand Header */}
          <div className="h-16 px-space-md flex items-center justify-between border-b border-outline-variant/20 bg-surface-container-lowest shrink-0">
            <div className="flex items-center gap-space-sm">
              <div className="w-8 h-8 rounded-lg bg-primary-container text-on-primary flex items-center justify-center font-extrabold text-xs shadow-xs">
                PE
              </div>
              <div className="flex flex-col">
                <span className="font-headline-sm text-[1.15rem] leading-none text-on-surface tracking-tight font-bold">
                  PE<span className="text-primary">Generator</span>
                </span>
                <span className="font-label-sm text-secondary tracking-wider uppercase text-[0.625rem] mt-0.5">
                  Liderança Educacional
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="lg:hidden p-1 text-secondary hover:text-on-surface"
            >
              <AppIcon name="close" className="text-[1.25rem]" />
            </button>
          </div>

          {/* Navigation Menu */}
          <div className="px-space-sm py-space-sm">
            <nav className="flex flex-col gap-1">
              <HelpTooltip
                placement="right"
                className="w-full"
                title="Visão Geral / Painel"
                description="Acompanhe em uma única tela suas turmas ativas, indicadores de proficiência, aulas próximas e atalhos rápidos do dia."
                tip="Passe o mouse sobre qualquer menu ou botão do app para abrir orientações de uso."
              >
                <NavLink to="/" className={(p) => `w-full ${navItemClass(p)}`} end>
                  <AppIcon name="dashboard" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Visão Geral / Painel</span>
                </NavLink>
              </HelpTooltip>

              <HelpTooltip
                placement="right"
                className="w-full"
                title="Turmas, Plano de Curso, Horários & Alunos"
                description="Ponto de partida! Envie o Plano de Curso (PDF/DOCX/Excel), configure o horário de aulas (início, horas/dia e dias da semana) e cadastre ou importe os Alunos da turma."
                tip="Cadastre primeiro o Calendário Escolar para que os feriados já entrem no cálculo das aulas."
              >
                <NavLink to="/classes" className={(p) => `w-full ${navItemClass(p)}`}>
                  <AppIcon name="badge" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Turmas &amp; Matrículas</span>
                </NavLink>
              </HelpTooltip>

              <HelpTooltip
                placement="right"
                className="w-full"
                title="Unidades Curriculares"
                description="Consulte os módulos, carga horária, capacidades técnicas, socioemocionais e conhecimentos extraídos do Plano de Curso."
              >
                <NavLink to="/units" className={(p) => `w-full ${navItemClass(p)}`}>
                  <AppIcon name="account_tree" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Unidades Curriculares</span>
                </NavLink>
              </HelpTooltip>

              <HelpTooltip
                placement="right"
                className="w-full"
                title="Planos de Ensino"
                description="Acesse, gere com IA e edite os Planos de Ensino de cada turma e módulo, com Situações de Aprendizagem, critérios, exportação Excel (.xlsx) e impressão A4."
              >
                <NavLink to="/teaching-plans" className={(p) => `w-full ${navItemClass(p)}`}>
                  <AppIcon name="menu_book" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Planos de Ensino</span>
                </NavLink>
              </HelpTooltip>

              <HelpTooltip
                placement="right"
                className="w-full"
                title="Cronogramas & Diário de Classe"
                description="Veja o cronograma aula a aula calculado automaticamente pela carga horária da turma, faça a Chamada Inteligente por QR Code e imprima em A4."
              >
                <NavLink to="/schedules" className={(p) => `w-full ${navItemClass(p)}`}>
                  <AppIcon name="event_note" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Cronogramas &amp; Diário</span>
                </NavLink>
              </HelpTooltip>

              <HelpTooltip
                placement="right"
                className="w-full"
                title="Calendário Escolar"
                description="Faça upload do PDF/Excel do Calendário Escolar ou clique nos dias do mês para marcar feriados, recessos e observações."
                tip="Todos os feriados cadastrados aqui são descontados automaticamente nos cronogramas das turmas."
              >
                <NavLink to="/calendars" className={(p) => `w-full ${navItemClass(p)}`}>
                  <AppIcon name="calendar_month" className="text-[1.25rem]" />
                  <span className="font-label-md truncate">Calendário Escolar</span>
                </NavLink>
              </HelpTooltip>

              {/* Desempenho & Avaliações Accordion */}
              <div className="space-y-1">
                <HelpTooltip
                  placement="right"
                  className="w-full"
                  title="Desempenho & Avaliações"
                  description="Crie e imprima atividades teóricas (provas, trabalhos, pesquisas) e práticas, faça upload opcional de entregas dos alunos, lance notas e acompanhe KPIs."
                >
                  <button
                    type="button"
                    onClick={() => setIsEvaluationOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-space-sm py-2 rounded-lg transition-all cursor-pointer ${
                      location.pathname.startsWith('/evaluation')
                        ? 'bg-primary-container text-on-primary-container font-semibold shadow-sm'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-space-sm min-w-0">
                      <AppIcon name="analytics" className="text-[1.25rem]" />
                      <span className="font-label-md truncate">Desempenho &amp; Avaliações</span>
                    </div>
                    <AppIcon name={effectiveEvaluationOpen ? 'expand_less' : 'expand_more'} className="text-[1rem]" />
                  </button>
                </HelpTooltip>

                {effectiveEvaluationOpen && (
                  <div className="pl-7 pr-1 py-1 space-y-1 border-l border-outline-variant/40 ml-4">
                    {[
                      {
                        tab: 'atividades',
                        label: 'Desafios & Atividades',
                        desc: 'Crie ou gere com IA provas, trabalhos, pesquisas e desafios práticos, e imprima/baixe em A4.',
                      },
                      {
                        tab: 'lancamentos',
                        label: 'Grade de Notas & Uploads',
                        desc: 'Lance resultados e faça o upload opcional de arquivos ou evidências das atividades práticas.',
                      },
                      {
                        tab: 'kpis',
                        label: 'KPIs de Turma',
                        desc: 'Visualize gráficos de desempenho, taxas de proficiência e alunos que precisam de reforço.',
                      },
                      {
                        tab: 'plano',
                        label: 'Matriz Pedagógica',
                        desc: 'Consulte e imprima os critérios de avaliação por capacidade de cada estudante.',
                      },
                      {
                        tab: 'scanner',
                        label: 'Scanner IA',
                        desc: 'Envie foto ou PDF de provas aplicadas para correção assistida por inteligência artificial.',
                      },
                    ].map(sub => (
                      <HelpTooltip
                        key={sub.tab}
                        placement="right"
                        className="w-full"
                        title={sub.label}
                        description={sub.desc}
                      >
                        <NavLink
                          to={`/evaluation?tab=${sub.tab}`}
                          className={`block w-full px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                            isSubTabActive(sub.tab)
                              ? 'bg-primary-fixed text-primary font-bold'
                              : 'text-secondary hover:bg-surface-container hover:text-on-surface'
                          }`}
                        >
                          {sub.label}
                        </NavLink>
                      </HelpTooltip>
                    ))}
                  </div>
                )}
              </div>

              {/* Administração & Sentinela de Segurança */}
              {isAdmin && (
                <HelpTooltip
                  placement="right"
                  className="w-full"
                  title="Configurações, Usuários & Segurança"
                  description="Aprove docentes, delegue Administradores, monitore alertas da Sentinela de Segurança e configure o motor Sentry AI Evergreen."
                >
                  <NavLink to="/admin" className={(p) => `w-full ${navItemClass(p)}`}>
                    <AppIcon name="shield" className="text-[1.25rem]" />
                    <span className="font-label-md truncate flex-1">Configurações &amp; Admin</span>
                    {openIncidentsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold leading-none animate-pulse">
                        {openIncidentsCount}
                      </span>
                    )}
                  </NavLink>
                </HelpTooltip>
              )}
            </nav>
          </div>
        </div>

        {/* Footer Sincronizado + Motor Sentry AI Evergreen */}
        <div className="p-space-sm border-t border-outline-variant/30 bg-surface-container-low space-y-1">
          <div className="flex items-center justify-between px-space-sm py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="font-label-sm text-on-surface">Sincronizado</span>
            </div>
            <span className="font-label-sm text-secondary">v4.8 • Competências</span>
          </div>
          <div
            className="flex items-center justify-between px-space-sm py-1 rounded-lg bg-primary-fixed/40 text-primary"
            title="Motor de Inteligência Artificial Evergreen ativo (auto-atualizável)"
          >
            <span className="font-label-sm flex items-center gap-1 text-[10px]">
              <AppIcon name="auto_awesome" className="text-[0.8rem]" />
              Sentry AI
            </span>
            <span className="font-mono font-bold text-[10px] truncate max-w-[125px]">
              {activeAiModel}
            </span>
          </div>
        </div>
      </aside>

      {/* MAIN SHELL */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* TOP HEADER GOOGLE STITCH */}
        <header className="fixed top-0 left-0 lg:left-64 right-0 h-16 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant/30 z-40 px-4 sm:px-gutter flex items-center justify-between shadow-[0_1px_4px_rgba(0,0,0,0.03)] print:hidden">
          <div className="flex items-center gap-3 flex-1 max-w-lg">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-surface-container"
            >
              <AppIcon name="menu" className="text-[1.25rem]" />
            </button>
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <AppIcon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[1.125rem]" />
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full h-10 pl-10 pr-space-md bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface placeholder:text-secondary focus:outline-none focus:border-on-surface transition-colors"
                placeholder="Buscar alunos, turmas, diários, planos de ensino..."
                type="text"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 sm:gap-space-md">
            <div className="hidden xl:flex items-center gap-1.5 px-space-sm py-1.5 bg-surface-container rounded-lg border border-outline-variant/30 text-on-surface">
              <AppIcon name="calendar_today" className="text-secondary text-[1.125rem]" />
              <span className="font-label-sm font-semibold">Ano Letivo 2026 • Semestre Vigente</span>
              <AppIcon name="expand_more" className="text-secondary text-[1rem]" />
            </div>

            <button
              type="button"
              onClick={() => navigate(isAdmin ? '/admin' : '/schedules')}
              className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
              title={
                isAdmin
                  ? openIncidentsCount > 0
                    ? `${openIncidentsCount} incidente(s) de segurança aguardando análise!`
                    : 'Verificar aprovações e alertas'
                  : 'Verificar cronograma e chamadas'
              }
            >
              <AppIcon name="notifications" className="text-[1.25rem]" />
              {(!isAdmin || openIncidentsCount > 0) && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full ring-2 ring-surface-container-lowest"></span>
              )}
            </button>

            <div className="h-8 w-px bg-outline-variant/30"></div>

            <div className="flex items-center gap-space-sm pl-space-xs">
              <div className="w-8 h-8 rounded-full bg-primary-fixed text-primary font-bold text-xs flex items-center justify-center ring-1 ring-outline-variant/40 shrink-0">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="font-label-md leading-none text-on-surface font-semibold">
                  {displayName}
                </span>
                <span className="font-body-sm text-secondary text-[0.6875rem] leading-none mt-1">
                  {roleSubtitle}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="ml-1 p-2 rounded-lg text-on-surface-variant hover:bg-error-container hover:text-on-error-container transition-colors cursor-pointer"
                title="Sair do sistema"
              >
                <AppIcon name="logout" className="text-[1.15rem]" />
              </button>
            </div>
          </div>
        </header>

        {/* MAIN PAGE CONTENT */}
        <main className="flex-1 pt-20 bg-surface px-4 sm:px-gutter py-space-md w-full print:pt-0 print:px-0">
          <Outlet />
        </main>

        {/* FOOTER GOOGLE STITCH */}
        <footer className="w-full bg-surface-container-low border-t border-outline-variant/30 px-4 sm:px-gutter py-space-sm flex flex-col sm:flex-row items-center justify-between gap-2 text-secondary print:hidden">
          <div className="flex items-center gap-space-xs flex-wrap justify-center">
            <span className="font-label-sm font-semibold text-on-surface">
              PE Generator • Educação Profissional por Competências
            </span>
            <span className="text-xs text-outline">•</span>
            <span className="font-body-sm">Super Admin: {SUPER_ADMIN_EMAIL}</span>
          </div>
          <div className="flex items-center gap-space-md">
            <span className="font-body-sm hidden md:inline">Sincronização Firestore em tempo real</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="font-label-sm text-on-surface">Servidores Operacionais</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
