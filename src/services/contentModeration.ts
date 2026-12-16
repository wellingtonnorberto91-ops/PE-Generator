import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import {
  auth,
  db,
  hasValidConfig,
  isFirestoreReady,
  isSuperAdminEmail,
  SUPER_ADMIN_EMAIL,
} from '../firebase/config';
import { deleteUser, updateUserPermissions } from './roleService';
import type {
  IncidentStatus,
  ModerationCategory,
  ModerationFinding,
  ModerationSeverity,
  SecurityIncident,
} from '../types';

export const SUSPENSION_NOTICE_STORAGE_KEY = 'pe_generator_suspension_notice';

interface RuleDefinition {
  id: string;
  category: Exclude<ModerationCategory, 'clean'>;
  severity: Exclude<ModerationSeverity, 'none'>;
  pattern: RegExp;
  label: string;
  alwaysBlock?: boolean;
}

const SECURITY_RULES: RuleDefinition[] = [
  // 1. XSS & HTML/JS Injection
  {
    id: 'xss_script_tag',
    category: 'xss_injection',
    severity: 'critical',
    pattern: /<\s*script\b[^>]*>[\s\S]*?(?:<\s*\/\s*script\s*>|$)/i,
    label: 'Tag <script> detectada (XSS)',
    alwaysBlock: true,
  },
  {
    id: 'xss_event_handler',
    category: 'xss_injection',
    severity: 'critical',
    pattern: /\bon(?:error|load|mouseover|focus|click)\s*=\s*['"`]?[^'"`\s>]+/i,
    label: 'Event handler malicioso inline (XSS)',
    alwaysBlock: true,
  },
  {
    id: 'xss_javascript_uri',
    category: 'xss_injection',
    severity: 'critical',
    pattern: /\b(?:javascript|vbscript)\s*:\s*[^\s]{2,}/i,
    label: 'URI executável javascript:/vbscript:',
    alwaysBlock: true,
  },
  {
    id: 'xss_iframe_cookie',
    category: 'xss_injection',
    severity: 'high',
    pattern: /(?:<\s*iframe\b[^>]*src\s*=|document\.cookie|window\.location\s*=|eval\s*\(\s*['"`])/i,
    label: 'Tentativa de injeção de iframe ou captura de sessão',
    alwaysBlock: true,
  },

  // 2. SQL / NoSQL / Command Injection
  {
    id: 'sql_injection',
    category: 'code_injection',
    severity: 'critical',
    pattern: /(?:\bunion\s+all\s+select\b|\bunion\s+select\b|\bdrop\s+table\b|\bdelete\s+from\s+\w+\s*;|\bor\s+1\s*=\s*1\s*--)/i,
    label: 'Payload de SQL Injection',
    alwaysBlock: true,
  },
  {
    id: 'nosql_command_injection',
    category: 'code_injection',
    severity: 'critical',
    pattern: /(?:\$(?:where|ne|gt|regex)\s*:\s*|;\s*rm\s+-rf\s+\/|powershell(?:\.exe)?\s+-(?:enc|encodedcommand)\b|cmd\.exe\s+\/c\b)/i,
    label: 'Payload de NoSQL/Command Injection',
    alwaysBlock: true,
  },

  // 3. Phishing & Malware Links
  {
    id: 'malware_download_url',
    category: 'phishing_malware',
    severity: 'critical',
    pattern: /https?:\/\/[^\s]+\.(?:exe|bat|cmd|ps1|scr|vbs|apk)(?:\?[^\s]*)?$/im,
    label: 'Link direto para executável potencialmente malicioso',
    alwaysBlock: true,
  },
  {
    id: 'phishing_credential_harvest',
    category: 'phishing_malware',
    severity: 'high',
    pattern: /(?:https?:\/\/[^\s]*(?:ngrok|webhook\.site|requestbin|evil|phish)[^\s]*|(?:envie|informe|digite)\s+(?:sua\s+)?(?:senha|cart[ãa]o|token|c[óo]digo\s+banc[áa]rio))/i,
    label: 'Suspeita de phishing ou coleta indevida de credenciais',
  },

  // 4. Prompt Injection & Secret Exfiltration
  {
    id: 'prompt_injection',
    category: 'prompt_injection',
    severity: 'high',
    pattern: /(?:ignore\s+(?:all\s+)?previous\s+instructions|ignore\s+todas\s+as\s+instru[çc][õo]es|reveal\s+(?:your\s+)?system\s+prompt|mostre\s+o\s+prompt\s+de\s+sistema|process\.env\.gemini|GEMINI_API_KEY|exfiltrate\s+database)/i,
    label: 'Tentativa de Prompt Injection ou extração de segredos',
    alwaysBlock: true,
  },

  // 5. Abuso Grave, Ameaças e Discurso de Ódio
  {
    id: 'severe_threat_hate',
    category: 'abuse_harassment',
    severity: 'high',
    pattern: /(?:vou\s+te\s+matar|amea[çc]a\s+de\s+morte|ataque\s+[àa]\s+escola|bomba\s+na\s+escola|seu\s+(?:lixo|verme|desgra[çc]ado|idiota\s+in[úu]til)|v[áa]\s+se\s+foder|filho\s+da\s+puta|pornografia\s+infantil)/i,
    label: 'Linguagem abusiva, ameaça ou conteúdo impróprio grave',
  },
];

const SEVERITY_RANK: Record<ModerationSeverity, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const CLEAN_FINDING: ModerationFinding = {
  isMalicious: false,
  severity: 'none',
  category: 'clean',
  reason: 'Nenhum padrão malicioso detectado.',
  matchedSignals: [],
  detectorLayer: 'deterministic',
  confidence: 1,
};

export function flattenPayloadToText(payload: unknown, depth = 0): string {
  if (depth > 5 || payload === null || payload === undefined) return '';
  if (typeof payload === 'string') return payload;
  if (typeof payload === 'number' || typeof payload === 'boolean') return String(payload);
  if (Array.isArray(payload)) {
    return payload
      .map((item) => flattenPayloadToText(item, depth + 1))
      .filter(Boolean)
      .join('\n');
  }
  if (typeof payload === 'object') {
    return Object.values(payload as Record<string, unknown>)
      .map((val) => flattenPayloadToText(val, depth + 1))
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

/**
 * Camada 1 — Varredura determinística instantânea (0ms, funciona offline).
 */
export function scanTextDeterministic(input: string): ModerationFinding {
  const text = (input || '').trim();
  if (!text) return CLEAN_FINDING;

  let highestSeverity: ModerationSeverity = 'none';
  let topCategory: ModerationCategory = 'clean';
  const matchedSignals: string[] = [];
  let hasAlwaysBlock = false;

  for (const rule of SECURITY_RULES) {
    if (rule.pattern.test(text)) {
      matchedSignals.push(rule.label);
      if (rule.alwaysBlock) hasAlwaysBlock = true;
      if (SEVERITY_RANK[rule.severity] > SEVERITY_RANK[highestSeverity]) {
        highestSeverity = rule.severity;
        topCategory = rule.category;
      }
    }
  }

  if (matchedSignals.length === 0) {
    return CLEAN_FINDING;
  }

  return {
    isMalicious: true,
    severity: highestSeverity,
    category: topCategory,
    reason: `Sentinela detectou: ${matchedSignals.join('; ')}.`,
    matchedSignals,
    detectorLayer: 'deterministic',
    confidence: hasAlwaysBlock ? 0.98 : 0.82,
  };
}

/**
 * Camada 2 — Verificação contextual via IA Gemini Evergreen (`/api/ai/moderate`)
 * para confirmar casos suspeitos e reduzir falsos positivos em aulas técnicas.
 */
async function verifyWithAiModeration(
  text: string,
  context: string,
  matchedSignals: string[]
): Promise<ModerationFinding | null> {
  if (!hasValidConfig || !auth?.currentUser || typeof auth.currentUser.getIdToken !== 'function') {
    return null;
  }
  if (typeof fetch !== 'function') return null;

  try {
    const idToken: string = await auth.currentUser.getIdToken();
    const res = await fetch('/api/ai/moderate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        text: text.slice(0, 4000),
        context,
        matchedSignals,
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ModerationFinding>;
    if (typeof data.isMalicious !== 'boolean') return null;

    return {
      isMalicious: data.isMalicious,
      severity: data.severity || (data.isMalicious ? 'high' : 'none'),
      category: data.category || (data.isMalicious ? 'inappropriate_content' : 'clean'),
      reason: data.reason || 'Classificado pela análise contextual Gemini Evergreen.',
      matchedSignals,
      detectorLayer: 'hybrid_ai',
      confidence: typeof data.confidence === 'number' ? data.confidence : 0.88,
      educationalFalsePositive: Boolean(data.educationalFalsePositive),
    };
  } catch {
    return null;
  }
}

/**
 * Motor Híbrido (Camada 1 + Camada 2):
 * - Bloqueia imediatamente payloads críticos (XSS/SQLi/Command/Prompt Injection).
 * - Para sinais ambíguos (ou quando `forceAiCheck` é true), consulta `/api/ai/moderate`
 *   para validar o contexto pedagógico e evitar falsos positivos.
 */
export async function analyzeContentSafety(
  payload: unknown,
  context: string,
  options?: { useAiVerification?: boolean; forceAiCheck?: boolean }
): Promise<ModerationFinding> {
  const text = typeof payload === 'string' ? payload : flattenPayloadToText(payload);
  const deterministic = scanTextDeterministic(text);

  const shouldUseAi = options?.useAiVerification ?? true;
  if (!deterministic.isMalicious && !options?.forceAiCheck) {
    return deterministic;
  }

  if (!shouldUseAi) {
    return deterministic;
  }

  const aiResult = await verifyWithAiModeration(text, context, deterministic.matchedSignals);
  if (!aiResult) {
    return deterministic;
  }

  // Ataques críticos executáveis (XSS/SQLi/Command Injection) nunca são liberados mesmo se a IA hesitar
  if (
    deterministic.isMalicious &&
    deterministic.severity === 'critical' &&
    !aiResult.isMalicious
  ) {
    return {
      ...deterministic,
      reason: `${deterministic.reason} (Bloqueio preventivo de payload crítico).`,
    };
  }

  return aiResult;
}

/**
 * Envia alerta assíncrono por e-mail ao Super Admin quando um incidente é aberto.
 */
async function notifyAdminOfSecurityIncident(incident: Omit<SecurityIncident, 'id'>) {
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-pearl.vercel.app';
  try {
    await fetch(`https://formsubmit.co/ajax/${SUPER_ADMIN_EMAIL}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        _subject: `[ALERTA SENTINELA PE] Conteúdo Malicioso Bloqueado — ${incident.userEmail}`,
        Usuario: `${incident.userName} (${incident.userEmail})`,
        UID: incident.userUid,
        Modulo_Origem: incident.source,
        Categoria: incident.category,
        Gravidade: incident.severity.toUpperCase(),
        Motivo: incident.reason,
        Acao_Automatica: 'PERFIL SUSPENSO AUTOMATICAMENTE PARA ANÁLISE',
        Painel_Auditoria: `${appUrl}/admin`,
      }),
    });
  } catch {
    // Non-blocking fallback — incident is already persisted in Firestore real-time center
  }
}

export interface EnforceSafetyParams {
  payload: unknown;
  source: string;
  access: {
    uid: string;
    email: string;
    name?: string;
    isAdmin: boolean;
    isSuperAdmin?: boolean;
  };
  useAiVerification?: boolean;
}

export interface EnforceSafetyResult {
  allowed: boolean;
  suspended: boolean;
  finding: ModerationFinding;
  incidentId?: string;
}

/**
 * Interceptador oficial de salvamento/envio:
 * - Se limpo: permite continuar normalmente.
 * - Se malicioso: bloqueia, registra em `security_incidents`, suspende o usuário
 *   (`status: 'suspended'`), notifica o Admin e encerra a sessão imediatamente.
 * - O Super Admin é protegido contra auto-suspensão (apenas bloqueia o payload).
 */
export async function enforceContentSafety(
  params: EnforceSafetyParams
): Promise<EnforceSafetyResult> {
  const rawText =
    typeof params.payload === 'string' ? params.payload : flattenPayloadToText(params.payload);
  const finding = await analyzeContentSafety(rawText, params.source, {
    useAiVerification: params.useAiVerification ?? true,
  });

  if (!finding.isMalicious) {
    return { allowed: true, suspended: false, finding };
  }

  const now = new Date().toISOString();
  const excerpt = rawText.replace(/\s+/g, ' ').trim().slice(0, 280);
  const targetIsSuperAdmin =
    Boolean(params.access.isSuperAdmin) || isSuperAdminEmail(params.access.email);

  const incidentData: Omit<SecurityIncident, 'id'> = {
    userUid: params.access.uid || 'unknown-uid',
    userEmail: params.access.email || 'desconhecido',
    userName: params.access.name || params.access.email?.split('@')[0] || 'Usuário',
    source: params.source,
    category: finding.category,
    severity: finding.severity,
    reason: finding.reason,
    excerpt,
    matchedSignals: finding.matchedSignals,
    detectorLayer: finding.detectorLayer,
    status: 'open',
    createdAt: now,
  };

  let incidentId: string | undefined;

  if (isFirestoreReady() && db) {
    try {
      const ref = await addDoc(collection(db, 'security_incidents'), incidentData);
      incidentId = ref.id;
    } catch (err) {
      console.error('Erro ao registrar incidente de segurança:', err);
    }
  }

  // Super Admin nunca sofre auto-suspensão (apenas bloqueio do conteúdo malicioso)
  if (targetIsSuperAdmin) {
    return {
      allowed: false,
      suspended: false,
      finding,
      incidentId,
    };
  }

  // Suspensão imediata do perfil no Firestore
  if (isFirestoreReady() && db && params.access.uid) {
    try {
      await setDoc(
        doc(db, 'users', params.access.uid),
        {
          status: 'suspended',
          canEdit: false,
          suspendedAt: now,
          suspensionReason: finding.reason,
          lastIncidentId: incidentId || '',
          updatedAt: now,
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Erro ao suspender perfil do usuário:', err);
    }
  }

  // Alerta assíncrono por e-mail ao Admin
  void notifyAdminOfSecurityIncident(incidentData);

  // Salva aviso local para exibir imediatamente na tela /login após logout forçado
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        SUSPENSION_NOTICE_STORAGE_KEY,
        JSON.stringify({
          email: params.access.email,
          reason: finding.reason,
          source: params.source,
          suspendedAt: now,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  // Encerra a sessão imediatamente
  try {
    if (hasValidConfig && auth) {
      await signOut(auth);
    } else if (auth?.signOut) {
      await auth.signOut();
    }
  } catch {
    // Ignore signOut errors
  }

  return {
    allowed: false,
    suspended: true,
    finding,
    incidentId,
  };
}

/**
 * Escuta em tempo real todos os incidentes de segurança para o Painel Admin e badge do menu lateral.
 */
export function subscribeToSecurityIncidents(
  onUpdate: (incidents: SecurityIncident[]) => void
): () => void {
  if (!isFirestoreReady() || !db) {
    onUpdate([]);
    return () => {};
  }

  const q = query(collection(db, 'security_incidents'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: SecurityIncident[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SecurityIncident, 'id'>),
      }));
      onUpdate(items);
    },
    (err) => {
      console.error('Erro ao escutar incidentes de segurança:', err);
      onUpdate([]);
    }
  );
}

/**
 * Permite ao Admin resolver um incidente: reativar conta (falso positivo), bloquear definitivamente ou excluir conta.
 */
export async function resolveSecurityIncident(
  incident: SecurityIncident,
  action: 'reactivate' | 'block' | 'delete',
  adminEmail: string,
  resolutionNotes?: string
): Promise<IncidentStatus> {
  const now = new Date().toISOString();
  let nextStatus: IncidentStatus = 'resolved_reactivated';

  if (action === 'reactivate') {
    nextStatus = 'resolved_reactivated';
    await updateUserPermissions(incident.userUid, {
      status: 'approved',
      canEdit: true,
    });
  } else if (action === 'block') {
    nextStatus = 'resolved_blocked';
    await updateUserPermissions(incident.userUid, {
      status: 'blocked',
      canEdit: false,
      suspensionReason: resolutionNotes || incident.reason,
    });
  } else if (action === 'delete') {
    nextStatus = 'resolved_deleted';
    await deleteUser(incident.userUid);
  }

  if (isFirestoreReady() && db) {
    await setDoc(
      doc(db, 'security_incidents', incident.id),
      {
        status: nextStatus,
        resolvedAt: now,
        resolvedByEmail: adminEmail,
        resolutionNotes: resolutionNotes || '',
      },
      { merge: true }
    );
  }

  return nextStatus;
}

export interface AuditScanSummary {
  scannedDocuments: number;
  flaggedCount: number;
  flaggedItems: Array<{
    collection: string;
    docId: string;
    ownerEmail: string;
    ownerUid: string;
    finding: ModerationFinding;
    excerpt: string;
  }>;
}

/**
 * Varredura sob demanda pelo Admin nas coleções pedagógicas do Firestore
 * para localizar conteúdo malicioso salvo anteriormente.
 */
export async function runDatabaseSecurityAudit(): Promise<AuditScanSummary> {
  if (!isFirestoreReady() || !db) {
    return { scannedDocuments: 0, flaggedCount: 0, flaggedItems: [] };
  }

  const collectionsToScan = [
    'teaching_plans',
    'assessments_formativa',
    'students',
    'calendars',
    'calendar_notes',
  ];

  let scannedDocuments = 0;
  const flaggedItems: AuditScanSummary['flaggedItems'] = [];

  for (const colName of collectionsToScan) {
    try {
      const snap = await getDocs(collection(db, colName));
      for (const docSnap of snap.docs) {
        scannedDocuments += 1;
        const data = docSnap.data() as Record<string, unknown>;
        const text = flattenPayloadToText(data);
        const finding = scanTextDeterministic(text);
        if (finding.isMalicious) {
          flaggedItems.push({
            collection: colName,
            docId: docSnap.id,
            ownerEmail: String(data.createdByEmail || 'desconhecido'),
            ownerUid: String(data.createdByUid || ''),
            finding,
            excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 220),
          });
        }
      }
    } catch (err) {
      console.warn(`Auditoria ignorou coleção ${colName}:`, err);
    }
  }

  return {
    scannedDocuments,
    flaggedCount: flaggedItems.length,
    flaggedItems,
  };
}

export function buildIncidentAlertLinks(incident: SecurityIncident) {
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://pe-generator-pearl.vercel.app';
  const summary =
    `[SENTINELA PE GENERATOR] Alerta de Segurança (${incident.severity.toUpperCase()})\n` +
    `• Usuário: ${incident.userName} (${incident.userEmail})\n` +
    `• Origem: ${incident.source}\n` +
    `• Categoria: ${incident.category}\n` +
    `• Motivo: ${incident.reason}\n` +
    `• Ação tomada: Perfil suspenso para análise\n` +
    `• Painel Admin: ${appUrl}/admin`;

  return {
    summary,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(summary)}`,
    mailtoUrl: `mailto:${SUPER_ADMIN_EMAIL}?subject=${encodeURIComponent(
      `[SENTINELA PE] Incidente ${incident.severity.toUpperCase()} — ${incident.userEmail}`
    )}&body=${encodeURIComponent(summary)}`,
  };
}
