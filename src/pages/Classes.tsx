import { AppIcon } from '../components/ui/AppIcon';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dropzone } from '../components/ui/Dropzone';
import { showToast } from '../components/ui/toastBus';
import { extractDataFromFile, type ExtractedTeachingPlan } from '../features/ai-core/gemini';
import { calculateEndDate } from '../features/calendar/engine';
import { BookOpen, Sparkles, Loader2, Play, Edit3, Plus, Lock, Trash2 } from 'lucide-react';
import { db, isFirestoreReady, canUserViewPlan, canUserEditPlan, SUPER_ADMIN_EMAIL } from '../firebase/config';
import { collection, addDoc, orderBy, doc, deleteDoc } from 'firebase/firestore';
import { StudentsAndDossier } from '../components/classes/StudentsAndDossier';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs } from '../services/firestoreAccess';
import { enforceContentSafety } from '../services/contentModeration';

interface TeachingPlan {
  id?: string;
  name: string;
  totalHours: number;
  startDate: string;
  endDate: string;
  hoursPerDay: number;
  classDays: number[];
  createdByUid?: string;
  createdByEmail?: string;
  editAuthorized?: boolean;
  modules: { 
    name: string; 
    hours: number;
    objective?: string;
    technicalCapabilities?: string[];
    socioemotionalCapabilities?: string[];
    knowledge?: string[];
    recommendations?: string;
    aiSuggestions?: string;
  }[];
  msep?: {
    objetivoGeral: string;
    capacidadesBasicas: string[];
    capacidadesTecnicas: string[];
    capacidadesSocioemocionais: string[];
    conhecimentos: string[];
    infraestrutura: string;
    situacoesAprendizagem: string;
    criteriosAvaliacao: string;
    estrategiasEnsino: string;
    atividadesPraticas: string[];
    instrumentosAvaliacao: string[];
  };
}

