import type { FC } from 'react';
import {
  type ManagedUser,
  buildApprovalNotificationChannels,
} from '../../services/roleService';
import { isSuperAdminEmail } from '../../firebase/config';
import {
  CheckCircle2,
  Ban,
  Trash2,
  MessageCircle,
  Mail,
  Phone,
  MessageSquare,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Crown,
  ArrowUpCircle,
  ArrowDownCircle,
  PauseCircle,
} from 'lucide-react';

interface Props {
  users: ManagedUser[];
  isSuperAdmin: boolean;
  onDelete: (uid: string) => void;
  onApprove?: (user: ManagedUser) => void;
  onSuspend?: (user: ManagedUser) => void;
  onBlock?: (user: ManagedUser) => void;
  onToggleRole?: (user: ManagedUser) => void;
  onNotify?: (user: ManagedUser) => void;
}

export const UserTable: FC<Props> = ({
  users,
  isSuperAdmin,
  onDelete,
  onApprove,
  onSuspend,
  onBlock,
  onToggleRole,
  onNotify,
}) => {
  return (
    <div className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm">
      <div className="p-space-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="font-label-sm text-primary uppercase tracking-wider">
            Gestão de Usuários &amp; Hierarquia RBAC
          </span>
          <h3 className="font-headline-sm text-on-surface mt-0.5">
            Controle de Docentes, Administradores Delegados e Suspensões
          </h3>
          <p className="font-body-sm text-secondary mt-0.5">
            Docentes aprovados criam, editam e excluem somente seus próprios registros. Administradores visualizam e editam tudo.
            {isSuperAdmin
              ? ' Como Super Admin, você pode elevar ou rebaixar Administradores Delegados.'
              : ' Como Admin Delegado, você gerencia todos os docentes e incidentes.'}
          </p>
        </div>
        <span className="font-label-sm text-secondary bg-surface-container-low px-3 py-1.5 rounded-lg self-start sm:self-auto">
          {users.length} usuário(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[960px]">
          <thead>
            <tr className="bg-surface-container-low text-secondary font-label-sm uppercase tracking-wider">
              <th className="py-3 px-space-md">Usuário / Identificação</th>
              <th className="py-3 px-space-sm">Contato</th>
              <th className="py-3 px-space-sm">Papel / Hierarquia</th>
              <th className="py-3 px-space-sm">Status de Acesso</th>
              <th className="py-3 px-space-sm">Escopo de Edição</th>
              <th className="py-3 px-space-sm">Avisar</th>
              <th className="py-3 px-space-md text-right">Ações de Gestão</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/20 font-body-sm">
            {users.map((user) => {
              const targetIsSuperAdmin =
                Boolean(user.isSuperAdmin) || isSuperAdminEmail(user.email);
              const targetIsDelegatedAdmin = !targetIsSuperAdmin && user.role === 'admin';
              const canManageTarget =
                !targetIsSuperAdmin && (isSuperAdmin || !targetIsDelegatedAdmin);
              const canChangeRole = isSuperAdmin && !targetIsSuperAdmin && Boolean(onToggleRole);
              const channels = buildApprovalNotificationChannels(user);

              return (
                <tr
                  key={user.uid}
                  className={`transition-colors ${
                    user.status === 'suspended'
                      ? 'bg-error-container/25 hover:bg-error-container/40'
                      : user.status === 'pending'
                        ? 'bg-tertiary-fixed/25 hover:bg-tertiary-fixed/40'
                        : 'hover:bg-surface-container-low'
                  }`}
                >
                  <td className="py-3.5 px-space-md">
                    <div className="font-label-md text-on-surface font-semibold">
                      {user.name || 'Docente'}
                    </div>
                    <div className="font-body-sm text-secondary">
                      {user.department || 'Corpo Docente'} • UID: {user.uid.slice(0, 10)}...
                    </div>
                    {user.status === 'suspended' && user.suspensionReason && (
                      <div className="mt-1 text-xs text-primary font-semibold">
                        Motivo: {user.suspensionReason}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm font-mono">
                    <div className="font-label-sm text-on-surface">{user.email || '-'}</div>
                    <div className="font-body-sm text-secondary">
                      {user.phone ? `📱 ${user.phone}` : 'Sem telefone'}
                    </div>
                  </td>

                  <td className="py-3.5 px-space-sm">
                    <div className="flex flex-col items-start gap-1.5">
                      {targetIsSuperAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary-fixed text-primary font-label-sm font-bold">
                          <Crown size={12} /> Super Admin
                        </span>
                      ) : targetIsDelegatedAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm font-bold">
                          <ShieldCheck size={12} /> Admin Delegado
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded bg-surface-container text-on-surface-variant font-label-sm">
                          Docente (Autor)
                        </span>
                      )}

                      {canChangeRole && (
                        <button
                          type="button"
                          onClick={() => onToggleRole?.(user)}
                          className={`px-2 py-0.5 rounded font-label-sm flex items-center gap-1 cursor-pointer transition-colors ${
                            targetIsDelegatedAdmin
                              ? 'bg-surface-container hover:bg-surface-container-high text-secondary'
                              : 'bg-primary-fixed/70 hover:bg-primary-fixed text-primary font-semibold'
                          }`}
                          title={
                            targetIsDelegatedAdmin
                              ? 'Rebaixar este Administrador para Docente comum'
                              : 'Elevar este usuário para Administrador Delegado'
                          }
                        >
                          {targetIsDelegatedAdmin ? (
                            <>
                              <ArrowDownCircle size={11} /> Rebaixar p/ Docente
                            </>
                          ) : (
                            <>
                              <ArrowUpCircle size={11} /> Elevar a Admin
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {targetIsSuperAdmin || user.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-label-sm">
                        <CheckCircle2 size={11} /> Aprovado
                      </span>
                    ) : user.status === 'suspended' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary text-on-primary font-label-sm font-bold">
                        <ShieldAlert size={11} /> Suspenso (Análise)
                      </span>
                    ) : user.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm">
                        <Clock size={11} /> Pendente
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-error-container text-on-error-container font-label-sm">
                        <Ban size={11} /> Bloqueado
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {targetIsSuperAdmin || targetIsDelegatedAdmin ? (
                      <span className="font-label-sm text-emerald-700 font-semibold">
                        Acesso Global (Tudo)
                      </span>
                    ) : user.status === 'approved' ? (
                      <span className="font-label-sm text-on-surface-variant">
                        Próprios Registros (CRUD)
                      </span>
                    ) : (
                      <span className="font-label-sm text-secondary italic">
                        Acesso Suspenso
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-space-sm">
                    {targetIsSuperAdmin ? (
                      <span className="text-secondary">—</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        <a
                          href={channels.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors"
                          title="Enviar via WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        <a
                          href={channels.smsUrl}
                          className="p-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg transition-colors"
                          title="Enviar via SMS"
                        >
                          <MessageSquare size={13} />
                        </a>
                        <a
                          href={channels.mailtoUrl}
                          className="p-1.5 bg-primary-fixed hover:opacity-90 text-primary rounded-lg transition-colors"
                          title="Enviar via E-mail"
                        >
                          <Mail size={13} />
                        </a>
                        {channels.telUrl && (
                          <a
                            href={channels.telUrl}
                            className="p-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg transition-colors"
                            title="Ligar"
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
                    {!canManageTarget ? (
                      <span className="font-label-sm text-secondary italic">
                        {targetIsSuperAdmin ? 'Super Admin (Protegido)' : 'Restrito ao Super Admin'}
                      </span>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {user.status !== 'approved' && onApprove && (
                          <button
                            type="button"
                            onClick={() => onApprove(user)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-label-sm flex items-center gap-1 cursor-pointer shadow-xs"
                          >
                            <CheckCircle2 size={11} />
                            {user.status === 'suspended' ? 'Reativar' : 'Aprovar'}
                          </button>
                        )}
                        {user.status === 'approved' && onSuspend && (
                          <button
                            type="button"
                            onClick={() => onSuspend(user)}
                            className="px-2.5 py-1 bg-tertiary-fixed hover:opacity-90 text-on-tertiary-fixed rounded-lg font-label-sm flex items-center gap-1 cursor-pointer"
                            title="Suspender conta temporariamente para análise"
                          >
                            <PauseCircle size={11} /> Suspender
                          </button>
                        )}
                        {user.status !== 'blocked' && onBlock && (
                          <button
                            type="button"
                            onClick={() => onBlock(user)}
                            className="px-2.5 py-1 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-sm flex items-center gap-1 cursor-pointer"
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
