import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc, type Firestore } from "firebase/firestore";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

export const SUPER_ADMIN_EMAIL = "wellington.norberto91@gmail.com";

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

import type { UserAccessProfile } from "../types";
export type { UserAccessProfile };

const isTesting = typeof process !== "undefined" && process.env.VITEST;
export const hasValidConfig = Boolean(
  (firebaseConfig.apiKey &&
    firebaseConfig.apiKey !== "SuaApiKeyDoFirebaseAqui" &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== "seu-projeto") ||
    isTesting
);

let app: FirebaseApp | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let auth: any = null;
export let db: Firestore | null = null;
export let analytics: Analytics | null = null;

export function isFirestoreReady(): boolean {
  return Boolean(db) && (hasValidConfig || Boolean(isTesting));
}

if (hasValidConfig) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    db = getFirestore(app);

    if (typeof window !== "undefined") {
      isSupported().then((supported) => {
        if (supported) {
          try {
            analytics = getAnalytics(app);
          } catch (e) {
            console.warn("Firebase Analytics not initialized:", e);
          }
        }
      });
    }
  } catch (e) {
    console.error("Error initializing Firebase:", e);
  }
}

// Fallback mock values for local testing / development without active Firebase credentials
if (!isTesting && (!auth || !db)) {
  console.warn("Firebase: Credentials missing or placeholder. Running in pedagogical Mock Mode.");
  const mockCurrentUser = {
    uid: "admin-wellington-uid",
    email: SUPER_ADMIN_EMAIL,
    displayName: "Wellington Norberto (Admin Único)",
  };
  auth = {
    currentUser: mockCurrentUser,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onAuthStateChanged: (cb: any) => {
      setTimeout(() => {
        cb(auth.currentUser);
      }, 50);
      return () => {};
    },
    signOut: async () => {
      auth.currentUser = null;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    signInWithEmailAndPassword: async (_a: any, email?: string) => {
      const targetEmail = email || SUPER_ADMIN_EMAIL;
      auth.currentUser = {
        uid: targetEmail.toLowerCase() === SUPER_ADMIN_EMAIL ? "admin-wellington-uid" : `user-${Date.now()}`,
        email: targetEmail,
        displayName: targetEmail.split("@")[0],
      };
      return { user: auth.currentUser };
    },
  };
  db = null;
}

/**
 * Verifica se um e-mail corresponde ao Administrador Único do sistema.
 */
export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/**
 * Valida se o usuário atual é o Administrador Único (Wellington.norberto91@gmail.com).
 */
export async function isAdmin(uid?: string, emailHint?: string | null): Promise<boolean> {
  const activeEmail = emailHint ?? auth?.currentUser?.email;
  if (isSuperAdminEmail(activeEmail)) {
    return true;
  }

  if (!db) {
    return isSuperAdminEmail(activeEmail);
  }

  if (!uid) return false;

  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    if (!userDoc.exists()) return false;
    const data = userDoc.data();
    // Garantia estrita de Administrador Único: precisa ter o e-mail oficial do Super Admin
    return isSuperAdminEmail(data?.email) && data?.role === "admin";
  } catch (e) {
    console.error("Erro ao verificar role admin", e);
    return false;
  }
}

/**
 * Obtém o perfil completo de acesso do usuário (papel, status de aprovação e permissão de edição).
 */
export async function getUserAccessProfile(user: { uid: string; email?: string | null; displayName?: string | null }): Promise<UserAccessProfile> {
  const email = (user.email || "").trim();

  // Administrador Único sempre tem acesso total e aprovado
  if (isSuperAdminEmail(email)) {
    const adminProfile: UserAccessProfile = {
      uid: user.uid,
      email,
      name: user.displayName || "Wellington Norberto",
      role: "admin",
      status: "approved",
      canEdit: true,
    };
    if (db) {
      try {
        await setDoc(
          doc(db, "users", user.uid),
          {
            email,
            name: adminProfile.name,
            role: "admin",
            status: "approved",
            canEdit: true,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Ignore write error if rules/offline
      }
    }
    return adminProfile;
  }

  // Modo Mock para usuário comum
  if (!db) {
    return {
      uid: user.uid,
      email,
      name: user.displayName || email.split("@")[0],
      role: "user",
      status: "approved",
      canEdit: false,
    };
  }

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        email: data.email || email,
        name: data.name || user.displayName || email.split("@")[0],
        phone: data.phone || "",
        department: data.department || "",
        role: "user", // Nunca permite outro admin
        status: data.status || "pending",
        canEdit: Boolean(data.canEdit),
        createdAt: data.createdAt,
        approvedAt: data.approvedAt,
      };
    }
  } catch (e) {
    console.error("Erro ao carregar perfil de acesso:", e);
  }

  return {
    uid: user.uid,
    email,
    name: user.displayName || email.split("@")[0],
    role: "user",
    status: "pending",
    canEdit: false,
  };
}

export async function setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
  console.warn("setCustomUserClaims should be implemented server-side.", uid, claims);
}

export async function syncRolesToFirestore(uid: string, adminFlag: boolean) {
  if (!db) return;
  try {
    await setDoc(doc(db, "users", uid), { role: adminFlag ? "admin" : "user" }, { merge: true });
  } catch (e) {
    console.error("Erro ao sincronizar role no Firestore", e);
  }
}

/**
 * Regra de visibilidade:
 * - O Administrador Único (Wellington.norberto91@gmail.com) vê todas as turmas/planos.
 * - O Docente vê as turmas criadas por ele mesmo e as turmas legadas (sem dono atribuído).
 */
export function canUserViewPlan(
  plan: { createdByUid?: string; createdByEmail?: string },
  access: { isAdmin: boolean; uid: string; email: string }
): boolean {
  if (access.isAdmin || isSuperAdminEmail(access.email)) return true;
  if (!plan.createdByUid && !plan.createdByEmail) return true;
  if (plan.createdByUid && access.uid && plan.createdByUid === access.uid) return true;
  if (
    plan.createdByEmail &&
    access.email &&
    plan.createdByEmail.toLowerCase() === access.email.toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * Regra de edição:
 * - O Administrador Único sempre pode editar.
 * - O Docente só pode editar se tiver autorização do Administrador (no perfil do usuário ou na turma).
 */
export function canUserEditPlan(
  plan: { editAuthorized?: boolean } | null | undefined,
  access: { isAdmin: boolean; canEdit: boolean; email?: string }
): boolean {
  if (access.isAdmin || isSuperAdminEmail(access.email)) return true;
  return Boolean(access.canEdit || plan?.editAuthorized);
}

