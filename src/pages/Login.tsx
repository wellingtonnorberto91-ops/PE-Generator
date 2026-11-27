import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, ShieldCheck, Mail, Clock, AlertTriangle, ArrowLeft } from 'lucide-react';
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
    <div className="min-h-screen bg-industrial-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-industrial-800 border border-industrial-700 rounded-xl shadow-2xl p-8 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent"></div>

        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-white tracking-wider">
            PE <span className="text-primary">GENERATOR</span>
          </h1>
          <p className="text-slate-400 mt-1 text-xs uppercase tracking-widest">Sentry AI Edition</p>
        </div>

        {mode !== 'pending' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-industrial-900 border border-industrial-750 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'login'
                  ? 'bg-primary text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn size={14} />
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'signup'
                  ? 'bg-primary text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus size={14} />
              Pré-Cadastro
            </button>
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg text-xs text-center mb-4 flex items-center justify-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Email Institucional</label>
              <input
                type="email"
                required
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                placeholder="Ex: docente@escola.edu.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Senha de Acesso</label>
              <input
                type="password"
                required
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-blue-600 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 mt-4 cursor-pointer text-sm"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <>
                  <LogIn size={17} />
                  Entrar no Sistema
                </>
              )}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handlePreSignup} className="space-y-3.5">
            <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[11px] text-amber-300 leading-relaxed">
              Seu pré-cadastro será enviado por e-mail ao Administrador (<strong>{SUPER_ADMIN_EMAIL}</strong>). O acesso será liberado após aprovação.
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Nome Completo *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Prof. Carlos Mendes"
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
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
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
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
                  className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Área / Curso</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Ex: Mecânica / TI"
                  className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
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
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-accent hover:bg-emerald-600 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 mt-3 cursor-pointer text-sm"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <>
                  <UserPlus size={17} />
                  Enviar Pré-Cadastro para Aprovação
                </>
              )}
            </button>
          </form>
        )}

        {mode === 'pending' && pendingUser && (
          <div className="space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Clock size={28} className="animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">Pré-Cadastro Aguardando Aprovação</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Olá <strong>{pendingUser.name || pendingUser.email}</strong>! Seu pré-cadastro foi registrado e enviado ao Administrador Único:
              </p>
              <p className="text-xs font-mono font-bold text-primary bg-industrial-900 py-1.5 px-3 rounded border border-industrial-700 inline-block">
                {SUPER_ADMIN_EMAIL}
              </p>
            </div>

            <div className="bg-industrial-900/70 border border-industrial-750 rounded-xl p-3.5 text-left text-xs text-slate-400 space-y-1">
              <p>• <strong>Status atual:</strong> <span className="text-amber-400 font-bold">Pendente de Aprovação</span></p>
              <p>• <strong>Notificação:</strong> Assim que aprovado, você receberá a confirmação por <strong>WhatsApp, SMS, E-mail ou Telefone</strong> ({pendingUser.phone || pendingUser.email}).</p>
            </div>

            <div className="space-y-2.5 pt-1">
              <a
                href={buildPreRegistrationMailtoForAdmin(pendingUser)}
                onClick={() => {
                  sendPreRegistrationEmailToAdmin(pendingUser);
                  showToast('Reenviando e-mail de pré-cadastro ao Administrador...', 'info');
                }}
                className="w-full py-2.5 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md"
              >
                <Mail size={15} />
                Enviar / Confirmar Solicitação por E-mail ao Admin
              </a>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2 px-4 bg-industrial-900 hover:bg-industrial-750 text-slate-300 border border-industrial-700 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={14} />
                Voltar para Tela de Login
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-industrial-700 text-center space-y-1">
          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck size={13} className="text-primary" />
            Administração exclusiva: <span className="text-slate-400 font-mono">{SUPER_ADMIN_EMAIL}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
