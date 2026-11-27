import React, { useState } from 'react';
import { createUser } from '../../services/roleService';
import { showToast } from '../ui/Toast';
import { UserPlus, Shield } from 'lucide-react';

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
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Falha ao criar usuário.');
      showToast('Falha ao criar usuário.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg space-y-4"
      onSubmit={handleSubmit}
    >
      <div className="flex items-center justify-between border-b border-industrial-700 pb-3">
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-primary" />
          <h2 className="text-base font-bold text-white uppercase tracking-wider">
            Cadastrar Novo Docente (Aprovação Direta)
          </h2>
        </div>
        <span className="text-[10px] font-mono bg-industrial-900 border border-industrial-700 text-slate-400 px-2.5 py-1 rounded-full flex items-center gap-1">
          <Shield size={11} className="text-primary" /> Papel Fixo: Docente (Usuário)
        </span>
      </div>

      {error && (
        <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/30 p-2.5 rounded-lg">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Nome do Docente *</label>
          <input
            type="text"
            required
            placeholder="Prof. João Silva"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full px-3 py-2 bg-industrial-900 border border-industrial-700 rounded-lg text-xs text-white focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Email *</label>
          <input
            type="email"
            required
            placeholder="docente@escola.edu.br"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full px-3 py-2 bg-industrial-900 border border-industrial-700 rounded-lg text-xs text-white focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">WhatsApp / Celular</label>
          <input
            type="tel"
            placeholder="(11) 99999-9999"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            className="w-full px-3 py-2 bg-industrial-900 border border-industrial-700 rounded-lg text-xs text-white focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Área / Curso</label>
          <input
            type="text"
            placeholder="Ex: Mecânica / TI"
            value={department}
            onChange={e => setDepartment(e.target.value)}
            className="w-full px-3 py-2 bg-industrial-900 border border-industrial-700 rounded-lg text-xs text-white focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Senha Inicial *</label>
          <input
            type="password"
            required
            minLength={6}
            placeholder="Mín. 6 caracteres"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full px-3 py-2 bg-industrial-900 border border-industrial-700 rounded-lg text-xs text-white focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={canEdit}
            onChange={e => setCanEdit(e.target.checked)}
            className="rounded border-industrial-700 bg-industrial-900 text-primary focus:ring-primary"
          />
          <span>
            Autorizar este docente a <strong>editar turmas e planos existentes</strong> (se desmarcado, poderá visualizar e criar, mas edição fica bloqueada sem sua autorização)
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 shadow-md"
        >
          <UserPlus size={14} />
          {loading ? 'Criando...' : 'Criar Docente'}
        </button>
      </div>
    </form>
  );
}
