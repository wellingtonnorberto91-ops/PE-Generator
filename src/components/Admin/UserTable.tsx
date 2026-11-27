import type { FC } from 'react';
import {
  type ManagedUser,
  buildApprovalNotificationChannels,
} from '../../services/roleService';
import { SUPER_ADMIN_EMAIL } from '../../firebase/config';
import {
  CheckCircle2,
  Ban,
  Trash2,
  Lock,
  Unlock,
  MessageCircle,
  Mail,
  Phone,
  MessageSquare,
  ShieldCheck,
  Clock,
} from 'lucide-react';

interface Props {
  users: ManagedUser[];
  onDelete: (uid: string) => void;
  onApprove?: (user: ManagedUser) => void;
  onBlock?: (user: ManagedUser) => void;
  onToggleEdit?: (user: ManagedUser) => void;
  onNotify?: (user: ManagedUser) => void;
}

export const UserTable: FC<Props> = ({
  users,
  onDelete,
  onApprove,
  onBlock,
  onToggleEdit,
  onNotify,
}) => {
  return (
    <div className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm">
      <div className="p-space-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="font-label-sm text-primary uppercase tracking-wider">
            Auditoria de Acessos
          </span>
          <h3 className="font-headline-sm text-on-surface mt-0.5">
            Controle de Usuários, Pré-Cadastros e Autorizações de Edição
          </h3>
          <p className="font-body-sm text-secondary mt-0.5">
            Aprove pré-cadastros, libere ou bloqueie a edição de dados e envie o aviso de aprovação em 1 clique por WhatsApp, SMS, E-mail ou Telefone.
          </p>
        </div>
        <span className="font-label-sm text-secondary bg-surface-container-low px-3 py-1.5 rounded-lg self-start sm:self-auto">
          {users.length} usuário(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[880px]">
          <thead>
            <tr className="bg-surface-container-low text-secondary font-label-sm uppercase tracking-wider">
              <th className="py-3 px-space-md">Docente / Identificação</th>
              <th className="py-3 px-space-sm">Contato (E-mail / WhatsApp)</th>
              <th className="py-3 px-space-sm">Papel</th>
              <th className="py-3 px-space-sm">Status de Acesso</th>
              <th className="py-3 px-space-sm">Permissão de Edição</th>
              <th className="py-3 px-space-sm">Avisar Docente</th>
              <th className="py-3 px-space-md text-right">Ações do Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/20 font-body-sm">
            {users.map(user => {
              const isSoleAdmin =
                user.role === 'admin' ||
                (user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL;
              const channels = buildApprovalNotificationChannels(user);

              return (
                <tr
                  key={user.uid}
                  className={`transition-colors ${
                    user.status === 'pending'
                      ? 'bg-tertiary-fixed/25 hover:bg-tertiary-fixed/40'
                      : 'hover:bg-surface-container-low'
                  }`}
                >
                  <td className="py-3.5 px-space-md">
                    <div className="font-label-md text-on-surface">
                      {user.name || 'Docente'}
                    </div>
                    <div className="font-body-sm text-secondary">
                      {user.department || 'Corpo Docente'} • UID: {user.uid.slice(0, 10)}...
                    </div>
                  </td>

                  <td className="py-3.5 px-space-sm font-mono">
                    <div className="font-label-sm text-on-surface">{user.email || '-'}</div>
                    <div className="font-body-sm text-secondary">
                      {user.phone ? `📱 ${user.phone}` : 'Sem telefone cadastrado'}
                    </div>
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {isSoleAdmin ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary-fixed text-primary font-label-sm">
                        <ShieldCheck size={12} /> Admin Único
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded bg-surface-container text-on-surface-variant font-label-sm">
                        Docente (Criador)
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {isSoleAdmin || user.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-label-sm">
                        <CheckCircle2 size={11} /> Aprovado
                      </span>
                    ) : user.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm">
                        <Clock size={11} /> Pré-Cadastro Pendente
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-error-container text-on-error-container font-label-sm">
                        <Ban size={11} /> Bloqueado
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {isSoleAdmin ? (
                      <span className="font-label-sm text-emerald-700">
                        Acesso Total Irrestrito
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleEdit && onToggleEdit(user)}
                        className={`px-2.5 py-1 rounded-lg font-label-sm flex items-center gap-1.5 transition-all cursor-pointer ${
                          user.canEdit
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-tertiary-fixed text-on-tertiary-fixed hover:opacity-90'
                        }`}
                        title="Clique para autorizar ou bloquear a edição de dados por este docente"
                      >
                        {user.canEdit ? (
                          <>
                            <Unlock size={11} /> Edição Autorizada
                          </>
                        ) : (
                          <>
                            <Lock size={11} /> Só Visualiza
                          </>
                        )}
                      </button>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {isSoleAdmin ? (
                      <span className="text-secondary">—</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={channels.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors"
                          title="Enviar confirmação via WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        <a
                          href={channels.smsUrl}
                          className="p-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg transition-colors"
                          title="Enviar confirmação via SMS"
                        >
                          <MessageSquare size={13} />
                        </a>
                        <a
                          href={channels.mailtoUrl}
                          className="p-1.5 bg-primary-fixed hover:opacity-90 text-primary rounded-lg transition-colors"
                          title="Enviar confirmação via E-mail"
                        >
                          <Mail size={13} />
                        </a>
                        {channels.telUrl && (
                          <a
                            href={channels.telUrl}
                            className="p-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg transition-colors"
                            title="Ligar por Telefone"
                          >
                            <Phone size={13} />
                          </a>
                        )}
                        {onNotify && (
                          <button
                            type="button"
                            onClick={() => onNotify(user)}
                            className="px-2 py-1 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-sm cursor-pointer"
                          >
                            Central
                          </button>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-space-md text-right">
                    {isSoleAdmin ? (
                      <span className="font-label-sm text-secondary italic">
                        Protegido
                      </span>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        {user.status !== 'approved' && onApprove && (
                          <button
                            type="button"
                            onClick={() => onApprove(user)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-label-sm flex items-center gap-1 cursor-pointer shadow-xs"
                          >
                            <CheckCircle2 size={11} /> Aprovar
                          </button>
                        )}
                        {user.status !== 'blocked' && onBlock && (
                          <button
                            type="button"
                            onClick={() => onBlock(user)}
                            className="px-2.5 py-1 bg-tertiary-fixed hover:opacity-90 text-on-tertiary-fixed rounded-lg font-label-sm flex items-center gap-1 cursor-pointer"
                          >
                            <Ban size={11} /> Bloquear
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(user.uid)}
                          className="p-1.5 bg-error-container hover:opacity-90 text-on-error-container rounded-lg transition-colors cursor-pointer"
                          title="Remover usuário"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
