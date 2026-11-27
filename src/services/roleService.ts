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
  type UserAccessProfile,
} from '../firebase/config';

export interface ManagedUser extends UserAccessProfile {
  uid: string;
}

export async function getUsers(): Promise<ManagedUser[]> {
  if (!db || Object.keys(db).length === 0) {
    return [
      {
        uid: 'admin-wellington-uid',
        email: SUPER_ADMIN_EMAIL,
        name: 'Wellington Norberto (Administrador Único)',
        phone: '',
        department: 'Coordenação / Administração Geral',
        role: 'admin',
        status: 'approved',
        canEdit: true,
      },
    ];
  }

  const usersCol = collection(db, 'users');
  const snapshot = await getDocs(usersCol);
  const list = snapshot.docs.map(d => {
    const data = d.data();
    const isSoleAdmin = isSuperAdminEmail(data.email);
    return {
      uid: d.id,
      email: data.email || '',
      name: data.name || (data.email ? data.email.split('@')[0] : 'Docente'),
      phone: data.phone || '',
      department: data.department || '',
      role: isSoleAdmin ? 'admin' : 'user',
      status: isSoleAdmin ? 'approved' : (data.status || 'pending'),
      canEdit: isSoleAdmin ? true : Boolean(data.canEdit),
      createdAt: data.createdAt,
      approvedAt: data.approvedAt,
    } as ManagedUser;
  });

  // Ordenar: Pendentes no topo, depois Admin, depois Aprovados
  return list.sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    if (a.role === 'admin') return -1;
    if (b.role === 'admin') return 1;
    return (a.name || '').localeCompare(b.name || '');
  });
}

/**
 * Cria um usuário Docente a partir do Painel Admin usando uma instância secundária do Firebase,
 * para NÃO deslogar o Administrador Único (Wellington.norberto91@gmail.com).
 */
export async function createUser(
  email: string,
  password: string,
  _role: 'admin' | 'user' = 'user',
  extra?: { name?: string; phone?: string; department?: string; canEdit?: boolean }
) {
  const cleanEmail = email.trim();
  const isSoleAdmin = isSuperAdminEmail(cleanEmail);
  const finalRole: 'admin' | 'user' = isSoleAdmin ? 'admin' : 'user';

  let uid = `user_${Date.now()}`;

  if (hasValidConfig) {
    const secondaryAppName = `AdminWorker_${Date.now()}`;
    const existing = getApps().find(a => a.name === secondaryAppName);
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
    canEdit: isSoleAdmin ? true : Boolean(extra?.canEdit),
    createdAt: now,
    approvedAt: now,
  };

  if (db && Object.keys(db).length > 0) {
    await setDoc(doc(db, 'users', uid), profileData, { merge: true });
    await setDoc(doc(db, 'roles', uid), { isAdmin: isSoleAdmin }, { merge: true });
  }

  return { uid, ...profileData };
}

/**
 * Realiza o Pré-Cadastro de um novo docente na tela de Login (status = 'pending')
 * e dispara o e-mail de solicitação de aprovação para Wellington.norberto91@gmail.com.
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
    createdAt: now,
  };

  if (db && Object.keys(db).length > 0) {
    await setDoc(doc(db, 'users', uid), profile, { merge: true });
    await setDoc(doc(db, 'roles', uid), { isAdmin: isSoleAdmin }, { merge: true });
  }

  if (!isSoleAdmin) {
    await sendPreRegistrationEmailToAdmin(profile);
  }

  return profile;
}

/**
 * Dispara o pré-cadastro por e-mail para o Administrador Único (Wellington.norberto91@gmail.com).
 */
export async function sendPreRegistrationEmailToAdmin(user: {
  name?: string;
  email: string;
  phone?: string;
  department?: string;
}) {
  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-a7f2f.web.app';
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
        Status_Inicial: 'PENDENTE DE APROVAÇÃO (Edição Bloqueada)',
        Painel_Aprovacao: `${appUrl}/admin`,
      }),
    });
  } catch (e) {
    console.warn('Aviso: Envio automático de e-mail via webhook indisponível, fallback mailto habilitado.', e);
  }
}

/**
 * Gera link mailto de pré-cadastro para o Administrador Único.
 */
export function buildPreRegistrationMailtoForAdmin(user: {
  name?: string;
  email: string;
  phone?: string;
  department?: string;
}) {
  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-a7f2f.web.app';
  const subject = encodeURIComponent(`[PE Generator] Solicitação de Aprovação de Pré-Cadastro - ${user.name || user.email}`);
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
 * Atualiza status de aprovação (pending / approved / blocked) e autorização de edição (canEdit).
 */
export async function updateUserPermissions(
  uid: string,
  updates: { status?: 'pending' | 'approved' | 'blocked'; canEdit?: boolean }
) {
  if (!db || Object.keys(db).length === 0) return;
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  if (updates.status === 'approved') {
    payload.approvedAt = new Date().toISOString();
  }
  await setDoc(doc(db, 'users', uid), payload, { merge: true });
}

export async function updateUserRole(uid: string, _role: 'admin' | 'user') {
  if (!db || Object.keys(db).length === 0) return;
  // Bloqueia promoção de qualquer outro usuário para admin
  await setDoc(doc(db, 'users', uid), { role: 'user' }, { merge: true });
  await setDoc(doc(db, 'roles', uid), { isAdmin: false }, { merge: true });
}

export async function deleteUser(uid: string) {
  if (db && Object.keys(db).length > 0) {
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
  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-a7f2f.web.app';
  const editText = user.canEdit
    ? 'Criação e Edição Autorizadas pelo Administrador'
    : 'Visualização e Criação (Edição sob autorização do Administrador)';

  const message =
    `Olá ${user.name || user.email}! Seu cadastro no *PE Generator (SENAI)* foi *APROVADO* pelo Administrador (${SUPER_ADMIN_EMAIL}).\n\n` +
    `• E-mail de acesso: ${user.email}\n` +
    `• Permissão: ${editText}\n` +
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
