import { describe, it, expect, vi, beforeEach } from 'vitest';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { buildScopedQuery, fetchScopedDocs, withOwnerMetadata } from './firestoreAccess';

const mockState = { ready: true, dbObj: { _mock: true } };

vi.mock('../firebase/config', () => ({
  get db() {
    return mockState.ready ? mockState.dbObj : null;
  },
  isFirestoreReady: () => mockState.ready,
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, name: string) => ({ __col: name })),
  where: vi.fn((field: string, op: string, val: unknown) => ({ __where: [field, op, val] })),
  orderBy: vi.fn((field: string, dir?: string) => ({ __orderBy: [field, dir] })),
  query: vi.fn((col, ...constraints) => ({ col, constraints })),
  getDocs: vi.fn(),
}));

describe('Firestore RBAC Access Helper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.ready = true;
  });

  it('does NOT add createdByUid filter for Sole Admin queries', () => {
    const q = buildScopedQuery(
      'teaching_plans',
      { isAdmin: true, uid: 'admin-uid', email: 'wellington.norberto91@gmail.com' },
      [orderBy('startDate', 'desc')]
    );

    expect(q).not.toBeNull();
    expect(collection).toHaveBeenCalledWith(mockState.dbObj, 'teaching_plans');
    expect(where).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledWith(
      { __col: 'teaching_plans' },
      { __orderBy: ['startDate', 'desc'] }
    );
  });

  it('ALWAYS prepends where(createdByUid == uid) for non-admin teachers', () => {
    const q = buildScopedQuery(
      'teaching_plans',
      { isAdmin: false, uid: 'teacher-42', email: 'docente@escola.edu.br' },
      [orderBy('startDate', 'desc')]
    );

    expect(q).not.toBeNull();
    expect(where).toHaveBeenCalledWith('createdByUid', '==', 'teacher-42');
    expect(query).toHaveBeenCalledWith(
      { __col: 'teaching_plans' },
      { __where: ['createdByUid', '==', 'teacher-42'] },
      { __orderBy: ['startDate', 'desc'] }
    );
  });

  it('returns null/empty safely in Mock Mode or when non-admin lacks uid', async () => {
    expect(buildScopedQuery('students', { isAdmin: false, uid: '' })).toBeNull();

    mockState.ready = false;
    const docs = await fetchScopedDocs('teaching_plans', { isAdmin: true, uid: 'admin-uid' });
    expect(docs).toEqual([]);
    expect(getDocs).not.toHaveBeenCalled();
  });

  it('maps fetched Firestore documents with id included', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce({
      docs: [
        { id: 'plan-1', data: () => ({ name: 'Mecatrônica 2026', createdByUid: 'teacher-42' }) },
      ],
    } as unknown as Awaited<ReturnType<typeof getDocs>>);

    const docs = await fetchScopedDocs<{ name: string; createdByUid: string }>('teaching_plans', {
      isAdmin: false,
      uid: 'teacher-42',
    });

    expect(docs).toEqual([
      { id: 'plan-1', name: 'Mecatrônica 2026', createdByUid: 'teacher-42' },
    ]);
  });

  it('stamps createdByUid and createdByEmail via withOwnerMetadata', () => {
    const stamped = withOwnerMetadata(
      { name: 'Aluno A', ra: '12345' },
      { isAdmin: false, uid: 'teacher-42', email: 'docente@escola.edu.br' }
    );

    expect(stamped).toEqual({
      name: 'Aluno A',
      ra: '12345',
      createdByUid: 'teacher-42',
      createdByEmail: 'docente@escola.edu.br',
    });
  });
});
