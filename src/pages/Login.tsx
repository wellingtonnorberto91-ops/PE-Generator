import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  UserPlus,
  ShieldCheck,
  Mail,
  Clock,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  Sun,
  Moon,
  CheckCircle2,
} from 'lucide-react';
import {
  auth,
  isAdmin,
  getUserAccessProfile,
  SUPER_ADMIN_EMAIL,
  hasValidConfig,
} from '../firebase/config';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  registerPreSignupUser,
  buildPreRegistrationMailtoForAdmin,
  sendPreRegistrationEmailToAdmin,
} from '../services/roleService';
import { showToast } from '../components/ui/Toast';

export function Login() {
  const [mode, setMode] = useState<'login' | 'signup' | 'pending'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Tema Padrão: Claro Editorial (Branco, Preto, Vermelho e Dourado)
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

  const [pendingUser, setPendingUser] = useState<{
    name?: string;
    email: string;
    phone?: string;
    department?: string;
  } | null>(null);

  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (hasValidConfig) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else if (auth?.signInWithEmailAndPassword) {
        await auth.signInWithEmailAndPassword(auth, email.trim(), password);
      }

      const user = auth.currentUser || { uid: 'local-uid', email: email.trim() };
      const [admin, profile] = await Promise.all([
        isAdmin(user.uid, user.email),
        getUserAccessProfile(user),
      ]);

      if (admin) {
        showToast('Acesso de Administrador Único autenticado com sucesso!', 'success');
        navigate('/admin');
        return;
      }

      if (profile.status === 'pending') {
        setPendingUser({
          name: profile.name,
          email: profile.email,
          phone: profile.phone,
          department: profile.department,
        });
        if (hasValidConfig) {
          await signOut(auth).catch(() => {});
        }
        setMode('pending');
        return;
      }

      if (profile.status === 'blocked') {
        if (hasValidConfig) {
          await signOut(auth).catch(() => {});
        }
        setError(`Seu acesso está bloqueado. Contate o Administrador (${SUPER_ADMIN_EMAIL}).`);
        return;
      }

      showToast(`Bem-vindo(a), ${profile.name || profile.email}!`, 'success');
      navigate('/');
    } catch (err) {
      setError('Credenciais inválidas ou erro no servidor.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePreSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim() || !email.trim() || !phone.trim() || !password.trim()) {
      setError('Preencha Nome, E-mail, Telefone/WhatsApp e Senha para o pré-cadastro.');
      return;
    }

    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const created = await registerPreSignupUser({
        name,
        email,
        phone,
        department,
        password,
      });

      if (created.role === 'admin') {
        showToast('Conta de Administrador Único reconhecida e ativada!', 'success');
        navigate('/admin');
        return;
      }

      if (hasValidConfig) {
        await signOut(auth).catch(() => {});
      }

      setPendingUser({
        name: created.name,
        email: created.email,
        phone: created.phone,
        department: created.department,
      });
      setMode('pending');
      showToast('Pré-cadastro enviado para aprovação do Administrador!', 'info');
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Erro ao enviar pré-cadastro. Verifique se o e-mail já está em uso.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-industrial-900 flex flex-col justify-center items-center p-4 sm:p-6 relative">
      {/* Top right theme switcher */}
      <div className="fixed top-5 right-5 z-20">
        <button
          type="button"
          onClick={() => setIsDarkMode(prev => !prev)}
          className="px-3.5 py-2 rounded-xl bg-industrial-800 hover:bg-industrial-950 border border-industrial-700 text-xs font-bold text-slate-200 flex items-center gap-2 transition-all cursor-pointer shadow-md"
        >
          {isDarkMode ? (
            <>
              <Sun size={15} className="text-amber-400" />
              Tema Claro Editorial
            </>
          ) : (
            <>
              <Moon size={15} className="text-red-600" />
              Modo Noturno
            </>
          )}
        </button>
      </div>

      {/* Editorial Asymmetric Container: Monólito Preto/Vermelho/Dourado + Painel Branco Puro */}
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-industrial-800 border-2 border-zinc-900/15 rounded-3xl shadow-2xl overflow-hidden">
        {/* Coluna Editorial em Preto Absoluto com Vermelho e Dourado (5/12) */}
        <div className="editorial-dark-card lg:col-span-5 bg-zinc-950 text-white p-8 border-b lg:border-b-0 lg:border-r-2 border-amber-500/60 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-red-600 via-amber-400 to-red-600" />

          <div className="space-y-6 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-widest">
              <Sparkles size={12} className="text-amber-400" /> Sentry AI • Edição MSEP
            </div>

            <div>
              <div className="w-12 h-12 rounded-2xl bg-red-600 border-2 border-amber-400 flex items-center justify-center text-white font-extrabold text-lg shadow-lg mb-4">
                PE
              </div>
              <h1 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
                PE <span className="text-amber-400">GENERATOR</span>
              </h1>
              <p className="text-xs text-zinc-300 mt-2.5 leading-relaxed">
                Engenharia pedagógica assistida por IA para geração de Planos de Ensino, Cronogramas Gantt e Avaliações por Competências.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {[
                'Planos de Ensino sincronizados com Cronogramas Gantt',
                'Exportação oficial para Excel (.xlsx) e Impressão A4',
                'Chamada Inteligente por QR Code e Matriz de Risco',
              ].map((feat, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs text-zinc-200">
                  <CheckCircle2 size={15} className="text-amber-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6 mt-8 border-t border-zinc-800 relative z-10">
            <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Governança & Administração Única
            </p>
            <p className="text-xs font-mono font-bold text-amber-400 mt-1 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-red-500" />
              {SUPER_ADMIN_EMAIL}
            </p>
          </div>
        </div>

        {/* Coluna de Acesso / Pré-Cadastro em Branco Clean (7/12) */}
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center bg-industrial-800">
          {mode !== 'pending' && (
            <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-industrial-950 border border-industrial-750 rounded-2xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  mode === 'login'
                    ? 'editorial-dark-card bg-zinc-950 text-white shadow-md border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn size={14} className={mode === 'login' ? 'text-amber-400' : ''} />
                Entrar no Sistema
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  mode === 'signup'
                    ? 'editorial-dark-card bg-zinc-950 text-white shadow-md border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus size={14} className={mode === 'signup' ? 'text-amber-400' : ''} />
                Pré-Cadastro Docente
              </button>
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/40 text-red-600 p-3.5 rounded-xl text-xs text-center mb-5 flex items-center justify-center gap-2 font-semibold">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">
                  E-mail Institucional
                </label>
                <input
                  type="email"
                  required
                  className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  placeholder="docente@escola.edu.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">
                  Senha de Acesso
                </label>
                <input
                  type="password"
                  required
                  className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-red-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-600/20 mt-4 cursor-pointer text-sm border border-amber-400/30"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <LogIn size={17} />
                    Acessar Plataforma
                  </>
                )}
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handlePreSignup} className="space-y-3.5">
              <div className="p-3 bg-amber-500/10 border border-amber-500/40 rounded-xl text-[11px] text-amber-800 leading-relaxed font-medium">
                Seu pré-cadastro será enviado por e-mail ao Administrador (<strong>{SUPER_ADMIN_EMAIL}</strong>). O acesso e a confirmação serão liberados após aprovação.
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Prof. Carlos Mendes"
                  className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">E-mail *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="docente@escola.edu.br"
                  className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">WhatsApp / Celular *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Área / Curso</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Ex: Mecânica / TI"
                    className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Definir Senha *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-industrial-950 border border-industrial-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="editorial-dark-card w-full bg-zinc-950 hover:bg-red-600 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg mt-3 cursor-pointer text-sm border border-amber-400/50"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <UserPlus size={17} className="text-amber-400" />
                    Enviar Pré-Cadastro para Aprovação
                  </>
                )}
              </button>
            </form>
          )}

          {mode === 'pending' && pendingUser && (
            <div className="space-y-5 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-600">
                <Clock size={28} className="animate-pulse" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-extrabold text-white">Pré-Cadastro Aguardando Aprovação</h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Olá <strong>{pendingUser.name || pendingUser.email}</strong>! Seu pré-cadastro foi registrado e enviado ao Administrador Único:
                </p>
                <p className="text-xs font-mono font-bold text-primary bg-industrial-950 py-1.5 px-3 rounded-xl border border-industrial-700 inline-block">
                  {SUPER_ADMIN_EMAIL}
                </p>
              </div>

              <div className="bg-industrial-950 border border-industrial-750 rounded-2xl p-4 text-left text-xs text-slate-400 space-y-1.5">
                <p>• <strong>Status atual:</strong> <span className="text-amber-600 font-bold">Pendente de Aprovação</span></p>
                <p>• <strong>Notificação Multiplataforma:</strong> Assim que aprovado, você receberá a confirmação por <strong>WhatsApp, SMS, E-mail ou Telefone</strong> ({pendingUser.phone || pendingUser.email}).</p>
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href={buildPreRegistrationMailtoForAdmin(pendingUser)}
                  onClick={() => {
                    sendPreRegistrationEmailToAdmin(pendingUser);
                    showToast('Reenviando e-mail de pré-cadastro ao Administrador...', 'info');
                  }}
                  className="w-full py-3 px-4 bg-primary hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md"
                >
                  <Mail size={15} />
                  Confirmar Solicitação por E-mail ao Admin
                </a>

                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2.5 px-4 bg-industrial-950 hover:bg-industrial-750 text-slate-300 border border-industrial-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  Voltar para Tela de Login
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
