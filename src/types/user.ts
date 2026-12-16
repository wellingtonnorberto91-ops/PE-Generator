export type UserRole = 'admin' | 'user';
export type UserApprovalStatus = 'pending' | 'approved' | 'suspended' | 'blocked';

export interface UserAccessProfile {
  uid: string;
  email: string;
  name?: string;
  phone?: string;
  department?: string;
  role: UserRole;
  status: UserApprovalStatus;
  canEdit: boolean;
  isSuperAdmin?: boolean;
  createdAt?: string;
  approvedAt?: string;
  suspendedAt?: string;
  suspensionReason?: string;
  lastIncidentId?: string;
}

export type UserProfile = UserAccessProfile;

export interface ManagedUser extends UserAccessProfile {
  uid: string;
}
