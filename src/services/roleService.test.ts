import { describe, it, expect, vi } from 'vitest';
import {
  buildApprovalNotificationChannels,
  buildPreRegistrationMailtoForAdmin,
  getUsers,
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

describe('RBAC Role Service & Permission Policies', () => {
  it('returns sole admin profile when running in Mock Mode (db === null)', async () => {
    const users = await getUsers();
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe(SUPER_ADMIN_EMAIL);
    expect(users[0].role).toBe('admin');
    expect(users[0].canEdit).toBe(true);
  });

  it('builds multi-platform approval links with normalized Brazilian WhatsApp number', () => {
    const channels = buildApprovalNotificationChannels({
      uid: 'doc-1',
      email: 'carlos@senai.br',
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
    expect(channels.mailtoUrl).toContain('mailto:carlos@senai.br');
    expect(channels.message).toContain('Criação e Edição Autorizadas pelo Administrador');
  });

  it('builds pre-registration mailto addressed to the Sole Administrator', () => {
    const link = buildPreRegistrationMailtoForAdmin({
      name: 'Profa. Ana',
      email: 'ana@senai.br',
      phone: '11999990000',
      department: 'TI',
    });

    expect(link.startsWith(`mailto:${SUPER_ADMIN_EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(link)).toContain('Profa. Ana');
    expect(decodeURIComponent(link)).toContain('ana@senai.br');
  });

  it('enforces plan visibility and edit authorization boundaries', () => {
    const planOwnedByTeacherA = {
      createdByUid: 'uid-a',
      createdByEmail: 'a@senai.br',
      editAuthorized: false,
    };

    // Sole admin can view and edit everything
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: true,
        uid: 'admin-uid',
        email: SUPER_ADMIN_EMAIL,
      })
    ).toBe(true);
    expect(
      canUserEditPlan(planOwnedByTeacherA, {
        isAdmin: true,
        canEdit: false,
        email: SUPER_ADMIN_EMAIL,
      })
    ).toBe(true);

    // Owner teacher can view, but cannot edit without authorization
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-a',
        email: 'a@senai.br',
      })
    ).toBe(true);
    expect(
      canUserEditPlan(planOwnedByTeacherA, {
        isAdmin: false,
        canEdit: false,
        email: 'a@senai.br',
      })
    ).toBe(false);
    expect(
      canUserEditPlan({ editAuthorized: true }, {
        isAdmin: false,
        canEdit: false,
        email: 'a@senai.br',
      })
    ).toBe(true);

    // Other teacher cannot view Teacher A's plan
    expect(
      canUserViewPlan(planOwnedByTeacherA, {
        isAdmin: false,
        uid: 'uid-b',
        email: 'b@senai.br',
      })
    ).toBe(false);
  });
});
