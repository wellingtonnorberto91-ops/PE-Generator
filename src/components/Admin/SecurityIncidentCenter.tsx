import { useEffect, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  SearchCheck,
  RotateCcw,
  Ban,
  Trash2,
  MessageCircle,
  Mail,
  FlaskConical,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  analyzeContentSafety,
  buildIncidentAlertLinks,
  resolveSecurityIncident,
  runDatabaseSecurityAudit,
  subscribeToSecurityIncidents,
  type AuditScanSummary,
} from '../../services/contentModeration';
import { updateUserPermissions } from '../../services/roleService';
import { showToast } from '../ui/toastBus';
import type { ModerationFinding, SecurityIncident } from '../../types';

interface Props {
  adminEmail: string;
  onUserStatusChanged?: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  xss_injection: 'XSS / Script Malicioso',
  code_injection: 'Injeção de Código / SQL',
  phishing_malware: 'Phishing / Malware',
  prompt_injection: 'Prompt Injection / Exfiltração',
  abuse_harassment: 'Abuso / Ameaça Grave',
  inappropriate_content: 'Conteúdo Impróprio',
  clean: 'Seguro',
};

const SEVERITY_BADGE: Record<string, string> = {
  critical: 'bg-primary text-on-primary',
  high: 'bg-error-container text-on-error-container',
  medium: 'bg-tertiary-fixed text-on-tertiary-fixed',
  low: 'bg-surface-container text-on-surface-variant',
  none: 'bg-emerald-50 text-emerald-700',
};

