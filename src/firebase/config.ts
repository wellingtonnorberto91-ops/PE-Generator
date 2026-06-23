import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc } from "firebase/firestore";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Check if Firebase config is populated and valid, or if we are in testing env
const isTesting = typeof process !== 'undefined' && process.env.VITEST;
const hasValidConfig = (firebaseConfig.apiKey && 
                         firebaseConfig.apiKey !== "SuaApiKeyDoFirebaseAqui" &&
                         firebaseConfig.projectId && 
                         firebaseConfig.projectId !== "seu-projeto") ||
                         isTesting;

let app: any = null;
export let auth: any = null;
export let db: any = null;
export let analytics: any = null;

if (hasValidConfig) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    db = getFirestore(app);

    if (typeof window !== 'undefined') {
      isSupported().then(supported => {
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

// Fallback mock values for local testing / development without active Firebase credentials (not active during tests)
if (!isTesting && (!auth || !db)) {
  console.warn("Firebase: Credentials missing or placeholder. Running in pedagogical Mock Mode.");
  auth = {
    currentUser: null,
    onAuthStateChanged: (cb: any) => {
      // Simulate an anonymous or authenticated developer user for testing UI flow
      setTimeout(() => {
        cb({
          uid: 'dev-user-123',
          email: 'professor.senai@senai.br',
          displayName: 'Docente SENAI',
        });
      }, 200);
      return () => {};
    },
    signOut: async () => {
      console.log("Mock SignOut triggered");
    },
    signInWithEmailAndPassword: async () => {
      return {
        user: {
          uid: 'dev-user-123',
          email: 'professor.senai@senai.br',
        }
      };
    }
  } as any;
  db = {} as any;
}

// Função para validar se o usuário tem role admin
export async function isAdmin(uid: string): Promise<boolean> {
  if (!db || (!isTesting && Object.keys(db).length === 0)) return true; // Default to true in Mock Mode for dev ease
  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    return userDoc.exists() && userDoc.data()?.role === "admin";
  } catch (e) {
    console.error("Erro ao verificar role admin", e);
    return false;
  }
}

export async function setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
  console.warn('setCustomUserClaims should be implemented server‑side.', uid, claims);
}

export async function syncRolesToFirestore(uid: string, isAdmin: boolean) {
  if (!db || (!isTesting && Object.keys(db).length === 0)) return;
  try {
    await setDoc(doc(db, 'users', uid), { role: isAdmin ? 'admin' : 'user' }, { merge: true });
  } catch (e) {
    console.error('Erro ao sincronizar role no Firestore', e);
  }
}
