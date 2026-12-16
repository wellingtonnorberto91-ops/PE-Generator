import { AppIcon } from '../components/ui/AppIcon';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db, isFirestoreReady, canUserEditPlan } from '../firebase/config';
import { doc, getDoc, updateDoc, collection, where, addDoc } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs, withOwnerMetadata } from '../services/firestoreAccess';
import { enforceContentSafety } from '../services/contentModeration';
import {
  generateTeachingPlanAI,
  type ModuleTeachingPlan,
  type TeachingPlanInput,
  type AvaliacaoCriterio,
  type DidacticStrategy,
} from '../features/ai-core/gemini';
import { showToast } from '../components/ui/toastBus';
import {
  ArrowLeft, Sparkles, Save, Printer, AlertTriangle,
  BookOpen, FlaskConical, ClipboardList, BarChart3, ChevronDown, ChevronUp, CheckCircle2,
  Edit3, FileSpreadsheet, Plus, Trash2,
} from 'lucide-react';

interface Module {
  name: string;
  hours: number;
  objective?: string;
  technicalCapabilities?: string[];
  capacidadesTecnicas?: string[];
  socioemotionalCapabilities?: string[];
  capacidadesSocioemocionais?: string[];
  knowledge?: string[];
  conhecimentos?: string[];
  recommendations?: string;
  aiSuggestions?: string;
  teachingPlan?: ModuleTeachingPlan;
}

interface TeachingPlan {
  id?: string;
  name: string;
  totalHours: number;
  modules: Module[];
  createdByUid?: string;
  createdByEmail?: string;
  editAuthorized?: boolean;
  msep?: {
    objetivoGeral?: string;
    capacidadesBasicas?: string[];
    capacidadesTecnicas?: string[];
    capacidadesSocioemocionais?: string[];
    conhecimentos?: string[];
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function SectionHeader({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 mb-4 pb-3 border-b border-industrial-700">
      <div className="p-2 bg-primary/10 border border-primary/20 rounded-xl text-primary">{icon}</div>
      <div>
        <h3 className="font-bold text-on-surface text-sm">{title}</h3>
        {sub && <p className="text-slate-500 text-xs">{sub}</p>}
      </div>
    </div>
  );
}

function TagList({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, i) => (
        <span key={i} className="text-[11px] px-2.5 py-1 bg-industrial-900 border border-industrial-700 text-on-surface-variant rounded-lg">
          {item}
        </span>
      ))}
    </div>
  );
}

