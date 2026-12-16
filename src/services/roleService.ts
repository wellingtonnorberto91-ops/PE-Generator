import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut,
  deleteUser as firebaseDeleteUser,
} from 'firebase/auth';
import { collection, getDocs, deleteDoc, doc, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  firebaseConfig,
  hasValidConfig,
  SUPER_ADMIN_EMAIL,
  isSuperAdminEmail,
} from '../firebase/config';

import type { ManagedUser, UserApprovalStatus, UserRole } from '../types';
export type { ManagedUser };

const STATUS_PRIORITY: Record<UserApprovalStatus, number> = {
  suspended: 0,
  pending: 1,
  approved: 2,
  blocked: 3,
};

export async function getUsers(): Promise<ManagedUser[]> {
  if (!db) {
    return [
      {
        uid: 'admin-wellington-uid',
        email: SUPER_ADMIN_EMAIL,
        name: 'Wellington Norberto (Super Admin)',
        phone: '',
        department: 'Coordenação / Administração Geral',
        role: 'admin',
        status: 'approved',
        canEdit: true,
        isSuperAdmin: true,
      },
    ];
  }

  const usersCol = collection(db, 'users');
  const snapshot = await getDocs(usersCol);
  const list = snapshot.docs.map((d) => {
    const data = d.data();
    const isSoleAdmin = isSuperAdminEmail(data.email);
    const role: UserRole = isSoleAdmin || data.role === 'admin' ? 'admin' : 'user';
    const status: UserApprovalStatus = isSoleAdmin ? 'approved' : (data.status || 'pending');
    return {
      uid: d.id,
      email: data.email || '',
      name: data.name || (data.email ? data.email.split('@')[0] : 'Docente'),
      phone: data.phone || '',
      department: data.department || '',
      role,
      status,
      canEdit: role === 'admin' || status === 'approved' || Boolean(data.canEdit),
      isSuperAdmin: isSoleAdmin,
      createdAt: data.createdAt,
      approvedAt: data.approvedAt,
      suspendedAt: data.suspendedAt,
      suspensionReason: data.suspensionReason,
      lastIncidentId: data.lastIncidentId,
    } as ManagedUser;
  });

  // Ordenar: Suspensos no topo (urgente), Pendentes, Super Admin, Admins Delegados, depois Docentes
  return list.sort((a, b) => {
    const pA = STATUS_PRIORITY[a.status] ?? 2;
    const pB = STATUS_PRIORITY[b.status] ?? 2;
    if (pA !== pB) return pA - pB;
    if (a.isSuperAdmin && !b.isSuperAdmin) return -1;
    if (!a.isSuperAdmin && b.isSuperAdmin) return 1;
    if (a.role === 'admin' && b.role !== 'admin') return -1;
    if (a.role !== 'admin' && b.role === 'admin') return 1;
    return (a.name || '').localeCompare(b.name || '');
  });
}

/**
 * Cria um usuário Docente (ou Admin Delegado, se o autor for o Super Admin)
 * usando uma instância secundária do Firebase para não desconectar a sessão Admin atual.
 */
export async function createUser(
  email: string,
  password: string,
  role: UserRole = 'user',
  extra?: { name?: string; phone?: string; department?: string; canEdit?: boolean },
  actorEmail?: string | null
) {
  const cleanEmail = email.trim();
  const isSoleAdmin = isSuperAdminEmail(cleanEmail);
  const actorIsSuperAdmin = isSuperAdminEmail(actorEmail ?? auth?.currentUser?.email);
  const finalRole: UserRole = isSoleAdmin
    ? 'admin'
    : actorIsSuperAdmin && role === 'admin'
      ? 'admin'
      : 'user';

  let uid = `user_${Date.now()}`;

  if (hasValidConfig) {
    const secondaryAppName = `AdminWorker_${Date.now()}`;
    const existing = getApps().find((a) => a.name === secondaryAppName);
    const secondaryApp = existing || initializeApp(firebaseConfig, secondaryAppName);
    try {
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
      uid = cred.user.uid;
      await signOut(secondaryAuth);
    } finally {
      await deleteApp(secondaryApp).catch(() => {});
    }
  }

  const now = new Date().toISOString();
  const profileData = {
    email: cleanEmail,
    name: extra?.name?.trim() || cleanEmail.split('@')[0],
    phone: extra?.phone?.trim() || '',
    department: extra?.department?.trim() || 'Corpo Docente',
    role: finalRole,
    status: 'approved' as const,
    canEdit: extra?.canEdit ?? true,
    isSuperAdmin: isSoleAdmin,
    createdAt: now,
    approvedAt: now,
  };

  if (db) {
    await setDoc(doc(db, 'users', uid), profileData, { merge: true });
    await setDoc(doc(db, 'roles', uid), { isAdmin: finalRole === 'admin' }, { merge: true });
  }

  return { uid, ...profileData };
}