export function SecurityIncidentCenter({ adminEmail, onUserStatusChanged }: Props) {
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  // Auditoria sob demanda da base
  const [auditing, setAuditing] = useState(false);
  const [auditSummary, setAuditSummary] = useState<AuditScanSummary | null>(null);

  // Simulador seguro de teste da Sentinela
  const [testText, setTestText] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ModerationFinding | null>(null);

  useEffect(() => {
    const unsub = subscribeToSecurityIncidents(setIncidents);
    return () => unsub();
  }, []);

  const openIncidents = incidents.filter((i) => i.status === 'open');
  const resolvedIncidents = incidents.filter((i) => i.status !== 'open');

  const handleResolve = async (
    incident: SecurityIncident,
    action: 'reactivate' | 'block' | 'delete'
  ) => {
    if (
      action === 'delete' &&
      !window.confirm(
        `Confirma a exclusão definitiva do perfil de ${incident.userName} (${incident.userEmail})?`
      )
    ) {
      return;
    }

    setBusyId(incident.id);
    try {
      await resolveSecurityIncident(incident, action, adminEmail);
      const actionMsg =
        action === 'reactivate'
          ? `Perfil de ${incident.userEmail} reativado (falso positivo resolvido).`
          : action === 'block'
            ? `Perfil de ${incident.userEmail} mantido bloqueado definitivamente.`
            : `Perfil de ${incident.userEmail} excluído do sistema.`;
      showToast(actionMsg, action === 'reactivate' ? 'success' : 'info');
      onUserStatusChanged?.();
    } catch (err) {
      console.error(err);
      showToast('Erro ao aplicar ação no incidente de segurança.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    try {
      const result = await runDatabaseSecurityAudit();
      setAuditSummary(result);
      showToast(
        result.flaggedCount > 0
          ? `Varredura concluída: ${result.flaggedCount} registro(s) suspeito(s) encontrado(s)!`
          : `Varredura concluída: ${result.scannedDocuments} documento(s) analisado(s), nenhum risco encontrado.`,
        result.flaggedCount > 0 ? 'error' : 'success'
      );
    } catch (err) {
      console.error(err);
      showToast('Erro ao executar varredura de segurança.', 'error');
    } finally {
      setAuditing(false);
    }
  };

  const handleSuspendFromAudit = async (ownerUid: string, ownerEmail: string, reason: string) => {
    if (!ownerUid) return;
    try {
      await updateUserPermissions(ownerUid, {
        status: 'suspended',
        canEdit: false,
        suspensionReason: `Auditoria Admin: ${reason}`,
      });
      showToast(`Perfil ${ownerEmail} suspenso para análise!`, 'info');
      onUserStatusChanged?.();
    } catch (err) {
      console.error(err);
      showToast('Não foi possível suspender este usuário (verifique permissões).', 'error');
    }
  };

  const handleTestSentinel = async () => {
    if (!testText.trim()) return;
    setTesting(true);
    try {
      const finding = await analyzeContentSafety(testText, 'Simulador Admin', {
        useAiVerification: true,
        forceAiCheck: true,
      });
      setTestResult(finding);
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden border border-outline-variant/30">
      {/* Header */}
      <div className="p-space-lg border-b border-outline-variant/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-label-sm uppercase tracking-wider font-bold ${
                openIncidents.length > 0
                  ? 'bg-primary text-on-primary'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {openIncidents.length > 0 ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
              Sentinela de Segurança • Motor Híbrido
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm">
              {openIncidents.length} incidente(s) pendente(s)
            </span>
          </div>
          <h2 className="font-headline-sm text-on-surface">
            Central de Moderação, Conteúdo Malicioso &amp; Suspensões
          </h2>
          <p className="font-body-sm text-secondary max-w-2xl">
            Detecta automaticamente XSS, injeção de código, links maliciosos, prompt injection e abuso grave com confirmação contextual por IA (Gemini Evergreen), suspendendo o autor na hora para sua análise.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={auditing}
            className="h-9 px-3.5 rounded-lg bg-inverse-surface hover:bg-on-surface text-inverse-on-surface font-label-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <SearchCheck size={14} />
            {auditing ? 'Varrendo Base...' : 'Varrer Base Agora'}
          </button>
          {resolvedIncidents.length > 0 && (
            <button
              type="button"
              onClick={() => setShowResolved((prev) => !prev)}
              className="h-9 px-3.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm cursor-pointer"
            >
              {showResolved
                ? 'Ocultar Histórico'
                : `Histórico (${resolvedIncidents.length})`}
            </button>
          )}
        </div>
      </div>

      <div className="p-space-lg space-y-5">
        {/* Lista de Incidentes Abertos */}
        {openIncidents.length === 0 ? (
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center gap-3 text-emerald-900">
            <CheckCircle2 size={20} className="text-emerald-700 shrink-0" />
            <div className="font-body-sm">
              <strong className="font-semibold">Nenhum incidente em aberto.</strong> A Sentinela está monitorando todos os formulários, dossiês, planos e prompts de IA em tempo real.
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <h3 className="font-label-md text-primary uppercase tracking-wider font-bold flex items-center gap-1.5">
              <AlertTriangle size={15} />
              Alertas Ativos — Perfis Suspensos Aguardando Decisão ({openIncidents.length})
            </h3>
            {openIncidents.map((inc) => {
              const links = buildIncidentAlertLinks(inc);
              const isBusy = busyId === inc.id;
              return (
                <div
                  key={inc.id}
                  className="p-4 rounded-xl bg-error-container/35 border border-primary/30 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded font-label-sm font-bold uppercase ${
                            SEVERITY_BADGE[inc.severity] || SEVERITY_BADGE.high
                          }`}
                        >
                          {inc.severity}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-container-lowest text-on-surface font-label-sm font-semibold">
                          {CATEGORY_LABELS[inc.category] || inc.category}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-container text-secondary font-label-sm">
                          Origem: {inc.source}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-container text-secondary font-label-sm">
                          {inc.detectorLayer === 'hybrid_ai' ? 'IA Híbrida + Heurística' : 'Heurística Instantânea'}
                        </span>
                      </div>
                      <p className="font-label-md text-on-surface font-bold">
                        {inc.userName}{' '}
                        <span className="font-mono font-normal text-secondary">
                          ({inc.userEmail})
                        </span>
                      </p>
                      <p className="font-body-sm text-on-surface">{inc.reason}</p>
                    </div>

                    <span className="font-label-sm text-secondary whitespace-nowrap">
                      {new Date(inc.createdAt).toLocaleString('pt-BR')}
                    </span>
                  </div>

                  {/* Trecho capturado (renderizado como texto escapado seguro — zero risco de XSS) */}
                  <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg p-2.5">
                    <span className="block font-label-sm text-secondary uppercase mb-1">
                      Trecho Bloqueado (texto seguro sanitizado):
                    </span>
                    <code className="block font-mono text-xs text-on-surface break-all whitespace-pre-wrap">
                      {inc.excerpt || '(vazio)'}
                    </code>
                  </div>

                  {/* Ações do Admin */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolve(inc, 'reactivate')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-label-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw size={13} />
                        Reativar Conta (Falso Positivo)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolve(inc, 'block')}
                        className="px-3 py-1.5 rounded-lg bg-tertiary-fixed hover:opacity-90 text-on-tertiary-fixed font-label-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Ban size={13} />
                        Bloquear Definitivamente
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolve(inc, 'delete')}
                        className="px-3 py-1.5 rounded-lg bg-primary hover:opacity-90 text-on-primary font-label-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                        Excluir Conta
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <a
                        href={links.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                        title="Encaminhar alerta por WhatsApp"
                      >
                        <MessageCircle size={14} />
                      </a>
                      <a
                        href={links.mailtoUrl}
                        className="p-1.5 rounded-lg bg-primary-fixed hover:opacity-90 text-primary"
                        title="Encaminhar alerta por E-mail"
                      >
                        <Mail size={14} />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Resultado da Varredura sob Demanda */}
        {auditSummary && (
          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label-md font-bold text-on-surface">
                Resultado da Varredura na Base ({auditSummary.scannedDocuments} docs verificados)
              </span>
              <span
                className={`px-2 py-0.5 rounded font-label-sm font-bold ${
                  auditSummary.flaggedCount > 0
                    ? 'bg-primary text-on-primary'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {auditSummary.flaggedCount} suspeito(s)
              </span>
            </div>
            {auditSummary.flaggedItems.length > 0 && (
              <div className="space-y-2">
                {auditSummary.flaggedItems.map((item) => (
                  <div
                    key={`${item.collection}-${item.docId}`}
                    className="p-3 rounded-lg bg-surface-container-lowest border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-label-sm font-bold text-on-surface">
                        {item.collection}/{item.docId} • Autor: {item.ownerEmail}
                      </p>
                      <p className="font-body-sm text-primary">{item.finding.reason}</p>
                      <code className="block text-xs font-mono text-secondary truncate">
                        {item.excerpt}
                      </code>
                    </div>
                    {item.ownerUid && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSuspendFromAudit(item.ownerUid, item.ownerEmail, item.finding.reason)
                        }
                        className="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-sm font-semibold shrink-0 cursor-pointer"
                      >
                        Suspender Autor
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Simulador Seguro da Sentinela */}
        <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/25 space-y-2.5">
          <div className="flex items-center gap-1.5 font-label-sm uppercase tracking-wider text-secondary font-bold">
            <FlaskConical size={14} className="text-tertiary" />
            Testar Detector Híbrido (Simulação segura — não suspende sua conta Admin)
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              placeholder='Ex: <script>alert(1)</script> ou "Aula de segurança do trabalho NR-10"'
              className="flex-1 h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-body-sm text-on-surface focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={handleTestSentinel}
              disabled={testing || !testText.trim()}
              className="h-9 px-4 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-sm font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {testing ? 'Analisando...' : 'Analisar Texto'}
            </button>
          </div>
          {testResult && (
            <div
              className={`p-3 rounded-lg font-body-sm flex items-start justify-between gap-3 ${
                testResult.isMalicious
                  ? 'bg-error-container text-on-error-container'
                  : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              }`}
            >
              <div>
                <strong>
                  {testResult.isMalicious
                    ? `BLOQUEARIA & SUSPENDERIA (${CATEGORY_LABELS[testResult.category] || testResult.category} • ${testResult.severity.toUpperCase()})`
                    : testResult.educationalFalsePositive
                      ? 'LIBERADO (Falso positivo educacional validado pela IA)'
                      : 'LIBERADO (Conteúdo seguro)'}
                </strong>
                <p className="text-xs mt-0.5">{testResult.reason}</p>
              </div>
              <span className="font-label-sm whitespace-nowrap opacity-80">
                {testResult.detectorLayer === 'hybrid_ai' ? 'IA + Heurística' : 'Heurística'}
              </span>
            </div>
          )}
        </div>

        {/* Histórico de Incidentes Resolvidos */}
        {showResolved && resolvedIncidents.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-outline-variant/25">
            <h3 className="font-label-sm uppercase tracking-wider text-secondary font-bold">
              Histórico de Incidentes Resolvidos
            </h3>
            <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/25 overflow-hidden">
              {resolvedIncidents.slice(0, 10).map((inc) => (
                <div
                  key={inc.id}
                  className="p-3 bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-body-sm"
                >
                  <div>
                    <span className="font-semibold text-on-surface">{inc.userEmail}</span>{' '}
                    <span className="text-secondary">
                      • {CATEGORY_LABELS[inc.category] || inc.category} ({inc.source})
                    </span>
                    <p className="text-xs text-secondary">{inc.reason}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface font-label-sm">
                      {inc.status === 'resolved_reactivated'
                        ? 'Reativado'
                        : inc.status === 'resolved_blocked'
                          ? 'Bloqueado'
                          : 'Excluído'}
                    </span>
                    {inc.resolvedByEmail && (
                      <p className="text-[11px] text-secondary mt-0.5">
                        por {inc.resolvedByEmail}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
