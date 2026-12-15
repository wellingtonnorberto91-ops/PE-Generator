import { AppIcon } from '../ui/AppIcon';
import React, { useState } from 'react';
import { createUser } from '../../services/roleService';
import { showToast } from '../ui/toastBus';
import { UserPlus } from 'lucide-react';

export default function UserForm({ onSuccess }: { onSuccess: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [canEdit, setCanEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await createUser(email, password, 'user', {
        name,
        phone,
        department,
        canEdit,
      });
      setName('');
      setEmail('');
      setPhone('');
      setDepartment('');
      setPassword('');
      setCanEdit(false);
      showToast('Docente cadastrado e aprovado com sucesso (sem desconectar sua sessão Admin)!', 'success');
      onSuccess();
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : 'Falha ao criar usuário.';
      setError(message);
      showToast('Falha ao criar usuário.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm space-y-space-md"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-outline-variant/25">
        <div className="flex flex-col">
          <span className="font-label-sm text-primary uppercase tracking-wider">
            Credenciamento Docente
          </span>
          <h2 className="font-headline-sm text-on-surface mt-0.5">
            Cadastrar Novo Docente (Aprovação Direta)
          </h2>
        </div>
        <span className="px-2.5 py-1 rounded bg-surface-container-low text-on-surface-variant font-label-sm flex items-center gap-1 self-start sm:self-auto">
          <AppIcon name="verified_user" className="text-[0.95rem] text-primary" />
          Papel Fixo: Docente (Usuário)
        </span>
      </div>

      {error && (
        <p className="text-on-error-container font-body-sm bg-error-container p-2.5 rounded-lg">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Nome do Docente *</label>
          <input
            type="text"
            required
            placeholder="Prof. João Silva"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Email *</label>
          <input
            type="email"
            required
            placeholder="docente@escola.edu.br"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">WhatsApp / Celular</label>
          <input
            type="tel"
            placeholder="(11) 99999-9999"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Área / Curso</label>
          <input
            type="text"
            placeholder="Ex: Mecânica / TI"
            value={department}
            onChange={e => setDepartment(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Senha Inicial *</label>
          <input
            type="password"
            required
            minLength={6}
            placeholder="Mín. 6 caracteres"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <label className="flex items-center gap-2 font-body-sm text-on-surface-variant cursor-pointer select-none">
          <input
            type="checkbox"
            checked={canEdit}
            onChange={e => setCanEdit(e.target.checked)}
            className="rounded border-outline-variant bg-surface-container-low text-primary focus:ring-primary"
          />
          <span>
            Autorizar este docente a <strong>editar turmas e planos existentes</strong> (se desmarcado, poderá visualizar e criar, mas edição fica bloqueada sem sua autorização)
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="h-10 px-space-md bg-primary-container hover:bg-primary disabled:opacity-50 text-on-primary-container font-label-md rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 shadow-sm"
        >
          <UserPlus size={14} />
          {loading ? 'Criando...' : 'Criar Docente'}
        </button>
      </div>
    </form>
  );
}
