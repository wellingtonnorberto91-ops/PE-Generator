import { useEffect, useState } from 'react';
import {
  discoverAvailableGeminiModels,
  getAISettings,
  saveAISettings,
  testAndSyncAIEngine,
  subscribeToActiveModel,
  DEFAULT_MSEP_DIRECTIVE,
  DEFAULT_PRIMARY_MODEL,
  isLegacyGeminiModelId,
  type DiscoveredGeminiModel,
  type AISystemSettings,
} from '../../features/ai-core/gemini';
import { showToast } from '../ui/toastBus';
import { Sparkles, RefreshCw, CheckCircle2, Save, Cpu, Zap } from 'lucide-react';

export function AIGovernanceCard() {
  const [settings, setSettings] = useState<AISystemSettings>({
    selectionMode: 'auto_latest',
    preferredModel: DEFAULT_PRIMARY_MODEL,
    customMsepDirective: DEFAULT_MSEP_DIRECTIVE,
    injectLiveContext: true,
  });
  const [models, setModels] = useState<DiscoveredGeminiModel[]>([]);
  const [activeModel, setActiveModel] = useState<string>(DEFAULT_PRIMARY_MODEL);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    const unsub = subscribeToActiveModel(m => {
      if (mounted) setActiveModel(m);
    });

    Promise.all([getAISettings(true), discoverAvailableGeminiModels(false)])
      .then(([loadedSettings, catalog]) => {
        if (!mounted) return;
        const latestId = catalog[0]?.id || DEFAULT_PRIMARY_MODEL;
        const resolvedPreferred = isLegacyGeminiModelId(loadedSettings.preferredModel)
          ? latestId
          : loadedSettings.preferredModel;
        const resolvedActive = isLegacyGeminiModelId(loadedSettings.activeModel)
          ? latestId
          : loadedSettings.activeModel || latestId;
        setSettings({
          ...loadedSettings,
          preferredModel: resolvedPreferred,
          activeModel: resolvedActive,
        });
        setModels(catalog);
        setActiveModel(resolvedActive);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const handleSyncAndTest = async () => {
    setSyncing(true);
    try {
      const result = await testAndSyncAIEngine();
      setModels(result.discoveredModels);
      setActiveModel(result.activeModel);
      const updated = await getAISettings(true);
      setSettings(updated);
      showToast(
        result.status === 'online'
          ? `Sentry AI sincronizada com a API Google! Modelo ativo: ${result.activeModel} (${result.latencyMs}ms)`
          : `Catálogo sincronizado em modo simulação (${result.activeModel}).`,
        'success'
      );
    } catch (e: unknown) {
      console.error(e);
      showToast('Falha ao testar/sincronizar o motor de IA.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveGovernance = async () => {
    setSaving(true);
    try {
      const nextActive =
        settings.selectionMode === 'manual'
          ? settings.preferredModel
          : models[0]?.id || settings.preferredModel;
      const updated = await saveAISettings({
        ...settings,
        activeModel: nextActive,
        discoveredModels: models.map(m => m.id),
      });
      setSettings(updated);
      setActiveModel(nextActive);
      showToast('Governança da Sentry AI salva e propagada para todos os docentes!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Erro ao salvar configurações da IA no Firestore.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm space-y-space-md">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-outline-variant/25">
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <Sparkles size={12} />
              Motor Sentry AI Evergreen
            </span>
            <span className="px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-label-sm flex items-center gap-1">
              <CheckCircle2 size={12} />
              Modelo Ativo: <strong className="font-mono">{activeModel}</strong>
            </span>
            {settings.lastLatencyMs && (
              <span className="px-2 py-0.5 rounded bg-surface-container-low text-secondary font-label-sm flex items-center gap-1">
                <Zap size={11} className="text-tertiary" />
                {settings.lastLatencyMs} ms
              </span>
            )}
          </div>
          <h2 className="font-headline-sm text-on-surface mt-1">
            Governança &amp; Atualização Contínua da Inteligência Artificial
          </h2>
          <p className="font-body-sm text-secondary mt-0.5">
            Descoberta automática da versão mais recente do Google Gemini (`v1beta/models`), cadeia de fallback anti-depreciação e injeção de contexto pedagógico por competências em tempo real.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncAndTest}
          disabled={syncing || loading}
          className="h-10 px-space-md bg-inverse-surface hover:bg-on-surface disabled:opacity-50 text-inverse-on-surface rounded-lg font-label-md flex items-center gap-2 transition-all cursor-pointer shrink-0 self-start lg:self-auto shadow-xs"
        >
          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
          {syncing ? 'Sincronizando com Google AI...' : 'Sincronizar Catálogo Google & Testar IA'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-space-md">
        {/* Modo de Seleção */}
        <div className="bg-surface-container-low p-space-md rounded-xl space-y-2">
          <label className="block font-label-sm uppercase text-secondary">
            1. Política de Atualização do Modelo
          </label>
          <select
            value={settings.selectionMode}
            onChange={e =>
              setSettings(prev => ({
                ...prev,
                selectionMode: e.target.value as 'auto_latest' | 'manual',
              }))
            }
            className="w-full h-10 px-3 bg-surface-container-lowest border border-outline-variant/40 rounded-lg font-label-md text-on-surface focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="auto_latest">
              Automático Evergreen (Sempre a geração mais recente do Google)
            </option>
            <option value="manual">
              Fixado pelo Administrador (Com fallback automático)
            </option>
          </select>
          <p className="font-body-sm text-secondary">
            No modo <strong>Automático Evergreen</strong>, o sistema consulta o catálogo oficial do Google e prioriza automaticamente a geração estável mais nova disponível.
          </p>
        </div>

        {/* Catálogo Descoberto */}
        <div className="bg-surface-container-low p-space-md rounded-xl space-y-2">
          <label className="block font-label-sm uppercase text-secondary">
            2. Modelo Gemini Preferencial ({models.length} detectados na API)
          </label>
          <select
            value={settings.preferredModel}
            onChange={e =>
              setSettings(prev => ({
                ...prev,
                preferredModel: e.target.value,
              }))
            }
            className="w-full h-10 px-3 bg-surface-container-lowest border border-outline-variant/40 rounded-lg font-label-md text-on-surface font-mono focus:outline-none focus:border-primary cursor-pointer"
          >
            {models.map(m => (
              <option key={m.id} value={m.id}>
                {m.id} ({m.displayName})
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-1 pt-1">
            <span className="font-label-sm text-secondary flex items-center gap-1">
              <Cpu size={11} /> Fallback:
            </span>
            {models.slice(0, 4).map(m => (
              <span
                key={m.id}
                className="px-1.5 py-0.5 rounded bg-surface-container-lowest text-on-surface-variant font-mono text-[10px]"
              >
                {m.id}
              </span>
            ))}
          </div>
        </div>

        {/* Contexto Vivo */}
        <div className="bg-surface-container-low p-space-md rounded-xl flex flex-col justify-between space-y-2">
          <div>
            <label className="block font-label-sm uppercase text-secondary mb-2">
              3. Contexto Escolar &amp; Temporal Vivo
            </label>
            <label className="flex items-start gap-2.5 font-body-sm text-on-surface cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.injectLiveContext}
                onChange={e =>
                  setSettings(prev => ({
                    ...prev,
                    injectLiveContext: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span>
                Injetar automaticamente <strong>data atual, ano/semestre letivo vigente e turmas ativas do Firestore</strong> em todas as gerações da IA.
              </span>
            </label>
          </div>
          {settings.lastVerifiedAt && (
            <p className="font-label-sm text-secondary">
              Última verificação: {new Date(settings.lastVerifiedAt).toLocaleString('pt-BR')}
            </p>
          )}
        </div>
      </div>

      {/* Diretriz Pedagógica Global (System Prompt) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="font-label-sm uppercase text-secondary">
            Diretriz Pedagógica Global (Injetada em tempo real em todos os prompts da Sentry AI)
          </label>
          <button
            type="button"
            onClick={() =>
              setSettings(prev => ({
                ...prev,
                customMsepDirective: DEFAULT_MSEP_DIRECTIVE,
              }))
            }
            className="font-label-sm text-primary hover:underline cursor-pointer"
          >
            Restaurar Padrão Pedagógico 2026
          </button>
        </div>
        <textarea
          rows={2}
          value={settings.customMsepDirective}
          onChange={e =>
            setSettings(prev => ({
              ...prev,
              customMsepDirective: e.target.value,
            }))
          }
          className="w-full p-3 bg-surface-container-low border border-outline-variant/40 rounded-lg font-body-sm text-on-surface focus:outline-none focus:border-primary"
        />
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={handleSaveGovernance}
          disabled={saving}
          className="h-10 px-space-md bg-primary-container hover:bg-primary disabled:opacity-50 text-on-primary-container font-label-md rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-sm"
        >
          <Save size={14} />
          {saving ? 'Propagando...' : 'Salvar Governança da IA'}
        </button>
      </div>
    </div>
  );
}