function CriterioRow({
  c,
  index,
  isEditing,
  onChange,
  onDelete,
}: {
  c: AvaliacaoCriterio;
  index: number;
  isEditing?: boolean;
  onChange?: (updated: AvaliacaoCriterio) => void;
  onDelete?: () => void;
}) {
  if (isEditing && onChange) {
    return (
      <div className="flex flex-col sm:flex-row gap-3 p-3 bg-industrial-900 rounded-xl border border-primary/40">
        <span className="mt-1 flex-shrink-0 w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center border bg-industrial-800 border-industrial-700 text-on-surface">
          {index + 1}
        </span>
        <div className="flex-1 space-y-2">
          <input
            type="text"
            value={c.criterio}
            onChange={e => onChange({ ...c, criterio: e.target.value })}
            placeholder="Descrição do critério..."
            className="w-full bg-industrial-800 border border-industrial-700 focus:border-primary rounded-lg px-2.5 py-1.5 text-xs text-on-surface outline-none"
          />
          <input
            type="text"
            value={c.evidencia}
            onChange={e => onChange({ ...c, evidencia: e.target.value })}
            placeholder="Evidência esperada..."
            className="w-full bg-industrial-800 border border-industrial-700 focus:border-primary rounded-lg px-2.5 py-1 text-[11px] text-on-surface-variant outline-none"
          />
        </div>
        <div className="flex items-start gap-2">
          <select
            value={c.tipo}
            onChange={e => onChange({ ...c, tipo: e.target.value as 'critico' | 'desejavel' })}
            className="bg-industrial-800 border border-industrial-700 text-xs text-on-surface rounded-lg px-2 py-1.5 outline-none cursor-pointer"
          >
            <option value="critico">Crítico</option>
            <option value="desejavel">Desejável</option>
          </select>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-primary border border-red-500/20 rounded-lg cursor-pointer"
              title="Remover critério"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 p-3 bg-industrial-900 rounded-xl border border-industrial-700/60">
      <span className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center border ${c.tipo === 'critico' ? 'bg-red-500/15 border-red-500/40 text-primary' : 'bg-amber-500/15 border-amber-500/40 text-tertiary'}`}>
        {index + 1}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-on-surface font-medium leading-relaxed">{c.criterio}</p>
        <p className="text-[10px] text-slate-500 mt-1 italic">{c.evidencia}</p>
      </div>
      <span className={`flex-shrink-0 text-[9px] font-bold px-2 py-0.5 rounded-full border self-start mt-0.5 ${c.tipo === 'critico' ? 'text-primary border-red-500/30 bg-red-500/10' : 'text-tertiary border-amber-500/30 bg-amber-500/10'}`}>
        {c.tipo === 'critico' ? 'Crítico' : 'Desejável'}
      </span>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export function TeachingPlanEditor() {
  const { classId, moduleIndex } = useParams<{ classId: string; moduleIndex: string }>();
  const navigate = useNavigate();
  const access = useAuthAccess();

  const [classPlan, setClassPlan] = useState<TeachingPlan | null>(null);
  const [mod, setMod] = useState<Module | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [plan, setPlan] = useState<ModuleTeachingPlan | null>(null);
  const [error, setError] = useState('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    situacao: true, didatico: true, formativa: true, somativa: true, niveis: true,
  });

  // Form inputs
  const [docente, setDocente] = useState('');
  const [semestre, setSemestre] = useState('1º Semestre');
  const [chFormativa, setChFormativa] = useState(0);
  const [chSomativa, setChSomativa] = useState(0);

  const modIdx = Number(moduleIndex ?? 0);

  useEffect(() => {
    if (!classId || access.loading) return;
    let active = true;
    const load = async () => {
      try {
        if (!isFirestoreReady() || !db) return;
        const snap = await getDoc(doc(db, 'teaching_plans', classId));
        if (!snap.exists()) { setError('Turma não encontrada.'); return; }
        const data = { id: snap.id, ...snap.data() } as TeachingPlan;
        setClassPlan(data);
        const m = data.modules[modIdx];
        setMod(m ?? null);
        if (m) {
          const total = m.hours || 60;
          const fDefault = Math.round(total * 0.75);
          setChFormativa(fDefault);
          setChSomativa(total - fDefault);

          if (m.teachingPlan) {
            setPlan(m.teachingPlan);
            if (m.teachingPlan.identificacao?.docente) {
              setDocente(m.teachingPlan.identificacao.docente);
            }
            if (m.teachingPlan.identificacao?.semestre) {
              setSemestre(m.teachingPlan.identificacao.semestre);
            }
          } else {
            // Fallback: verificar se já existe em assessments_formativa (criado via Unidades Curriculares)
            const fDocs = await fetchScopedDocs<{
              capabilities?: string[];
              knowledgeList?: string[];
              tableRows?: Array<{ capability: string; criterion: string }>;
              semester?: string;
              learningContext?: string;
              planejamentoDidatico?: DidacticStrategy[];
              rubricLevels?: Array<{ nivel: number; description: string; type: string; grade: number }>;
            }>('assessments_formativa', access, [
              where('planId', '==', classId),
              where('unitName', '==', m.name),
            ]);
            if (fDocs.length > 0) {
              const fData = fDocs[0];
              const caps: string[] = fData.capabilities || m.technicalCapabilities || m.capacidadesTecnicas || data.msep?.capacidadesTecnicas || [];
              const knows: string[] = fData.knowledgeList || m.knowledge || m.conhecimentos || data.msep?.conhecimentos || [];
              const rows: Array<{ capability: string; criterion: string }> = fData.tableRows || [];
              const hydrated: ModuleTeachingPlan = {
                identificacao: {
                  docente: 'Docente Responsável',
                  curso: data.name,
                  unidadeCurricular: m.name,
                  modulo: m.name,
                  semestre: fData.semester || '1º Semestre',
                  chTotal: total,
                  chFormativa: fDefault,
                  chSomativa: total - fDefault,
                },
                competencias: {
                  capacidadesTecnicas: caps,
                  conhecimentos: knows,
                  capacidadesSociais: m.socioemotionalCapabilities || m.capacidadesSocioemocionais || data.msep?.capacidadesSocioemocionais || [],
                },
                situacaoAprendizagem: {
                  contexto: fData.learningContext || 'Situação de aprendizagem contextualizada.',
                  desafio: 'Resolução prática guiada pelos critérios da unidade curricular.',
                  atividades: caps.map(c => `Prática aplicada: ${c}`),
                  recursos: ['Laboratório técnico', 'Equipamentos e softwares aplicados'],
                  resultadosEsperados: rows.map(r => r.criterion),
                },
                planejamentoDidatico: fData.planejamentoDidatico && fData.planejamentoDidatico.length > 0
                  ? fData.planejamentoDidatico
                  : [
                      {
                        estrategia: 'Prática Orientada em Laboratório',
                        conteudo: knows.join(', ') || m.name,
                        recursos: 'Laboratório e roteiro técnico',
                        cargaHoraria: fDefault,
                        intervencao: 'Mediação contínua do docente durante a prática',
                        capacidades: caps,
                      },
                    ],
                avaliacaoFormativa: {
                  criterios: rows.map(r => ({
                    criterio: r.criterion,
                    evidencia: `Proficiência observada em: ${r.capability}`,
                    tipo: 'critico' as const,
                  })),
                  instrumento: 'Lista de verificação por competências',
                  periodicidade: 'Contínua ao longo do módulo',
                },
                situacaoProblema: {
                  titulo: `Avaliação Somativa: ${m.name}`,
                  descricao: fData.learningContext || 'Desenvolvimento prático individual de encerramento do módulo.',
                  entregaveis: ['Entrega técnica funcional', 'Documentação e defesa técnica'],
                },
                avaliacaoSomativa: {
                  criterios: rows.map(r => ({
                    criterio: r.criterion,
                    evidencia: `Validação final de: ${r.capability}`,
                    tipo: 'critico' as const,
                  })),
                  instrumento: 'Rubrica técnica por níveis de desempenho',
                },
                niveisDesempenho: (fData.rubricLevels || []).map((l: { nivel: number; description: string; type: string; grade: number }) => ({
                  nivel: l.nivel,
                  criteriosAtingidos: l.description,
                  tipo: l.type,
                  notaFinal: Number((l.grade > 10 ? l.grade / 10 : l.grade).toFixed(1)),
                })),
              };
              setPlan(hydrated);
              setDocente(hydrated.identificacao.docente);
              setSemestre(hydrated.identificacao.semestre);
            }
          }
        }
      } catch (e) {
        setError('Erro ao carregar dados da turma.');
        console.error(e);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [classId, modIdx, access]);

  const toggleSection = (key: string) =>
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));

  const handleGenerate = async () => {
    if (!mod || !classPlan) return;
    if (!docente.trim()) {
      showToast('Informe o nome do docente antes de gerar.', 'error');
      return;
    }
    if (chFormativa + chSomativa !== mod.hours) {
      showToast(`A soma da CH Formativa (${chFormativa}h) + CH Somativa (${chSomativa}h) deve ser igual a ${mod.hours}h.`, 'error');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const input: TeachingPlanInput = {
        docente,
        curso: classPlan.name,
        unidadeCurricular: mod.name,
        modulo: mod.name,
        semestre,
        chTotal: mod.hours,
        chFormativa,
        chSomativa,
        capacidadesTecnicas: mod.technicalCapabilities ?? mod.capacidadesTecnicas ?? classPlan.msep?.capacidadesTecnicas ?? [],
        conhecimentos: mod.knowledge ?? mod.conhecimentos ?? classPlan.msep?.conhecimentos ?? [],
        capacidadesSociais: mod.socioemotionalCapabilities ?? mod.capacidadesSocioemocionais ?? classPlan.msep?.capacidadesSocioemocionais ?? [],
      };
      const result = await generateTeachingPlanAI(input);
      setPlan(result);
      showToast('Plano de Ensino estruturado com sucesso pela Sentry AI!', 'success');
    } catch (e) {
      setError('Falha ao gerar o plano. Verifique a chave de API e tente novamente.');
      showToast('Falha ao gerar o plano com a IA.', 'error');
      console.error(e);
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!classPlan || !plan || !mod || !classId) return;
    if (!canUserEditPlan(classPlan, access)) {
      showToast('Edição bloqueada: você só pode editar planos de turmas criadas por você.', 'error');
      return;
    }

    const safetyCheck = await enforceContentSafety({
      payload: plan,
      source: 'Editor de Plano de Ensino (TeachingPlanEditor)',
      access: {
        uid: access.uid,
        email: access.email,
        name: access.profile?.name,
        isAdmin: access.isAdmin,
        isSuperAdmin: access.isSuperAdmin,
      },
    });
    if (!safetyCheck.allowed) {
      showToast(
        safetyCheck.suspended
          ? 'Conteúdo malicioso detectado pela Sentinela. Seu perfil foi suspenso para análise.'
          : `Conteúdo bloqueado pela Sentinela: ${safetyCheck.finding.reason}`,
        'error'
      );
      if (safetyCheck.suspended) navigate('/login', { replace: true });
      return;
    }
    setSaving(true);
    try {
      if (!isFirestoreReady() || !db) {
        showToast('Modo local sem Firebase configurado.', 'info');
        return;
      }
      // 1. Atualizar teaching_plans.modules[modIdx].teachingPlan
      const updatedModules = [...classPlan.modules];
      updatedModules[modIdx] = { ...updatedModules[modIdx], teachingPlan: plan };
      await updateDoc(doc(db, 'teaching_plans', classId), { modules: updatedModules });

      // 2. Sincronizar com assessments_formativa (preservando studentEvaluations existentes!)
      const fDocs = await fetchScopedDocs<{
        tableRows?: Array<{ capability: string; criterion: string; studentEvaluations?: Record<string, string> }>;
      }>('assessments_formativa', access, [
        where('planId', '==', classId),
        where('unitName', '==', mod.name),
      ]);

      const caps = plan.competencias.capacidadesTecnicas.length > 0
        ? plan.competencias.capacidadesTecnicas
        : mod.technicalCapabilities ?? mod.capacidadesTecnicas ?? ['Aplicar fundamentos técnicos da unidade'];

      const criteriaList = plan.avaliacaoFormativa.criterios;

      if (fDocs.length > 0) {
        const existingDoc = fDocs[0];
        const existingRows: Array<{ capability: string; criterion: string; studentEvaluations?: Record<string, string> }> =
          existingDoc.tableRows || [];

        const evalMapByCap: Record<string, Record<string, string>> = {};
        existingRows.forEach((r, idx) => {
          if (r.studentEvaluations) {
            evalMapByCap[r.capability] = r.studentEvaluations;
            evalMapByCap[`__idx_${idx}`] = r.studentEvaluations;
          }
        });

        const syncedRows = caps.map((cap, idx) => ({
          capability: cap,
          criterion: criteriaList[idx]?.criterio || existingRows[idx]?.criterion || `Demonstra domínio em: ${cap}`,
          studentEvaluations: evalMapByCap[cap] || evalMapByCap[`__idx_${idx}`] || {},
        }));

        await updateDoc(doc(db, 'assessments_formativa', existingDoc.id), {
          courseName: classPlan.name,
          unitName: mod.name,
          semester: plan.identificacao.semestre,
          learningContext: `${plan.situacaoAprendizagem.contexto}\nDesafio: ${plan.situacaoAprendizagem.desafio}`,
          capabilities: caps,
          knowledgeList: plan.competencias.conhecimentos,
          tableRows: syncedRows,
          planejamentoDidatico: plan.planejamentoDidatico,
          updatedAt: new Date(),
        });
      } else {
        // Buscar alunos da turma para inicializar o mapa de avaliações vazio (RBAC scoped)
        const stDocs = await fetchScopedDocs<{ id: string }>('students', access, [
          where('classId', '==', classId),
        ]);
        const emptyEvals: Record<string, string> = {};
        stDocs.forEach(s => {
          emptyEvals[s.id] = '';
        });

        const syncedRows = caps.map((cap, idx) => ({
          capability: cap,
          criterion: criteriaList[idx]?.criterio || `Demonstra domínio em: ${cap}`,
          studentEvaluations: { ...emptyEvals },
        }));

        await addDoc(
          collection(db, 'assessments_formativa'),
          withOwnerMetadata(
            {
              planId: classId,
              schoolName: 'SENAI - Unidade de Educação Profissional',
              courseName: classPlan.name,
              unitName: mod.name,
              semester: plan.identificacao.semestre,
              learningContext: `${plan.situacaoAprendizagem.contexto}\nDesafio: ${plan.situacaoAprendizagem.desafio}`,
              capabilities: caps,
              knowledgeList: plan.competencias.conhecimentos,
              tableRows: syncedRows,
              planejamentoDidatico: plan.planejamentoDidatico,
              rubricLevels: plan.niveisDesempenho.map(n => ({
                nivel: n.nivel,
                description: n.criteriosAtingidos,
                type: n.tipo,
                grade: Math.round(n.notaFinal * 10),
              })),
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            access
          )
        );
      }

      setIsEditing(false);
      showToast('Plano salvo e sincronizado com Unidades Curriculares e Cronogramas!', 'success');
    } catch (e) {
      showToast('Erro ao salvar o plano no servidor.', 'error');
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = async () => {
    if (!plan) return;
    try {
      const { exportTeachingPlanToExcel } = await import('../features/export/excelExport');
      await exportTeachingPlanToExcel(plan);
      showToast('Arquivo Excel (.xlsx) exportado com sucesso!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Erro ao gerar planilha Excel.', 'error');
    }
  };

  const handlePrint = () => window.print();

  // ─── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !plan) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-4 text-center">
        <AlertTriangle size={40} className="text-primary" />
        <p className="text-primary font-semibold">{error}</p>
        <button onClick={() => navigate(-1)} className="text-sm text-slate-400 hover:text-on-surface underline">Voltar</button>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-4">

      {/* ── PRINT HEADER (only visible when printing) ── */}
      <div className="hidden print:block print:mb-6">
        <h1 className="text-2xl font-bold text-gray-900">PLANO DE ENSINO</h1>
        <p className="text-sm text-gray-600 mt-1">Educação Profissional por Competências</p>
        <hr className="mt-3 border-gray-400" />
      </div>

      {/* ── SCREEN HEADER — Google Stitch Pattern ── */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm print:hidden">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate(-1)}
            className="mt-1 p-2 bg-surface-container-low hover:bg-surface-container rounded-lg text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex flex-col gap-space-xs">
            <div className="flex items-center gap-space-sm">
              <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
                <AppIcon name="verified" className="text-[0.875rem]" />
                Editor de Plano MSEP
              </span>
              <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Sincronizado com Avaliações
              </span>
            </div>
            <h1 className="font-headline-sm sm:font-headline-md text-on-surface tracking-tight">
              {mod?.name || 'Plano de Ensino'}
            </h1>
            <p className="font-body-sm text-secondary">
              Turma: <strong className="text-on-surface">{classPlan?.name}</strong> • Carga Horária: <strong className="text-primary">{mod?.hours ?? 0}h</strong>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {plan && (
            <>
              <button
                type="button"
                onClick={() => setIsEditing(prev => !prev)}
                className={`h-10 px-3.5 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer ${
                  isEditing
                    ? 'bg-primary-container text-on-primary-container shadow-sm'
                    : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                }`}
              >
                <Edit3 size={14} />
                {isEditing ? 'Concluir Edição Inline' : 'Editar Campos'}
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="h-10 px-3.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <FileSpreadsheet size={15} /> Exportar Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-10 px-3.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Printer size={15} /> Imprimir / PDF
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-10 px-4 bg-inverse-surface hover:bg-on-surface disabled:opacity-50 text-inverse-on-surface rounded-lg font-label-md flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
              >
                <Save size={15} />
                {saving ? 'Salvando...' : 'Salvar e Sincronizar'}
              </button>
            </>
          )}
        </div>
      </section>

      {/* ── FORM DE ENTRADA ── */}
      <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative overflow-hidden print:hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />
        <div className="absolute top-3 right-4 flex items-center gap-1.5 text-accent text-[10px] font-bold">
          <Sparkles size={12} /> Sentry AI
        </div>

        <h2 className="text-base font-bold text-on-surface mb-4">Dados para Geração do Plano</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          <div className="sm:col-span-2">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nome do Docente *</label>
            <input
              type="text" value={docente} onChange={e => setDocente(e.target.value)}
              placeholder="Ex: Prof. João da Silva"
              className="w-full bg-industrial-900 border border-industrial-700 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3 py-2.5 text-sm text-on-surface outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Semestre</label>
            <select
              value={semestre} onChange={e => setSemestre(e.target.value)}
              className="w-full bg-industrial-900 border border-industrial-700 focus:border-primary rounded-xl px-3 py-2.5 text-sm text-on-surface outline-none transition-all cursor-pointer"
            >
              {['1º Semestre', '2º Semestre', '3º Semestre', '4º Semestre', '5º Semestre', '6º Semestre'].map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">CH Total do Módulo</label>
            <div className="flex items-center gap-2 bg-industrial-900 border border-industrial-700 rounded-xl px-3 py-2.5">
              <span className="text-sm font-mono font-bold text-primary">{mod?.hours ?? 0}h</span>
              <span className="text-slate-600 text-xs">total</span>
            </div>
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">CH Formativa (h)</label>
            <input
              type="number" value={chFormativa}
              onChange={e => setChFormativa(Number(e.target.value))}
              min={0} max={mod?.hours ?? 0}
              className="w-full bg-industrial-900 border border-industrial-700 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3 py-2.5 text-sm text-on-surface outline-none transition-all font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">CH Somativa (h)</label>
            <input
              type="number" value={chSomativa}
              onChange={e => setChSomativa(Number(e.target.value))}
              min={0} max={mod?.hours ?? 0}
              className="w-full bg-industrial-900 border border-industrial-700 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3 py-2.5 text-sm text-on-surface outline-none transition-all font-mono"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <div className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${chFormativa + chSomativa === (mod?.hours ?? 0) ? 'bg-accent/10 text-accent border border-accent/30' : 'bg-amber-500/10 text-tertiary border border-amber-500/30'}`}>
              <CheckCircle2 size={14} />
              {chFormativa + chSomativa === (mod?.hours ?? 0) ? `Carga horária correta: ${chFormativa + chSomativa}h / ${mod?.hours}h` : `Atenção: ${chFormativa + chSomativa}h atribuídas de ${mod?.hours}h total`}
            </div>
          </div>
        </div>

        {/* Competências pré-carregadas */}
        {mod && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 p-3 bg-industrial-900/60 rounded-xl border border-industrial-700/40">
            <div>
              <p className="text-[9px] uppercase font-bold text-slate-500 mb-1.5">Capacidades Técnicas</p>
              <TagList items={mod.technicalCapabilities ?? mod.capacidadesTecnicas ?? classPlan?.msep?.capacidadesTecnicas ?? []} />
            </div>
            <div>
              <p className="text-[9px] uppercase font-bold text-slate-500 mb-1.5">Conhecimentos</p>
              <TagList items={mod.knowledge ?? mod.conhecimentos ?? classPlan?.msep?.conhecimentos ?? []} />
            </div>
            <div>
              <p className="text-[9px] uppercase font-bold text-slate-500 mb-1.5">Cap. Sociais / Metodológicas</p>
              <TagList items={mod.socioemotionalCapabilities ?? mod.capacidadesSocioemocionais ?? classPlan?.msep?.capacidadesSocioemocionais ?? []} />
            </div>
          </div>
        )}

        <button
          onClick={handleGenerate}
          disabled={generating}
          className="w-full py-3.5 bg-gradient-to-r from-primary to-accent hover:from-blue-600 hover:to-emerald-600 disabled:opacity-60 text-white rounded-xl font-bold flex items-center justify-center gap-2.5 shadow-lg shadow-blue-500/20 transition-all text-sm cursor-pointer"
        >
          {generating ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Sentry AI está estruturando o Plano de Ensino...
            </>
          ) : (
            <>
              <Sparkles size={16} />
              {plan ? 'Regenerar Plano com Sentry AI' : 'Gerar Plano de Ensino com Sentry AI'}
            </>
          )}
        </button>
      </div>

      {/* ── RESULTADO ── */}
      {plan && (
        <div className="space-y-4 print:space-y-6">

          {/* IDENTIFICAÇÃO */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 print:border-gray-300 print:bg-white">
            <SectionHeader icon={<BookOpen size={16} />} title="1. Identificação" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 text-sm">
              {[
                ['Docente', plan.identificacao.docente],
                ['Curso', plan.identificacao.curso],
                ['Unidade Curricular', plan.identificacao.unidadeCurricular],
                ['Módulo / Turma', plan.identificacao.modulo],
                ['Semestre', plan.identificacao.semestre],
                ['CH Total', `${plan.identificacao.chTotal}h`],
                ['CH Formativa', `${plan.identificacao.chFormativa}h`],
                ['CH Somativa', `${plan.identificacao.chSomativa}h`],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-[9px] uppercase font-bold text-slate-500 mb-0.5">{label}</p>
                  <p className="text-on-surface font-medium">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 pt-4 border-t border-industrial-700 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Capacidades Técnicas</p>
                <TagList items={plan.competencias.capacidadesTecnicas} />
              </div>
              <div>
                <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Conhecimentos</p>
                <TagList items={plan.competencias.conhecimentos} />
              </div>
              <div>
                <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Capacidades Sociais / Metodológicas</p>
                <TagList items={plan.competencias.capacidadesSociais} />
              </div>
            </div>
          </div>

          {/* SITUAÇÃO DE APRENDIZAGEM */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden print:border-gray-300 print:bg-white">
            <button
              onClick={() => toggleSection('situacao')}
              className="w-full flex items-center justify-between p-5 hover:bg-industrial-700/30 transition-colors print:hidden"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg text-primary"><FlaskConical size={15} /></div>
                <span className="font-bold text-on-surface text-sm">2. Situação de Aprendizagem (Formativa)</span>
              </div>
              {expandedSections.situacao ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
            </button>
            {(expandedSections.situacao) && (
              <div className="px-6 pb-6 pt-0 print:pt-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-industrial-900 rounded-xl p-4 border border-industrial-700/50 print:border-gray-200 print:bg-gray-50">
                    <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Contexto</p>
                    {isEditing ? (
                      <textarea
                        value={plan.situacaoAprendizagem.contexto}
                        onChange={e =>
                          setPlan({
                            ...plan,
                            situacaoAprendizagem: { ...plan.situacaoAprendizagem, contexto: e.target.value },
                          })
                        }
                        rows={4}
                        className="w-full bg-industrial-800 border border-primary/40 rounded-lg p-2.5 text-xs text-on-surface outline-none"
                      />
                    ) : (
                      <p className="text-sm text-on-surface-variant leading-relaxed print:text-gray-700">{plan.situacaoAprendizagem.contexto}</p>
                    )}
                  </div>
                  <div className="bg-industrial-900 rounded-xl p-4 border border-industrial-700/50 print:border-gray-200 print:bg-gray-50">
                    <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Desafio</p>
                    {isEditing ? (
                      <textarea
                        value={plan.situacaoAprendizagem.desafio}
                        onChange={e =>
                          setPlan({
                            ...plan,
                            situacaoAprendizagem: { ...plan.situacaoAprendizagem, desafio: e.target.value },
                          })
                        }
                        rows={4}
                        className="w-full bg-industrial-800 border border-primary/40 rounded-lg p-2.5 text-xs text-on-surface outline-none"
                      />
                    ) : (
                      <p className="text-sm text-on-surface-variant leading-relaxed print:text-gray-700">{plan.situacaoAprendizagem.desafio}</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {([
                    { key: 'atividades' as const, label: 'Atividades', items: plan.situacaoAprendizagem.atividades },
                    { key: 'recursos' as const, label: 'Recursos', items: plan.situacaoAprendizagem.recursos },
                    { key: 'resultadosEsperados' as const, label: 'Resultados Esperados', items: plan.situacaoAprendizagem.resultadosEsperados },
                  ]).map(({ key, label, items }) => (
                    <div key={label} className="bg-industrial-900 rounded-xl p-4 border border-industrial-700/50 print:border-gray-200 print:bg-gray-50">
                      <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">{label}</p>
                      {isEditing ? (
                        <textarea
                          value={items.join('\n')}
                          onChange={e =>
                            setPlan({
                              ...plan,
                              situacaoAprendizagem: {
                                ...plan.situacaoAprendizagem,
                                [key]: e.target.value.split('\n').filter(Boolean),
                              },
                            })
                          }
                          rows={4}
                          placeholder="Um item por linha..."
                          className="w-full bg-industrial-800 border border-primary/40 rounded-lg p-2 text-xs text-on-surface outline-none"
                        />
                      ) : (
                        <ul className="space-y-1">
                          {items.map((item, i) => (
                            <li key={i} className="flex gap-2 text-xs text-on-surface-variant print:text-gray-700">
                              <span className="text-primary mt-0.5 flex-shrink-0">›</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* PLANEJAMENTO DIDÁTICO */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden print:border-gray-300 print:bg-white">
            <button
              onClick={() => toggleSection('didatico')}
              className="w-full flex items-center justify-between p-5 hover:bg-industrial-700/30 transition-colors print:hidden"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg text-primary"><ClipboardList size={15} /></div>
                <span className="font-bold text-on-surface text-sm">3. Planejamento Didático</span>
              </div>
              {expandedSections.didatico ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
            </button>
            {expandedSections.didatico && (
              <div className="px-6 pb-6 pt-0 print:pt-6 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[600px]">
                    <thead>
                      <tr className="border-b border-industrial-700">
                        {['Estratégia', 'Conteúdo', 'Recursos', 'CH (h)', 'Intervenção do Docente', ...(isEditing ? [''] : [])].map((h, idx) => (
                          <th key={idx} className="text-left text-[9px] uppercase font-bold text-slate-500 py-2 pr-4">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-industrial-700/50">
                      {plan.planejamentoDidatico.map((row: DidacticStrategy, i: number) => (
                        <tr key={i} className="hover:bg-industrial-700/20 transition-colors">
                          {isEditing ? (
                            <>
                              <td className="py-2 pr-2">
                                <input
                                  type="text"
                                  value={row.estrategia}
                                  onChange={e => {
                                    const list = [...plan.planejamentoDidatico];
                                    list[i] = { ...list[i], estrategia: e.target.value };
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="w-full bg-industrial-900 border border-primary/40 rounded px-2 py-1 text-xs text-on-surface"
                                />
                              </td>
                              <td className="py-2 pr-2">
                                <input
                                  type="text"
                                  value={row.conteudo}
                                  onChange={e => {
                                    const list = [...plan.planejamentoDidatico];
                                    list[i] = { ...list[i], conteudo: e.target.value };
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="w-full bg-industrial-900 border border-primary/40 rounded px-2 py-1 text-xs text-on-surface"
                                />
                              </td>
                              <td className="py-2 pr-2">
                                <input
                                  type="text"
                                  value={row.recursos}
                                  onChange={e => {
                                    const list = [...plan.planejamentoDidatico];
                                    list[i] = { ...list[i], recursos: e.target.value };
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="w-full bg-industrial-900 border border-primary/40 rounded px-2 py-1 text-xs text-on-surface"
                                />
                              </td>
                              <td className="py-2 pr-2 w-20">
                                <input
                                  type="number"
                                  value={row.cargaHoraria}
                                  onChange={e => {
                                    const list = [...plan.planejamentoDidatico];
                                    list[i] = { ...list[i], cargaHoraria: Number(e.target.value) };
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="w-16 bg-industrial-900 border border-primary/40 rounded px-2 py-1 text-xs text-on-surface font-mono"
                                />
                              </td>
                              <td className="py-2 pr-2">
                                <input
                                  type="text"
                                  value={row.intervencao}
                                  onChange={e => {
                                    const list = [...plan.planejamentoDidatico];
                                    list[i] = { ...list[i], intervencao: e.target.value };
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="w-full bg-industrial-900 border border-primary/40 rounded px-2 py-1 text-xs text-on-surface"
                                />
                              </td>
                              <td className="py-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const list = plan.planejamentoDidatico.filter((_, idx) => idx !== i);
                                    setPlan({ ...plan, planejamentoDidatico: list });
                                  }}
                                  className="p-1.5 text-primary hover:bg-red-500/10 rounded cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-3 pr-4 text-primary font-semibold">{row.estrategia}</td>
                              <td className="py-3 pr-4 text-on-surface-variant">{row.conteudo}</td>
                              <td className="py-3 pr-4 text-slate-400">{row.recursos}</td>
                              <td className="py-3 pr-4 font-mono font-bold text-on-surface">{row.cargaHoraria}h</td>
                              <td className="py-3 text-slate-400 italic">{row.intervencao}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() =>
                      setPlan({
                        ...plan,
                        planejamentoDidatico: [
                          ...plan.planejamentoDidatico,
                          {
                            estrategia: 'Nova Estratégia Didática',
                            conteudo: 'Conteúdos abordados',
                            recursos: 'Laboratório / Quadro',
                            cargaHoraria: 4,
                            intervencao: 'Mediação docente',
                            capacidades: plan.competencias.capacidadesTecnicas.slice(0, 1),
                          },
                        ],
                      })
                    }
                    className="px-3 py-1.5 bg-primary/15 border border-primary/30 text-primary rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> Adicionar Linha ao Planejamento Didático
                  </button>
                )}
              </div>
            )}
          </div>

          {/* AVALIAÇÃO FORMATIVA */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden print:border-gray-300 print:bg-white">
            <button
              onClick={() => toggleSection('formativa')}
              className="w-full flex items-center justify-between p-5 hover:bg-industrial-700/30 transition-colors print:hidden"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-accent/10 border border-accent/20 rounded-lg text-accent"><CheckCircle2 size={15} /></div>
                <span className="font-bold text-on-surface text-sm">4. Avaliação Formativa</span>
              </div>
              {expandedSections.formativa ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
            </button>
            {expandedSections.formativa && (
              <div className="px-6 pb-6 pt-0 print:pt-6 space-y-3">
                <div className="flex flex-wrap gap-4 text-xs mb-3">
                  <div><span className="text-slate-500">Instrumento: </span><span className="text-on-surface font-medium">{plan.avaliacaoFormativa.instrumento}</span></div>
                  <div><span className="text-slate-500">Periodicidade: </span><span className="text-on-surface font-medium">{plan.avaliacaoFormativa.periodicidade}</span></div>
                </div>
                <div className="space-y-2">
                  {plan.avaliacaoFormativa.criterios.map((c, i) => (
                    <CriterioRow
                      key={i}
                      c={c}
                      index={i}
                      isEditing={isEditing}
                      onChange={updated => {
                        const list = [...plan.avaliacaoFormativa.criterios];
                        list[i] = updated;
                        setPlan({
                          ...plan,
                          avaliacaoFormativa: { ...plan.avaliacaoFormativa, criterios: list },
                        });
                      }}
                      onDelete={() => {
                        const list = plan.avaliacaoFormativa.criterios.filter((_, idx) => idx !== i);
                        setPlan({
                          ...plan,
                          avaliacaoFormativa: { ...plan.avaliacaoFormativa, criterios: list },
                        });
                      }}
                    />
                  ))}
                </div>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() =>
                      setPlan({
                        ...plan,
                        avaliacaoFormativa: {
                          ...plan.avaliacaoFormativa,
                          criterios: [
                            ...plan.avaliacaoFormativa.criterios,
                            { criterio: 'Novo critério de avaliação formativa', evidencia: 'Observação em prática de laboratório', tipo: 'critico' },
                          ],
                        },
                      })
                    }
                    className="px-3 py-1.5 bg-accent/15 border border-accent/30 text-accent rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> Adicionar Critério Formativo
                  </button>
                )}
              </div>
            )}
          </div>

          {/* SITUAÇÃO PROBLEMA + AVALIAÇÃO SOMATIVA */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden print:border-gray-300 print:bg-white">
            <button
              onClick={() => toggleSection('somativa')}
              className="w-full flex items-center justify-between p-5 hover:bg-industrial-700/30 transition-colors print:hidden"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-orange-500/10 border border-orange-500/20 rounded-lg text-orange-400"><FlaskConical size={15} /></div>
                <span className="font-bold text-on-surface text-sm">5. Situação-Problema e Avaliação Somativa</span>
              </div>
              {expandedSections.somativa ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
            </button>
            {expandedSections.somativa && (
              <div className="px-6 pb-6 pt-0 print:pt-6 space-y-5">
                <div className="bg-industrial-900 rounded-xl p-5 border border-industrial-700/60">
                  <p className="text-[9px] uppercase font-bold text-orange-400 mb-1">Título da Atividade Somativa</p>
                  {isEditing ? (
                    <div className="space-y-3 mb-3">
                      <input
                        type="text"
                        value={plan.situacaoProblema.titulo}
                        onChange={e =>
                          setPlan({
                            ...plan,
                            situacaoProblema: { ...plan.situacaoProblema, titulo: e.target.value },
                          })
                        }
                        className="w-full bg-industrial-800 border border-primary/40 rounded-lg px-3 py-1.5 text-sm font-bold text-on-surface outline-none"
                      />
                      <textarea
                        value={plan.situacaoProblema.descricao}
                        onChange={e =>
                          setPlan({
                            ...plan,
                            situacaoProblema: { ...plan.situacaoProblema, descricao: e.target.value },
                          })
                        }
                        rows={3}
                        className="w-full bg-industrial-800 border border-primary/40 rounded-lg p-2.5 text-xs text-on-surface outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <p className="text-base font-bold text-on-surface mb-3">{plan.situacaoProblema.titulo}</p>
                      <p className="text-sm text-on-surface-variant leading-relaxed mb-4">{plan.situacaoProblema.descricao}</p>
                    </>
                  )}
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-500 mb-2">Entregáveis</p>
                    {isEditing ? (
                      <textarea
                        value={plan.situacaoProblema.entregaveis.join('\n')}
                        onChange={e =>
                          setPlan({
                            ...plan,
                            situacaoProblema: {
                              ...plan.situacaoProblema,
                              entregaveis: e.target.value.split('\n').filter(Boolean),
                            },
                          })
                        }
                        rows={3}
                        className="w-full bg-industrial-800 border border-primary/40 rounded-lg p-2 text-xs text-on-surface outline-none"
                      />
                    ) : (
                      <ul className="space-y-1">
                        {plan.situacaoProblema.entregaveis.map((e, i) => (
                          <li key={i} className="flex gap-2 text-xs text-on-surface-variant">
                            <span className="text-orange-400 mt-0.5 flex-shrink-0">›</span><span>{e}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-[9px] uppercase font-bold text-slate-500">Critérios de Avaliação Somativa</p>
                    <span className="text-[9px] text-slate-500">Instrumento: {plan.avaliacaoSomativa.instrumento}</span>
                  </div>
                  <div className="space-y-2">
                    {plan.avaliacaoSomativa.criterios.map((c, i) => (
                      <CriterioRow
                        key={i}
                        c={c}
                        index={i}
                        isEditing={isEditing}
                        onChange={updated => {
                          const list = [...plan.avaliacaoSomativa.criterios];
                          list[i] = updated;
                          setPlan({
                            ...plan,
                            avaliacaoSomativa: { ...plan.avaliacaoSomativa, criterios: list },
                          });
                        }}
                        onDelete={() => {
                          const list = plan.avaliacaoSomativa.criterios.filter((_, idx) => idx !== i);
                          setPlan({
                            ...plan,
                            avaliacaoSomativa: { ...plan.avaliacaoSomativa, criterios: list },
                          });
                        }}
                      />
                    ))}
                  </div>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlan({
                          ...plan,
                          avaliacaoSomativa: {
                            ...plan.avaliacaoSomativa,
                            criterios: [
                              ...plan.avaliacaoSomativa.criterios,
                              { criterio: 'Novo critério somativo', evidencia: 'Entrega funcional validada', tipo: 'critico' },
                            ],
                          },
                        })
                      }
                      className="mt-2 px-3 py-1.5 bg-orange-500/15 border border-orange-500/30 text-orange-400 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} /> Adicionar Critério Somativo
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* NÍVEIS DE DESEMPENHO */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl overflow-hidden print:border-gray-300 print:bg-white">
            <button
              onClick={() => toggleSection('niveis')}
              className="w-full flex items-center justify-between p-5 hover:bg-industrial-700/30 transition-colors print:hidden"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg text-primary"><BarChart3 size={15} /></div>
                <span className="font-bold text-on-surface text-sm">6. Níveis de Desempenho</span>
              </div>
              {expandedSections.niveis ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
            </button>
            {expandedSections.niveis && (
              <div className="px-6 pb-6 pt-0 print:pt-6 overflow-x-auto">
                <table className="w-full text-xs min-w-[500px]">
                  <thead>
                    <tr className="border-b border-industrial-700">
                      {['Nível', 'Critérios Atingidos', 'Classificação', 'Nota Final'].map(h => (
                        <th key={h} className="text-left text-[9px] uppercase font-bold text-slate-500 py-2 pr-6">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-industrial-700/30">
                    {plan.niveisDesempenho.map(n => {
                      const colorMap: Record<string, string> = {
                        'Insatisfatório': 'text-primary',
                        'Em Desenvolvimento': 'text-tertiary',
                        'Satisfatório': 'text-blue-400',
                        'Destaque': 'text-emerald-700',
                        'Excelência': 'text-primary',
                      };
                      const color = Object.keys(colorMap).find(k => n.tipo.includes(k));
                      return (
                        <tr key={n.nivel} className="hover:bg-industrial-700/20 transition-colors">
                          <td className="py-2.5 pr-6">
                            <span className="w-7 h-7 rounded-full bg-industrial-900 border border-industrial-700 text-on-surface font-bold text-xs flex items-center justify-center">{n.nivel}</span>
                          </td>
                          <td className="py-2.5 pr-6 text-on-surface-variant">{n.criteriosAtingidos}</td>
                          <td className={`py-2.5 pr-6 font-bold ${color ? colorMap[color] : 'text-slate-400'}`}>{n.tipo}</td>
                          <td className="py-2.5 font-mono font-extrabold text-on-surface text-sm">{n.notaFinal.toFixed(1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* PRINT FOOTER */}
          <div className="hidden print:block mt-10 pt-6 border-t border-gray-300">
            <div className="grid grid-cols-2 gap-8">
              <div>
                <p className="text-xs text-gray-500">Assinatura do Docente</p>
                <div className="mt-8 border-b border-gray-400 w-full" />
                <p className="text-xs text-gray-600 mt-1">{plan.identificacao.docente}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Aprovação da Coordenação</p>
                <div className="mt-8 border-b border-gray-400 w-full" />
                <p className="text-xs text-gray-600 mt-1">Data: ______ / ______ / __________</p>
              </div>
            </div>
          </div>

          {/* Bottom save bar */}
          <div className="flex flex-wrap justify-end gap-3 print:hidden pb-4">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-4 py-2 bg-industrial-800 border border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 rounded-xl font-bold text-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <FileSpreadsheet size={15} /> Exportar Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-industrial-800 border border-industrial-700 hover:bg-industrial-700 text-on-surface-variant rounded-xl font-medium text-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <Printer size={15} /> Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2.5 bg-accent hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold text-sm flex items-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <Save size={15} />
              {saving ? 'Salvando...' : 'Salvar Plano no Sistema'}
            </button>
          </div>
        </div>
      )}

      {/* Print CSS */}
      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          .print\\:bg-white { background: white !important; }
          .print\\:border-gray-300 { border-color: #d1d5db !important; }
          .print\\:bg-gray-50 { background: #f9fafb !important; }
          .print\\:text-gray-700 { color: #374151 !important; }
          .print\\:space-y-4 > * + * { margin-top: 1rem !important; }
          .print\\:space-y-6 > * + * { margin-top: 1.5rem !important; }
          .print\\:pt-6 { padding-top: 1.5rem !important; }
          .rounded-2xl, .rounded-xl, .rounded-3xl { border-radius: 0 !important; }
          table { border-collapse: collapse; }
          th, td { border: 1px solid #e5e7eb; padding: 6px 8px; }
        }
      `}</style>
    </div>
  );
}
