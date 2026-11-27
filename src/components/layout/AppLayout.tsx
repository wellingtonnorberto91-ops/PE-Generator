import { useState, useEffect } from 'react';
import { Outlet, useNavigate, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Users,
  FileSignature,
  Library,
  Clock,
  LogOut,
  Award,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Lock,
  Unlock,
  Sun,
  Moon,
  Menu,
  X,
  Sparkles,
} from 'lucide-react';
import { auth, SUPER_ADMIN_EMAIL } from '../../firebase/config';
import { signOut } from 'firebase/auth';
import { useAuthAccess } from '../../hooks/useAdmin';

const ROUTE_META: Record<string, { title: string; subtitle: string; tag: string }> = {
  '/': {
    title: 'Cockpit de Inteligência Pedagógica',
    subtitle: 'Monitoramento em tempo real de aproveitamento, assiduidade e matriz de risco',
    tag: 'ANALYTICS MSEP',
  },
  '/classes': {
    title: 'Gestão de Turmas & Dossiê Digital',
    subtitle: 'Importação inteligente de matrizes curriculares e motor logístico de datas',
    tag: 'LOGÍSTICA ESCOLAR',
  },
  '/units': {
    title: 'Unidades Curriculares & Competências',
    subtitle: 'Mapeamento de capacidades técnicas, socioemocionais e conhecimentos por módulo',
    tag: 'MATRIZ CURRICULAR',
  },
  '/calendars': {
    title: 'Calendário Acadêmico & Dias Não-Letivos',
    subtitle: 'Configuração de feriados, recessos e eventos institucionais',
    tag: 'CALENDÁRIO OFICIAL',
  },
  '/schedules': {
    title: 'Cronograma Gantt & Chamada Inteligente',
    subtitle: 'Linha do tempo didática MSEP e diário de frequência com QR Code dinâmico',
    tag: 'EXECUÇÃO DE AULAS',
  },
  '/teaching-plans': {
    title: 'Planos de Ensino por Competências',
    subtitle: 'Estruturação assistida por IA, edição inline e exportação oficial SENAI',
    tag: 'PLANEJAMENTO DOCENTE',
  },
  '/evaluation': {
    title: 'Central de Avaliações & Rubricas',
    subtitle: 'Desafios práticos, lançamento de conceitos (D / S / NS) e correção por Scanner IA',
    tag: 'AVALIAÇÃO FORMATIVA',
  },
  '/admin': {
    title: 'Governança & Administração Única',
    subtitle: 'Controle exclusivo de pré-cadastros, autorizações de edição e avisos multiplataforma',
    tag: 'SEGURANÇA & ACESSO',
  },
};

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, profile, canEdit, email } = useAuthAccess();
  const [isEvaluationOpen, setIsEvaluationOpen] = useState(location.pathname.startsWith('/evaluation'));
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Tema Padrão: CLARO (Branco com contrastes em Preto, Vermelho e Dourado)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('pe_theme_v3') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-light');
    if (isDarkMode) {
      root.classList.add('theme-dark');
      localStorage.setItem('pe_theme_v3', 'dark');
    } else {
      root.classList.remove('theme-dark');
      localStorage.setItem('pe_theme_v3', 'light');
    }
  }, [isDarkMode]);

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

  const currentMeta =
    ROUTE_META[location.pathname] ||
    (location.pathname.includes('/teaching-plan')
      ? {
          title: 'Editor de Plano de Ensino MSEP',
          subtitle: 'Personalização inline de estratégias didáticas, critérios e exportação Excel/PDF',
          tag: 'EDITOR ASSISTIDO POR IA',
        }
      : location.pathname.includes('/classes/edit')
      ? {
          title: 'Configuração Avançada da Turma',
          subtitle: 'Ajuste de módulos, precedência pedagógica e cronograma de exceções',
          tag: 'ENGENHARIA CURRICULAR',
        }
      : ROUTE_META['/']);

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-200 ${
      isActive
        ? 'editorial-dark-card bg-zinc-950 text-white font-bold border border-amber-500/40 shadow-md'
        : 'hover:bg-industrial-950 text-slate-300 hover:text-white border border-transparent'
    }`;

  const initials = (profile?.name || email || 'WN').slice(0, 2).toUpperCase();

  return (
    <div className="flex h-screen bg-industrial-900 text-slate-200 print:bg-white print:text-black print:h-auto overflow-hidden">
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 lg:hidden print:hidden"
        />
      )}

      {/* Sidebar Clean Editorial (Branco + Cabeçalho Preto/Vermelho/Dourado) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-industrial-850 border-r border-industrial-750 flex flex-col transition-transform duration-300 shadow-xl lg:shadow-none print:hidden ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header em Preto Absoluto com filete Dourado e selo Vermelho */}
        <div className="editorial-dark-card bg-zinc-950 p-5 border-b-2 border-amber-500 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 border border-amber-400/60 flex items-center justify-center text-white font-extrabold text-sm shadow-lg tracking-tighter">
              PE
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-extrabold text-white tracking-tight">
                  PE <span className="text-amber-400">GENERATOR</span>
                </h1>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                  PRO
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 font-mono uppercase tracking-widest mt-0.5">
                SENAI • Edição MSEP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-zinc-400 hover:text-white rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 px-3.5 py-4 space-y-5 overflow-y-auto">
          {/* Grupo 1: Inteligência & Turmas */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500 mb-2">
              Gestão & Inteligência
            </p>
            <NavLink to="/" className={navItemClass} end>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <LayoutDashboard size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Dashboard Analítico</span>
                </>
              )}
            </NavLink>

            <NavLink to="/classes" className={navItemClass}>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <Users size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Turmas & Dossiê</span>
                </>
              )}
            </NavLink>

            <NavLink to="/units" className={navItemClass}>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <Library size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Unidades Curriculares</span>
                </>
              )}
            </NavLink>
          </div>

          {/* Grupo 2: Planejamento & Tempo */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500 mb-2">
              Planejamento & Tempo
            </p>
            <NavLink to="/teaching-plans" className={navItemClass}>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <FileSignature size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Planos de Ensino</span>
                </>
              )}
            </NavLink>

            <NavLink to="/schedules" className={navItemClass}>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <Clock size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Cronogramas & Chamada</span>
                </>
              )}
            </NavLink>

            <NavLink to="/calendars" className={navItemClass}>
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 w-1.5 h-5 bg-red-600 rounded-r-full" />}
                  <Calendar size={18} className={isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-primary transition-colors'} />
                  <span className="text-xs">Calendário Escolar</span>
                </>
              )}
            </NavLink>
          </div>

          {/* Grupo 3: Avaliação por Competências */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500 mb-2">
              Avaliação MSEP
            </p>
            <button
              onClick={() => setIsEvaluationOpen(!isEvaluationOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer border ${
                location.pathname.startsWith('/evaluation')
                  ? 'editorial-dark-card bg-zinc-950 text-white font-bold border-amber-500/40 shadow-md'
                  : 'hover:bg-industrial-950 text-slate-300 border-transparent'
              }`}
            >
              <div className="flex items-center gap-3">
                <Award size={18} className={location.pathname.startsWith('/evaluation') ? 'text-amber-400' : 'text-slate-400'} />
                <span className="text-xs">Atividades & Rubricas</span>
              </div>
              {isEvaluationOpen ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
            </button>

            {isEvaluationOpen && (
              <div className="pl-4 space-y-1 mt-1.5 border-l-2 border-amber-500/40 ml-5">
                {[
                  { tab: 'atividades', label: 'Desafios Práticos' },
                  { tab: 'lancamentos', label: 'Grade de Notas' },
                  { tab: 'kpis', label: 'KPIs da Turma' },
                  { tab: 'plano', label: 'Matriz Pedagógica' },
                  { tab: 'scanner', label: 'Scanner de Provas IA' },
                ].map(item => (
                  <NavLink
                    key={item.tab}
                    to={`/evaluation?tab=${item.tab}`}
                    className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs transition-all ${
                      isSubTabActive(item.tab)
                        ? 'bg-red-600/10 text-primary font-bold border border-red-600/20'
                        : 'hover:bg-industrial-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSubTabActive(item.tab) ? 'bg-red-600' : 'bg-amber-500'}`} />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          {/* Grupo 4: Governança (Exclusivo Admin Único) */}
          {isAdmin && (
            <div className="pt-3 border-t border-industrial-750 space-y-1">
              <p className="px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-amber-600 mb-2">
                Governança Exclusiva
              </p>
              <NavLink to="/admin" className={navItemClass}>
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute left-0 w-1.5 h-5 bg-amber-400 rounded-r-full" />}
                    <ShieldCheck size={18} className={isActive ? 'text-amber-400' : 'text-red-600'} />
                    <span className="font-bold text-xs">Painel Admin Único</span>
                  </>
                )}
              </NavLink>
            </div>
          )}
        </nav>

        {/* Sidebar Footer Card em Preto, Vermelho e Dourado */}
        <div className="p-3.5 border-t border-industrial-750 bg-industrial-950">
          <div className="editorial-dark-card bg-zinc-950 border border-amber-500/30 rounded-xl p-3 space-y-2 shadow-md">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-red-600 border border-amber-400/50 flex items-center justify-center text-white font-extrabold text-xs shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">
                  {profile?.name || (isAdmin ? 'Wellington Norberto' : 'Docente SENAI')}
                </p>
                <p className="text-[10px] font-mono text-amber-400/90 truncate" title={email || SUPER_ADMIN_EMAIL}>
                  {email || SUPER_ADMIN_EMAIL}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 pt-1.5 border-t border-zinc-800">
              <span className="flex items-center gap-1 text-amber-400 font-semibold">
                <Sparkles size={11} /> Sentry AI
              </span>
              <span className="text-zinc-300">Edition 2.5</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto flex flex-col print:overflow-visible print:bg-white">
        {/* Filete Superior Estilizado (Preto -> Vermelho -> Dourado) */}
        <div className="h-1 w-full bg-gradient-to-r from-zinc-950 via-red-600 to-amber-500 shrink-0 print:hidden" />

        {/* Top Contextual Header */}
        <header className="min-h-18 border-b border-industrial-750 flex items-center justify-between px-4 sm:px-8 py-3.5 bg-industrial-850/95 backdrop-blur-md sticky top-0 z-20 shadow-xs print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-industrial-800 border border-industrial-700 text-slate-300 hover:text-white"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="editorial-dark-card bg-zinc-950 text-amber-400 border border-amber-500/40 text-[9px] font-mono font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-md">
                  {currentMeta.tag}
                </span>
                {isAdmin ? (
                  <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-red-600 text-white font-mono shadow-xs">
                    <ShieldCheck size={11} /> ADMIN ÚNICO
                  </span>
                ) : (
                  <span
                    className={`hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border font-mono ${
                      canEdit
                        ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                    }`}
                  >
                    {canEdit ? (
                      <>
                        <Unlock size={11} /> EDIÇÃO AUTORIZADA
                      </>
                    ) : (
                      <>
                        <Lock size={11} /> MODO LEITURA / CRIAÇÃO
                      </>
                    )}
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-white tracking-tight mt-1">
                {currentMeta.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Botão de Alternância Tema Claro Editorial (Padrão) / Tema Escuro */}
            <button
              type="button"
              onClick={() => setIsDarkMode(prev => !prev)}
              className="px-3.5 py-2 rounded-xl bg-industrial-950 hover:bg-industrial-750 border border-industrial-700 text-xs font-bold text-slate-200 flex items-center gap-2 transition-all cursor-pointer shadow-xs"
              title="Alternar entre Tema Claro Editorial (Branco/Preto/Vermelho/Dourado) e Modo Noturno"
            >
              {isDarkMode ? (
                <>
                  <Sun size={15} className="text-amber-400" />
                  <span className="hidden sm:inline">Tema Claro Editorial</span>
                </>
              ) : (
                <>
                  <Moon size={15} className="text-red-600" />
                  <span className="hidden sm:inline">Modo Noturno</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="editorial-dark-card px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-red-600 text-white border border-zinc-800 transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer shadow-xs"
              title="Sair do sistema"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        {/* Page Container */}
        <div className="p-4 sm:p-8 flex-1 max-w-[1600px] w-full mx-auto print:p-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
