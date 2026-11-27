import { useEffect, useState } from 'react';
import {
  auth,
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
    if (!auth || typeof auth.onAuthStateChanged !== 'function') {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const [adminFlag, accessProfile] = await Promise.all([
          isAdmin(user.uid, user.email),
          getUserAccessProfile(user),
        ]);
        setAdmin(adminFlag);
        setProfile(accessProfile);
      } else {
        setAdmin(false);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  return {
    isAdmin: admin,
    profile,
    loading,
    canEdit: admin || Boolean(profile?.canEdit),
    uid: profile?.uid || auth?.currentUser?.uid || '',
    email: profile?.email || auth?.currentUser?.email || '',
  };
}

export default function useAdmin() {
  const [admin, setAdmin] = useState<boolean>(() =>
    isSuperAdminEmail(auth?.currentUser?.email)
  );
  const navigate = useNavigate();

  useEffect(() => {
    if (!auth || typeof auth.onAuthStateChanged !== 'function') return;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const adminFlag = await isAdmin(user.uid, user.email);
        setAdmin(adminFlag);
        if (!adminFlag) {
          navigate('/', { replace: true });
        }
      } else {
        setAdmin(false);
        navigate('/login', { replace: true });
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [navigate]);

  return admin;
}
