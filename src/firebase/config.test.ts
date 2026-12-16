/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isAdmin, syncRolesToFirestore, SUPER_ADMIN_EMAIL } from './config';
import { getDoc, setDoc } from 'firebase/firestore';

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

describe('Firebase Auth Multi-Admin Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isAdmin', () => {
    it('returns true for Super Admin email immediately', async () => {
      const result = await isAdmin('super-uid', SUPER_ADMIN_EMAIL);
      expect(result).toBe(true);
    });

    it('returns true for an approved delegated Admin promoted by Super Admin', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'admin', status: 'approved', email: 'coord@escola.edu.br' }),
      } as any);

      const result = await isAdmin('delegated-admin-uid', 'coord@escola.edu.br');
      expect(result).toBe(true);
    });

    it('returns false if a delegated Admin is suspended or blocked', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'admin', status: 'suspended', email: 'coord@escola.edu.br' }),
      } as any);

      const result = await isAdmin('suspended-admin-uid', 'coord@escola.edu.br');
      expect(result).toBe(false);
    });

    it('returns false if the user role is standard user', async () => {
      vi.mocked(getDoc).mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ role: 'user', status: 'approved', email: 'docente@escola.edu.br' }),
      } as any);

      const result = await isAdmin('user-uid', 'docente@escola.edu.br');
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
    it('saves user role to both users and roles collections', async () => {
      vi.mocked(setDoc).mockResolvedValue(undefined as any);

      await syncRolesToFirestore('test-uid', true);

      expect(setDoc).toHaveBeenCalledTimes(2);
    });
  });
});
