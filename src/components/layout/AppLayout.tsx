import { useState, useEffect } from 'react';
import { Outlet, useNavigate, NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Calendar, Users, FileSignature, Library, Clock, LogOut, Award, ChevronDown, ChevronRight } from 'lucide-react';
import { auth } from '../../firebase/config';
import { signOut } from 'firebase/auth';


export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isEvaluationOpen, setIsEvaluationOpen] = useState(location.pathname.startsWith('/evaluation'));

  useEffect(() => {
    if (location.pathname.startsWith('/evaluation')) {
      setIsEvaluationOpen(true);
    }
  }, [location.pathname]);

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
      console.error("Erro ao sair:", error);
    }
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
      isActive
        ? 'bg-industrial-700 text-white font-semibold'
        : 'hover:bg-industrial-700/50 text-slate-300'
    }`;

  return (
    <div className="flex h-screen bg-industrial-900 text-slate-200 print:bg-white print:text-black print:h-auto">
      {/* Sidebar sidebar */}
      <aside className="w-64 bg-industrial-800 border-r border-industrial-700 flex flex-col print:hidden">
        <div className="p-6 border-b border-industrial-700">
          <h1 className="text-xl font-bold text-white tracking-wider">
            PE <span className="text-primary">GENERATOR</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">Plataforma Educacional</p>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {/* 1. Dashboard */}
          <NavLink to="/" className={navItemClass} end>
            {({ isActive }) => (
              <>
                <LayoutDashboard size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Dashboard</span>
              </>
            )}
          </NavLink>

          {/* 2. Turmas */}
          <NavLink to="/classes" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Users size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Turmas</span>
              </>
            )}
          </NavLink>

          {/* 3. Unidades Curriculares */}
          <NavLink to="/units" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Library size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Unidades Curriculares</span>
              </>
            )}
          </NavLink>

          {/* 4. Calendário */}
          <NavLink to="/calendars" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Calendar size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Calendário</span>
              </>
            )}
          </NavLink>

          {/* 5. Cronogramas */}
          <NavLink to="/schedules" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Clock size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Cronogramas</span>
              </>
            )}
          </NavLink>

          {/* 6. Planos de Ensino */}
          <NavLink to="/teaching-plans" className={navItemClass}>
            {({ isActive }) => (
              <>
                <FileSignature size={18} className={isActive ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Planos de Ensino</span>
              </>
            )}
          </NavLink>

          {/* 7. Atividades e Lançamentos Accordion */}
          <div className="space-y-1">
            <button
              onClick={() => setIsEvaluationOpen(!isEvaluationOpen)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors cursor-pointer ${
                location.pathname.startsWith('/evaluation')
                  ? 'bg-industrial-700 text-white font-semibold shadow-sm'
                  : 'hover:bg-industrial-700/50 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <Award size={18} className={location.pathname.startsWith('/evaluation') ? "text-primary" : "text-slate-400"} />
                <span className="font-medium text-sm">Atividades & Lançamentos</span>
              </div>
              {isEvaluationOpen ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
            </button>

            {isEvaluationOpen && (
              <div className="pl-6 space-y-1 mt-1 border-l-2 border-industrial-750 ml-5 animate-in slide-in-from-top-1 duration-150">
                <NavLink
                  to="/evaluation?tab=atividades"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
                    isSubTabActive('atividades')
                      ? 'bg-industrial-700/80 text-white font-semibold'
                      : 'hover:bg-industrial-700/30 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                  Desafios Práticos
                </NavLink>
                
                <NavLink
                  to="/evaluation?tab=lancamentos"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
                    isSubTabActive('lancamentos')
                      ? 'bg-industrial-700/80 text-white font-semibold'
                      : 'hover:bg-industrial-700/30 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                  Grade de Notas
                </NavLink>

                <NavLink
                  to="/evaluation?tab=kpis"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
                    isSubTabActive('kpis')
                      ? 'bg-industrial-700/80 text-white font-semibold'
                      : 'hover:bg-industrial-700/30 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                  KPIs de Turma
                </NavLink>

                <NavLink
                  to="/evaluation?tab=plano"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
                    isSubTabActive('plano')
                      ? 'bg-industrial-700/80 text-white font-semibold'
                      : 'hover:bg-industrial-700/30 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                  Aba Pedagógica
                </NavLink>

                <NavLink
                  to="/evaluation?tab=scanner"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
                    isSubTabActive('scanner')
                      ? 'bg-industrial-700/80 text-white font-semibold'
                      : 'hover:bg-industrial-700/30 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                  Scanner AI
                </NavLink>
              </div>
            )}
          </div>
        </nav>

        <div className="p-4 border-t border-industrial-700 text-xs text-slate-500 text-center">
          Versão Sentry AI 1.0
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto flex flex-col print:overflow-visible print:bg-white">
        <header className="h-16 border-b border-industrial-700 flex items-center justify-between px-8 bg-industrial-800/50 backdrop-blur-sm sticky top-0 z-10 print:hidden">
          <h2 className="text-lg font-medium text-slate-200">Visão Geral</h2>
          <div className="flex items-center gap-4">
            <button 
              onClick={handleLogout}
              className="text-slate-400 hover:text-red-400 transition-colors flex items-center gap-2 text-sm font-medium mr-2"
              title="Sair do sistema"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">Sair</span>
            </button>
            <div className="w-8 h-8 rounded-full bg-industrial-700 flex items-center justify-center border border-industrial-700">
              <span className="text-sm font-medium">DO</span>
            </div>
          </div>
        </header>

        <div className="p-8 flex-1 print:p-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