export function Classes() {
  const navigate = useNavigate();
  const access = useAuthAccess();
  const [plans, setPlans] = useState<TeachingPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'turmas' | 'alunos'>('turmas');

  // Form states
  const [tempPlanData, setTempPlanData] = useState<ExtractedTeachingPlan | null>(null);
  const [className, setClassName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [hoursPerDay, setHoursPerDay] = useState(4);
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon-Fri default
  const [showCreateArea, setShowCreateArea] = useState(false);

  const fetchPlans = async () => {
    if (access.loading) return;
    try {
      const data = await fetchScopedDocs<Omit<TeachingPlan, 'id'>>('teaching_plans', access, [
        orderBy('startDate', 'desc'),
      ]);
      setPlans(data);
    } catch (error) {
      console.error("Erro ao buscar planos", error);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (access.loading) return;
    let active = true;
    const load = async () => {
      try {
        const data = await fetchScopedDocs<Omit<TeachingPlan, 'id'>>('teaching_plans', access, [
          orderBy('startDate', 'desc'),
        ]);
        if (active) {
          setPlans(data);
          setFetching(false);
        }
      } catch (error) {
        console.error("Erro ao buscar planos", error);
        if (active) {
          setFetching(false);
        }
      }
    };
    load();
    return () => { active = false; };
  }, [access]);

  const handleFileUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    setLoading(true);
    setTempPlanData(null);
    try {
      const data = await extractDataFromFile(file, 'TEACHING_PLAN');
      if (data && data.totalHours && data.modules) {
        // Sanitizar dados do MSEP para evitar crash de arrays undefined
        if (data.msep) {
          data.msep.objetivoGeral = data.msep.objetivoGeral || '';
          data.msep.capacidadesBasicas = Array.isArray(data.msep.capacidadesBasicas) ? data.msep.capacidadesBasicas : [];
          data.msep.capacidadesTecnicas = Array.isArray(data.msep.capacidadesTecnicas) ? data.msep.capacidadesTecnicas : [];
          data.msep.capacidadesSocioemocionais = Array.isArray(data.msep.capacidadesSocioemocionais) ? data.msep.capacidadesSocioemocionais : [];
          data.msep.conhecimentos = Array.isArray(data.msep.conhecimentos) ? data.msep.conhecimentos : [];
          data.msep.infraestrutura = data.msep.infraestrutura || '';
          data.msep.situacoesAprendizagem = data.msep.situacoesAprendizagem || '';
          data.msep.criteriosAvaliacao = data.msep.criteriosAvaliacao || '';
          data.msep.estrategiasEnsino = data.msep.estrategiasEnsino || '';
          data.msep.atividadesPraticas = Array.isArray(data.msep.atividadesPraticas) ? data.msep.atividadesPraticas : [];
          data.msep.instrumentosAvaliacao = Array.isArray(data.msep.instrumentosAvaliacao) ? data.msep.instrumentosAvaliacao : [];
        }
        setTempPlanData(data);
        setClassName(file.name.split('.')[0]); // Default name
        showToast('Matriz curricular extraída com sucesso pela Sentry AI!', 'success');
      } else {
        showToast('A IA não conseguiu extrair a Carga Horária e Módulos do documento.', 'error');
      }
    } catch (error: unknown) {
      const err = error as Error;
      showToast(err.message || 'Erro ao processar o arquivo.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateManualPlan = () => {
    setTempPlanData({
      totalHours: 120,
      modules: [
        { name: 'Módulo Técnico I', hours: 60, objective: '', technicalCapabilities: [], socioemotionalCapabilities: [], knowledge: [] }
      ],
      msep: {
        objetivoGeral: 'Capacitar os alunos nos fundamentos operacionais e teóricos aplicados no setor produtivo.',
        capacidadesBasicas: ['Comunicação ativa', 'Trabalho em equipe'],
        capacidadesTecnicas: ['Ler desenhos mecânicos', 'Operar instrumentos de metrologia'],
        capacidadesSocioemocionais: ['Resiliência', 'Ética profissional'],
        conhecimentos: ['Leitura e interpretação de desenhos', 'Conceitos de física básica'],
        infraestrutura: 'Laboratório de Metrologia e Ajustagem Mecânica',
        situacoesAprendizagem: 'Contexto: Uma empresa local precisa calibrar lote de eixos com precisão de micrômetro.\nDesafio: Realizar o ensaio, laudar o desvio e certificar o lote.',
        criteriosAvaliacao: 'Mapeia os desvios de precisão nos eixos e gera laudo técnico em conformidade com as tolerâncias operacionais.',
        estrategiasEnsino: 'Aulas teóricas expositivas com demonstração prática em bancada e exercícios de simulação.',
        atividadesPraticas: ['Prática 1: Ensaios dimensionais de eixos', 'Prática 2: Emissão de relatórios técnicos'],
        instrumentosAvaliacao: ['Rubricas de avaliação prática', 'Laudo técnico da entrega']
      }
    });
    setClassName('Nova Turma Manual');
    setStartDate('');
    setHoursPerDay(4);
    setSelectedDays([1, 2, 3, 4, 5]);
    setShowCreateArea(false);
  };

  const toggleDay = (day: number) => {
    setSelectedDays(prev => {
      const current = Array.isArray(prev) ? prev : [];
      const isSelected = current.some(d => Number(d) === day);
      if (isSelected) {
        return current.filter(d => Number(d) !== day);
      } else {
        return [...current, day].map(Number).sort();
      }
    });
  };

  const handleCalculateAndSave = async () => {
    if (!startDate) {
      showToast('Selecione a data de início.', 'error');
      return;
    }
    if (selectedDays.length === 0) {
      showToast('Selecione ao menos um dia da semana.', 'error');
      return;
    }
    if (!tempPlanData) {
      showToast('Nenhum plano de curso carregado.', 'error');
      return;
    }

    const safetyCheck = await enforceContentSafety({
      payload: { className, tempPlanData },
      source: 'Criação de Turma (Classes)',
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

    try {
      // 1. Fetch holidays from database (RBAC scoped)
      const holidayDocs = await fetchScopedDocs<{ date: string }>('calendars', access);
      const holidaysList: string[] = holidayDocs.map(d => d.date).filter(Boolean);

      // 2. Call Logistics Engine
      const result = calculateEndDate({
        startDate,
        totalHours: tempPlanData.totalHours,
        hoursPerDay,
        classDays: selectedDays,
        holidays: holidaysList
      });

      // 3. Save to Firestore
      const newPlan = {
        name: className,
        totalHours: tempPlanData.totalHours,
        startDate,
        endDate: result.endDate,
        hoursPerDay,
        classDays: selectedDays,
        modules: tempPlanData.modules,
        msep: tempPlanData.msep || null,
        createdByUid: access.uid || '',
        createdByEmail: access.email || '',
        editAuthorized: access.isAdmin,
      };

      if (!isFirestoreReady() || !db) {
        showToast('Modo local sem Firebase configurado: configure o .env para persistir turmas.', 'info');
        return;
      }

      await addDoc(collection(db, 'teaching_plans'), newPlan);
      showToast(`Turma planejada com sucesso! Fim do curso calculado para: ${result.endDate}`, 'success');
      
      // 4. Reset states
      setTempPlanData(null);
      setClassName('');
      setStartDate('');
      setShowCreateArea(false);
      await fetchPlans();
    } catch (error: unknown) {
      const err = error as Error;
      showToast('Erro ao calcular logística: ' + err.message, 'error');
    }
  };

  const weekDays = [
    { id: 0, label: 'Dom' }, { id: 1, label: 'Seg' }, { id: 2, label: 'Ter' },
    { id: 3, label: 'Qua' }, { id: 4, label: 'Qui' }, { id: 5, label: 'Sex' }, { id: 6, label: 'Sáb' }
  ];

  return (
    <div className="space-y-space-lg">
      {/* Executive Header — Google Stitch Pattern */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-sm">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <AppIcon name="verified" className="text-[0.875rem]" />
              Secretaria &amp; Matrículas
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              {plans.filter(p => canUserViewPlan(p, access)).length} Turma(s) Ativa(s)
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight">
            Gestão de Turmas &amp; Dossiê Digital
          </h1>
          <p className="font-body-md text-secondary max-w-2xl">
            {activeSubTab === 'turmas'
              ? 'Importe a matriz curricular via Sentry AI ou gerencie as turmas planejadas e autorizações de edição.'
              : 'Gerencie a lista de alunos matriculados e preencha as avaliações no Dossiê Digital.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-sm">
          <div className="flex bg-surface-container-low p-1 rounded-lg">
            <HelpTooltip
              placement="bottom"
              title="Turmas Planejadas & Plano de Curso"
              description="Veja suas turmas cadastradas, envie novos Planos de Curso (PDF, Word ou Excel) e configure o horário de aulas (início, horas/dia e dias da semana)."
            >
              <button
                type="button"
                onClick={() => setActiveSubTab('turmas')}
                className={`px-3.5 py-2 rounded-lg font-label-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeSubTab === 'turmas'
                    ? 'bg-inverse-surface text-inverse-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <AppIcon name="groups" className="text-[1rem]" />
                Turmas Planejadas
              </button>
            </HelpTooltip>
            <HelpTooltip
              placement="bottom"
              title="Alunos da Turma & Dossiê Digital"
              description="Cadastre ou importe a lista de alunos de cada turma (PDF, planilha ou manual) e registre o acompanhamento pedagógico, inclusive usando ditado por voz."
            >
              <button
                type="button"
                onClick={() => setActiveSubTab('alunos')}
                className={`px-3.5 py-2 rounded-lg font-label-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeSubTab === 'alunos'
                    ? 'bg-inverse-surface text-inverse-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <AppIcon name="folder_shared" className="text-[1rem]" />
                Alunos &amp; Dossiê Digital
              </button>
            </HelpTooltip>
          </div>

          {!tempPlanData && activeSubTab === 'turmas' && (
            <HelpTooltip
              placement="bottom"
              title="Upload do Plano de Curso / Nova Turma"
              description="Clique aqui para abrir a área de upload do Plano de Curso (PDF, DOCX, XLSX ou TXT). A IA extrai automaticamente módulos, carga horária e competências."
              tip="Você também pode criar a turma manualmente sem enviar arquivo."
            >
              <button
                type="button"
                onClick={() => setShowCreateArea(!showCreateArea)}
                className="h-10 px-space-md rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-md flex items-center gap-space-xs transition-all shadow-sm cursor-pointer"
              >
                <AppIcon name={showCreateArea ? 'expand_less' : 'add'} className="text-[1.125rem]" />
                <span>{showCreateArea ? 'Recolher Importação' : 'Nova Turma'}</span>
              </button>
            </HelpTooltip>
          )}
        </div>
      </section>

      {activeSubTab === 'turmas' ? (
        <>
          {/* Sentry AI Zone */}
      {!tempPlanData && showCreateArea && (
        <div className="bg-industrial-800 border border-industrial-700 rounded-xl p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 bg-accent/10 text-accent text-xs font-bold px-3 py-1 rounded-bl-lg flex items-center gap-1 border-b border-l border-accent/20">
            <Sparkles size={14} /> Sentry AI
          </div>
          
          <h2 className="text-lg font-medium text-on-surface mb-4 flex items-center gap-2">
            <BookOpen size={20} className="text-primary" />
            Upload do Plano de Curso / Matriz
            <HelpTooltip
              placement="right"
              title="Onde colocar o Plano de Curso"
              description="Arraste ou clique na caixa tracejada abaixo para enviar o arquivo oficial do Plano de Curso (PDF, Word, Excel ou TXT). Em seguida, basta informar data de início, horas/dia e dias da semana."
            />
          </h2>
          
          {loading ? (
            <div className="h-64 border-2 border-dashed border-primary/50 bg-primary/5 rounded-xl flex flex-col items-center justify-center">
              <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
              <p className="text-on-surface-variant font-medium">Sentry AI lendo a Matriz Curricular...</p>
            </div>
          ) : (
            <div className="space-y-4">
              <Dropzone 
                onDrop={handleFileUpload} 
                accept={{
                  'application/pdf': ['.pdf'],
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
                  'text/plain': ['.txt']
                }} 
                label="Arraste o PDF, Excel, Word ou TXT da Matriz do Curso"
              />
              <div className="flex items-center justify-center gap-4 py-2">
                <span className="h-[1px] bg-industrial-700 flex-1"></span>
                <span className="text-[10px] uppercase font-bold text-slate-500 font-mono">OU</span>
                <span className="h-[1px] bg-industrial-700 flex-1"></span>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleCreateManualPlan}
                  className="px-5 py-2.5 bg-industrial-900 hover:bg-industrial-750 text-on-surface-variant hover:text-on-surface border border-industrial-700 hover:border-industrial-600 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <Plus size={14} className="text-primary" />
                  Criar Turma Manualmente (Sem Arquivo)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Checkout Engine Panel */}
      {tempPlanData && (
        <div className="bg-industrial-800 border border-primary/30 rounded-xl p-6 relative shadow-[0_0_15px_rgba(59,130,246,0.1)]">
          <h2 className="text-xl font-medium text-on-surface mb-4 flex items-center gap-2">
            Configuração de Horário de Aulas &amp; Logística
            <HelpTooltip
              placement="right"
              title="Onde definir o Horário de Aulas"
              description="Informe o Nome da Turma, a Data de Início, quantas Horas por Dia ocorrem as aulas e selecione os Dias da Semana. O sistema calcula a data final descontando automaticamente os feriados do Calendário Escolar."
            />
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-on-surface-variant mb-1">Nome da Turma</label>
                <input 
                  type="text" 
                  value={className} 
                  onChange={e => setClassName(e.target.value)} 
                  className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-on-surface focus:border-primary outline-none text-sm" 
                />
              </div>

              <div className="bg-industrial-900 p-4 rounded-lg border border-industrial-700 space-y-4">
                <div className="flex justify-between items-center border-b border-industrial-750 pb-2">
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant font-mono">Estrutura Curricular</h4>
                    <p className="text-[9px] text-slate-500 font-mono">Carga Horária Total: <span className="text-primary font-bold">{tempPlanData.totalHours}h</span></p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const updatedModules = [...tempPlanData.modules, { name: `Módulo ${tempPlanData.modules.length + 1}`, hours: 40 }];
                      const newTotal = updatedModules.reduce((sum, m) => sum + m.hours, 0);
                      setTempPlanData({...tempPlanData, modules: updatedModules, totalHours: newTotal});
                    }}
                    className="text-[10px] bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 px-2 py-1 rounded font-bold transition-all cursor-pointer flex items-center gap-1"
                  >
                    <Plus size={10} /> Adicionar Módulo
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {tempPlanData.modules.map((mod, mIdx) => (
                    <div key={mIdx} className="flex gap-2 items-center bg-industrial-950 p-2 border border-industrial-750">
                      <input 
                        type="text" 
                        value={mod.name} 
                        onChange={e => {
                          const updated = [...tempPlanData.modules];
                          updated[mIdx] = { ...updated[mIdx], name: e.target.value };
                          setTempPlanData({...tempPlanData, modules: updated});
                        }}
                        placeholder="Nome do Módulo"
                        className="flex-1 bg-industrial-900 border border-industrial-700 rounded p-1 text-[11px] text-on-surface focus:border-primary outline-none"
                      />
                      <input 
                        type="number" 
                        value={mod.hours} 
                        onChange={e => {
                          const updated = [...tempPlanData.modules];
                          updated[mIdx] = { ...updated[mIdx], hours: Number(e.target.value) };
                          const newTotal = updated.reduce((sum, m) => sum + m.hours, 0);
                          setTempPlanData({...tempPlanData, modules: updated, totalHours: newTotal});
                        }}
                        placeholder="C.H."
                        className="w-16 bg-industrial-900 border border-industrial-700 rounded p-1 text-[11px] text-on-surface text-center focus:border-primary outline-none font-bold"
                        min={1}
                      />
                      {tempPlanData.modules.length > 1 && (
                        <button 
                          type="button"
                          onClick={() => {
                            const updated = tempPlanData.modules.filter((_, idx) => idx !== mIdx);
                            const newTotal = updated.reduce((sum, m) => sum + m.hours, 0);
                            setTempPlanData({...tempPlanData, modules: updated, totalHours: newTotal});
                          }}
                          className="text-red-500 hover:text-primary text-xs px-1 cursor-pointer font-bold"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-on-surface-variant mb-1">Data de Início</label>
                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-on-surface [color-scheme:dark]" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-on-surface-variant mb-1">Horas por Dia</label>
                  <input type="number" min={1} max={12} value={hoursPerDay} onChange={e => setHoursPerDay(Number(e.target.value))} className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-on-surface" />
                </div>
              </div>

              <div>
                <label className="block text-sm text-on-surface-variant mb-2">Dias com Aula</label>
                <div className="flex gap-2">
                  {weekDays.map(d => (
                    <button key={d.id} type="button" onClick={(e) => { e.preventDefault(); toggleDay(d.id); }} className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${(Array.isArray(selectedDays) ? selectedDays : []).some(sd => Number(sd) === d.id) ? 'bg-primary text-white' : 'bg-industrial-900 text-slate-400 border border-industrial-700'}`}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Painel MSEP Sentry AI */}
          {tempPlanData.msep && (
            <details className="group mt-8 pt-6 border-t border-industrial-700">
              <summary className="flex justify-between items-center cursor-pointer font-bold text-xs uppercase text-slate-400 hover:text-on-surface select-none transition-colors mb-4">
                <span className="flex items-center gap-2">
                  <BookOpen size={16} className="text-primary group-open:animate-spin" />
                  Dados e Metodologia Pedagógica Extraídos (Opcional - Expandir para Editar)
                </span>
                <span className="text-[10px] text-primary group-open:hidden font-mono">Visualizar / Editar</span>
                <span className="text-[10px] text-slate-500 hidden group-open:inline font-mono">Recolher</span>
              </summary>
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Objetivo Geral</label>
                    <textarea 
                      value={tempPlanData!.msep!.objetivoGeral} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, objetivoGeral: e.target.value}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface h-10 outline-none focus:border-primary text-[11px] resize-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Capacidades Básicas</label>
                    <textarea 
                      value={tempPlanData!.msep!.capacidadesBasicas.join(', ')} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, capacidadesBasicas: e.target.value.split(',').map((s:string) => s.trim())}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface h-10 outline-none focus:border-primary text-[11px] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Capacidades Técnicas</label>
                    <textarea 
                      value={tempPlanData!.msep!.capacidadesTecnicas.join(', ')} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, capacidadesTecnicas: e.target.value.split(',').map((s:string) => s.trim())}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface h-10 outline-none focus:border-primary text-[11px] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Capacidades Socioemocionais</label>
                    <textarea 
                      value={tempPlanData!.msep!.capacidadesSocioemocionais.join(', ')} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, capacidadesSocioemocionais: e.target.value.split(',').map((s:string) => s.trim())}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface h-10 outline-none focus:border-primary text-[11px] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Conhecimentos / Temas</label>
                    <textarea 
                      value={tempPlanData!.msep!.conhecimentos.join(', ')} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, conhecimentos: e.target.value.split(',').map((s:string) => s.trim())}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface h-10 outline-none focus:border-primary text-[11px] resize-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Infraestrutura Necessária</label>
                    <input 
                      type="text"
                      value={tempPlanData!.msep!.infraestrutura} 
                      onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, infraestrutura: e.target.value}})}
                      className="w-full bg-industrial-900 border border-industrial-700 rounded p-1.5 text-on-surface text-[11px] outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* Seção Sugerida pela IA */}
                <div className="bg-industrial-900/50 border border-primary/20 rounded-xl p-4 relative">
                  <div className="absolute top-0 right-0 bg-accent/10 text-accent text-xs font-bold px-3 py-1 rounded-bl-lg flex items-center gap-1 border-b border-l border-accent/20">
                    <Sparkles size={14} /> Sentry AI
                  </div>
                  
                  <h3 className="text-sm font-medium text-primary mb-4 flex items-center gap-2">
                    Sugestões Pedagógicas
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Situações de Aprendizagem</label>
                      <textarea 
                        value={tempPlanData!.msep!.situacoesAprendizagem} 
                        onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, situacoesAprendizagem: e.target.value}})}
                        className="w-full bg-industrial-900 border border-primary/30 rounded p-1.5 text-on-surface h-12 focus:border-primary focus:ring-1 focus:ring-primary text-[11px] resize-none"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Atividades Práticas (Separadas por vírgula)</label>
                      <textarea 
                        value={tempPlanData!.msep!.atividadesPraticas.join(', ')} 
                        onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, atividadesPraticas: e.target.value.split(',').map((s:string) => s.trim())}})}
                        className="w-full bg-industrial-900 border border-primary/30 rounded p-1.5 text-on-surface h-10 text-[11px] resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Estratégias de Ensino</label>
                      <textarea 
                        value={tempPlanData!.msep!.estrategiasEnsino} 
                        onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, estrategiasEnsino: e.target.value}})}
                        className="w-full bg-industrial-900 border border-primary/30 rounded p-1.5 text-on-surface h-10 text-[11px] resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Critérios de Avaliação</label>
                      <textarea 
                        value={tempPlanData!.msep!.criteriosAvaliacao} 
                        onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, criteriosAvaliacao: e.target.value}})}
                        className="w-full bg-industrial-900 border border-primary/30 rounded p-1.5 text-on-surface h-10 text-[11px] resize-none"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Instrumentos de Avaliação</label>
                      <input 
                        type="text"
                        value={tempPlanData!.msep!.instrumentosAvaliacao.join(', ')} 
                        onChange={e => setTempPlanData({...tempPlanData!, msep: {...tempPlanData!.msep!, instrumentosAvaliacao: e.target.value.split(',').map((s:string) => s.trim())}})}
                        className="w-full bg-industrial-900 border border-primary/30 rounded p-1.5 text-on-surface text-[11px] outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </details>
          )}

          <div className="mt-8 flex justify-end gap-4">
            <button onClick={() => { setTempPlanData(null); setShowCreateArea(false); }} className="px-4 py-2 text-slate-400 hover:text-on-surface transition-colors">Cancelar</button>
            <button onClick={handleCalculateAndSave} className="bg-accent hover:bg-emerald-600 text-white px-6 py-2 rounded font-medium flex items-center gap-2 shadow-lg shadow-emerald-500/20">
              <Play size={18} />
              Rodar Motor Logístico e Salvar
            </button>
          </div>
        </div>
      )}

      {/* Lista de Turmas Salvas — Google Stitch Card Pattern */}
      <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-space-lg">
          <div className="flex flex-col">
            <span className="font-label-sm text-primary uppercase tracking-wider">
              Catálogo Institucional
            </span>
            <h2 className="font-headline-sm text-on-surface mt-0.5">Turmas Planejadas</h2>
          </div>
          <span className="px-3 py-1 rounded bg-surface-container-low text-secondary font-label-sm">
            {access.isAdmin
              ? 'Visão do Administrador Único (Todas as Turmas)'
              : 'Visão do Docente (Suas Turmas • Edição sob autorização do Admin)'}
          </span>
        </div>
        
        {fetching ? (
          <div className="text-center py-8 font-body-md text-secondary">Carregando turmas...</div>
        ) : plans.filter(p => canUserViewPlan(p, access)).length === 0 ? (
          <div className="text-center py-12 font-body-md text-secondary bg-surface-container-low rounded-xl">
            Nenhuma turma visível para seu perfil. Crie uma turma acima para começar.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            {plans
              .filter(p => canUserViewPlan(p, access))
              .map((p, i) => {
                const canEditThis = canUserEditPlan(p, access);
                return (
                  <div
                    key={p.id || i}
                    className="bg-surface-container-low hover:bg-surface-container transition-all p-space-md rounded-xl border-l-4 border-l-primary flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-4 mb-space-md">
                        <div>
                          <h3 className="font-title-md text-on-surface leading-snug">{p.name}</h3>
                          <p className="font-label-sm text-secondary mt-0.5">
                            Autor: {p.createdByEmail || SUPER_ADMIN_EMAIL}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {p.id && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!canEditThis) {
                                  showToast(
                                    'Edição bloqueada: você só pode editar turmas criadas por você.',
                                    'error'
                                  );
                                  return;
                                }
                                navigate(`/classes/edit/${p.id}`);
                              }}
                              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 font-label-sm shadow-sm cursor-pointer ${
                                canEditThis
                                  ? 'bg-surface-container-lowest hover:bg-inverse-surface text-on-surface hover:text-inverse-on-surface'
                                  : 'bg-surface-container-highest text-secondary opacity-75'
                              }`}
                              title={canEditThis ? 'Editar Turma' : 'Somente o autor ou Admin pode editar'}
                            >
                              {canEditThis ? <Edit3 size={14} /> : <Lock size={13} className="text-tertiary" />}
                              {canEditThis ? 'Editar' : 'Somente Leitura'}
                            </button>
                          )}

                          {p.id && canEditThis && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Deseja realmente excluir a turma "${p.name}"?`)) return;
                                try {
                                  if (!isFirestoreReady() || !db) return;
                                  await deleteDoc(doc(db, 'teaching_plans', p.id!));
                                  setPlans((prev) => prev.filter((item) => item.id !== p.id));
                                  showToast(`Turma "${p.name}" excluída.`, 'info');
                                } catch (e) {
                                  console.error(e);
                                  showToast('Erro ao excluir turma.', 'error');
                                }
                              }}
                              className="p-1.5 rounded-lg bg-error-container hover:opacity-90 text-on-error-container transition-all cursor-pointer"
                              title="Excluir Turma"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 bg-surface-container-lowest p-3 rounded-lg">
                        <div>
                          <p className="font-label-sm text-secondary uppercase">Início</p>
                          <p className="font-label-md text-on-surface">{new Date(p.startDate + 'T12:00:00').toLocaleDateString('pt-BR')}</p>
                        </div>
                        <div>
                          <p className="font-label-sm text-secondary uppercase">Término Calculado</p>
                          <p className="font-label-md text-emerald-700">{new Date(p.endDate + 'T12:00:00').toLocaleDateString('pt-BR')}</p>
                        </div>
                        <div>
                          <p className="font-label-sm text-secondary uppercase">Carga Horária</p>
                          <p className="font-label-md text-on-surface">{p.totalHours}h ({p.hoursPerDay}h/dia)</p>
                        </div>
                        <div>
                          <p className="font-label-sm text-secondary uppercase">Módulos</p>
                          <p className="font-label-md text-primary">{p.modules?.length || 0} extraídos</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </>
  ) : (
    <StudentsAndDossier />
  )}
</div>
  );
}