/**
 * Realiza o Pré-Cadastro de um novo docente na tela de Login (status = 'pending')
 * e dispara o e-mail de solicitação de aprovação para o Super Admin.
 */
export async function registerPreSignupUser(params: {
  name: string;
  email: string;
  phone: string;
  department: string;
  password: string;
}) {
  const cleanEmail = params.email.trim();
  const isSoleAdmin = isSuperAdminEmail(cleanEmail);

  let uid = `pending_${Date.now()}`;

  if (hasValidConfig && auth) {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    uid = cred.user.uid;
  }

  const now = new Date().toISOString();
  const profile: ManagedUser = {
    uid,
    email: cleanEmail,
    name: params.name.trim(),
    phone: params.phone.trim(),
    department: params.department.trim() || 'Docente',
    role: isSoleAdmin ? 'admin' : 'user',
    status: isSoleAdmin ? 'approved' : 'pending',
    canEdit: isSoleAdmin,
    isSuperAdmin: isSoleAdmin,
    createdAt: now,
  };

  if (db) {
    await setDoc(doc(db, 'users', uid), profile, { merge: true });
    await setDoc(doc(db, 'roles', uid), { isAdmin: isSoleAdmin }, { merge: true });
  }

  if (!isSoleAdmin) {
    await sendPreRegistrationEmailToAdmin(profile);
  }

  return profile;
}

/**
 * Dispara o pré-cadastro por e-mail para o Super Admin (wellington.norberto91@gmail.com).
 */
