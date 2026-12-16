import { useEffect, useMemo, useState } from 'react';
import {
  auth,
  db,
  hasValidConfig,
  isFirestoreReady,
  isAdmin,
  getUserAccessProfile,
  isSuperAdminEmail,
  type UserAccessProfile,
} from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';

export function useAuthAccess() {
  const [profile, setProfile] = useState<UserAccessProfile | null>(null);
  const [admin, setAdmin] = useState<boolean>(() =>
    isSuperAdminEmail(auth?.currentUser?.email)
  );
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    let unsubscribeProfile: (() => void) | null = null;

    const cleanupProfileListener = () => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
    };

    const resolveUser = async (
      user: { uid: string; email?: string | null; displayName?: string | null } | null
    ) => {
      cleanupProfileListener();
      if (!active) return;

      if (!user) {
        setAdmin(false);
        setProfile(null);
        setLoading(false);
        return;
      }

      const [adminFlag, accessProfile] = await Promise.all([
        isAdmin(user.uid, user.email),
        getUserAccessProfile(user),
      ]);
      if (!active) return;

      setAdmin(adminFlag);
      setProfile(accessProfile);
      setLoading(false);

      // Escuta em tempo real mudanças no perfil (promoção a Admin, suspensão pela Sentinela ou bloqueio)
      if (isFirestoreReady() && db && !isSuperAdminEmail(user.email)) {
        unsubscribeProfile = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (!active || !snap.exists()) return;
            const data = snap.data();
            const status = (data.status || 'pending') as UserAccessProfile['status'];
            const nextIsAdmin = data.role === 'admin' && status === 'approved';
            setAdmin(nextIsAdmin);
            setProfile({
              uid: user.uid,
              email: data.email || user.email || '',
              name: data.name || user.displayName || (user.email || '').split('@')[0],
              phone: data.phone || '',
              department: data.department || '',
              role: data.role === 'admin' ? 'admin' : 'user',
              status,
              canEdit: nextIsAdmin || status === 'approved' || Boolean(data.canEdit),
              isSuperAdmin: false,
              createdAt: data.createdAt,
              approvedAt: data.approvedAt,
              suspendedAt: data.suspendedAt,
              suspensionReason: data.suspensionReason,
              lastIncidentId: data.lastIncidentId,
            });
          },
          () => {
            // Keep existing profile on transient listener error
          }
        );
      }
    };

    if (!hasValidConfig) {
      void resolveUser(auth?.currentUser || null);
      return () => {
        active = false;
        cleanupProfileListener();
      };
    }

    if (!auth) {
      void resolveUser(null);
      return () => {
        active = false;
        cleanupProfileListener();
      };
    }

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      void resolveUser(user);
    });

    return () => {
      active = false;
      cleanupProfileListener();
      if (typeof unsubscribeAuth === 'function') unsubscribeAuth();
    };
  }, []);

  const uid = profile?.uid || auth?.currentUser?.uid || '';
  const email = profile?.email || auth?.currentUser?.email || '';
  const isSuperAdmin = isSuperAdminEmail(email);
  const canEdit = admin || profile?.status === 'approved' || Boolean(profile?.canEdit);

  return useMemo(
    () => ({
      isAdmin: admin,
      isSuperAdmin,
      profile,
      loading,
      canEdit,
      uid,
      email,
    }),
    [admin, isSuperAdmin, profile, loading, canEdit, uid, email]
  );
}

export default function useAdmin() {
  const { isAdmin: admin, loading, profile } = useAuthAccess();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!profile) {
      navigate('/login', { replace: true });
    } else if (!admin) {
      navigate('/', { replace: true });
    }
  }, [admin, loading, profile, navigate]);

  return admin;
}
