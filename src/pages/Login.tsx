import { AppIcon } from '../components/ui/AppIcon';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  auth,
  isAdmin,
  getUserAccessProfile,
  SUPER_ADMIN_EMAIL,
  hasValidConfig,
} from '../firebase/config';
import { signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import {
  registerPreSignupUser,
  buildPreRegistrationMailtoForAdmin,
  sendPreRegistrationEmailToAdmin,
} from '../services/roleService';
import { showToast } from '../components/ui/toastBus';
import { SUSPENSION_NOTICE_STORAGE_KEY } from '../services/contentModeration';

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'E-mail ou senha incorretos. Clique em "Esqueci minha senha" para redefinir.';
    case 'auth/user-not-found':
      return 'Nenhuma conta encontrada para este e-mail. Use "Pré-Cadastro Docente" para criar seu acesso.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos ou clique em "Esqueci minha senha".';
    case 'auth/user-disabled':
      return `Esta conta foi desativada. Contate o Administrador (${SUPER_ADMIN_EMAIL}).`;
    case 'auth/operation-not-allowed':
      return 'Login por e-mail/senha não está ativado no Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.';
    default:
      return 'Credenciais inválidas ou erro no servidor. Verifique e-mail/senha ou redefina sua senha.';
  }
}

export function Login() {
  const [mode, setMode] = useState<'login' | 'signup' | 'pending'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [suspensionNotice, setSuspensionNotice] = useState<{
    email?: string;
    reason?: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(SUSPENSION_NOTICE_STORAGE_KEY);
      if (!raw) return null;
      window.sessionStorage.removeItem(SUSPENSION_NOTICE_STORAGE_KEY);
      return JSON.parse(raw) as { email?: string; reason?: string };
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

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
    setResetMessage('');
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

      if (profile.status === 'suspended') {
        if (hasValidConfig) {
          await signOut(auth).catch(() => {});
        }
        setSuspensionNotice({
          email: profile.email,
          reason:
            profile.suspensionReason ||
            'Conteúdo suspeito detectado pela Sentinela de Segurança. Conta em análise pelo Administrador.',
        });
        setError(
          `Seu perfil está SUSPENSO para análise de segurança. Contate o Administrador (${SUPER_ADMIN_EMAIL}).`
        );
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
      setError(formatFirebaseAuthError(err));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setResetMessage('');
    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setError('Digite seu e-mail institucional acima e clique novamente em "Esqueci minha senha".');
      return;
    }

    setResetLoading(true);
    try {
      if (hasValidConfig && auth) {
        await sendPasswordResetEmail(auth, cleanEmail);
      }
      const msg = `E-mail de redefinição enviado para ${cleanEmail}. Verifique sua caixa de entrada e a pasta de spam.`;
      setResetMessage(msg);
      showToast('Link de redefinição de senha enviado!', 'success');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
      console.error(err);
    } finally {
      setResetLoading(false);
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
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : '';
      setError(message || 'Erro ao enviar pré-cadastro. Verifique se o e-mail já está em uso.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface font-body-md text-on-surface flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-surface-container-lowest border border-outline-variant/30 rounded-xl shadow-md overflow-hidden">
        {/* Coluna Institucional Stitch (5/12) */}
        <div className="lg:col-span-5 bg-surface-container-low p-8 border-b lg:border-b-0 lg:border-r border-outline-variant/30 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm font-bold uppercase tracking-wider">
                <AppIcon name="verified" className="text-[14px]" />
                Unidade Central
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Educação Profissional • Competências
              </span>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary flex items-center justify-center font-extrabold text-sm shadow-xs">
                PE
              </div>
              <div>
                <h1 className="font-headline-md text-on-surface tracking-tight leading-none">
                  PE<span className="text-primary">Generator</span>
                </h1>
                <span className="font-label-sm text-secondary uppercase tracking-wider text-[10px]">
                  Liderança Educacional
                </span>
              </div>
            </div>

            <p className="font-body-sm text-secondary leading-relaxed">
              Plataforma integrada de gestão pedagógica assistida por IA para geração de Planos de Ensino, Cronogramas Gantt e Avaliações por Competências.
            </p>

            <div className="space-y-2.5 pt-2">
              {[
                { icon: 'menu_book', text: 'Planos de Ensino sincronizados com Cronogramas Gantt' },
                { icon: 'table_view', text: 'Exportação oficial para Excel (.xlsx) e Impressão A4' },
                { icon: 'qr_code_2', text: 'Chamada Inteligente por QR Code e Diário Digital' },
              ].map((feat, i) => (
                <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/25">
                  <AppIcon name={feat.icon} className="text-tertiary text-[1.15rem]" />
                  <span className="font-body-sm text-on-surface font-medium">{feat.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-outline-variant/30">
            <span className="font-label-sm text-secondary uppercase tracking-wider block">
              Governança &amp; Administração Única
            </span>
            <div className="flex items-center gap-1.5 mt-1 font-label-md text-primary font-bold">
              <AppIcon name="shield_person" className="text-[16px]" />
              <span>{SUPER_ADMIN_EMAIL}</span>
            </div>
          </div>
        </div>

        {/* Coluna de Acesso / Pré-Cadastro Stitch (7/12) */}
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center bg-surface-container-lowest">
          {mode !== 'pending' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-container-low border border-outline-variant/30 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setResetMessage('');
                }}
                className={`py-2 font-label-md rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === 'login'
                    ? 'bg-primary-container text-on-primary-container shadow-xs font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <AppIcon name="login" className="text-[1.1rem]" />
                Entrar no Sistema
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setResetMessage('');
                }}
                className={`py-2 font-label-md rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === 'signup'
                    ? 'bg-primary-container text-on-primary-container shadow-xs font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <AppIcon name="person_add" className="text-[1.1rem]" />
                Pré-Cadastro Docente
              </button>
            </div>
          )}

          {suspensionNotice && (
            <div className="bg-primary/10 border border-primary/35 text-on-surface p-3.5 rounded-lg font-body-sm mb-5 space-y-1">
              <div className="flex items-center gap-2 font-bold text-primary">
                <AppIcon name="crisis_alert" className="text-[1.15rem]" />
                <span>Perfil Suspenso para Análise de Segurança</span>
              </div>
              <p className="text-xs text-on-surface">
                {suspensionNotice.reason ||
                  'A Sentinela detectou conteúdo potencialmente malicioso e suspendeu o perfil preventivamente.'}
              </p>
              <p className="text-xs text-secondary">
                Um alerta foi enviado à Administração ({SUPER_ADMIN_EMAIL}) para revisão e reativação ou bloqueio.
              </p>
            </div>
          )}

          {error && (
            <div className="bg-error-container text-on-error-container p-3 rounded-lg font-body-sm text-center mb-5 flex items-center justify-center gap-2 font-semibold">
              <AppIcon name="error" className="text-[1.1rem]" />
              <span>{error}</span>
            </div>
          )}

          {resetMessage && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-lg font-body-sm text-center mb-5 flex items-center justify-center gap-2 font-semibold">
              <AppIcon name="task_alt" className="text-[1.1rem] text-emerald-700" />
              <span>{resetMessage}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="font-headline-sm text-on-surface">Acesso Institucional</h2>
                <p className="font-body-sm text-secondary mt-0.5">
                  Entre com suas credenciais para acessar o painel pedagógico
                </p>
              </div>

              <div>
                <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                  E-mail Institucional
                </label>
                <input
                  type="email"
                  required
                  className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface transition-all"
                  placeholder="docente@escola.edu.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-label-sm text-secondary uppercase tracking-wider">
                    Senha de Acesso
                  </label>
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={resetLoading || loading}
                    className="font-label-sm text-primary hover:underline font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? 'Enviando link...' : 'Esqueci minha senha'}
                  </button>
                </div>
                <input
                  type="password"
                  required
                  className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface transition-all"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-5 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-md font-bold transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <AppIcon name="login" className="text-[1.125rem]" />
                <span>{loading ? 'Autenticando...' : 'Entrar na Plataforma'}</span>
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handlePreSignup} className="space-y-3.5">
              <div className="p-3 bg-tertiary-fixed/50 border border-outline-variant/30 rounded-lg font-body-sm text-on-tertiary-fixed">
                Seu pré-cadastro será enviado por e-mail ao Administrador (<strong>{SUPER_ADMIN_EMAIL}</strong>) para aprovação.
              </div>

              <div>
                <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Prof. Carlos Mendes"
                  className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface"
                />
              </div>

              <div>
                <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                  E-mail *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="docente@escola.edu.br"
                  className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                    WhatsApp / Celular *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface"
                  />
                </div>
                <div>
                  <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                    Área / Curso
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Ex: Mecânica / TI"
                    className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                  Definir Senha *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 font-body-sm text-on-surface focus:outline-none focus:border-on-surface"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-5 rounded-lg bg-inverse-surface hover:bg-on-background text-inverse-on-surface font-label-md font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <AppIcon name="how_to_reg" className="text-[1.125rem]" />
                <span>{loading ? 'Enviando...' : 'Enviar Pré-Cadastro para Aprovação'}</span>
              </button>
            </form>
          )}

          {mode === 'pending' && pendingUser && (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center">
                <AppIcon name="schedule" className="text-[1.5rem]" />
              </div>

              <div className="space-y-1">
                <h2 className="font-headline-sm text-on-surface">Pré-Cadastro Aguardando Aprovação</h2>
                <p className="font-body-sm text-secondary">
                  Olá <strong>{pendingUser.name || pendingUser.email}</strong>! Sua solicitação foi encaminhada para:
                </p>
                <span className="inline-block px-3 py-1 rounded bg-primary-fixed text-primary font-label-sm font-bold">
                  {SUPER_ADMIN_EMAIL}
                </span>
              </div>

              <div className="bg-surface-container-low rounded-lg p-3.5 text-left font-body-sm text-secondary space-y-1">
                <p>• <strong className="text-on-surface">Status:</strong> <span className="text-tertiary font-bold">Pendente de Aprovação</span></p>
                <p>• <strong className="text-on-surface">Aviso de Liberação:</strong> Você será notificado por <strong>WhatsApp, SMS, E-mail ou Telefone</strong> ({pendingUser.phone || pendingUser.email}).</p>
              </div>

              <div className="space-y-2 pt-1">
                <a
                  href={buildPreRegistrationMailtoForAdmin(pendingUser)}
                  onClick={() => {
                    sendPreRegistrationEmailToAdmin(pendingUser);
                    showToast('Reenviando e-mail de pré-cadastro ao Administrador...', 'info');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-md font-bold flex items-center justify-center gap-2 transition-all shadow-sm"
                >
                  <AppIcon name="mail" className="text-[1.1rem]" />
                  Confirmar Solicitação por E-mail ao Admin
                </a>

                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2 px-4 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AppIcon name="arrow_back" className="text-[1rem]" />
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
