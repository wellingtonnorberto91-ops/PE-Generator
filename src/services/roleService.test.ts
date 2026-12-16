import { describe, it, expect, vi } from 'vitest';
import {
  buildApprovalNotificationChannels,
  buildPreRegistrationMailtoForAdmin,
  getUsers,
  updateUserRole,
} from './roleService';
import { canUserEditPlan, canUserViewPlan, SUPER_ADMIN_EMAIL } from '../firebase/config';

vi.mock('../firebase/config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../firebase/config')>();
  return {
    ...actual,
    db: null,
    auth: { currentUser: null },
    hasValidConfig: false,
  };
});

describe('RBAC Multi-Admin Role Service & Ownership Policies', () => {
  it('returns Super Admin profile when running in Mock Mode (db === null)', async () => {
    const users = await getUsers();
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe(SUPER_ADMIN_EMAIL);
    expect(users[0].role).toBe('admin');
    expect(users[0].isSuperAdmin).toBe(true);
    expect(users[0].canEdit).toBe(true);
  });

  it('prevents non-Super-Admin from promoting or demoting roles and protects Super Admin', async () => {
    await expect(
      updateUserRole('uid-1', 'admin', 'docente@escola.edu.br', 'delegated-admin@escola.edu.br')
    ).rejects.toThrow(/Super Admin/i);

    await expect(
      updateUserRole('super-uid', 'user', SUPER_ADMIN_EMAIL, SUPER_ADMIN_EMAIL)
    ).rejects.toThrow(/imutável/i);

    // Super Admin promoting a normal user succeeds without error in mock mode
    await expect(
      updateUserRole('uid-1', 'admin', 'docente@escola.edu.br', SUPER_ADMIN_EMAIL)
    ).resolves.toBeUndefined();
  });

  it('builds multi-platform approval links with normalized Brazilian WhatsApp number', () => {
    const channels = buildApprovalNotificationChannels({
      uid: 'doc-1',
      email: 'carlos@escola.edu.br',
      name: 'Prof. Carlos',
      phone: '(11) 98888-7777',
      department: 'Automação',
      role: 'user',
      status: 'approved',
      canEdit: true,
    });

    expect(channels.hasPhone).toBe(true);
    expect(channels.whatsappUrl).toContain('https://wa.me/5511988887777?text=');
    expect(channels.smsUrl).toContain('sms:+5511988887777?body=');
    expect(channels.telUrl).toBe('tel:+5511988887777');
    expect(channels.mailtoUrl).toContain('mailto:carlos@escola.edu.br');
    expect(channels.message).toContain('Docente Aprovado');
  });

  it('builds pre-registration mailto addressed to the Super Admin', () => {
    const link = buildPreRegistrationMailtoForAdmin({
      name: 'Profa. Ana',
      email: 'ana@escola.edu.br',
      phone: '11999990000',
      department: 'TI',
    });

    expect(link.startsWith(`mailto:${SUPER_ADMIN_EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(link)).toContain('Profa. Ana');
    expect(decodeURIComponent(link)).toContain('ana@escola.edu.br');
  });

  it('enforces ownership boundaries: users edit only their own plans; admins edit everything', () => {
    const planOwnedByTeacherA = {
      createdByUid: 'uid-a',
      createdByEmail: 'a@escola.edu.br',
      editAuthorized: false,
    };

    // Super Admin and Delegated Admin can view and edit any teacher's plan
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: true,
        uid: 'delegated-admin-uid',
        email: 'coord@escola.edu.br',
      })
    ).toBe(true);
    expect(
      canUserEditPlan(planOwnedByTeacherA, {
        isAdmin: true,
        uid: 'delegated-admin-uid',
        email: 'coord@escola.edu.br',
      })
    ).toBe(true);

    // Teacher A can view and edit their OWN plan without needing extra admin unlock
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-a',
        email: 'a@escola.edu.br',
      })
    ).toBe(true);
    expect(
      canUserEditPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-a',
        email: 'a@escola.edu.br',
      })
    ).toBe(true);

    // Teacher B CANNOT view or edit Teacher A's plan
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-b',
        email: 'b@escola.edu.br',
      })
    ).toBe(false);
    expect(
      canUserEditPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-b',
        email: 'b@escola.edu.br',
      })
    ).toBe(false);
  });
});
