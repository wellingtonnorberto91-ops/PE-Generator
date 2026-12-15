export type UserRole = 'admin' | 'user';
export type UserApprovalStatus = 'pending' | 'approved' | 'blocked';

export interface UserAccessProfile {
  uid: string;
  email: string;
  name?: string;
  phone?: string;
  department?: string;
  role: UserRole;
  status: UserApprovalStatus;
  canEdit: boolean;
  createdAt?: string;
  approvedAt?: string;
}

export type UserProfile = UserAccessProfile;

export interface ManagedUser extends UserAccessProfile {
  uid: string;
}
