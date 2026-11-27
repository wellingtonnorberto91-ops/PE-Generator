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
    <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden shadow-lg">
      <div className="p-5 border-b border-industrial-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Controle de Usuários, Pré-Cadastros e Autorizações de Edição
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Aprove pré-cadastros, libere ou bloqueie a edição de dados e envie o aviso de aprovação em 1 clique por WhatsApp, SMS, E-mail ou Telefone.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 bg-industrial-900 px-3 py-1 rounded-full border border-industrial-750">
          {users.length} usuário(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs text-white min-w-[880px]">
          <thead>
            <tr className="bg-industrial-900 border-b border-industrial-700 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              <th className="p-3.5">Docente / Identificação</th>
              <th className="p-3.5">Contato (E-mail / WhatsApp)</th>
              <th className="p-3.5">Papel</th>
              <th className="p-3.5">Status de Acesso</th>
              <th className="p-3.5">Permissão de Edição</th>
              <th className="p-3.5">Avisar Docente (Multiplataforma)</th>
              <th className="p-3.5 text-right">Ações do Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-industrial-750">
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
                      ? 'bg-amber-500/5 hover:bg-amber-500/10'
                      : 'hover:bg-industrial-700/30'
                  }`}
                >
                  <td className="p-3.5">
                    <div className="font-bold text-white text-xs">
                      {user.name || 'Docente'}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {user.department || 'Corpo Docente'} • UID: {user.uid.slice(0, 10)}...
                    </div>
                  </td>

                  <td className="p-3.5 font-mono">
                    <div className="text-slate-200">{user.email || '-'}</div>
                    <div className="text-[10px] text-slate-400">
                      {user.phone ? `📱 ${user.phone}` : 'Sem telefone cadastrado'}
                    </div>
                  </td>

                  <td className="p-3.5">
                    {isSoleAdmin ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30">
                        <ShieldCheck size={12} /> Admin Único
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-industrial-900 text-slate-300 border border-industrial-700">
                        Docente (Criador)
                      </span>
                    )}
                  </td>

                  <td className="p-3.5">
                    {isSoleAdmin || user.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 size={11} /> Aprovado
                      </span>
                    ) : user.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse">
                        <Clock size={11} /> Pré-Cadastro Pendente
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                        <Ban size={11} /> Bloqueado
                      </span>
                    )}
                  </td>

                  <td className="p-3.5">
                    {isSoleAdmin ? (
                      <span className="text-[10px] font-mono text-emerald-400 font-bold">
                        Acesso Total Irrestrito
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleEdit && onToggleEdit(user)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                          user.canEdit
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-industrial-900 border-industrial-700 text-amber-400 hover:border-amber-500/40'
                        }`}
                        title="Clique para autorizar ou bloquear a edição de dados por este docente"
                      >
                        {user.canEdit ? (
                          <>
                            <Unlock size={11} /> Edição Autorizada
                          </>
                        ) : (
                          <>
                            <Lock size={11} /> Edição Bloqueada (Só Visualiza)
                          </>
                        )}
                      </button>
                    )}
                  </td>

                  <td className="p-3.5">
                    {isSoleAdmin ? (
                      <span className="text-[10px] text-slate-500">—</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={channels.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 rounded-lg transition-colors"
                          title="Enviar confirmação via WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        <a
                          href={channels.smsUrl}
                          className="p-1.5 bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 rounded-lg transition-colors"
                          title="Enviar confirmação via SMS"
                        >
                          <MessageSquare size={13} />
                        </a>
                        <a
                          href={channels.mailtoUrl}
                          className="p-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 rounded-lg transition-colors"
                          title="Enviar confirmação via E-mail"
                        >
                          <Mail size={13} />
                        </a>
                        {channels.telUrl && (
                          <a
                            href={channels.telUrl}
                            className="p-1.5 bg-industrial-900 hover:bg-industrial-750 text-slate-300 border border-industrial-700 rounded-lg transition-colors"
                            title="Ligar por Telefone"
                          >
                            <Phone size={13} />
                          </a>
                        )}
                        {onNotify && (
                          <button
                            type="button"
                            onClick={() => onNotify(user)}
                            className="px-2 py-1 bg-industrial-900 hover:bg-industrial-750 text-slate-300 border border-industrial-700 rounded-lg text-[10px] font-bold cursor-pointer"
                          >
                            Central
                          </button>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="p-3.5 text-right">
                    {isSoleAdmin ? (
                      <span className="text-[10px] font-mono text-slate-500">Protegido</span>
                    ) : (
                      <div className="flex items-center justify-end gap-1.5">
                        {user.status !== 'approved' && onApprove && (
                          <button
                            type="button"
                            onClick={() => onApprove(user)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold cursor-pointer shadow"
                          >
                            Aprovar
                          </button>
                        )}
                        {user.status !== 'blocked' && onBlock && (
                          <button
                            type="button"
                            onClick={() => onBlock(user)}
                            className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold cursor-pointer"
                          >
                            Bloquear
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(user.uid)}
                          className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-lg transition-colors cursor-pointer"
                          title="Excluir usuário"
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
