export type ModerationCategory =
  | 'xss_injection'
  | 'code_injection'
  | 'phishing_malware'
  | 'prompt_injection'
  | 'abuse_harassment'
  | 'inappropriate_content'
  | 'clean';

export type ModerationSeverity = 'none' | 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
  | 'open'
  | 'resolved_reactivated'
  | 'resolved_blocked'
  | 'resolved_deleted';

export interface ModerationFinding {
  isMalicious: boolean;
  severity: ModerationSeverity;
  category: ModerationCategory;
  reason: string;
  matchedSignals: string[];
  detectorLayer: 'deterministic' | 'hybrid_ai';
  confidence: number;
  educationalFalsePositive?: boolean;
}

export interface SecurityIncident {
  id: string;
  userUid: string;
  userEmail: string;
  userName: string;
  source: string;
  category: ModerationCategory;
  severity: ModerationSeverity;
  reason: string;
  excerpt: string;
  matchedSignals: string[];
  detectorLayer: 'deterministic' | 'hybrid_ai';
  status: IncidentStatus;
  createdAt: string;
  resolvedAt?: string;
  resolvedByEmail?: string;
  resolutionNotes?: string;
}