export async function sendPreRegistrationEmailToAdmin(user: {
  name?: string;
  email: string;
  phone?: string;
  department?: string;
}) {
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-pearl.vercel.app';
  try {
    await fetch(`https://formsubmit.co/ajax/${SUPER_ADMIN_EMAIL}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        _subject: `[PE Generator] Novo Pré-Cadastro Pendente: ${user.name || user.email}`,
        Nome_Docente: user.name || 'Não informado',
        Email_Docente: user.email,
        Telefone_WhatsApp: user.phone || 'Não informado',
        Area_Departamento: user.department || 'Docente',
        Status_Inicial: 'PENDENTE DE APROVAÇÃO',
        Painel_Aprovacao: `${appUrl}/admin`,
      }),
    });
  } catch (e) {
    console.warn(
      'Aviso: Envio automático de e-mail via webhook indisponível, fallback mailto habilitado.',
      e
    );
  }
}

/**
 * Gera link mailto de pré-cadastro para o Super Admin.
 */
export function buildPreRegistrationMailtoForAdmin(user: {
  name?: string;
  email: string;
  phone?: string;
  department?: string;
}) {
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-pearl.vercel.app';
  const subject = encodeURIComponent(
    `[PE Generator] Solicitação de Aprovação de Pré-Cadastro - ${user.name || user.email}`
  );
  const body = encodeURIComponent(
    `Olá Wellington,\n\nRealizei meu pré-cadastro no PE Generator e solicito a aprovação do meu acesso:\n\n` +
      `• Nome: ${user.name || '-'}\n` +
      `• E-mail: ${user.email}\n` +
      `• WhatsApp/Telefone: ${user.phone || '-'}\n` +
      `• Área/Curso: ${user.department || '-'}\n\n` +
      `Link do Painel do Administrador para aprovar:\n${appUrl}/admin`
  );
  return `mailto:${SUPER_ADMIN_EMAIL}?subject=${subject}&body=${body}`;
}

/**
 * Atualiza status de aprovação (pending / approved / suspended / blocked) e metadados de suspensão.
 */
export async function updateUserPermissions(
  uid: string,
  updates: {
    status?: UserApprovalStatus;
    canEdit?: boolean;
    suspensionReason?: string;
    suspendedAt?: string;
    lastIncidentId?: string;
  }
) {
  if (!db) return;
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: now,
  };
  if (updates.status === 'approved') {
    payload.approvedAt = now;
    payload.canEdit = updates.canEdit ?? true;
    payload.suspensionReason = '';
    payload.suspendedAt = '';
  }
  if (updates.status === 'suspended' && !updates.suspendedAt) {
    payload.suspendedAt = now;
    payload.canEdit = false;
  }
  if (updates.status === 'blocked') {
    payload.canEdit = false;
  }
  await setDoc(doc(db, 'users', uid), payload, { merge: true });
}

/**
 * Promove um usuário a Administrador Delegado ou rebaixa para Docente.
 * Ação exclusiva do Super Admin (wellington.norberto91@gmail.com).
 */
export async function updateUserRole(
  uid: string,
  role: UserRole,
  targetEmail?: string,
  actorEmail?: string | null
) {
  const effectiveActor = actorEmail ?? auth?.currentUser?.email;
  if (!isSuperAdminEmail(effectiveActor)) {
    throw new Error('Somente o Super Admin pode promover ou rebaixar Administradores.');
  }
  if (isSuperAdminEmail(targetEmail)) {
    throw new Error('O Super Admin principal é imutável e não pode ter o papel alterado.');
  }
  if (!db) return;

  const now = new Date().toISOString();
  const userUpdate: Record<string, unknown> = {
    role,
    canEdit: true,
    updatedAt: now,
  };
  if (role === 'admin') {
    userUpdate.status = 'approved';
    userUpdate.approvedAt = now;
    userUpdate.suspensionReason = '';
    userUpdate.suspendedAt = '';
  }

  await setDoc(doc(db, 'users', uid), userUpdate, { merge: true });
  await setDoc(doc(db, 'roles', uid), { isAdmin: role === 'admin' }, { merge: true });
}

export async function deleteUser(uid: string) {
  if (db) {
    await deleteDoc(doc(db, 'users', uid));
    await deleteDoc(doc(db, 'roles', uid));
  }
  try {
    const user = auth?.currentUser;
    if (user && user.uid === uid && !isSuperAdminEmail(user.email)) {
      await firebaseDeleteUser(user);
    }
  } catch (e) {
    console.error('Error deleting Auth user:', e);
  }
}

/**
 * Constrói links de aviso de aprovação para múltiplas plataformas (WhatsApp, SMS, E-mail, Telefone).
 */
export function buildApprovalNotificationChannels(user: ManagedUser) {
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-pearl.vercel.app';
  const roleText =
    user.role === 'admin'
      ? 'Administrador Delegado (Visualização e Edição Global + Gestão Docente)'
      : 'Docente Aprovado (Criação, Edição e Exclusão dos próprios Planos, Turmas e Cronogramas)';

  const message =
    `Olá ${user.name || user.email}! Seu cadastro no *PE Generator (SENAI)* foi *APROVADO* pela Administração (${SUPER_ADMIN_EMAIL}).\n\n` +
    `• E-mail de acesso: ${user.email}\n` +
    `• Perfil: ${roleText}\n` +
    `• Acesse agora em: ${appUrl}/login`;

  const rawDigits = (user.phone || '').replace(/\D/g, '');
  const formattedPhone = rawDigits
    ? rawDigits.startsWith('55')
      ? rawDigits
      : `55${rawDigits}`
    : '';

  const whatsappUrl = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  const smsUrl = formattedPhone
    ? `sms:+${formattedPhone}?body=${encodeURIComponent(message)}`
    : `sms:?body=${encodeURIComponent(message)}`;

  const mailtoUrl = `mailto:${user.email}?subject=${encodeURIComponent(
    '[PE Generator] Seu acesso foi APROVADO!'
  )}&body=${encodeURIComponent(message.replace(/\*/g, ''))}`;

  const telUrl = formattedPhone ? `tel:+${formattedPhone}` : '';

  return {
    message,
    whatsappUrl,
    smsUrl,
    mailtoUrl,
    telUrl,
    hasPhone: Boolean(formattedPhone),
  };
}
