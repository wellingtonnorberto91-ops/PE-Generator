import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
    <div className="min-h-screen bg-surface font-body-md text-on-surface flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-surface-container-lowest border border-outline-variant/30 rounded-xl shadow-md overflow-hidden">
        {/* Coluna Institucional Stitch (5/12) */}
        <div className="lg:col-span-5 bg-surface-container-low p-8 border-b lg:border-b-0 lg:border-r border-outline-variant/30 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm font-bold uppercase tracking-wider">
                <span className="material-symbols-outlined text-[14px]">verified</span>
                Unidade Central
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                SENAI • MSEP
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
                  <span className="material-symbols-outlined text-tertiary text-[1.15rem]">{feat.icon}</span>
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
              <span className="material-symbols-outlined text-[16px]">shield_person</span>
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
                }}
                className={`py-2 font-label-md rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === 'login'
                    ? 'bg-primary-container text-on-primary-container shadow-xs font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[1.1rem]">login</span>
                Entrar no Sistema
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`py-2 font-label-md rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === 'signup'
                    ? 'bg-primary-container text-on-primary-container shadow-xs font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[1.1rem]">person_add</span>
                Pré-Cadastro Docente
              </button>
            </div>
          )}

          {error && (
            <div className="bg-error-container text-on-error-container p-3 rounded-lg font-body-sm text-center mb-5 flex items-center justify-center gap-2 font-semibold">
              <span className="material-symbols-outlined text-[1.1rem]">error</span>
              <span>{error}</span>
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
                <label className="block font-label-sm text-secondary uppercase tracking-wider mb-1">
                  Senha de Acesso
                </label>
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
                <span className="material-symbols-outlined text-[1.125rem]">login</span>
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
                <span className="material-symbols-outlined text-[1.125rem]">how_to_reg</span>
                <span>{loading ? 'Enviando...' : 'Enviar Pré-Cadastro para Aprovação'}</span>
              </button>
            </form>
          )}

          {mode === 'pending' && pendingUser && (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center">
                <span className="material-symbols-outlined text-[1.5rem]">schedule</span>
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
                  <span className="material-symbols-outlined text-[1.1rem]">mail</span>
                  Confirmar Solicitação por E-mail ao Admin
                </a>

                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2 px-4 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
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
