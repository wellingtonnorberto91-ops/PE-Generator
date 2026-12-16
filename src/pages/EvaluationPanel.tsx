import { AppIcon } from '../components/ui/AppIcon';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db, isFirestoreReady, canUserViewPlan } from '../firebase/config';
import { orderBy, where, doc, setDoc, getDoc } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs, withOwnerMetadata } from '../services/firestoreAccess';
import { enforceContentSafety } from '../services/contentModeration';
import type { FormativaDoc, FormativaTableRow } from '../types';
import { 
  correctExamWithAI
} from '../features/ai-core/gemini';
import { SentryCopilot } from '../components/layout/SentryCopilot';
import { showToast } from '../components/ui/toastBus';
import { 
  Award, Sparkles, Save, Printer, Loader2, Plus, Trash2, 
  ClipboardList, TrendingUp, Percent, AlertCircle, Upload, 
  Image, FileText, BookOpen
} from 'lucide-react';

interface ClassPlan {
  id: string;
  name: string;
  createdByUid?: string;
  createdByEmail?: string;
  editAuthorized?: boolean;
}

interface Student {
  id: string;
  name: string;
  ra: string;
}

interface Module {
  name: string;
  hours: number;
  objective?: string;
  technicalCapabilities?: string[];
  capacidadesTecnicas?: string[];
  knowledge?: string[];
  conhecimentos?: string[];
}

interface TeachingPlanDetails {
  id: string;
  name: string;
  modules: Module[];
}

interface Activity {
  id: string;
  title: string;
  description: string;
  resources: string;
  expectedResult: string;
  weight: number; // e.g., 0 to 100
}

interface StudentDelivery {
  studentId: string;
  activityId: string;
  grade: number; // 0 to 100
  evaluation: 'S' | 'NS' | 'D' | ''; // Satisfatório, Não Sat., Destaque
  fileName?: string;
  fileUrl?: string; // mock image/file
}

