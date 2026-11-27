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
import { showToast } from '../components/ui/Toast';
import {
  ShieldCheck,
  Clock,
  Users,
  Unlock,
  MessageCircle,
  MessageSquare,
  Mail,
  Phone,
  Copy,
  X,
} from 'lucide-react';
import '../styles/admin.css';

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
    <div className="admin-dashboard space-y-6 text-white">
      {/* Banner do Administrador Único */}
      <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="text-primary" size={26} />
            <h1 className="text-2xl font-bold text-white tracking-wide">
              Painel de Administrador Único
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Controle central exclusivo de <strong className="text-primary font-mono">{SUPER_ADMIN_EMAIL}</strong>. Gerencie aprovações de pré-cadastro, permissões de edição e notificações multiplataforma.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="bg-industrial-900 border border-amber-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
            <Clock size={18} className="text-amber-400" />
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Pré-Cadastros Pendentes</p>
              <p className="text-lg font-extrabold text-amber-400 font-mono">{pendingCount}</p>
            </div>
          </div>
          <div className="bg-industrial-900 border border-emerald-500/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
            <Users size={18} className="text-emerald-400" />
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Usuários Aprovados</p>
              <p className="text-lg font-extrabold text-emerald-400 font-mono">{approvedCount}</p>
            </div>
          </div>
          <div className="bg-industrial-900 border border-primary/30 px-4 py-2.5 rounded-xl flex items-center gap-2.5">
            <Unlock size={18} className="text-primary" />
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Edição Autorizada</p>
              <p className="text-lg font-extrabold text-primary font-mono">{editAuthorizedCount}</p>
            </div>
          </div>
        </div>
      </div>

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
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-industrial-700 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Notificar Aprovação Multiplataforma
                  </h3>
                  <p className="text-xs text-slate-400">
                    Envie o aviso de liberação para <strong>{notifyTarget.name || notifyTarget.email}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifyTarget(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="bg-industrial-900 border border-industrial-750 rounded-xl p-3.5 text-xs text-slate-300 font-mono whitespace-pre-wrap">
                {channels.message}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={channels.whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow"
                >
                  <MessageCircle size={15} />
                  Enviar por WhatsApp
                </a>

                <a
                  href={channels.smsUrl}
                  className="py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow"
                >
                  <MessageSquare size={15} />
                  Enviar por SMS
                </a>

                <a
                  href={channels.mailtoUrl}
                  className="py-2.5 px-4 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow"
                >
                  <Mail size={15} />
                  Enviar por E-mail
                </a>

                {channels.telUrl ? (
                  <a
                    href={channels.telUrl}
                    className="py-2.5 px-4 bg-industrial-900 hover:bg-industrial-700 border border-industrial-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all"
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
                    className="py-2.5 px-4 bg-industrial-900 hover:bg-industrial-700 border border-industrial-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Copy size={15} />
                    Copiar Mensagem
                  </button>
                )}
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-industrial-700">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(channels.message);
                    showToast('Texto copiado!', 'info');
                  }}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Copy size={12} /> Copiar texto para outras redes
                </button>
                <button
                  type="button"
                  onClick={() => setNotifyTarget(null)}
                  className="px-4 py-1.5 bg-industrial-900 hover:bg-industrial-750 border border-industrial-700 text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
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
