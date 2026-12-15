/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isAdmin, syncRolesToFirestore, SUPER_ADMIN_EMAIL } from './config';
import { getDoc, setDoc } from 'firebase/firestore';

// Mock firebase functions
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(),
  getApps: vi.fn(() => []),
  getApp: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({
    onAuthStateChanged: vi.fn((cb) => {
      cb(null);
      return vi.fn();
    }),
  })),
}));

vi.mock('firebase/analytics', () => ({
  getAnalytics: vi.fn(),
  isSupported: vi.fn(() => Promise.resolve(false)),
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const original = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...original,
    getFirestore: vi.fn(() => ({})),
    doc: vi.fn(),
    getDoc: vi.fn(),
    setDoc: vi.fn(),
  };
});

describe('Firebase Auth Admin Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isAdmin', () => {
    it('returns true if the user role is admin and matches super admin email', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'admin', email: SUPER_ADMIN_EMAIL }),
      } as any);

      const result = await isAdmin('admin-uid');
      expect(result).toBe(true);
    });

    it('returns false if role is admin but email is not super admin', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'admin', email: 'docente@senai.br' }),
      } as any);

      const result = await isAdmin('fake-admin-uid');
      expect(result).toBe(false);
    });

    it('returns false if the user role is not admin', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'user' }),
      } as any);

      const result = await isAdmin('user-uid');
      expect(result).toBe(false);
    });

    it('returns false if user document does not exist', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => false,
      } as any);

      const result = await isAdmin('ghost-uid');
      expect(result).toBe(false);
    });
  });

  describe('syncRolesToFirestore', () => {
    it('saves user role to firestore properly', async () => {
      vi.mocked(setDoc).mockResolvedValueOnce(undefined as any);

      await syncRolesToFirestore('test-uid', true);

      expect(setDoc).toHaveBeenCalled();
    });
  });
});
