import { AppIcon } from '../components/ui/AppIcon';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthAccess } from '../hooks/useAdmin';
import {
  getUsers,
  deleteUser,
  updateUserPermissions,
  buildApprovalNotificationChannels,
  type ManagedUser,
} from '../services/roleService';
import { SUPER_ADMIN_EMAIL } from '../firebase/config';
import UserForm from '../components/Admin/UserForm';
import { UserTable } from '../components/Admin/UserTable';
import { AIGovernanceCard } from '../components/Admin/AIGovernanceCard';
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
  const { isAdmin, loading } = useAuthAccess();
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
    await deleteUser(uid);
    setUsers(prev => prev.filter(u => u.uid !== uid));
    showToast('Usuário removido do sistema.', 'info');
  };

  const handleApprove = async (user: ManagedUser) => {
    try {
      await updateUserPermissions(user.uid, { status: 'approved' });
      const updatedUser: ManagedUser = { ...user, status: 'approved' };
      setUsers(prev => prev.map(u => (u.uid === user.uid ? updatedUser : u)));
      setNotifyTarget(updatedUser);
      showToast(`Pré-cadastro de ${user.name || user.email} aprovado! Escolha o canal para enviar o aviso.`, 'success');
    } catch (e) {
      console.error(e);
      showToast('Erro ao aprovar pré-cadastro.', 'error');
    }
  };

  const handleBlock = async (user: ManagedUser) => {
    try {
      await updateUserPermissions(user.uid, { status: 'blocked', canEdit: false });
      setUsers(prev =>
        prev.map(u => (u.uid === user.uid ? { ...u, status: 'blocked', canEdit: false } : u))
      );
      showToast(`Acesso de ${user.name || user.email} bloqueado.`, 'info');
    } catch (e) {
      console.error(e);
      showToast('Erro ao bloquear usuário.', 'error');
    }
  };

  const handleToggleEdit = async (user: ManagedUser) => {
    const nextEdit = !user.canEdit;
    try {
      await updateUserPermissions(user.uid, { canEdit: nextEdit });
      setUsers(prev =>
        prev.map(u => (u.uid === user.uid ? { ...u, canEdit: nextEdit } : u))
      );
      showToast(
        nextEdit
          ? `Edição autorizada para ${user.name || user.email}!`
          : `Edição bloqueada (somente leitura) para ${user.name || user.email}.`,
        'success'
      );
    } catch (e) {
      console.error(e);
      showToast('Erro ao atualizar permissão de edição.', 'error');
    }
  };

  const pendingCount = users.filter(u => u.status === 'pending').length;
  const approvedCount = users.filter(u => u.status === 'approved').length;
  const editAuthorizedCount = users.filter(u => u.canEdit).length;

  return (
    <div className="space-y-space-lg">
      {/* Executive Header — Google Stitch Pattern */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-sm">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <AppIcon name="verified" className="text-[0.875rem]" />
              Configurações &amp; Auditoria
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Administrador Único ({SUPER_ADMIN_EMAIL})
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight">
            Painel de Governança &amp; Administrador Único
          </h1>
          <p className="font-body-md text-secondary max-w-2xl">
            Controle central exclusivo de <strong className="text-primary font-mono">{SUPER_ADMIN_EMAIL}</strong>. Gerencie aprovações de pré-cadastro, permissões de edição e notificações multiplataforma.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm shrink-0">
          <div className="bg-surface-container-low px-4 py-3 rounded-xl flex items-center gap-3 min-w-[145px]">
            <AppIcon name="schedule" className="text-tertiary text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Pendentes</p>
              <p className="font-headline-sm text-tertiary">{pendingCount}</p>
            </div>
          </div>
          <div className="bg-surface-container-low px-4 py-3 rounded-xl flex items-center gap-3 min-w-[145px]">
            <AppIcon name="verified_user" className="text-emerald-700 text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Aprovados</p>
              <p className="font-headline-sm text-emerald-700">{approvedCount}</p>
            </div>
          </div>
          <div className="bg-surface-container-low px-4 py-3 rounded-xl flex items-center gap-3 min-w-[155px]">
            <AppIcon name="lock_open" className="text-primary text-[1.25rem]" />
            <div className="min-w-0">
              <p className="font-label-sm uppercase text-secondary whitespace-nowrap">Com Edição</p>
              <p className="font-headline-sm text-primary">{editAuthorizedCount}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Governança e Atualização Contínua da Sentry AI (Evergreen) */}
      <AIGovernanceCard />

      {/* Formulário para cadastro direto de Docente */}
      <UserForm onSuccess={refreshUsers} />

      {/* Tabela de Usuários e Aprovações */}
      <UserTable
        users={users}
        onDelete={handleDelete}
        onApprove={handleApprove}
        onBlock={handleBlock}
        onToggleEdit={handleToggleEdit}
        onNotify={user => setNotifyTarget(user)}
      />

      {/* Modal de Disparo de Aviso Multiplataforma (WhatsApp, SMS, E-mail, Telefone) */}
      {notifyTarget && (() => {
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
                    Envie o aviso de liberação para <strong>{notifyTarget.name || notifyTarget.email}</strong>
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
                      showToast('Mensagem de aprovação copiada para a área de transferência!', 'success');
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
