import { useState, useEffect } from 'react';
import { Outlet, useNavigate, NavLink, useLocation } from 'react-router-dom';
import { auth, SUPER_ADMIN_EMAIL } from '../../firebase/config';
import { signOut } from 'firebase/auth';
import { useAuthAccess } from '../../hooks/useAdmin';
import { subscribeToActiveModel, discoverAvailableGeminiModels } from '../../features/ai-core/gemini';

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, profile, canEdit, email } = useAuthAccess();
  const [isEvaluationOpen, setIsEvaluationOpen] = useState(location.pathname.startsWith('/evaluation'));
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeAiModel, setActiveAiModel] = useState('gemini-2.5-flash');

  useEffect(() => {
    const unsub = subscribeToActiveModel(setActiveAiModel);
    discoverAvailableGeminiModels(false).catch(() => {});
    return () => unsub();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-dark');
    root.classList.remove('theme-light');
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith('/evaluation')) {
      setIsEvaluationOpen(true);
    }
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (profile && !isAdmin && (profile.status === 'pending' || profile.status === 'blocked')) {
      navigate('/login', { replace: true });
    }
  }, [profile, isAdmin, navigate]);

  const isSubTabActive = (tabName: string) => {
    const searchParams = new URLSearchParams(location.search);
    const currentTab = searchParams.get('tab') || 'atividades';
    return location.pathname === '/evaluation' && currentTab === tabName;
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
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

  const displayName = profile?.name || (isAdmin ? 'Wellington Norberto' : (email ? email.split('@')[0] : 'Docente'));
  const roleSubtitle = isAdmin
    ? 'Diretoria Geral • Admin Único'
    : canEdit
    ? 'Docente • Edição Autorizada'
    : 'Docente • Modo Leitura/Criação';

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
              <span className="material-symbols-outlined text-[1.25rem]">close</span>
            </button>
          </div>

          {/* Navigation Menu */}
          <div className="px-space-sm py-space-sm">
            <nav className="flex flex-col gap-1">
              <NavLink to="/" className={navItemClass} end>
                <span className="material-symbols-outlined text-[1.25rem]">dashboard</span>
                <span className="font-label-md truncate">Visão Geral / Painel</span>
              </NavLink>

              <NavLink to="/classes" className={navItemClass}>
                <span className="material-symbols-outlined text-[1.25rem]">badge</span>
                <span className="font-label-md truncate">Turmas &amp; Matrículas</span>
              </NavLink>

              <NavLink to="/units" className={navItemClass}>
                <span className="material-symbols-outlined text-[1.25rem]">account_tree</span>
                <span className="font-label-md truncate">Unidades Curriculares</span>
              </NavLink>

              <NavLink to="/teaching-plans" className={navItemClass}>
                <span className="material-symbols-outlined text-[1.25rem]">menu_book</span>
                <span className="font-label-md truncate">Planos de Ensino</span>
              </NavLink>

              <NavLink to="/schedules" className={navItemClass}>
                <span className="material-symbols-outlined text-[1.25rem]">event_note</span>
                <span className="font-label-md truncate">Cronogramas &amp; Diário</span>
              </NavLink>

              <NavLink to="/calendars" className={navItemClass}>
                <span className="material-symbols-outlined text-[1.25rem]">calendar_month</span>
                <span className="font-label-md truncate">Calendário Escolar</span>
              </NavLink>

              {/* Desempenho & Avaliações Accordion */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setIsEvaluationOpen(!isEvaluationOpen)}
                  className={`w-full flex items-center justify-between px-space-sm py-2 rounded-lg transition-all cursor-pointer ${
                    location.pathname.startsWith('/evaluation')
                      ? 'bg-primary-container text-on-primary-container font-semibold shadow-sm'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-space-sm min-w-0">
                    <span className="material-symbols-outlined text-[1.25rem]">analytics</span>
                    <span className="font-label-md truncate">Desempenho &amp; Avaliações</span>
                  </div>
                  <span className="material-symbols-outlined text-[1rem]">
                    {isEvaluationOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {isEvaluationOpen && (
                  <div className="pl-7 pr-1 py-1 space-y-1 border-l border-outline-variant/40 ml-4">
                    {[
                      { tab: 'atividades', label: 'Desafios Práticos' },
                      { tab: 'lancamentos', label: 'Grade de Notas' },
                      { tab: 'kpis', label: 'KPIs de Turma' },
                      { tab: 'plano', label: 'Matriz Pedagógica' },
                      { tab: 'scanner', label: 'Scanner IA' },
                    ].map(sub => (
                      <NavLink
                        key={sub.tab}
                        to={`/evaluation?tab=${sub.tab}`}
                        className={`block px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                          isSubTabActive(sub.tab)
                            ? 'bg-primary-fixed text-primary font-bold'
                            : 'text-secondary hover:bg-surface-container hover:text-on-surface'
                        }`}
                      >
                        {sub.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>

              {/* Exclusivo Administrador Único */}
              {isAdmin && (
                <NavLink to="/admin" className={navItemClass}>
                  <span className="material-symbols-outlined text-[1.25rem]">shield</span>
                  <span className="font-label-md truncate">Configurações &amp; Admin</span>
                </NavLink>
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
            <span className="font-label-sm text-secondary">v4.8 • MSEP</span>
          </div>
          <div
            className="flex items-center justify-between px-space-sm py-1 rounded-lg bg-primary-fixed/40 text-primary"
            title="Motor de Inteligência Artificial Evergreen ativo (auto-atualizável)"
          >
            <span className="font-label-sm flex items-center gap-1 text-[10px]">
              <span className="material-symbols-outlined text-[0.8rem]">auto_awesome</span>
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
              <span className="material-symbols-outlined text-[1.25rem]">menu</span>
            </button>
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[1.125rem]">
                search
              </span>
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
              <span className="material-symbols-outlined text-secondary text-[1.125rem]">calendar_today</span>
              <span className="font-label-sm font-semibold">Ano Letivo 2026 • Semestre Vigente</span>
              <span className="material-symbols-outlined text-secondary text-[1rem]">expand_more</span>
            </div>

            <button
              type="button"
              onClick={() => navigate(isAdmin ? '/admin' : '/schedules')}
              className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
              title={isAdmin ? 'Verificar aprovações e alertas' : 'Verificar cronograma e chamadas'}
            >
              <span className="material-symbols-outlined text-[1.25rem]">notifications</span>
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full ring-2 ring-surface-container-lowest"></span>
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
                <span className="material-symbols-outlined text-[1.15rem]">logout</span>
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
            <span className="font-body-sm">Admin Único: {SUPER_ADMIN_EMAIL}</span>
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
