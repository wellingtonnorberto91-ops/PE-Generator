import {
  collection,
  getDocs,
  query,
  where,
  type QueryConstraint,
  type DocumentData,
} from 'firebase/firestore';
import { db, isFirestoreReady } from '../firebase/config';

export interface AccessScope {
  isAdmin: boolean;
  uid: string;
  email?: string;
}

/**
 * Builds a Firestore query strictly aligned with `firestore.rules`.
 * Non-admin users ALWAYS include `where('createdByUid', '==', access.uid)` so Firestore
 * never rejects the query with `permission-denied`.
 */
export function buildScopedQuery(
  collectionName: string,
  access: AccessScope,
  extraConstraints: QueryConstraint[] = []
) {
  if (!isFirestoreReady() || !db) return null;
  const colRef = collection(db, collectionName);
  if (access.isAdmin) {
    return extraConstraints.length > 0 ? query(colRef, ...extraConstraints) : query(colRef);
  }
  if (!access.uid) return null;
  return query(colRef, where('createdByUid', '==', access.uid), ...extraConstraints);
}

/**
 * Fetches documents from a collection respecting RBAC ownership and safe Mock Mode.
 */
export async function fetchScopedDocs<T = DocumentData>(
  collectionName: string,
  access: AccessScope,
  extraConstraints: QueryConstraint[] = []
): Promise<Array<T & { id: string }>> {
  const q = buildScopedQuery(collectionName, access, extraConstraints);
  if (!q) return [];
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
}

/**
 * Stamps ownership fields on Firestore writes so documents satisfy RBAC security rules.
 */
export function withOwnerMetadata<T extends Record<string, unknown>>(
  data: T,
  access: AccessScope
): T & { createdByUid: string; createdByEmail: string } {
  return {
    ...data,
    createdByUid: (data.createdByUid as string) || access.uid,
    createdByEmail: (data.createdByEmail as string) || access.email || '',
  };
}
