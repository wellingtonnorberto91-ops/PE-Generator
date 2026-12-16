import { AppIcon } from '../components/ui/AppIcon';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthAccess } from '../hooks/useAdmin';
import {
  getUsers,
  deleteUser,
  updateUserPermissions,
  updateUserRole,
  buildApprovalNotificationChannels,
  type ManagedUser,
} from '../services/roleService';
import { SUPER_ADMIN_EMAIL } from '../firebase/config';
import UserForm from '../components/Admin/UserForm';
import { UserTable } from '../components/Admin/UserTable';
import { AIGovernanceCard } from '../components/Admin/AIGovernanceCard';
import { SecurityIncidentCenter } from '../components/Admin/SecurityIncidentCenter';
import { showToast } from '../components/ui/toastBus';
import {
  MessageCircle,
  MessageSquare,
  Mail,
  Phone,
  Copy,
  X,
} from 'lucide-react';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { isAdmin, isSuperAdmin, email: actorEmail, loading } = useAuthAccess();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [notifyTarget, setNotifyTarget] = useState<ManagedUser | null>(null);

  const refreshUsers = () => {
    getUsers().then(setUsers);
  };

  useEffect(() => {
    if (!loading && !isAdmin) {
      navigate('/login');
    }
  }, [isAdmin, loading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      refreshUsers();
    }
  }, [isAdmin]);

  const handleDelete = async (uid: string) => {
    const target = users.find((u) => u.uid === uid);
    if (
      target &&
      !window.confirm(`Confirma a remoção definitiva de ${target.name || target.email}?`)
    ) {
      return;
    }
    try {
      await deleteUser(uid);
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
      showToast('Usuário removido do sistema.', 'info');
    } catch (e) {
      console.error(e);
      showToast('Erro ao remover usuário (verifique permissões).', 'error');
    }
  };

  const handleApprove = async (user: ManagedUser) => {
    try {
      await updateUserPermissions(user.uid, { status: 'approved', canEdit: true });
      const updatedUser: ManagedUser = {
        ...user,
        status: 'approved',
        canEdit: true,
        suspensionReason: '',
      };
      setUsers((prev) => prev.map((u) => (u.uid === user.uid ? updatedUser : u)));
      setNotifyTarget(updatedUser);
      showToast(
        user.status === 'suspended'
          ? `Perfil de ${user.name || user.email} reativado com sucesso!`
          : `Acesso de ${user.name || user.email} aprovado! Escolha o canal para enviar o aviso.`,
        'success'
      );
    } catch (e) {
      console.error(e);
      showToast('Erro ao aprovar/reativar usuário.', 'error');
    }
  };

  const handleSuspend = async (user: ManagedUser) => {
    const reason =
      window.prompt(
        `Informe o motivo da suspensão para análise de ${user.name || user.email}:`,
        'Suspensão preventiva pela Administração para auditoria de conteúdo.'
      ) ?? '';
    if (!reason.trim()) return;
    try {
      await updateUserPermissions(user.uid, {
        status: 'suspended',
        canEdit: false,
        suspensionReason: reason.trim(),
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === user.uid
            ? { ...u, status: 'suspended', canEdit: false, suspensionReason: reason.trim() }
            : u
        )
      );
      showToast(`Perfil de ${user.name || user.email} suspenso para análise.`, 'info');
    } catch (e) {
      console.error(e);
      showToast('Erro ao suspender usuário.', 'error');
    }
  };

  const handleBlock = async (user: ManagedUser) => {
    try {
      await updateUserPermissions(user.uid, { status: 'blocked', canEdit: false });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, status: 'blocked', canEdit: false } : u))
      );
      showToast(`Acesso de ${user.name || user.email} bloqueado.`, 'info');
    } catch (e) {
      console.error(e);
      showToast('Erro ao bloquear usuário.', 'error');
    }
  };

  const handleToggleRole = async (user: ManagedUser) => {
    if (!isSuperAdmin) {
      showToast('Somente o Super Admin pode promover ou rebaixar Administradores.', 'error');
      return;
    }
    const nextRole = user.role === 'admin' ? 'user' : 'admin';
    const confirmMsg =
      nextRole === 'admin'
        ? `Elevar ${user.name || user.email} para ADMINISTRADOR DELEGADO?\n\nEle poderá visualizar/editar todos os planos e turmas e gerenciar docentes comuns.`
        : `Rebaixar ${user.name || user.email} de Administrador Delegado para Docente comum?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await updateUserRole(user.uid, nextRole, user.email, actorEmail);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === user.uid
            ? {
                ...u,
                role: nextRole,
                status: nextRole === 'admin' ? 'approved' : u.status,
                canEdit: true,
              }
            : u
        )
      );
      showToast(
        nextRole === 'admin'
          ? `${user.name || user.email} elevado a Administrador Delegado!`
          : `${user.name || user.email} alterado para Docente.`,
        'success'
      );
    } catch (e) {
      console.error(e);
      showToast(
        e instanceof Error ? e.message : 'Erro ao atualizar nível de Administrador.',
        'error'
      );
    }
  };

  const pendingCount = users.filter((u) => u.status === 'pending').length;
  const suspendedCount = users.filter((u) => u.status === 'suspended').length;
  const approvedCount = users.filter((u) => u.status === 'approved').length;
  const adminCount = users.filter((u) => u.role === 'admin').length;

  return (
    <div className="space-y-space-lg">
      {/* Executive Header — Google Stitch Pattern */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-sm flex-wrap">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <AppIcon name="verified" className="text-[0.875rem]" />
              Governança &amp; Segurança
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              {isSuperAdmin
                ? `Super Admin (${SUPER_ADMIN_EMAIL})`
                : `Admin Delegado (${actorEmail})`}
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight">
            Painel Administrativo, RBAC &amp; Sentinela de Segurança
          </h1>
          <p className="font-body-md text-secondary max-w-2xl">
            Gerencie docentes, delegue privilégios administrativos, monitore incidentes de conteúdo malicioso em tempo real e audite suspensões com 1 clique.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm shrink-0">
          <div className="bg-surface-container-low px-3.5 py-3 rounded-xl flex items-center gap-2.5 min-w-[130px]">
            <AppIcon name="crisis_alert" className="text-primary text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Suspensos</p>
              <p className="font-headline-sm text-primary">{suspendedCount}</p>
            </div>
          </div>
          <div className="bg-surface-container-low px-3.5 py-3 rounded-xl flex items-center gap-2.5 min-w-[130px]">
            <AppIcon name="schedule" className="text-tertiary text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Pendentes</p>
              <p className="font-headline-sm text-tertiary">{pendingCount}</p>
            </div>
          </div>
          <div className="bg-surface-container-low px-3.5 py-3 rounded-xl flex items-center gap-2.5 min-w-[130px]">
            <AppIcon name="verified_user" className="text-emerald-700 text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Aprovados</p>
              <p className="font-headline-sm text-emerald-700">{approvedCount}</p>
            </div>
          </div>
          <div className="bg-surface-container-low px-3.5 py-3 rounded-xl flex items-center gap-2.5 min-w-[130px]">
            <AppIcon name="shield_person" className="text-on-surface text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Admins</p>
              <p className="font-headline-sm text-on-surface">{adminCount}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Central de Incidentes de Segurança & Detector de Conteúdo Malicioso */}
      <SecurityIncidentCenter
        adminEmail={actorEmail || SUPER_ADMIN_EMAIL}
        onUserStatusChanged={refreshUsers}
      />

      {/* Tabela de Usuários, Promoção a Admin e Aprovações */}
      <UserTable
        users={users}
        isSuperAdmin={isSuperAdmin}
        onDelete={handleDelete}
        onApprove={handleApprove}
        onSuspend={handleSuspend}
        onBlock={handleBlock}
        onToggleRole={handleToggleRole}
        onNotify={(user) => setNotifyTarget(user)}
      />

      {/* Formulário para cadastro direto de Docente / Admin Delegado */}
      <UserForm
        onSuccess={refreshUsers}
        isSuperAdmin={isSuperAdmin}
        actorEmail={actorEmail}
      />

      {/* Governança e Atualização Contínua da Sentry AI (Evergreen) */}
      <AIGovernanceCard />

      {/* Modal de Disparo de Aviso Multiplataforma (WhatsApp, SMS, E-mail, Telefone) */}
      {notifyTarget &&
        (() => {
          const channels = buildApprovalNotificationChannels(notifyTarget);
          return (
            <div className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-surface-container-lowest rounded-xl max-w-lg w-full p-space-lg space-y-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-outline-variant/25 pb-3">
                  <div>
                    <span className="font-label-sm text-primary uppercase tracking-wider">
                      Comunicação Multiplataforma
                    </span>
                    <h3 className="font-headline-sm text-on-surface">
                      Notificar Aprovação de Acesso
                    </h3>
                    <p className="font-body-sm text-secondary">
                      Envie o aviso de liberação para{' '}
                      <strong>{notifyTarget.name || notifyTarget.email}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifyTarget(null)}
                    className="text-secondary hover:text-on-surface cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="bg-surface-container-low rounded-xl p-3.5 font-body-sm text-on-surface font-mono whitespace-pre-wrap">
                  {channels.message}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={channels.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-label-md flex items-center justify-center gap-2 transition-all shadow-xs"
                  >
                    <MessageCircle size={15} />
                    Enviar por WhatsApp
                  </a>

                  <a
                    href={channels.smsUrl}
                    className="py-2.5 px-4 bg-inverse-surface hover:bg-on-surface text-inverse-on-surface rounded-lg font-label-md flex items-center justify-center gap-2 transition-all shadow-xs"
                  >
                    <MessageSquare size={15} />
                    Enviar por SMS
                  </a>

                  <a
                    href={channels.mailtoUrl}
                    className="py-2.5 px-4 bg-primary-container hover:bg-primary text-on-primary-container rounded-lg font-label-md flex items-center justify-center gap-2 transition-all shadow-xs"
                  >
                    <Mail size={15} />
                    Enviar por E-mail
                  </a>

                  {channels.telUrl ? (
                    <a
                      href={channels.telUrl}
                      className="py-2.5 px-4 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-md flex items-center justify-center gap-2 transition-all"
                    >
                      <Phone size={15} />
                      Ligar ({notifyTarget.phone})
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(channels.message);
                        showToast(
                          'Mensagem de aprovação copiada para a área de transferência!',
                          'success'
                        );
                      }}
                      className="py-2.5 px-4 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Copy size={15} />
                      Copiar Mensagem
                    </button>
                  )}
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-outline-variant/25">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(channels.message);
                      showToast('Texto copiado!', 'info');
                    }}
                    className="font-label-sm text-secondary hover:text-on-surface flex items-center gap-1 cursor-pointer"
                  >
                    <Copy size={12} /> Copiar texto para outras redes
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifyTarget(null)}
                    className="px-4 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-sm cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
