import { AppIcon } from '../ui/AppIcon';
import React, { useState } from 'react';
import { createUser } from '../../services/roleService';
import { showToast } from '../ui/toastBus';
import { UserPlus } from 'lucide-react';
import type { UserRole } from '../../types';

interface UserFormProps {
  onSuccess: () => void;
  isSuperAdmin?: boolean;
  actorEmail?: string;
}

export default function UserForm({
  onSuccess,
  isSuperAdmin = false,
  actorEmail,
}: UserFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const targetRole: UserRole = isSuperAdmin ? role : 'user';
      await createUser(
        email,
        password,
        targetRole,
        {
          name,
          phone,
          department,
          canEdit: true,
        },
        actorEmail
      );
      setName('');
      setEmail('');
      setPhone('');
      setDepartment('');
      setPassword('');
      setRole('user');
      showToast(
        targetRole === 'admin'
          ? 'Administrador Delegado cadastrado e aprovado com sucesso!'
          : 'Docente cadastrado e aprovado com sucesso (pode criar, editar e excluir os próprios registros)!',
        'success'
      );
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
            Credenciamento Direto
          </span>
          <h2 className="font-headline-sm text-on-surface mt-0.5">
            Cadastrar Novo Usuário (Aprovação Imediata)
          </h2>
        </div>
        <span className="px-2.5 py-1 rounded bg-surface-container-low text-on-surface-variant font-label-sm flex items-center gap-1 self-start sm:self-auto">
          <AppIcon name="verified_user" className="text-[0.95rem] text-primary" />
          {isSuperAdmin
            ? 'Super Admin: Docente ou Admin Delegado'
            : 'Papel: Docente (Próprios Registros)'}
        </span>
      </div>

      {error && (
        <p className="text-on-error-container font-body-sm bg-error-container p-2.5 rounded-lg">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Nome Completo *</label>
          <input
            type="text"
            required
            placeholder="Prof. João Silva"
            value={name}
            onChange={(e) => setName(e.target.value)}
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
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">WhatsApp / Celular</label>
          <input
            type="tel"
            placeholder="(11) 99999-9999"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block font-label-sm uppercase text-secondary mb-1">Área / Curso</label>
          <input
            type="text"
            placeholder="Ex: Mecânica / TI"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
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
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        {isSuperAdmin ? (
          <div className="flex items-center gap-3 flex-wrap">
            <label className="font-label-sm uppercase text-secondary font-bold">
              Nível de Acesso:
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="h-9 px-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="user">Docente (cria, edita e exclui apenas seus dados)</option>
              <option value="admin">Administrador Delegado (vê e edita tudo + gerencia docentes)</option>
            </select>
          </div>
        ) : (
          <p className="font-body-sm text-secondary">
            Usuários aprovados podem criar, editar e excluir livremente apenas os registros criados por eles.
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-10 px-space-md bg-primary-container hover:bg-primary disabled:opacity-50 text-on-primary-container font-label-md rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 shadow-sm"
        >
          <UserPlus size={14} />
          {loading ? 'Criando...' : role === 'admin' && isSuperAdmin ? 'Criar Admin Delegado' : 'Criar Docente'}
        </button>
      </div>
    </form>
  );
}