export function EvaluationPanel() {
  const access = useAuthAccess();
  const [rawClasses, setClasses] = useState<ClassPlan[]>([]);
  const classes = useMemo(
    () => rawClasses.filter(c => canUserViewPlan(c, access)),
    [rawClasses, access]
  );
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  
  const [selectedPlanDetails, setSelectedPlanDetails] = useState<TeachingPlanDetails | null>(null);
  const [selectedModuleIndex, setSelectedModuleIndex] = useState<number>(0);
  
  const [students, setStudents] = useState<Student[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [deliveries, setDeliveries] = useState<StudentDelivery[]>([]);
  
  type EvaluationTab = 'atividades' | 'lancamentos' | 'kpis' | 'relatorios' | 'plano' | 'scanner';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const validTabs: EvaluationTab[] = ['atividades', 'lancamentos', 'kpis', 'relatorios', 'plano', 'scanner'];
  const activeTab: EvaluationTab =
    tabParam && validTabs.includes(tabParam as EvaluationTab)
      ? (tabParam as EvaluationTab)
      : 'atividades';

  const handleTabChange = (tab: EvaluationTab) => {
    setSearchParams({ tab });
  };

  const [activeAssessmentPlan, setActiveAssessmentPlan] = useState<FormativaDoc | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [activeReportType, setActiveReportType] = useState<'plano' | 'geral' | 'individual' | 'dossie' | 'criterios' | 'ai_report' | null>(null);
  const [selectedStudentForReport, setSelectedStudentForReport] = useState<string>('');
  
  // Sentry AI States
  const [intentionForAI, setIntentionForAI] = useState<'SA' | 'ESTUDO_CASO' | 'TEORICA'>('SA');
  const [aiReportText, setAiReportText] = useState<string>('');
  const [isCopilotOpenForActivities, setIsCopilotOpenForActivities] = useState<boolean>(false);
  const [isCopilotOpenForReport, setIsCopilotOpenForReport] = useState<boolean>(false);
  
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Modal/Manual Activity Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newRes, setNewRes] = useState('');
  const [newResult, setNewResult] = useState('');

  // File Upload Simulations
  const [uploadingForStudent, setUploadingForStudent] = useState<{ studentId: string; activityId: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States para o Scanner de Provas por IA
  const [selectedStudentForScanner, setSelectedStudentForScanner] = useState<string>('');
  const [selectedActivityForScanner, setSelectedActivityForScanner] = useState<string>('');
  const [scannerFile, setScannerFile] = useState<File | null>(null);
  const [scannerFilePreview, setScannerFilePreview] = useState<string>('');
  const [scannerAnswerKey, setScannerAnswerKey] = useState<Record<string, string>>({
    '1': 'A',
    '2': 'B',
    '3': 'C',
    '4': 'D',
    '5': 'A'
  });
  const [scanning, setScanning] = useState(false);
  const [scannerResult, setScannerResult] = useState<{
    studentAnswers: Record<string, string>;
    score: number;
    feedback: string;
  } | null>(null);

  const handleScanExam = async () => {
    if (!scannerFile) {
      alert('Por favor, faça o upload de uma imagem do cartão-resposta.');
      return;
    }
    if (!selectedStudentForScanner) {
      alert('Por favor, selecione um estudante.');
      return;
    }
    if (!selectedActivityForScanner) {
      alert('Por favor, selecione uma atividade para lançar a nota.');
      return;
    }

    setScanning(true);
    setScannerResult(null);
    try {
      const result = await correctExamWithAI(scannerFile, scannerAnswerKey);
      setScannerResult(result);
    } catch (e) {
      console.error(e);
      alert('Erro ao corrigir a prova com a IA. Tente novamente.');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyScannerScore = async () => {
    if (!scannerResult || !selectedStudentForScanner || !selectedActivityForScanner) return;
    
    setSaving(true);
    try {
      setDeliveries(prev => {
        const idx = prev.findIndex(d => d.studentId === selectedStudentForScanner && d.activityId === selectedActivityForScanner);
        const updated = [...prev];
        const evaluationValue = scannerResult.score >= 85 ? 'D' : scannerResult.score >= 50 ? 'S' : 'NS';
        
        const newDelivery = {
          studentId: selectedStudentForScanner,
          activityId: selectedActivityForScanner,
          grade: scannerResult.score,
          evaluation: evaluationValue as 'S' | 'NS' | 'D' | '',
          fileName: scannerFile?.name || 'gabarito_escaner.jpg',
          fileUrl: 'document_icon'
        };

        if (idx !== -1) {
          updated[idx] = newDelivery;
        } else {
          updated.push(newDelivery);
        }
        
        // Persistir no Firestore
        const dataId = `${selectedClassId}_mod_${selectedModuleIndex}`;
        if (isFirestoreReady() && db) {
          setDoc(
            doc(db, 'evaluation_data', dataId),
            withOwnerMetadata(
              {
                classId: selectedClassId,
                moduleIndex: selectedModuleIndex,
                activities,
                deliveries: updated,
                updatedAt: new Date(),
              },
              access
            )
          ).then(() => {
            alert(`Nota de ${scannerResult.score} pontos atribuída com sucesso ao aluno!`);
          }).catch(err => {
            console.error("Erro ao salvar no Firestore após escanear", err);
            alert("A nota foi atualizada na tela, mas houve um erro ao persistir no banco.");
          });
        }
        
        return updated;
      });
      
      // Resetar o scanner após sucesso
      setScannerFile(null);
      setScannerFilePreview('');
      setScannerResult(null);
    } catch (e) {
      console.error(e);
      alert('Erro ao lançar a nota.');
    } finally {
      setSaving(false);
    }
  };

  // Load classes/plans
  useEffect(() => {
    if (access.loading) return;
    let active = true;
    const fetchClasses = async () => {
      try {
        const docs = await fetchScopedDocs<Omit<ClassPlan, 'id'>>('teaching_plans', access, [
          orderBy('startDate', 'desc'),
        ]);
        if (!active) return;
        const data: ClassPlan[] = docs.map(d => ({
          id: d.id,
          name: d.name,
          createdByUid: d.createdByUid,
          createdByEmail: d.createdByEmail,
          editAuthorized: d.editAuthorized,
        }));
        setClasses(data);
        if (data.length > 0) {
          setSelectedClassId(data[0].id);
        }
      } catch (e) {
        console.error("Erro ao carregar turmas", e);
      }
    };
    fetchClasses();
    return () => { active = false; };
  }, [access]);

  // Load details of the selected plan (modules, etc.)
  useEffect(() => {
    if (!selectedClassId || !isFirestoreReady() || !db) return;
    const firestore = db;
    const fetchPlanDetails = async () => {
      try {
        const planSnap = await getDoc(doc(firestore, 'teaching_plans', selectedClassId));
        if (planSnap.exists()) {
          const data = planSnap.data();
          setSelectedPlanDetails({
            id: planSnap.id,
            name: data.name || '',
            modules: data.modules || []
          });
          setSelectedModuleIndex(0);
        }
      } catch (e) {
        console.error("Erro ao carregar detalhes do plano de ensino", e);
      }
    };
    fetchPlanDetails();
  }, [selectedClassId]);

  // Load students & activities & deliveries & assessment plan
  useEffect(() => {
    if (!selectedClassId || !selectedPlanDetails || access.loading) return;
    const fetchStudentsAndData = async () => {
      setLoadingStudents(true);
      setLoadingPlan(true);
      try {
        // 1. Fetch Students (RBAC scoped)
        const list = await fetchScopedDocs<Omit<Student, 'id'>>('students', access, [
          where('classId', '==', selectedClassId),
        ]);
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(list);

        // 2. Fetch or load activities & deliveries for this specific module from Firestore
        const dataId = `${selectedClassId}_mod_${selectedModuleIndex}`;
        if (isFirestoreReady() && db) {
          const evalSnap = await getDoc(doc(db, 'evaluation_data', dataId));
          if (evalSnap.exists()) {
            const evalData = evalSnap.data();
            setActivities(evalData.activities || []);
            setDeliveries(evalData.deliveries || []);
            setAiReportText(evalData.aiReportText || '');
          } else {
            setActivities([]);
            setDeliveries([]);
            setAiReportText('');
          }
        }

        // 3. Fetch correspondente da coleção assessments_formativa (RBAC scoped)
        const activeModule = selectedPlanDetails.modules[selectedModuleIndex];
        const activeModuleName = activeModule?.name || '';
        const snapPlans = await fetchScopedDocs<Omit<FormativaDoc, 'id'>>('assessments_formativa', access, [
          where('planId', '==', selectedClassId),
          where('unitName', '==', activeModuleName),
        ]);
        if (snapPlans.length > 0) {
          setActiveAssessmentPlan(snapPlans[0]);
        } else {
          setActiveAssessmentPlan(null);
        }
      } catch (e) {
        console.error("Erro ao carregar dados", e);
      } finally {
        setLoadingStudents(false);
        setLoadingPlan(false);
      }
    };
    fetchStudentsAndData();
  }, [selectedClassId, selectedPlanDetails, selectedModuleIndex, access]);

  const activeModule = selectedPlanDetails?.modules[selectedModuleIndex];



  const handleApplyCopilotActivities = (result: unknown) => {
    if (!result || !Array.isArray(result)) return;
    const items = result as Array<Partial<Activity>>;
    const newActs: Activity[] = items.map((act, index) => ({
      id: `act_${Date.now()}_${index}`,
      title: act.title || `Atividade ${index + 1}`,
      description: act.description || '',
      resources: act.resources || '',
      expectedResult: act.expectedResult || '',
      weight: Math.round(100 / items.length)
    }));
    
    setActivities(newActs);

    // Initialize deliveries
    const newDels: StudentDelivery[] = [];
    students.forEach(student => {
      newActs.forEach(act => {
        newDels.push({
          studentId: student.id,
          activityId: act.id,
          grade: 0,
          evaluation: ''
        });
      });
    });
    setDeliveries(newDels);
  };

  // Add manual activity
  const handleAddManualActivity = () => {
    if (!newTitle.trim()) {
      alert('Por favor, informe o título da atividade.');
      return;
    }
    const newAct: Activity = {
      id: `act_${Date.now()}`,
      title: newTitle.trim(),
      description: newDesc.trim() || 'Sem descrição.',
      resources: newRes.trim() || 'Não especificados.',
      expectedResult: newResult.trim() || 'A combinar com o docente.',
      weight: 50
    };
    
    const updatedActs = [...activities, newAct];
    setActivities(updatedActs);
    
    // Add deliveries for the new activity
    const newDels = [...deliveries];
    students.forEach(student => {
      newDels.push({
        studentId: student.id,
        activityId: newAct.id,
        grade: 0,
        evaluation: ''
      });
    });
    setDeliveries(newDels);

    setNewTitle('');
    setNewDesc('');
    setNewRes('');
    setNewResult('');
    setShowAddForm(false);
  };

  // Delete activity
  const handleDeleteActivity = (id: string) => {
    setActivities(activities.filter(a => a.id !== id));
    setDeliveries(deliveries.filter(d => d.activityId !== id));
  };

  // Handle grade sheet inputs
  const handleDeliveryChange = (
    studentId: string,
    activityId: string,
    field: 'grade' | 'evaluation',
    value: string | number
  ) => {
    setDeliveries(prev => {
      const idx = prev.findIndex(d => d.studentId === studentId && d.activityId === activityId);
      const updated = [...prev];
      if (idx !== -1) {
        updated[idx] = {
          ...updated[idx],
          [field]: field === 'grade' ? Number(value) : (value === 'S' || value === 'NS' || value === 'D' ? value : '')
        };
      } else {
        updated.push({
          studentId,
          activityId,
          grade: field === 'grade' ? Number(value) : 0,
          evaluation: field === 'evaluation' && (value === 'S' || value === 'NS' || value === 'D') ? value : '',
          fileName: ''
        });
      }
      return updated;
    });
  };

  // Mock File Upload
  const triggerFileUpload = (studentId: string, activityId: string) => {
    setUploadingForStudent({ studentId, activityId });
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 100);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && uploadingForStudent) {
      const { studentId, activityId } = uploadingForStudent;
      setDeliveries(prev => {
        const idx = prev.findIndex(d => d.studentId === studentId && d.activityId === activityId);
        const updated = [...prev];
        if (idx !== -1) {
          updated[idx] = {
            ...updated[idx],
            fileName: file.name,
            fileUrl: file.type.startsWith('image/') 
              ? 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=200&auto=format&fit=crop'
              : 'document_icon'
          };
        }
        return updated;
      });
      setUploadingForStudent(null);
    }
  };

  // Save whole panel evaluation state to database
  const handleSaveEvaluation = async () => {
    if (!selectedClassId || !selectedPlanDetails) return;
    const safetyCheck = await enforceContentSafety({
      payload: { activities, deliveries, aiReportText },
      source: 'Painel de Avaliações e Pareceres (EvaluationPanel)',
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
      if (safetyCheck.suspended) window.location.assign('/login');
      return;
    }
    setSaving(true);
    try {
      if (!isFirestoreReady() || !db) {
        showToast('Modo local sem Firebase configurado.', 'info');
        return;
      }
      const dataId = `${selectedClassId}_mod_${selectedModuleIndex}`;
      await setDoc(
        doc(db, 'evaluation_data', dataId),
        withOwnerMetadata(
          {
            classId: selectedClassId,
            moduleIndex: selectedModuleIndex,
            activities,
            deliveries,
            aiReportText,
            updatedAt: new Date(),
          },
          access
        )
      );
      showToast('Painel de Atividades e Resultados salvo com sucesso!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Erro ao salvar os resultados no Firestore.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Sincronização Inteligente: Notas de Atividades -> Critérios do Plano de Ensino
  const handleSyncActivitiesToCriteria = async () => {
    if (!activeAssessmentPlan || activities.length === 0 || students.length === 0) {
      showToast('Nenhum plano de ensino ou atividades de avaliação encontradas para sincronizar.', 'error');
      return;
    }
    
    setSaving(true);
    try {
      const updatedTableRows = [...activeAssessmentPlan.tableRows];
      
      students.forEach(student => {
        const studentDels = deliveries.filter(d => d.studentId === student.id);
        if (studentDels.length === 0) return;
        
        let sumGrades = 0;
        let count = 0;
        studentDels.forEach(d => {
          sumGrades += d.grade || 0;
          count++;
        });
        
        const avg = count > 0 ? sumGrades / count : 0;
        
        let concept: 'S' | 'NS' | 'D' | '' = '';
        if (avg >= 85) {
          concept = 'D';
        } else if (avg >= 50) {
          concept = 'S';
        } else {
          concept = 'NS';
        }
        
        updatedTableRows.forEach(row => {
          if (!row.studentEvaluations) {
            row.studentEvaluations = {};
          }
          row.studentEvaluations[student.id] = concept;
        });
      });
      
      if (!isFirestoreReady() || !db) return;
      const planDocRef = doc(db, 'assessments_formativa', activeAssessmentPlan.id);
      await setDoc(
        planDocRef,
        withOwnerMetadata(
          {
            ...activeAssessmentPlan,
            tableRows: updatedTableRows,
            updatedAt: new Date(),
          },
          access
        ),
        { merge: true }
      );
      
      setActiveAssessmentPlan((prev) => (prev ? { ...prev, tableRows: updatedTableRows } : null));
      showToast('Tabela de critérios do plano de ensino alimentada com sucesso!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Erro ao sincronizar dados de avaliação com a tabela de critérios.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // KPI Calculations
  const kpis = useMemo(() => {
    if (students.length === 0 || activities.length === 0) {
      return { avgGrade: 0, successRate: 0, needsSupport: [] as Student[], topStudents: [] as Student[] };
    }
    let totalGradeSum = 0;
    let totalEvaluations = 0;
    let satisfiedCount = 0;
    const studentStats: Record<string, { totalGrade: number; count: number; hasNS: boolean }> = {};
    
    students.forEach(s => {
      studentStats[s.id] = { totalGrade: 0, count: 0, hasNS: false };
    });

    deliveries.forEach(d => {
      if (studentStats[d.studentId]) {
        studentStats[d.studentId].totalGrade += d.grade || 0;
        studentStats[d.studentId].count += 1;
        totalGradeSum += d.grade || 0;
        totalEvaluations += 1;
        if (d.evaluation === 'S' || d.evaluation === 'D') {
          satisfiedCount += 1;
        } else if (d.evaluation === 'NS') {
          studentStats[d.studentId].hasNS = true;
        }
      }
    });

    const needsSupport: Student[] = [];
    const studentAvgs = students.map(s => {
      const stat = studentStats[s.id];
      const avg = stat?.count > 0 ? stat.totalGrade / stat.count : 0;
      if (stat?.hasNS || (stat?.count > 0 && avg < 50)) {
        needsSupport.push(s);
      }
      return { student: s, avg };
    });

    studentAvgs.sort((a, b) => b.avg - a.avg);

    return {
      avgGrade: totalEvaluations > 0 ? Math.round(totalGradeSum / totalEvaluations) : 0,
      successRate: totalEvaluations > 0 ? Math.round((satisfiedCount / totalEvaluations) * 100) : 0,
      needsSupport,
      topStudents: studentAvgs.slice(0, 3).map(a => a.student)
    };
  }, [students, activities, deliveries]);

  const renderPlan = activeAssessmentPlan || {
    schoolName: "Unidade de Educação Profissional",
    courseName: selectedPlanDetails?.name || "Curso Técnico",
    semester: activeModule?.name ? "Módulo" : "Módulo Geral",
    unitName: activeModule?.name || "Unidade Curricular",
    learningContext: "Situação de aprendizagem contextualizada baseada nos desafios práticos do módulo técnico correspondente.",
    capabilities: activeModule?.technicalCapabilities || activeModule?.capacidadesTecnicas || ["Executar montagem industrial", "Garantir conformidade técnica e de segurança"],
    knowledgeList: activeModule?.knowledge || activeModule?.conhecimentos || ["Fundamentos do Eixo", "Boas Práticas Operacionais"],
    tableRows: (activeModule?.technicalCapabilities || activeModule?.capacidadesTecnicas || ["Executar montagem e manutenção", "Calibrar sistemas operacionais"]).map(cap => ({
      capability: cap,
      criterion: `Demonstra proficiência operacional em: ${cap}`,
      studentEvaluations: {}
    })),
    rubricLevels: [
      { nivel: 1, description: "Nenhum critério crítico atendido", type: "Insatisfatório", grade: 1.0 },
      { nivel: 2, description: "Critérios críticos parcialmente atingidos", type: "Em Desenvolvimento", grade: 4.0 },
      { nivel: 3, description: "Todos os critérios críticos atingidos", type: "Satisfatório", grade: 7.0 },
      { nivel: 4, description: "Todos os críticos + critérios desejáveis atingidos", type: "Excelente", grade: 10.0 }
    ]
  };



  const handleApplyCopilotReport = async (result: string) => {
    if (!result) return;
    setAiReportText(result);
    
    // Salvar no Firestore
    setSaving(true);
    try {
      if (!isFirestoreReady() || !db) return;
      const dataId = `${selectedClassId}_mod_${selectedModuleIndex}`;
      await setDoc(
        doc(db, 'evaluation_data', dataId),
        withOwnerMetadata(
          {
            classId: selectedClassId,
            moduleIndex: selectedModuleIndex,
            activities,
            deliveries,
            aiReportText: result,
            updatedAt: new Date(),
          },
          access
        )
      );
      alert("Parecer Pedagógico elaborado e salvo com sucesso!");
    } catch (e) {
      console.error("Erro ao salvar parecer de IA", e);
      alert("Houve uma falha ao persistir o parecer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Hidden File Input for mock uploads */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        className="hidden" 
        accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
      />

      {/* ── PRINTING REPORT TEMPLATES (CONDITIONAL FOR PAPER) ── */}
      <div className="hidden print:block print:bg-white print:text-black p-6 w-full">
        
        {/* TEMPLATE 1: RELATÓRIO GERAL DA TURMA */}
        {activeReportType === 'geral' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b-2 border-gray-800 pb-3">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">Ficha Pedagógica de Rendimento Geral</h1>
                <p className="text-xs text-gray-600 mt-1">PE Generator • Metodologia por Competências</p>
              </div>
              <div className="text-right text-xs font-mono">
                <p className="font-bold">Turma: {selectedPlanDetails?.name}</p>
                <p className="text-gray-600">Módulo/UC: {activeModule?.name}</p>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-3 gap-4 border border-gray-300 p-4 bg-gray-50 rounded-lg">
              <div className="text-center">
                <p className="text-[10px] uppercase font-bold text-gray-500">Média Geral da Turma</p>
                <p className="text-xl font-bold text-gray-900 mt-1 font-mono">{kpis.avgGrade} pts</p>
              </div>
              <div className="text-center border-x border-gray-300">
                <p className="text-[10px] uppercase font-bold text-gray-500">Taxa de Satisfação</p>
                <p className="text-xl font-bold text-gray-900 mt-1 font-mono">{kpis.successRate}%</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] uppercase font-bold text-gray-500">Suporte Pedagógico</p>
                <p className="text-xl font-bold text-red-600 mt-1 font-mono">{kpis.needsSupport.length} Alunos</p>
              </div>
            </div>

            {/* Tabela de Notas Consolidadas */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold text-gray-800">1. Desempenho Geral dos Alunos</h3>
              <table className="w-full text-left text-[11px] border border-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                    <th className="p-2 border-r border-gray-300 w-1/3">Aluno</th>
                    <th className="p-2 border-r border-gray-300 w-24">RA</th>
                    {activities.map(a => (
                      <th key={a.id} className="p-2 border-r border-gray-300 text-center">{a.title.split(':')[0]}</th>
                    ))}
                    <th className="p-2 text-center">Aproveitamento</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, idx) => {
                    const sDels = deliveries.filter(d => d.studentId === s.id);
                    const sSatisfied = sDels.filter(d => d.evaluation === 'S' || d.evaluation === 'D').length;
                    const sTotal = sDels.length;
                    const percent = sTotal > 0 ? Math.round((sSatisfied / sTotal) * 100) : 0;
                    return (
                      <tr key={idx} className="border-b border-gray-300">
                        <td className="p-2 border-r border-gray-300 font-medium text-gray-900">{s.name}</td>
                        <td className="p-2 border-r border-gray-300 font-mono">{s.ra}</td>
                        {activities.map(a => {
                          const del = deliveries.find(d => d.studentId === s.id && d.activityId === a.id);
                          return (
                            <td key={a.id} className="p-2 border-r border-gray-300 text-center font-bold font-mono">
                              {del?.evaluation || '-'} <span className="text-[9px] text-gray-500 font-normal">({del?.grade || 0} pts)</span>
                            </td>
                          );
                        })}
                        <td className="p-2 text-center font-bold font-mono">{percent}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Assinaturas */}
            <div className="mt-12 pt-8 border-t border-gray-300 flex justify-between text-xs">
              <div>
                <p className="text-gray-500">Docente Responsável</p>
                <div className="mt-8 border-b border-gray-400 w-64" />
                <p className="mt-1 font-bold">Prof. Wellington</p>
              </div>
              <div className="text-right">
                <p className="text-gray-500">Data de Emissão: {new Date().toLocaleDateString()}</p>
              </div>
            </div>
          </div>
        )}

        {/* TEMPLATE 2: BOLETIM INDIVIDUAL DO ALUNO */}
        {activeReportType === 'individual' && (() => {
          const student = students.find(s => s.id === selectedStudentForReport);
          if (!student) return <p className="text-center py-8">Nenhum aluno selecionado.</p>;
          const studentDels = deliveries.filter(d => d.studentId === student.id);
          const studentPlanRows = activeAssessmentPlan?.tableRows || [];
          
          return (
            <div className="space-y-6">
              <div className="flex justify-between items-center border-b-2 border-gray-800 pb-3">
                <div>
                  <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">Ficha Individual de Avaliação Formativa</h1>
                  <p className="text-xs text-gray-600 mt-1">PE Generator • Acompanhamento de Rendimento Individual</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold">Turma: {selectedPlanDetails?.name}</p>
                  <p className="text-gray-600">Módulo/UC: {activeModule?.name}</p>
                </div>
              </div>

              {/* Identificação Aluno */}
              <div className="grid grid-cols-2 gap-4 border border-gray-300 p-4 bg-gray-50 rounded-lg text-xs">
                <div><strong>Nome do Estudante:</strong> <span className="text-gray-900 font-bold">{student.name}</span></div>
                <div><strong>Registro Acadêmico (RA):</strong> <span className="text-gray-900 font-mono font-bold">{student.ra}</span></div>
              </div>

              {/* Status de Critérios */}
              <div className="space-y-3">
                <h3 className="text-xs uppercase font-bold text-gray-800">1. Desempenho nos Critérios Pedagógicos</h3>
                <table className="w-full text-left text-[11px] border border-gray-300 border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                      <th className="p-2 border-r border-gray-300 w-1/2 font-bold">Capacidade Técnica</th>
                      <th className="p-2 border-r border-gray-300 font-bold">Critério Formulado</th>
                      <th className="p-2 text-center w-24 font-bold">Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentPlanRows.map((row: FormativaTableRow, idx: number) => {
                      const concept = row.studentEvaluations?.[student.id] || '-';
                      const conceptLabels: Record<string, string> = {
                        'D': 'Destaque',
                        'S': 'Satisfatório',
                        'NS': 'Não Satisfatório'
                      };
                      return (
                        <tr key={idx} className="border-b border-gray-300">
                          <td className="p-2 border-r border-gray-300 font-medium text-gray-900 leading-tight">{row.capability}</td>
                          <td className="p-2 border-r border-gray-300 text-gray-700 leading-tight">{row.criterion}</td>
                          <td className="p-2 text-center font-bold font-mono text-gray-900">{conceptLabels[concept] || 'A avaliar'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Atividades Práticas de Laboratório */}
              <div className="space-y-3">
                <h3 className="text-xs uppercase font-bold text-gray-800">2. Notas Obtidas nos Desafios Práticos</h3>
                <table className="w-full text-left text-[11px] border border-gray-300 border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                      <th className="p-2 border-r border-gray-300 w-1/2 font-bold">Título da Atividade Prática</th>
                      <th className="p-2 border-r border-gray-300 text-center w-32 font-bold">Conceito</th>
                      <th className="p-2 text-center w-28 font-bold">Nota Obtida</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.map((a, idx) => {
                      const del = studentDels.find(d => d.activityId === a.id);
                      return (
                        <tr key={idx} className="border-b border-gray-300">
                          <td className="p-2 border-r border-gray-300 font-medium text-gray-900">{a.title}</td>
                          <td className="p-2 border-r border-gray-300 text-center">{del?.evaluation === 'D' ? 'Destaque' : del?.evaluation === 'S' ? 'Satisfatório' : del?.evaluation === 'NS' ? 'Não Sat.' : '-'}</td>
                          <td className="p-2 text-center font-bold font-mono">{del?.grade || 0} / 100 pts</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Parecer Descritivo e Assinaturas */}
              <div className="border border-gray-300 p-4 rounded-lg space-y-3">
                <p className="text-xs font-bold uppercase text-gray-700">3. Parecer Descritivo Pedagógico</p>
                <div className="h-20 border-b border-dashed border-gray-400 w-full" />
              </div>

              <div className="mt-12 pt-8 border-t border-gray-300 grid grid-cols-2 gap-8 text-xs">
                <div>
                  <p className="text-gray-500">Assinatura do Docente</p>
                  <div className="mt-8 border-b border-gray-400 w-full" />
                  <p className="mt-1 font-bold">Prof. Wellington</p>
                </div>
                <div>
                  <p className="text-gray-500">Assinatura do Estudante</p>
                  <div className="mt-8 border-b border-gray-400 w-full" />
                  <p className="mt-1 font-bold">{student.name}</p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TEMPLATE 3: DOSSIÊ DE EVIDÊNCIAS DIGITAL */}
        {activeReportType === 'dossie' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b-2 border-gray-800 pb-3">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">Dossiê Digital de Evidências Técnicas</h1>
                <p className="text-xs text-gray-600 mt-1">PE Generator • Registro de Entregáveis e Arquivos Operacionais</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-bold">Turma: {selectedPlanDetails?.name}</p>
                <p className="text-gray-600">Módulo/UC: {activeModule?.name}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs uppercase font-bold text-gray-800">1. Lista de Evidências e Arquivos por Estudante</h3>
              <table className="w-full text-left text-[10px] border border-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                    <th className="p-2 border-r border-gray-300 w-1/4 font-bold">Aluno</th>
                    <th className="p-2 border-r border-gray-300 w-24 font-bold">RA</th>
                    {activities.map(a => (
                      <th key={a.id} className="p-2 border-r border-gray-300 text-center w-48 font-bold">{a.title.split(':')[0]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, idx) => (
                    <tr key={idx} className="border-b border-gray-300">
                      <td className="p-2 border-r border-gray-300 font-medium text-gray-900">{s.name}</td>
                      <td className="p-2 border-r border-gray-300 font-mono">{s.ra}</td>
                      {activities.map(a => {
                        const del = deliveries.find(d => d.studentId === s.id && d.activityId === a.id);
                        return (
                          <td key={a.id} className="p-2 border-r border-gray-300 align-middle">
                            {del?.fileName ? (
                              <div className="space-y-1">
                                <p className="font-semibold text-gray-800 truncate" title={del.fileName}>{del.fileName}</p>
                                <p className="text-[8px] text-gray-500 font-mono">Status: Entregue ({del.grade} pts)</p>
                              </div>
                            ) : (
                              <span className="text-gray-400 italic">Nenhum anexo</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-12 pt-8 border-t border-gray-300 flex justify-between text-xs">
              <div>
                <p className="text-gray-500">Assinatura da Supervisão Pedagógica</p>
                <div className="mt-8 border-b border-gray-400 w-64" />
              </div>
              <div className="text-right">
                <p className="text-gray-500">Data de Geração: {new Date().toLocaleDateString()}</p>
              </div>
            </div>
          </div>
        )}

        {/* TEMPLATE 4: REGISTRO DE CRITÉRIOS INTEGRADOS */}
        {activeReportType === 'criterios' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b-2 border-gray-800 pb-3">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">Registro de Critérios de Avaliação</h1>
                <p className="text-xs text-gray-600 mt-1">PE Generator • Relatório de Avaliação por Capacidade</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-bold">Turma: {selectedPlanDetails?.name}</p>
                <p className="text-gray-600">Módulo/UC: {activeModule?.name}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs uppercase font-bold text-gray-800">1. Matriz de Avaliação Formativa de Critérios</h3>
              <table className="w-full text-left text-[10px] border border-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                    <th className="p-2 border-r border-gray-300 w-1/4 font-bold">Capacidade Pedagógica</th>
                    <th className="p-2 border-r border-gray-300 w-1/3 font-bold">Critério de Desempenho</th>
                    {students.map(s => (
                      <th key={s.id} className="p-2 border-r border-gray-300 text-center font-bold text-[9px] truncate max-w-[60px]" title={s.name}>
                        {s.name.split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {renderPlan.tableRows.map((row: FormativaTableRow, rIdx: number) => (
                    <tr key={rIdx} className="border-b border-gray-300">
                      <td className="p-2 border-r border-gray-300 font-medium text-gray-900 leading-tight">{row.capability}</td>
                      <td className="p-2 border-r border-gray-300 text-gray-700 leading-tight">{row.criterion}</td>
                      {students.map(s => {
                        const val = row.studentEvaluations?.[s.id] || '-';
                        return (
                          <td key={s.id} className="p-2 border-r border-gray-300 text-center font-bold font-mono text-gray-800">
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Legendas */}
            <div className="border border-gray-300 p-3 rounded-lg text-[9px] font-mono space-y-1 bg-gray-50">
              <p className="font-bold text-gray-800">Legenda de Conceitos da Metodologia por Competências:</p>
              <p><strong>D</strong>: Destaque (Aproveitamento superior a 85% e domínio autônomo da capacidade)</p>
              <p><strong>S</strong>: Satisfatório (Aproveitamento de 50% a 84% com domínio básico da capacidade)</p>
              <p><strong>NS</strong>: Não Satisfatório (Aproveitamento inferior a 50%, necessitando suporte pedagógico)</p>
            </div>

            <div className="mt-12 pt-8 border-t border-gray-300 flex justify-between text-xs">
              <div>
                <p className="text-gray-500">Docente Responsável</p>
                <div className="mt-8 border-b border-gray-400 w-64" />
                <p className="mt-1 font-bold">Prof. Wellington</p>
              </div>
              <div className="text-right">
                <p className="text-gray-500">Data: ____/____/_______</p>
              </div>
            </div>
          </div>
        )}

        {/* TEMPLATE 5: PLANO DE ENSINO COMPLETO */}
        {activeReportType === 'plano' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b-2 border-gray-800 pb-3">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">Plano de Ensino por Competências</h1>
                <p className="text-xs text-gray-600 mt-1 font-medium">Educação Profissional • {renderPlan.schoolName}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-bold">Curso: {renderPlan.courseName}</p>
                <p className="text-gray-600">Semestre: {renderPlan.semester}</p>
              </div>
            </div>

            {/* Identificação */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold text-gray-800">1. Identificação da Unidade Curricular</h3>
              <table className="w-full text-xs border border-gray-300 border-collapse">
                <tbody>
                  <tr className="border-b border-gray-300">
                    <td className="p-2 bg-gray-50 font-bold w-1/4">Unidade Curricular:</td>
                    <td className="p-2 w-1/4">{renderPlan.unitName}</td>
                    <td className="p-2 bg-gray-50 font-bold w-1/4">Semestre:</td>
                    <td className="p-2 w-1/4">{renderPlan.semester}</td>
                  </tr>
                  <tr>
                    <td className="p-2 bg-gray-50 font-bold w-1/4">Docente:</td>
                    <td className="p-2 w-1/4">Prof. Wellington</td>
                    <td className="p-2 bg-gray-50 font-bold w-1/4">Eixo Temático:</td>
                    <td className="p-2 w-1/4">{('subjectName' in renderPlan ? renderPlan.subjectName : undefined) || renderPlan.unitName}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Fundamentos e Conhecimentos */}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="text-xs uppercase font-bold text-gray-800">2. Capacidades Técnicas</h3>
                <ul className="text-xs space-y-1 list-disc list-inside text-gray-700">
                  {renderPlan.capabilities.map((c: string, idx: number) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs uppercase font-bold text-gray-800">3. Conhecimentos</h3>
                <ul className="text-xs space-y-1 list-disc list-inside text-gray-700">
                  {renderPlan.knowledgeList.map((k: string, idx: number) => (
                    <li key={idx}>{k}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Situação de Aprendizagem */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold text-gray-800">4. Situação de Aprendizagem</h3>
              <div className="text-xs text-gray-700 border border-gray-300 p-3 bg-gray-50 rounded leading-relaxed">
                {renderPlan.learningContext}
              </div>
            </div>

            {/* Tabela de Critérios */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold text-gray-800">5. Tabela de Avaliação Formativa & Critérios</h3>
              <table className="w-full text-[10px] border border-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                    <th className="p-2 border-r border-gray-300 w-1/3">Capacidade Avaliada</th>
                    <th className="p-2 border-r border-gray-300 w-1/3">Critério de Desempenho</th>
                    {students.map(s => (
                      <th key={s.id} className="p-2 border-r border-gray-300 text-center font-bold text-[9px] truncate max-w-[50px]">{s.name.split(' ')[0]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {renderPlan.tableRows.map((row: FormativaTableRow, rIdx: number) => (
                    <tr key={rIdx} className="border-b border-gray-300">
                      <td className="p-2 border-r border-gray-300 font-medium text-gray-900 leading-tight">{row.capability}</td>
                      <td className="p-2 border-r border-gray-300 text-gray-700 leading-tight">{row.criterion}</td>
                      {students.map(s => (
                        <td key={s.id} className="p-2 border-r border-gray-300 text-center font-bold font-mono">{row.studentEvaluations?.[s.id] || '-'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Rubricas */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold text-gray-800">6. Níveis de Desempenho (Rubricas)</h3>
              <table className="w-full text-[10px] border border-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold">
                    <th className="p-2 border-r border-gray-300 w-12 text-center">Nível</th>
                    <th className="p-2 border-r border-gray-300">Critérios Atingidos</th>
                    <th className="p-2 border-r border-gray-300 w-32 font-bold">Classificação</th>
                    <th className="p-2 w-16 text-center font-bold">Nota Final</th>
                  </tr>
                </thead>
                <tbody>
                  {renderPlan.rubricLevels?.map((level, lIdx: number) => (
                    <tr key={lIdx} className="border-b border-gray-300">
                      <td className="p-2 border-r border-gray-300 text-center font-bold">{level.nivel}</td>
                      <td className="p-2 border-r border-gray-300 text-gray-700">{level.description}</td>
                      <td className="p-2 border-r border-gray-300 font-bold">{level.type}</td>
                      <td className="p-2 text-center font-bold font-mono">{level.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Assinaturas */}
            <div className="mt-12 pt-8 border-t border-gray-300 grid grid-cols-2 gap-8 text-xs">
              <div>
                <p className="text-gray-500">Docente Responsável</p>
                <div className="mt-8 border-b border-gray-400 w-full" />
                <p className="mt-1 font-bold">Prof. Wellington</p>
              </div>
              <div>
                <p className="text-gray-500">Aprovação da Coordenação Pedagógica</p>
                <div className="mt-8 border-b border-gray-400 w-full" />
                <p className="mt-1 font-bold">Data: ____/____/_______</p>
              </div>
            </div>
          </div>
        )}

        {/* TEMPLATE 6: PARECER PEDAGÓGICO DE IA (A4 LIMPO) */}
        {activeReportType === 'ai_report' && (
          <div className="space-y-6 text-black print:p-0 bg-white font-sans w-full">
            {parseMarkdownToJSX(aiReportText)}
          </div>
        )}
      </div>

      {/* ── SCREEN HEADER — Google Stitch Pattern ── */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm print:hidden">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-sm">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <AppIcon name="verified" className="text-[0.875rem]" />
              Desempenho &amp; Avaliações
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              {students.length} Aluno(s) • {activities.length} Atividade(s)
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight">
            Painel de Atividades &amp; Lançamentos
          </h1>
          <p className="font-body-md text-secondary max-w-2xl">
            Elaboração de avaliações guiadas por IA, portfólio de entregas, scanner óptico de provas e matriz de proficiência por competências.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-sm">
          <div className="flex flex-col gap-1 min-w-[200px]">
            <span className="font-label-sm text-secondary uppercase">Turma</span>
            <select 
              value={selectedClassId} 
              onChange={e => setSelectedClassId(e.target.value)}
              className="h-10 min-w-[200px] px-3 bg-surface-container-low border border-outline-variant/40 text-on-surface font-label-md rounded-lg outline-none focus:border-primary transition-all cursor-pointer"
            >
              {classes.length === 0 ? (
                <option value="" disabled>
                  Nenhuma turma cadastrada
                </option>
              ) : (
                classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)
              )}
            </select>
          </div>

          {selectedPlanDetails && selectedPlanDetails.modules.length > 0 && (
            <div className="flex flex-col gap-1 min-w-[220px]">
              <span className="font-label-sm text-secondary uppercase">Unidade Curricular</span>
              <select 
                value={selectedModuleIndex} 
                onChange={e => setSelectedModuleIndex(Number(e.target.value))}
                className="h-10 px-3 bg-surface-container-low border border-outline-variant/40 text-on-surface font-label-md rounded-lg outline-none focus:border-primary transition-all cursor-pointer max-w-[240px] sm:max-w-xs"
              >
                {selectedPlanDetails.modules.map((m, idx) => (
                  <option key={idx} value={idx}>{m.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* ── TAB NAVIGATION & SAVE ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-industrial-700 pb-3 print:hidden">
        <div className="flex flex-wrap bg-industrial-950 p-1 rounded-xl border border-industrial-700 self-start gap-1">
          {[
            {
              id: 'atividades',
              label: 'Atividades por IA',
              icon: <Sparkles size={13} />,
              tipTitle: 'Atividades Teóricas & Práticas',
              tipDesc:
                'Crie ou gere com IA provas, trabalhos, pesquisas e atividades práticas calibradas com as competências do curso.',
            },
            {
              id: 'lancamentos',
              label: 'Resultados & Entregas',
              icon: <ClipboardList size={13} />,
              tipTitle: 'Lançar Notas & Upload Opcional',
              tipDesc:
                'Registre notas/conceitos dos alunos e, se desejar, faça o upload opcional de arquivos, fotos ou relatórios das atividades práticas.',
            },
            {
              id: 'scanner',
              label: 'Scanner de Provas',
              icon: <Image size={13} />,
              tipTitle: 'Correção Assistida por IA',
              tipDesc:
                'Envie a foto ou PDF de uma prova respondida para obter sugestão de correção e parecer pedagógico instantâneo.',
            },
            {
              id: 'kpis',
              label: 'KPIs & Suporte',
              icon: <TrendingUp size={13} />,
              tipTitle: 'Indicadores da Turma',
              tipDesc:
                'Acompanhe gráficos de rendimento, taxas de aprovação por critério e identifique rapidamente quem precisa de reforço.',
            },
            {
              id: 'relatorios',
              label: 'Impressão & Relatórios',
              icon: <Printer size={13} />,
              tipTitle: 'Baixar e Imprimir em A4',
              tipDesc:
                'Gere e imprima ou salve em PDF A4 suas atividades, provas, relatórios de entregas e boletins individuais dos alunos.',
            },
            {
              id: 'plano',
              label: 'Plano de Ensino',
              icon: <BookOpen size={13} />,
              tipTitle: 'Matriz Pedagógica & Critérios',
              tipDesc:
                'Visualize e imprima os critérios de avaliação por capacidade vinculados a esta unidade curricular.',
            },
          ].map(tab => (
            <HelpTooltip
              key={tab.id}
              placement="bottom"
              title={tab.tipTitle}
              description={tab.tipDesc}
            >
              <button
                onClick={() => handleTabChange(tab.id as EvaluationTab)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-primary text-white shadow-md'
                    : 'text-slate-400 hover:text-on-surface'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            </HelpTooltip>
          ))}
        </div>

        {activities.length > 0 && (
          <button
            onClick={handleSaveEvaluation}
            disabled={saving}
            className="px-5 py-2 bg-accent hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md self-end sm:self-auto cursor-pointer"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        )}
      </div>

      {/* Seletor Proeminente de Unidade Curricular */}
      {selectedPlanDetails && selectedPlanDetails.modules.length > 0 && (
        <div className="bg-industrial-850 border border-industrial-700 p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden shadow-xl relative overflow-hidden">
          <div className="absolute left-0 top-0 h-full w-1 bg-primary" />
          <div className="space-y-1 pl-2">
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider font-mono">Unidade Curricular Ativa</span>
            <h4 className="text-sm font-bold text-on-surface uppercase">{activeModule?.name || 'Selecione uma UC'}</h4>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <span className="text-xs text-slate-400 font-bold uppercase shrink-0">Mudar UC:</span>
            <select
              value={selectedModuleIndex}
              onChange={e => setSelectedModuleIndex(Number(e.target.value))}
              className="w-full md:w-72 bg-industrial-900 border border-industrial-700 text-on-surface text-xs rounded-xl p-3 outline-none focus:border-primary font-bold cursor-pointer transition-all hover:border-industrial-600"
            >
              {selectedPlanDetails.modules.map((m, idx) => (
                <option key={idx} value={idx}>{m.name}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* ── TAB CONTENT: 1. ATIVIDADES ── */}
      {activeTab === 'atividades' && (
        <div className="space-y-6 print:hidden">
          {/* Header card with action */}
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-xl">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />
            <div className="space-y-2">
              <h3 className="text-base font-bold text-on-surface uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="text-primary" size={16} />
                Gerador de Atividades Formativas por IA
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                O Sentry AI analisará os critérios de desempenho da Unidade Curricular <span className="text-primary font-semibold">{activeModule?.name}</span> para criar desafios práticos alinhados com o mercado de trabalho.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto items-stretch sm:items-center">
              <div className="flex items-center gap-2 bg-industrial-900 border border-industrial-700 rounded-xl p-1.5 px-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase font-mono tracking-wider shrink-0">Intenção:</span>
                <select
                  value={intentionForAI}
                  onChange={e => setIntentionForAI(e.target.value as 'SA' | 'ESTUDO_CASO' | 'TEORICA')}
                  className="bg-transparent text-on-surface text-xs font-bold outline-none cursor-pointer pr-4"
                >
                  <option value="SA">Desafio Prático (Situação Aprendizagem)</option>
                  <option value="ESTUDO_CASO">Estudo de Caso (Problema Técnico)</option>
                  <option value="TEORICA">Avaliação Teórica / Formativa</option>
                </select>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowAddForm(true)}
                  className="px-4 py-3 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 text-on-surface-variant rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
                >
                  <Plus size={14} /> Atividade Manual
                </button>
                <button
                  onClick={() => setIsCopilotOpenForActivities(true)}
                  disabled={!activeModule}
                  className="px-5 py-3 bg-gradient-to-r from-primary to-accent hover:from-blue-600 hover:to-emerald-600 disabled:opacity-60 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-all cursor-pointer shrink-0 font-mono"
                >
                  <Sparkles size={14} className="animate-pulse text-accent" />
                  Conversar com Copiloto
                </button>
              </div>
            </div>
          </div>

          {/* Form for manual addition */}
          {showAddForm && (
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 space-y-4 shadow-xl">
              <h4 className="text-sm font-bold text-on-surface uppercase border-b border-industrial-700 pb-2 flex items-center gap-1.5"><Plus size={16} /> Adicionar Atividade Avaliativa</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Título da Atividade *</label>
                  <input 
                    type="text" value={newTitle} onChange={e => setNewTitle(e.target.value)}
                    placeholder="Ex: Prática 03: Montagem de Placa de Circuito"
                    className="w-full bg-industrial-900 border border-industrial-700 rounded-xl px-3 py-2 text-sm text-on-surface focus:border-primary outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Recursos Necessários</label>
                  <input 
                    type="text" value={newRes} onChange={e => setNewRes(e.target.value)}
                    placeholder="Ex: Soldador, Estação de Retrabalho, PCB de testes"
                    className="w-full bg-industrial-900 border border-industrial-700 rounded-xl px-3 py-2 text-sm text-on-surface focus:border-primary outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Descrição do Desafio Prático</label>
                  <textarea 
                    value={newDesc} onChange={e => setNewDesc(e.target.value)} rows={3}
                    placeholder="Descreva detalhadamente o passo a passo que o aluno deve realizar..."
                    className="w-full bg-industrial-900 border border-industrial-700 rounded-xl px-3 py-2 text-sm text-on-surface focus:border-primary outline-none resize-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Evidência de Entrega / Resultado Esperado</label>
                  <input 
                    type="text" value={newResult} onChange={e => setNewResult(e.target.value)}
                    placeholder="Ex: Circuito operando e acendendo LEDs em sequência sem falhas operacionais"
                    className="w-full bg-industrial-900 border border-industrial-700 rounded-xl px-3 py-2 text-sm text-on-surface focus:border-primary outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowAddForm(false)} className="px-4 py-2 bg-industrial-900 hover:bg-industrial-750 text-slate-400 rounded-xl text-xs font-semibold">
                  Cancelar
                </button>
                <button onClick={handleAddManualActivity} className="px-5 py-2 bg-primary hover:bg-blue-600 text-white rounded-xl text-xs font-bold">
                  Adicionar
                </button>
              </div>
            </div>
          )}

          {/* Activities list */}
          {activities.length === 0 ? (
            <div className="bg-industrial-800 p-20 rounded-2xl text-center border border-industrial-700 shadow-lg">
              <Award size={48} className="mx-auto text-industrial-600 mb-4" />
              <h3 className="text-lg font-bold text-on-surface mb-1">Nenhuma Atividade Definida</h3>
              <p className="text-slate-400 text-sm max-w-md mx-auto leading-relaxed">
                Clique no botão acima para sugerir atividades estruturadas e contextualizadas por IA, perfeitamente calibradas com os critérios de competências.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activities.map((act, index) => (
                <div 
                  key={act.id} 
                  className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative flex flex-col justify-between hover:border-industrial-600 transition-all duration-300 shadow-xl group"
                >
                  <button 
                    onClick={() => handleDeleteActivity(act.id)}
                    className="absolute top-4 right-4 p-1.5 bg-industrial-900 hover:bg-red-500/10 border border-industrial-700 hover:border-red-500/20 text-slate-500 hover:text-primary rounded-lg transition-colors cursor-pointer"
                    title="Excluir Atividade"
                  >
                    <Trash2 size={14} />
                  </button>

                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-primary/10 border border-primary/20 text-primary font-bold text-xs flex items-center justify-center">
                        {index + 1}
                      </span>
                      <h4 className="font-bold text-on-surface text-sm pr-6 leading-tight">{act.title}</h4>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-industrial-750 text-xs text-on-surface-variant">
                      <p className="leading-relaxed"><strong className="text-slate-500 uppercase font-mono text-[9px] block mb-0.5">Descrição:</strong> {act.description}</p>
                      <p className="leading-relaxed"><strong className="text-slate-500 uppercase font-mono text-[9px] block mb-0.5">Recursos e Ferramentas:</strong> {act.resources}</p>
                      <p className="leading-relaxed"><strong className="text-slate-500 uppercase font-mono text-[9px] block mb-0.5">Entrega Esperada:</strong> {act.expectedResult}</p>
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-industrial-750 flex justify-between items-center text-[10px] font-mono text-slate-500">
                    <span>Peso de Nota: <strong>{act.weight}%</strong></span>
                    <span className="bg-primary/5 text-primary border border-primary/10 px-2 py-0.5 rounded uppercase font-bold">Avaliação Formativa</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB CONTENT: 2. LANÇAMENTO DE RESULTADOS ── */}
      {activeTab === 'lancamentos' && (
        <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 overflow-hidden shadow-xl print:hidden space-y-4">
          <div className="flex justify-between items-center border-b border-industrial-700 pb-2">
            <h3 className="text-sm font-bold text-on-surface-variant uppercase tracking-widest flex items-center gap-2">
              <ClipboardList className="text-primary" size={18} />
              Grade de Avaliação de Atividades por Aluno
            </h3>
            <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded font-mono">
              Atividades: {activities.length} | Alunos: {students.length}
            </span>
          </div>

          {loadingStudents ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
              <p className="text-xs text-slate-400">Carregando alunos e notas...</p>
            </div>
          ) : activities.length === 0 ? (
            <div className="text-center py-16 text-slate-500 text-sm">
              Gere ou adicione atividades primeiro na primeira aba para habilitar o lançamento de notas.
            </div>
          ) : (
            <div className="overflow-x-auto border border-industrial-700 rounded-xl">
              <table className="w-full text-left text-xs min-w-[900px] border-collapse">
                <thead>
                  <tr className="bg-industrial-900 border-b border-industrial-700 text-slate-400">
                    <th className="p-3.5 border-r border-industrial-700 w-56 min-w-[180px]">Aluno</th>
                    <th className="p-3.5 border-r border-industrial-700 w-32 font-mono">Registro (RA)</th>
                    {activities.map(act => (
                      <th key={act.id} className="p-3.5 border-r border-industrial-700 text-center w-64 min-w-[220px]" title={act.description}>
                        <div className="truncate font-semibold text-on-surface">{act.title.split(':')[0]}</div>
                        <div className="text-[9px] text-slate-500 font-normal truncate mt-0.5">{act.title.split(':')[1] || act.title}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-industrial-700">
                  {students.map((student) => (
                    <tr key={student.id} className="bg-industrial-800 hover:bg-industrial-750 transition-colors">
                      <td className="p-3 border-r border-industrial-700 font-medium text-on-surface">{student.name}</td>
                      <td className="p-3 border-r border-industrial-700 font-mono text-slate-400">{student.ra}</td>
                      {activities.map(act => {
                        const del = deliveries.find(d => d.studentId === student.id && d.activityId === act.id) || {
                          studentId: student.id,
                          activityId: act.id,
                          grade: 0,
                          evaluation: '' as const,
                          fileName: '',
                          fileUrl: ''
                        };

                        return (
                          <td key={act.id} className="p-3 border-r border-industrial-700 align-middle">
                            <div className="flex flex-col gap-2">
                              {/* Inputs: Grade & Evaluation Dropdown */}
                              <div className="flex gap-1">
                                <input 
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={del.grade || ''}
                                  onChange={e => handleDeliveryChange(student.id, act.id, 'grade', e.target.value)}
                                  placeholder="Nota"
                                  className="w-16 bg-industrial-900 border border-industrial-700 text-on-surface text-center text-xs rounded p-1 font-mono focus:border-primary outline-none"
                                />
                                <select
                                  value={del.evaluation || ''}
                                  onChange={e => handleDeliveryChange(student.id, act.id, 'evaluation', e.target.value)}
                                  className="flex-1 bg-industrial-900 border border-industrial-700 text-on-surface text-xs rounded p-1 focus:border-primary outline-none cursor-pointer"
                                >
                                  <option value="">A avaliar</option>
                                  <option value="S">Satisfatório</option>
                                  <option value="NS">Não Sat.</option>
                                  <option value="D">Destaque</option>
                                </select>
                              </div>

                              {/* Upload Attachment Widget */}
                              <div className="flex items-center justify-between gap-1.5 p-1.5 bg-industrial-950/40 border border-industrial-700/60 rounded">
                                {del.fileName ? (
                                  <div className="flex items-center gap-1 min-w-0">
                                    {del.fileUrl === 'document_icon' ? <FileText size={11} className="text-slate-400 shrink-0" /> : <Image size={11} className="text-primary shrink-0" />}
                                    <span className="text-[9px] text-on-surface-variant truncate" title={del.fileName}>{del.fileName}</span>
                                  </div>
                                ) : (
                                  <span className="text-[9px] text-slate-500 italic">Nenhum arquivo enviado</span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => triggerFileUpload(student.id, act.id)}
                                  className="p-1 hover:bg-industrial-700 text-slate-400 hover:text-on-surface rounded transition-colors shrink-0"
                                  title="Enviar evidência de entrega (Imagem/Arquivo)"
                                >
                                  <Upload size={10} />
                                </button>
                              </div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB CONTENT: 3. KPIS & SUPORTE ── */}
      {activeTab === 'kpis' && (
        <div className="space-y-6 print:hidden">
          {/* KPI Mini-Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl flex items-center justify-between">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block font-mono">Nota Média Geral</span>
                <span className="text-3xl font-extrabold text-on-surface block font-mono">{kpis.avgGrade} <span className="text-xs text-slate-500 font-normal">/ 100</span></span>
              </div>
              <div className="w-12 h-12 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-center text-primary">
                <TrendingUp size={24} />
              </div>
            </div>

            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl flex items-center justify-between">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block font-mono">Taxa de Satisfação</span>
                <span className="text-3xl font-extrabold text-on-surface block font-mono">{kpis.successRate}%</span>
              </div>
              <div className="w-12 h-12 bg-accent/10 border border-accent/20 rounded-2xl flex items-center justify-center text-accent">
                <Percent size={24} />
              </div>
            </div>

            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl flex items-center justify-between">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block font-mono">Foco de Suporte</span>
                <span className="text-3xl font-extrabold text-primary block font-mono">{kpis.needsSupport.length} <span className="text-xs text-slate-500 font-normal">Alunos</span></span>
              </div>
              <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center text-primary">
                <AlertCircle size={24} />
              </div>
            </div>
          </div>

          {/* Detailed Lists (Needs Support & Top Performers) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Needs Support */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-4">
              <h4 className="text-sm font-bold text-primary border-b border-industrial-700 pb-2 uppercase tracking-widest flex items-center gap-2">
                <AlertCircle size={16} />
                Alunos com Desempenho Crítico ou Pendente
              </h4>
              
              {kpis.needsSupport.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Nenhum aluno identificado necessitando de suporte no momento.</p>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                  {kpis.needsSupport.map((student) => (
                    <div key={student.id} className="flex justify-between items-center bg-industrial-900/60 p-3.5 rounded-xl border border-red-500/10 hover:border-red-500/20 transition-all">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-primary text-xs font-bold">
                          {student.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-on-surface">{student.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">RA: {student.ra}</p>
                        </div>
                      </div>
                      
                      <span className="text-[9px] font-bold px-2 py-0.5 bg-red-500/10 text-primary border border-red-500/20 rounded-full uppercase">
                        Necessita Apoio
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top Students */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-4">
              <h4 className="text-sm font-bold text-tertiary border-b border-industrial-700 pb-2 uppercase tracking-widest flex items-center gap-2">
                <Award size={16} />
                Líderes de Competência (Destaque do Módulo)
              </h4>

              {kpis.topStudents.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Aguardando lançamentos de avaliações.</p>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                  {kpis.topStudents.map((student, idx) => (
                    <div key={student.id} className="flex justify-between items-center bg-industrial-900/60 p-3.5 rounded-xl border border-amber-500/10 hover:border-amber-500/20 transition-all">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-tertiary text-xs font-bold font-mono">
                          #{idx + 1}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-on-surface">{student.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">RA: {student.ra}</p>
                        </div>
                      </div>

                      <span className="text-[9px] font-bold px-2 py-0.5 bg-amber-500/10 text-tertiary border border-amber-500/20 rounded-full uppercase">
                        Excelência
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB CONTENT: 4. RELATÓRIOS ── */}
      {activeTab === 'relatorios' && (
        <div className="space-y-6 print:hidden animate-in fade-in duration-300">
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />
            <h3 className="text-base font-bold text-on-surface uppercase tracking-wider mb-2 flex items-center gap-2">
              <Printer className="text-primary" size={18} />
              Central de Emissão de Relatórios & Documentação
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
              Selecione o formato de documentação que deseja gerar. Todos os relatórios são otimizados dinamicamente para exportação em PDF e folhas de impressão A4.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Opção 1: Ficha Geral da Turma */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 hover:border-industrial-600 transition-all flex flex-col justify-between shadow-xl space-y-4">
              <div className="space-y-2">
                <div className="w-10 h-10 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center text-primary"><TrendingUp size={20} /></div>
                <h4 className="font-bold text-on-surface text-sm">Ficha Pedagógica de Rendimento Geral</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Documento consolidado contendo as estatísticas gerais de notas da classe, percentuais de aproveitamento e listagem de alunos que necessitam de suporte para coordenação.
                </p>
              </div>
              <button
                onClick={() => {
                  setActiveReportType('geral');
                  setTimeout(() => window.print(), 150);
                }}
                className="w-full py-2.5 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 hover:text-on-surface text-on-surface-variant text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Gerar Relatório Geral
              </button>
            </div>

            {/* Opção 2: Boletim Formativo Individual */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 hover:border-industrial-600 transition-all flex flex-col justify-between shadow-xl space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center text-tertiary"><Award size={20} /></div>
                <h4 className="font-bold text-on-surface text-sm">Boletim Individual de Avaliação Formativa</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Ficha acadêmica individualizada do estudante contendo os conceitos atingidos em cada capacidade avaliada, médias das práticas e campo para parecer.
                </p>
                <div className="space-y-1">
                  <label className="block text-[9px] uppercase font-bold text-slate-500">Selecione o Aluno *</label>
                  <select
                    value={selectedStudentForReport}
                    onChange={e => setSelectedStudentForReport(e.target.value)}
                    className="w-full bg-industrial-900 border border-industrial-700 text-on-surface text-xs rounded-lg p-2 outline-none cursor-pointer focus:border-primary"
                  >
                    <option value="">-- Escolha o aluno --</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.name} (RA: {s.ra})</option>)}
                  </select>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!selectedStudentForReport) {
                    alert("Selecione um aluno na lista acima para gerar o boletim individual.");
                    return;
                  }
                  setActiveReportType('individual');
                  setTimeout(() => window.print(), 150);
                }}
                disabled={!selectedStudentForReport}
                className="w-full py-2.5 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Gerar Ficha Individual
              </button>
            </div>

            {/* Opção 3: Dossiê Digital de Evidências */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 hover:border-industrial-600 transition-all flex flex-col justify-between shadow-xl space-y-4">
              <div className="space-y-2">
                <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-400"><Upload size={20} /></div>
                <h4 className="font-bold text-on-surface text-sm">Dossiê Digital de Evidências</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Documentação visual que lista os arquivos operacionais, fotos e relatórios anexados pelos estudantes como comprovação física das capacidades desenvolvidas.
                </p>
              </div>
              <button
                onClick={() => {
                  setActiveReportType('dossie');
                  setTimeout(() => window.print(), 150);
                }}
                className="w-full py-2.5 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 hover:text-on-surface text-on-surface-variant text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Gerar Dossiê de Evidências
              </button>
            </div>

            {/* Opção 4: Registro de Critérios Integrado */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 hover:border-industrial-600 transition-all flex flex-col justify-between shadow-xl space-y-4">
              <div className="space-y-2">
                <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center text-emerald-700"><ClipboardList size={20} /></div>
                <h4 className="font-bold text-on-surface text-sm">Registro de Critérios Pedagógicos Integrado</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Matriz oficial do Plano de Ensino vinculando cada capacidade e critério pedagógico com o conceito atingido por todos os alunos da turma.
                </p>
              </div>
              <button
                onClick={() => {
                  setActiveReportType('criterios');
                  setTimeout(() => window.print(), 150);
                }}
                className="w-full py-2.5 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 hover:text-on-surface text-on-surface-variant text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Gerar Registro de Critérios
              </button>
            </div>

            {/* Opção 5: Parecer Analítico por IA (A4 Limpo) */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 hover:border-industrial-600 transition-all flex flex-col justify-between shadow-xl space-y-4">
              <div className="space-y-2">
                <div className="w-10 h-10 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center text-primary"><Sparkles size={20} /></div>
                <h4 className="font-bold text-on-surface text-sm">Parecer Analítico da Sentry AI (A4 Limpo)</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Gere um parecer analítico profundo via Inteligência Artificial mapeando alunos em risco crítico de rendimento, competências afetadas e um plano de intervenção pedagógica claro.
                </p>
              </div>
              <button
                onClick={() => {
                  if (activities.length === 0) {
                    alert("Por favor, garanta que existam atividades avaliativas lançadas para a geração do parecer.");
                    return;
                  }
                  setIsCopilotOpenForReport(true);
                }}
                className="w-full py-2.5 bg-gradient-to-r from-primary to-accent hover:from-blue-600 hover:to-emerald-600 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 font-mono"
              >
                <Sparkles size={13} className="animate-pulse text-accent" />
                Conversar com Copiloto
              </button>
            </div>

          </div>

          {/* Seção de Prévia do Parecer de IA na Tela */}
          {aiReportText && (
            <div className="bg-industrial-850 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-4 animate-in fade-in duration-300">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-industrial-700 pb-3">
                <div>
                  <h4 className="font-bold text-on-surface text-sm uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="text-primary" size={16} />
                    Parecer Pedagógico Elaborado
                  </h4>
                  <p className="text-[10px] text-slate-500 font-mono mt-0.5">Sentry AI Model 2.5-Flash • Salvo no Histórico</p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => {
                      setAiReportText('');
                    }}
                    className="flex-1 sm:flex-initial px-4 py-2 bg-industrial-900 border border-industrial-750 hover:bg-industrial-750 text-slate-400 hover:text-on-surface text-xs font-semibold rounded-xl transition-all cursor-pointer"
                  >
                    Limpar
                  </button>
                  <button
                    onClick={() => {
                      setActiveReportType('ai_report');
                      setTimeout(() => {
                        window.print();
                      }, 150);
                    }}
                    className="flex-1 sm:flex-initial px-5 py-2 bg-primary hover:bg-blue-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                  >
                    <Printer size={13} />
                    Imprimir Relatório (A4 Limpo)
                  </button>
                </div>
              </div>
              
              <div className="bg-industrial-900 border border-industrial-750 p-6 rounded-xl overflow-y-auto max-h-[500px] custom-scrollbar text-on-surface-variant space-y-4 font-sans preview-report-container">
                <style>{`
                  .preview-report-container h1 { color: #ffffff !important; border-color: #334155 !important; }
                  .preview-report-container h2 { color: #f1f5f9 !important; }
                  .preview-report-container h3 { color: #e2e8f0 !important; }
                  .preview-report-container p { color: #cbd5e1 !important; }
                  .preview-report-container li { color: #cbd5e1 !important; }
                  .preview-report-container strong { color: #f8fafc !important; }
                  .preview-report-container table { border-color: #334155 !important; color: #cbd5e1 !important; }
                  .preview-report-container th { background-color: #1e293b !important; border-color: #334155 !important; color: #ffffff !important; }
                  .preview-report-container td { border-color: #334155 !important; color: #cbd5e1 !important; }
                  .preview-report-container hr { border-color: #334155 !important; }
                `}</style>
                {parseMarkdownToJSX(aiReportText)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB CONTENT: 5. PLANO DE ENSINO ── */}
      {activeTab === 'plano' && (
        <div className="space-y-6 print:hidden animate-in fade-in duration-300">
          {loadingPlan ? (
            <div className="bg-industrial-800 p-20 border border-industrial-700 rounded-2xl text-center shadow-xl">
              <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto mb-4" />
              <p className="text-slate-400 text-xs font-mono">Buscando Plano de Ensino da Unidade Curricular...</p>
            </div>
          ) : !activeAssessmentPlan ? (
            <div className="bg-industrial-800 p-16 border border-industrial-700 rounded-2xl text-center shadow-xl space-y-4">
              <AlertCircle size={48} className="mx-auto text-amber-500 animate-pulse" />
              <h3 className="text-base font-bold text-on-surface uppercase">Plano de Ensino Não Localizado</h3>
              <p className="text-slate-400 text-xs max-w-sm mx-auto leading-relaxed">
                Não encontramos um plano de ensino estruturado para o módulo <strong className="text-primary">{activeModule?.name}</strong> no banco de dados. 
                Crie o plano na tela de <strong>Unidades Curriculares</strong> primeiro para que possamos sincronizar os critérios de avaliação com os alunos.
              </p>
            </div>
          ) : (
            <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative overflow-hidden space-y-6 shadow-xl">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />
              
              {/* Plano Top Actions */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-industrial-700 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider flex items-center gap-2">
                    <BookOpen className="text-primary" size={18} />
                    Plano de Ensino & Avaliação Formativa
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">Metodologia por Competências • {activeAssessmentPlan.schoolName}</p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={handleSyncActivitiesToCriteria}
                    disabled={saving}
                    className="flex-1 sm:flex-initial px-4 py-2 bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/30 hover:border-primary text-primary hover:text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Sparkles size={13} />
                    Sincronizar Notas
                  </button>
                  <button
                    onClick={() => {
                      setActiveReportType('plano');
                      setTimeout(() => window.print(), 150);
                    }}
                    className="flex-1 sm:flex-initial px-4 py-2 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 text-on-surface-variant rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Printer size={13} />
                    Imprimir Plano
                  </button>
                </div>
              </div>

              {/* Detalhes do Plano */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs bg-industrial-950/40 p-4 rounded-xl border border-industrial-750 font-mono">
                <div><span className="text-slate-500 uppercase font-bold text-[9px] block">Escola:</span> <span className="text-on-surface font-medium">{activeAssessmentPlan.schoolName}</span></div>
                <div><span className="text-slate-500 uppercase font-bold text-[9px] block">Curso:</span> <span className="text-on-surface font-medium">{activeAssessmentPlan.courseName}</span></div>
                <div><span className="text-slate-500 uppercase font-bold text-[9px] block">Semestre:</span> <span className="text-on-surface font-medium">{activeAssessmentPlan.semester}</span></div>
                <div><span className="text-slate-500 uppercase font-bold text-[9px] block">Unidade Curricular:</span> <span className="text-on-surface font-medium">{activeAssessmentPlan.unitName}</span></div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs uppercase font-bold text-tertiary tracking-wider font-mono">4. Situação de Aprendizagem Contextualizada</h4>
                <p className="text-on-surface-variant text-xs leading-relaxed bg-industrial-900/60 p-4 rounded-xl border border-industrial-700/50">
                  {activeAssessmentPlan.learningContext}
                </p>
              </div>

              {/* Tabela de Critérios */}
              <div className="space-y-3">
                <h4 className="text-xs uppercase font-bold text-primary tracking-wider font-mono">5. Tabela de Avaliação Formativa & Critérios</h4>
                <div className="overflow-x-auto border border-industrial-700 rounded-xl">
                  <table className="w-full text-left text-xs min-w-[700px] border-collapse">
                    <thead>
                      <tr className="bg-industrial-900 border-b border-industrial-700 text-slate-400">
                        <th className="p-3 border-r border-industrial-700 w-1/3">Capacidade a ser Avaliada</th>
                        <th className="p-3 border-r border-industrial-700 w-1/3">Critério de Avaliação</th>
                        {students.map(s => (
                          <th key={s.id} className="p-3 border-r border-industrial-700 text-center text-[10px] truncate max-w-[80px] font-mono" title={s.name}>
                            {s.name.split(' ')[0]} <br />
                            <span className="text-[8px] text-slate-500 font-normal">RA: {s.ra}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-industrial-700">
                      {(activeAssessmentPlan.tableRows || []).map((row: FormativaTableRow, rIdx: number) => (
                        <tr key={rIdx} className="bg-industrial-800 hover:bg-industrial-750 transition-colors">
                          <td className="p-3 border-r border-industrial-700 font-medium text-on-surface">{row.capability}</td>
                          <td className="p-3 border-r border-industrial-700 text-on-surface-variant">{row.criterion}</td>
                          {students.map(s => {
                            const evalVal = row.studentEvaluations?.[s.id] || '';
                            const colorMap: Record<string, string> = {
                              'D': 'text-tertiary bg-amber-500/10 border-amber-500/20',
                              'S': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
                              'NS': 'text-primary bg-red-500/10 border-red-500/20'
                            };
                            return (
                              <td key={s.id} className="p-3 border-r border-industrial-700 text-center font-bold font-mono">
                                <span className={`px-2 py-0.5 rounded text-[10px] border ${evalVal ? colorMap[evalVal] : 'text-slate-600 bg-transparent border-transparent'}`}>
                                  {evalVal || '-'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Níveis de Desempenho */}
              <div className="space-y-3">
                <h4 className="text-xs uppercase font-bold text-indigo-400 tracking-wider font-mono">6. Níveis de Desempenho (Rubricas)</h4>
                <div className="overflow-x-auto border border-industrial-700 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-industrial-900 border-b border-industrial-700 text-slate-400 font-mono">
                        <th className="p-3 border-r border-industrial-700 w-16 text-center">Nível</th>
                        <th className="p-3 border-r border-industrial-700 font-sans text-left">Critérios Atingidos (Descrição do Nível)</th>
                        <th className="p-3 border-r border-industrial-700 w-36 font-sans text-left">Classificação</th>
                        <th className="p-3 w-20 text-center">Nota Final</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-industrial-700 font-mono">
                      {activeAssessmentPlan.rubricLevels?.map((level, lIdx: number) => (
                        <tr key={lIdx} className="bg-industrial-800/40 hover:bg-industrial-800 transition-colors">
                          <td className="p-3 border-r border-industrial-700 text-center font-bold">{level.nivel}</td>
                          <td className="p-3 border-r border-industrial-700 font-sans text-on-surface-variant">{level.description}</td>
                          <td className="p-3 border-r border-industrial-700 font-sans text-on-surface font-bold">{level.type}</td>
                          <td className="p-3 text-center text-primary font-bold">{level.grade}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB CONTENT: 6. SCANNER DE PROVAS POR IA ── */}
      {activeTab === 'scanner' && (
        <div className="space-y-6 print:hidden animate-in fade-in duration-300">
          <div className="bg-industrial-800 border border-industrial-700 rounded-2xl p-6 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />
            <h3 className="text-base font-bold text-on-surface uppercase tracking-wider mb-2 flex items-center gap-2">
              <Image className="text-primary" size={18} />
              Corretor Óptico & Scanner de Provas por IA
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
              Digitalize provas objetivas usando a câmera ou fazendo o upload de fotos dos gabaritos. A IA identificará as marcações do aluno, comparará com o gabarito oficial e calculará a nota instantaneamente.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Coluna 1: Configuração do Gabarito & Aluno */}
            <div className="lg:col-span-1 bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-5">
              <h4 className="text-xs uppercase font-bold text-on-surface tracking-wider font-mono border-b border-industrial-700 pb-2">
                1. Parâmetros da Avaliação
              </h4>

              {/* Estudante */}
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase font-bold text-slate-400">Selecionar Aluno *</label>
                <select
                  value={selectedStudentForScanner}
                  onChange={e => setSelectedStudentForScanner(e.target.value)}
                  className="w-full bg-industrial-900 border border-industrial-700 text-on-surface text-xs rounded-xl p-3 outline-none focus:border-primary cursor-pointer"
                >
                  <option value="">-- Escolha o aluno --</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name} (RA: {s.ra})</option>)}
                </select>
              </div>

              {/* Atividade */}
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase font-bold text-slate-400">Atividade Correspondente *</label>
                <select
                  value={selectedActivityForScanner}
                  onChange={e => setSelectedActivityForScanner(e.target.value)}
                  className="w-full bg-industrial-900 border border-industrial-700 text-on-surface text-xs rounded-xl p-3 outline-none focus:border-primary cursor-pointer"
                >
                  <option value="">-- Escolha a atividade --</option>
                  {activities.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              </div>

              {/* Gabarito Oficial */}
              <div className="space-y-3 pt-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Gabarito Oficial (Chave)</label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextId = Object.keys(scannerAnswerKey).length + 1;
                        if (nextId <= 15) {
                          setScannerAnswerKey(prev => ({ ...prev, [nextId.toString()]: 'A' }));
                        }
                      }}
                      className="px-2.5 py-1 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 text-on-surface-variant font-bold rounded text-[10px] cursor-pointer"
                      title="Adicionar Questão"
                    >
                      + Questão
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const len = Object.keys(scannerAnswerKey).length;
                        if (len > 1) {
                          const updated = { ...scannerAnswerKey };
                          delete updated[len.toString()];
                          setScannerAnswerKey(updated);
                        }
                      }}
                      className="px-2.5 py-1 bg-industrial-900 border border-industrial-700 hover:bg-industrial-700 text-primary font-bold rounded text-[10px] cursor-pointer"
                      title="Remover Última Questão"
                    >
                      - Questão
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1 custom-scrollbar border border-industrial-750 p-2.5 rounded-xl bg-industrial-900/40">
                  {Object.keys(scannerAnswerKey).map((num) => (
                    <div key={num} className="flex justify-between items-center gap-2 text-xs">
                      <span className="font-bold text-slate-400 font-mono w-6">Q{num}:</span>
                      <div className="flex gap-1 flex-1 justify-end">
                        {['A', 'B', 'C', 'D', 'E'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setScannerAnswerKey(prev => ({ ...prev, [num]: opt }))}
                            className={`w-6 h-6 rounded-md font-bold text-[10px] flex items-center justify-center transition-all cursor-pointer ${
                              scannerAnswerKey[num] === opt
                                ? 'bg-primary text-white scale-110 shadow-md'
                                : 'bg-industrial-900 text-slate-400 hover:bg-industrial-700'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Coluna 2: Upload de Imagem / Câmera */}
            <div className="lg:col-span-1 bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <h4 className="text-xs uppercase font-bold text-on-surface tracking-wider font-mono border-b border-industrial-700 pb-2">
                  2. Captura do Cartão-Resposta
                </h4>

                <div className="space-y-3">
                  <div className="flex items-center justify-center w-full">
                    {scannerFilePreview ? (
                      <div className="relative w-full border border-industrial-700 rounded-xl overflow-hidden aspect-[4/3] bg-industrial-950 flex items-center justify-center">
                        <img 
                          src={scannerFilePreview} 
                          alt="Previsualização do gabarito" 
                          className="max-h-full max-w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setScannerFile(null);
                            setScannerFilePreview('');
                          }}
                          className="absolute top-2 right-2 px-2.5 py-1.5 bg-industrial-900/80 hover:bg-red-500 hover:text-white border border-industrial-750 text-slate-300 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full aspect-[4/3] border-2 border-dashed border-industrial-700 hover:border-primary bg-industrial-900/40 rounded-xl cursor-pointer transition-colors group">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center px-4">
                          <Upload className="w-10 h-10 text-slate-500 group-hover:text-primary mb-3 transition-colors" />
                          <p className="text-xs text-on-surface-variant font-bold mb-1">Upload da Foto da Prova</p>
                          <p className="text-[10px] text-slate-500 font-mono">PNG, JPG ou JPEG até 5MB</p>
                        </div>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setScannerFile(file);
                              setScannerFilePreview(URL.createObjectURL(file));
                            }
                          }}
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleScanExam}
                disabled={scanning || !scannerFile || !selectedStudentForScanner || !selectedActivityForScanner}
                className="w-full py-3 bg-gradient-to-r from-primary to-accent hover:from-blue-600 hover:to-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-all cursor-pointer mt-4 font-sans animate-pulse-subtle"
              >
                {scanning ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Processando Imagem com IA...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    Corrigir com Sentry AI
                  </>
                )}
              </button>
            </div>

            {/* Coluna 3: Resultados Detalhados */}
            <div className="lg:col-span-1 bg-industrial-800 border border-industrial-700 rounded-2xl p-6 shadow-xl space-y-4 flex flex-col justify-between">
              <div>
                <h4 className="text-xs uppercase font-bold text-on-surface tracking-wider font-mono border-b border-industrial-700 pb-2">
                  3. Relatório de Correção
                </h4>

                {!scannerResult && !scanning && (
                  <div className="flex flex-col items-center justify-center py-20 text-center text-slate-500">
                    <AlertCircle size={36} className="mb-2 text-industrial-600" />
                    <p className="text-xs font-bold uppercase font-mono">Aguardando Processamento</p>
                    <p className="text-[10px] text-slate-600 mt-1 max-w-[200px] leading-relaxed">Carregue a imagem da prova e clique em "Corrigir com Sentry AI" para ver os resultados.</p>
                  </div>
                )}

                {scanning && (
                  <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400 gap-3">
                    <Loader2 className="w-10 h-10 text-primary animate-spin" />
                    <p className="text-xs font-bold font-mono animate-pulse">Lendo gabarito do aluno...</p>
                    <p className="text-[10px] text-slate-600">A visão computacional está escaneando a marcação de bolinhas na folha de respostas.</p>
                  </div>
                )}

                {scannerResult && !scanning && (
                  <div className="space-y-4">
                    {/* Score / Grade */}
                    <div className="bg-industrial-900 border border-industrial-750 p-4 rounded-xl text-center space-y-2">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Aproveitamento Final</p>
                      <p className="text-4xl font-extrabold text-on-surface font-mono">{scannerResult.score} <span className="text-xs text-slate-500 font-normal">/ 100</span></p>
                      <div className="w-full bg-industrial-800 rounded-full h-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${
                            scannerResult.score >= 85 ? 'bg-amber-400' : scannerResult.score >= 50 ? 'bg-primary' : 'bg-red-400'
                          }`}
                          style={{ width: `${scannerResult.score}%` }}
                        />
                      </div>
                    </div>

                    {/* Respostas do Aluno vs Gabarito */}
                    <div className="space-y-2">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Detalhamento das Respostas</p>
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                        {Object.keys(scannerAnswerKey).map((num) => {
                          const stuAns = scannerResult.studentAnswers[num] || 'N/A';
                          const correctAns = scannerAnswerKey[num];
                          const isCorrect = stuAns === correctAns;
                          return (
                            <div 
                              key={num} 
                              className={`flex justify-between items-center p-2 rounded border ${
                                isCorrect 
                                  ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-700' 
                                  : 'bg-red-500/5 border-red-500/10 text-primary'
                              }`}
                            >
                              <span>Q{num}:</span>
                              <span>
                                {stuAns} {isCorrect ? '✓' : `(Gab: ${correctAns})`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Feedback */}
                    {scannerResult.feedback && (
                      <div className="space-y-1">
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Notas de Análise da IA</p>
                        <p className="text-xs text-on-surface-variant leading-relaxed bg-industrial-900/60 p-3 rounded-lg border border-industrial-750">
                          {scannerResult.feedback}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {scannerResult && !scanning && (
                <button
                  type="button"
                  onClick={handleApplyScannerScore}
                  disabled={saving}
                  className="w-full py-3 bg-accent hover:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer font-sans"
                >
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Lançar Nota na Caderneta
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sentry AI Copilots */}
      <SentryCopilot
        isOpen={isCopilotOpenForActivities}
        onClose={() => setIsCopilotOpenForActivities(false)}
        mode="ACTIVITIES"
        contextData={{
          unitName: activeModule?.name || '',
          intention: intentionForAI,
          criteria: activeModule?.technicalCapabilities || activeModule?.capacidadesTecnicas || []
        }}
        onApply={handleApplyCopilotActivities}
      />
      <SentryCopilot
        isOpen={isCopilotOpenForReport}
        onClose={() => setIsCopilotOpenForReport(false)}
        mode="REPORT"
        contextData={{
          className: selectedPlanDetails?.name || '',
          unitName: activeModule?.name || '',
          activities: activities.map(a => ({ title: a.title, weight: a.weight })),
          students: students.map(student => {
            const studentDels = deliveries.filter(d => d.studentId === student.id);
            let totalWeightedGrade = 0;
            let totalWeight = 0;
            activities.forEach(act => {
              const del = studentDels.find(d => d.activityId === act.id);
              const grade = del ? del.grade : 0;
              totalWeightedGrade += (grade * act.weight);
              totalWeight += act.weight;
            });
            const average = totalWeight > 0 ? Math.round(totalWeightedGrade / totalWeight) : 0;
            return {
              name: student.name,
              ra: student.ra,
              average
            };
          })
        }}
        onApply={handleApplyCopilotReport}
      />
    </div>
  );
}

function parseMarkdownToJSX(mdText: string) {
  if (!mdText) return null;
  const lines = mdText.split('\n');
  let inTable = false;
  let tableHeaders: string[] = [];
  const renderedElements: React.ReactNode[] = [];
  let tableRowsData: string[][] = [];

  const flushTable = (keyIndex: number) => {
    if (tableRowsData.length > 0 || tableHeaders.length > 0) {
      renderedElements.push(
        <div key={`table-wrapper-${keyIndex}`} className="overflow-x-auto my-4 print:my-2">
          <table className="w-full text-left text-xs border border-black border-collapse text-black">
            {tableHeaders.length > 0 && (
              <thead>
                <tr className="bg-gray-100 border-b border-black font-bold">
                  {tableHeaders.map((cell, cIdx) => (
                    <th key={`th-${cIdx}`} className="p-2 border border-black font-bold text-xs">{cell}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {tableRowsData.map((rowCells, rIdx) => (
                <tr key={`tr-${rIdx}`} className="border-b border-black">
                  {rowCells.map((cell, cIdx) => (
                    <td key={`td-${cIdx}`} className="p-2 border border-black text-xs font-mono">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      tableHeaders = [];
      tableRowsData = [];
      inTable = false;
    }
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx].trim();

    // Detecção de tabelas Markdown
    if (line.startsWith('|')) {
      if (line.includes('---')) {
        continue;
      }
      inTable = true;
      const cells = line.split('|').map(c => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1);
      
      const isHeader = tableHeaders.length === 0 && tableRowsData.length === 0;
      if (isHeader) {
        tableHeaders = cells;
      } else {
        tableRowsData.push(cells);
      }
      continue;
    } else {
      if (inTable) {
        flushTable(idx);
      }
    }

    if (line.startsWith('# ')) {
      renderedElements.push(
        <h1 key={idx} className="text-xl font-bold uppercase tracking-wider text-black border-b-2 border-black pb-2 mt-6 mb-4 leading-tight">
          {line.replace('# ', '')}
        </h1>
      );
    } else if (line.startsWith('## ')) {
      renderedElements.push(
        <h2 key={idx} className="text-base font-bold uppercase text-black mt-5 mb-2.5">
          {line.replace('## ', '')}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      renderedElements.push(
        <h3 key={idx} className="text-sm font-bold uppercase text-black mt-4 mb-2">
          {line.replace('### ', '')}
        </h3>
      );
    } else if (line.startsWith('---')) {
      renderedElements.push(<hr key={idx} className="border-t-2 border-black my-6" />);
    } else if (line.startsWith('- ')) {
      const bulletText = line.replace('- ', '');
      renderedElements.push(
        <li key={idx} className="ml-5 list-disc text-xs text-black leading-relaxed my-1 font-sans">
          {parseBoldText(bulletText)}
        </li>
      );
    } else if (line === '') {
      renderedElements.push(<div key={idx} className="h-3" />);
    } else {
      renderedElements.push(
        <p key={idx} className="text-xs text-black leading-relaxed my-1.5 font-sans">
          {parseBoldText(line)}
        </p>
      );
    }
  }

  if (inTable) {
    flushTable(lines.length);
  }

  return renderedElements;
}

function parseBoldText(text: string) {
  if (!text.includes('**')) return text;
  const parts = text.split('**');
  return parts.map((part, i) => (i % 2 === 1 ? <strong key={i} className="font-bold text-black">{part}</strong> : part));
}
