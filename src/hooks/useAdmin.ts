import { useEffect, useMemo, useState } from 'react';
import {
  auth,
  hasValidConfig,
  isAdmin,
  getUserAccessProfile,
  isSuperAdminEmail,
  type UserAccessProfile,
} from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

export function useAuthAccess() {
  const [profile, setProfile] = useState<UserAccessProfile | null>(null);
  const [admin, setAdmin] = useState<boolean>(() =>
    isSuperAdminEmail(auth?.currentUser?.email)
  );
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    const resolveUser = async (user: { uid: string; email?: string | null; displayName?: string | null } | null) => {
      if (!active) return;
      if (user) {
        const [adminFlag, accessProfile] = await Promise.all([
          isAdmin(user.uid, user.email),
          getUserAccessProfile(user),
        ]);
        if (!active) return;
        setAdmin(adminFlag);
        setProfile(accessProfile);
      } else {
        setAdmin(false);
        setProfile(null);
      }
      setLoading(false);
    };

    if (!hasValidConfig) {
      void resolveUser(auth?.currentUser || null);
      return () => {
        active = false;
      };
    }

    if (!auth) {
      void resolveUser(null);
      return () => {
        active = false;
      };
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      void resolveUser(user);
    });

    return () => {
      active = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const uid = profile?.uid || auth?.currentUser?.uid || '';
  const email = profile?.email || auth?.currentUser?.email || '';
  const canEdit = admin || Boolean(profile?.canEdit);

  return useMemo(
    () => ({
      isAdmin: admin,
      profile,
      loading,
      canEdit,
      uid,
      email,
    }),
    [admin, profile, loading, canEdit, uid, email]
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
