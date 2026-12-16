import { useState, useEffect, useRef, useMemo } from 'react';
import { db, isFirestoreReady, canUserViewPlan } from '../../firebase/config';
import { collection, addDoc, orderBy, where, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { Search, User, FileSignature, Save, Loader2, CheckCircle2, Circle, Mic, MicOff, Sparkles, Users, UserPlus, Trash2 } from 'lucide-react';
import { extractDataFromFile, formatVoiceReport } from '../../features/ai-core/gemini';
import { Dropzone } from '../ui/Dropzone';
import { useAuthAccess } from '../../hooks/useAdmin';
import { fetchScopedDocs, withOwnerMetadata } from '../../services/firestoreAccess';
import { enforceContentSafety } from '../../services/contentModeration';
import { showToast } from '../ui/toastBus';

interface ClassPlan {
  id: string;
  name: string;
  createdByUid?: string;
  createdByEmail?: string;
  msep?: {
    capacidadesTecnicas?: string[];
    capacidadesSocioemocionais?: string[];
  };
  modules?: {
    technicalCapabilities?: string[];
    socioemotionalCapabilities?: string[];
  }[];
}

interface Student {
  id?: string;
  name: string;
  ra: string;
  classId: string;
}

interface CompetencyItem {
  name: string;
  achieved: boolean;
}

interface DossierData {
  technicalCompetencies: CompetencyItem[];
  socioEmotional: CompetencyItem[];
  report: string;
}

const DEFAULT_SOCIOEMOTIONAL = [
  "Trabalho em Equipe e Colaboração",
  "Comunicação Assertiva",
  "Resolução de Problemas",
  "Pensamento Crítico",
  "Autogestão e Organização"
];

const DEFAULT_TECHNICAL = [
  "Fundamentos Teóricos do Módulo",
  "Execução Prática de Projetos",
  "Uso Adequado de Ferramentas/Softwares",
  "Aderência a Normas de Segurança (NRs)"
];

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function StudentsAndDossier() {
  const access = useAuthAccess();
  const [classes, setClasses] = useState<ClassPlan[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const currentClassData = useMemo(
    () => classes.find(c => c.id === selectedClass) || null,
    [classes, selectedClass]
  );
  
  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  
  // States de cadastro/importação
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentRa, setNewStudentRa] = useState('');
  const [importing, setImporting] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [saving, setSaving] = useState(false);

  // Dossier State
  const [dossier, setDossier] = useState<DossierData>({
    technicalCompetencies: DEFAULT_TECHNICAL.map(n => ({ name: n, achieved: false })),
    socioEmotional: DEFAULT_SOCIOEMOTIONAL.map(n => ({ name: n, achieved: false })),
    report: ''
  });

  // Voz & Web Speech API States
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [formattingVoice, setFormattingVoice] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Inicializar Web Speech API
  useEffect(() => {
    const SpeechRecognition = getSpeechRecognitionCtor();
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'pt-BR';

      rec.onresult = (event: SpeechRecognitionResultEvent) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setDossier(prev => ({
            ...prev,
            report: prev.report ? `${prev.report} ${finalTranscript}` : finalTranscript
          }));
        }
      };

      rec.onerror = (event: { error: string }) => {
        console.error("Speech recognition error", event.error);
        setIsRecording(false);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
    }
  }, []);

  const handleToggleRecording = () => {
    if (!isSpeechSupported) {
      alert("A API de Reconhecimento de Voz não é suportada neste navegador. Recomendamos o Google Chrome ou Microsoft Edge.");
      return;
    }
    
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsRecording(true);
      } catch (err) {
        console.error("Erro ao iniciar gravação:", err);
      }
    }
  };

  const handleProcessVoiceReport = async () => {
    if (!dossier.report.trim()) {
      alert("Digite ou dite algum texto no relatório primeiro para formatar com IA.");
      return;
    }

    setFormattingVoice(true);
    try {
      const formatted = await formatVoiceReport(dossier.report);
      
      const formattedReportText = `**[Análise de Prática Docente via Sentry AI]**
--------------------------------------------------
👤 **Aluno Identificado:** ${formatted.student}
🎯 **Competência em Foco:** ${formatted.competency}
📝 **Parecer de Desempenho:** ${formatted.performance}
🚀 **Ações Pedagógicas Recomendadas:** ${formatted.actions}`;

      setDossier(prev => ({
        ...prev,
        report: formattedReportText
      }));

      alert("Relatório formatado e estruturado pela IA com sucesso!");
    } catch (e) {
      console.error(e);
      alert("Erro ao formatar o relatório por voz.");
    } finally {
      setFormattingVoice(false);
    }
  };

  // Carrega as turmas cadastradas (RBAC scoped)
  useEffect(() => {
    if (access.loading) return;
    let active = true;
    const fetchClasses = async () => {
      try {
        const docs = await fetchScopedDocs<Omit<ClassPlan, 'id'>>('teaching_plans', access, [
          orderBy('startDate', 'desc'),
        ]);
        if (!active) return;
        const data: ClassPlan[] = docs
          .map(item => ({
            id: item.id,
            name: item.name,
            createdByUid: item.createdByUid,
            createdByEmail: item.createdByEmail,
            msep: item.msep,
            modules: item.modules,
          }))
          .filter(c => canUserViewPlan(c, access));
        setClasses(data);
        if (data.length > 0) {
          setSelectedClass(data[0].id);
        }
      } catch (error) {
        console.error("Erro ao carregar turmas", error);
      }
    };
    fetchClasses();
    return () => { active = false; };
  }, [access]);

  // Monitora a turma ativa selecionada
  useEffect(() => {
    if (!selectedClass) return;
    let active = true;
    const fetchStudents = async () => {
      setLoadingList(true);
      setSelectedStudent(null);
      try {
        const data = await fetchScopedDocs<Omit<Student, 'id'>>('students', access, [
          where('classId', '==', selectedClass),
        ]);
        if (!active) return;
        data.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(data);
      } catch (error) {
        console.error("Erro ao carregar alunos", error);
      } finally {
        if (active) setLoadingList(false);
      }
    };
    void fetchStudents();
    return () => { active = false; };
  }, [selectedClass, access]);

  // Carrega ou inicializa o dossiê do aluno selecionado
  useEffect(() => {
    if (!selectedStudent || !isFirestoreReady() || !db) return;
    const firestore = db;
    const loadDossier = async () => {
      setLoadingDossier(true);
      try {
        const docRef = doc(firestore, 'dossiers', selectedStudent.id!);
        const snap = await getDoc(docRef);
        
        if (snap.exists()) {
          setDossier(snap.data() as DossierData);
        } else {
          // Extrai competências dinâmicas da turma
          let techCompetencies: string[] = [];
          let socioCompetencies: string[] = [];

          if (currentClassData) {
            // 1. Tentar ler do MSEP
            if (currentClassData.msep?.capacidadesTecnicas && currentClassData.msep.capacidadesTecnicas.length > 0) {
              techCompetencies = currentClassData.msep.capacidadesTecnicas.filter(s => s.trim() !== "");
            }
            if (currentClassData.msep?.capacidadesSocioemocionais && currentClassData.msep.capacidadesSocioemocionais.length > 0) {
              socioCompetencies = currentClassData.msep.capacidadesSocioemocionais.filter(s => s.trim() !== "");
            }

            // 2. Se vazio, tentar ler dos módulos individuais
            if (techCompetencies.length === 0 && currentClassData.modules) {
              currentClassData.modules.forEach(m => {
                if (m.technicalCapabilities) {
                  m.technicalCapabilities.forEach(c => {
                    if (c && !techCompetencies.includes(c)) techCompetencies.push(c);
                  });
                }
              });
            }
            if (socioCompetencies.length === 0 && currentClassData.modules) {
              currentClassData.modules.forEach(m => {
                if (m.socioemotionalCapabilities) {
                  m.socioemotionalCapabilities.forEach(c => {
                    if (c && !socioCompetencies.includes(c)) socioCompetencies.push(c);
                  });
                }
              });
            }
          }

          // Se continuarem vazias, usar defaults como fallback
          const finalTech = techCompetencies.length > 0 ? techCompetencies : DEFAULT_TECHNICAL;
          const finalSocio = socioCompetencies.length > 0 ? socioCompetencies : DEFAULT_SOCIOEMOTIONAL;

          setDossier({
            technicalCompetencies: finalTech.map(name => ({ name, achieved: false })),
            socioEmotional: finalSocio.map(name => ({ name, achieved: false })),
            report: ''
          });
        }
      } catch (e) {
        console.error("Erro ao carregar dossiê", e);
      } finally {
        setLoadingDossier(false);
      }
    };
    loadDossier();
  }, [selectedStudent, currentClassData]);

  const handleFileUpload = async (files: File[]) => {
    if (!selectedClass) {
      alert("Selecione uma turma antes de importar alunos.");
      return;
    }
    const file = files[0];
    if (!file) return;

    setImporting(true);
    try {
      const data = await extractDataFromFile(file, 'STUDENTS');
      if (data && data.students && Array.isArray(data.students)) {
        const extractedStudents = data.students.filter((s) => s.name && s.ra);
        
        if (!isFirestoreReady() || !db) {
          alert('Modo local sem Firebase configurado.');
          return;
        }
        let added = 0;
        for (const stu of extractedStudents) {
          if (!students.some(existing => existing.ra === stu.ra)) {
            const newStudent = withOwnerMetadata({ name: stu.name, ra: stu.ra, classId: selectedClass }, access);
            await addDoc(collection(db, 'students'), newStudent);
            added++;
          }
        }
        
        // Recarregar alunos (RBAC scoped)
        const newData = await fetchScopedDocs<Omit<Student, 'id'>>('students', access, [
          where('classId', '==', selectedClass),
        ]);
        newData.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(newData);
        
        alert(`${added} alunos matriculados com sucesso!`);
      } else {
        alert("A IA não conseguiu encontrar alunos válidos na planilha.");
      }
    } catch (error: unknown) {
      const err = error as Error;
      alert(err.message || "Erro ao processar o arquivo.");
    } finally {
      setImporting(false);
    }
  };

  const handleAddManualStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) {
      alert("Selecione uma turma primeiro.");
      return;
    }
    if (!newStudentName.trim() || !newStudentRa.trim()) {
      alert("Preencha todos os campos.");
      return;
    }

    try {
      if (!isFirestoreReady() || !db) {
        alert('Modo local sem Firebase configurado.');
        return;
      }
      const newStudent = withOwnerMetadata(
        {
          name: newStudentName.trim(),
          ra: newStudentRa.trim(),
          classId: selectedClass,
        },
        access
      );
      
      const docRef = await addDoc(collection(db, 'students'), newStudent);
      const studentWithId = { id: docRef.id, ...newStudent };
      
      setStudents(prev => [...prev, studentWithId].sort((a, b) => a.name.localeCompare(b.name)));
      setNewStudentName('');
      setNewStudentRa('');
      setShowManualAdd(false);
      alert('Aluno cadastrado com sucesso!');
    } catch (error) {
      console.error("Erro ao cadastrar manual", error);
      alert("Erro ao cadastrar o aluno.");
    }
  };

  const handleDeleteStudent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Impede de selecionar o aluno ao deletar
    if (!confirm('Deseja realmente remover este aluno da turma?')) return;
    try {
      if (!isFirestoreReady() || !db) return;
      await deleteDoc(doc(db, 'students', id));
      setStudents(prev => prev.filter(s => s.id !== id));
      if (selectedStudent?.id === id) {
        setSelectedStudent(null);
      }
    } catch (error) {
      console.error("Erro ao deletar aluno", error);
      alert("Erro ao deletar o aluno.");
    }
  };

  const handleSaveDossier = async () => {
    if (!selectedStudent || !isFirestoreReady() || !db) return;
    const safetyCheck = await enforceContentSafety({
      payload: { student: selectedStudent.name, dossier },
      source: 'Dossiê Individual de Aluno (StudentsAndDossier)',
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
      const docRef = doc(db, 'dossiers', selectedStudent.id!);
      await setDoc(docRef, withOwnerMetadata({ ...dossier, classId: selectedClass }, access));
      alert('Dossiê salvo com sucesso!');
    } catch (e) {
      alert('Erro ao salvar dossiê.');
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const toggleTechnical = (index: number) => {
    const newData = [...dossier.technicalCompetencies];
    newData[index].achieved = !newData[index].achieved;
    setDossier({ ...dossier, technicalCompetencies: newData });
  };

  const toggleSocio = (index: number) => {
    const newData = [...dossier.socioEmotional];
    newData[index].achieved = !newData[index].achieved;
    setDossier({ ...dossier, socioEmotional: newData });
  };

  const filteredStudents = searchQuery
    ? students.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.ra.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : students;

  return (
    <div className="space-y-6">
      {/* Seletor de Turma */}
      <div className="bg-industrial-800 border border-industrial-700 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Turma Ativa</label>
          <select 
            value={selectedClass} 
            onChange={e => setSelectedClass(e.target.value)}
            className="w-full md:w-3/4 bg-industrial-900 border border-industrial-700 rounded-lg p-2.5 text-on-surface focus:border-primary outline-none text-sm transition-all"
          >
            <option value="" disabled>Selecione uma turma...</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex gap-2 self-end md:self-auto">
          <button
            onClick={() => setShowManualAdd(!showManualAdd)}
            className="px-4 py-2 bg-industrial-900 hover:bg-industrial-750 text-on-surface-variant hover:text-on-surface border border-industrial-700 hover:border-industrial-600 rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
          >
            <UserPlus size={14} className="text-primary" />
            {showManualAdd ? "Fechar Formulário" : "Novo Aluno Manual"}
          </button>
        </div>
      </div>

      {/* Formulário de Cadastro Manual */}
      {showManualAdd && selectedClass && (
        <form onSubmit={handleAddManualStudent} className="bg-industrial-800 border border-industrial-700 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end animate-in fade-in duration-200">
          <div>
            <label className="block text-xs text-slate-400 mb-1 font-mono uppercase font-bold">Nome do Aluno</label>
            <input 
              type="text" 
              required
              placeholder="Ex: Wellington Norberto" 
              value={newStudentName}
              onChange={e => setNewStudentName(e.target.value)}
              className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-sm text-on-surface focus:border-primary outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1 font-mono uppercase font-bold">RA (Registro Acadêmico)</label>
            <input 
              type="text" 
              required
              placeholder="Ex: 92837482" 
              value={newStudentRa}
              onChange={e => setNewStudentRa(e.target.value)}
              className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-sm text-on-surface focus:border-primary outline-none"
            />
          </div>
          <button 
            type="submit" 
            className="w-full py-2 bg-primary hover:bg-primary/95 text-white border border-primary/20 rounded font-bold text-xs transition-all cursor-pointer shadow"
          >
            Salvar Matrícula
          </button>
        </form>
      )}

      {selectedClass && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Coluna da Esquerda: Lista de Alunos e Dropzone */}
          <div className="lg:col-span-1 flex flex-col gap-6">
            
            {/* Lista de Alunos */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-xl flex flex-col h-[400px] overflow-hidden">
              <div className="p-4 border-b border-industrial-700 bg-industrial-850">
                <h3 className="text-on-surface font-medium text-sm flex items-center justify-between">
                  <span>Alunos Matriculados</span>
                  <span className="text-xs bg-industrial-900 border border-industrial-750 px-2 py-0.5 rounded-full font-mono font-bold text-slate-400">
                    {students.length}
                  </span>
                </h3>
              </div>
              <div className="p-3 border-b border-industrial-700">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input 
                    type="text" 
                    placeholder="Filtrar por nome ou RA..." 
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full bg-industrial-900 border border-industrial-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-on-surface placeholder-slate-500 outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                {loadingList ? (
                  <div className="text-center py-8 text-slate-500 text-xs font-mono">Buscando alunos...</div>
                ) : filteredStudents.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 text-xs border border-dashed border-industrial-750 rounded-lg m-2">
                    Nenhum aluno cadastrado.
                  </div>
                ) : (
                  filteredStudents.map(student => (
                    <button
                      key={student.id}
                      onClick={() => setSelectedStudent(student)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center justify-between group transition-colors border ${
                        selectedStudent?.id === student.id 
                          ? 'bg-primary/20 border-primary/30 text-on-surface shadow-sm' 
                          : 'bg-transparent text-on-surface-variant hover:bg-industrial-700/50 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          selectedStudent?.id === student.id ? 'bg-primary text-white' : 'bg-industrial-700 text-slate-400'
                        }`}>
                          {student.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{student.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">RA: {student.ra}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteStudent(student.id!, e)}
                        className="text-slate-500 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1.5"
                        title="Remover Aluno"
                      >
                        <Trash2 size={14} />
                      </button>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Dropzone Lote */}
            <div className="bg-industrial-800 border border-industrial-700 rounded-xl p-5 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-accent/10 text-accent text-[10px] font-bold px-2 py-0.5 rounded-bl-lg flex items-center gap-1 border-b border-l border-accent/20">
                <Sparkles size={11} /> Sentry AI
              </div>
              <h3 className="text-xs uppercase font-bold tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                <Users size={14} className="text-primary" />
                Matrícula por Planilha/Diário
              </h3>
              
              {importing ? (
                <div className="h-44 border-2 border-dashed border-primary/50 bg-primary/5 rounded-xl flex flex-col items-center justify-center text-center p-4">
                  <Loader2 className="w-8 h-8 text-primary animate-spin mb-3" />
                  <p className="text-xs text-on-surface-variant font-semibold">Processando alunos...</p>
                </div>
              ) : (
                <Dropzone 
                  onDrop={handleFileUpload} 
                  accept={{
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
                    'text/csv': ['.csv'],
                    'application/pdf': ['.pdf']
                  }} 
                  label="Arraste planilha ou PDF do diário aqui"
                />
              )}
            </div>
          </div>

          {/* Coluna da Direita: Dossiê Digital detalhado */}
          <div className="lg:col-span-2 bg-industrial-800 border border-industrial-700 rounded-xl flex flex-col h-[635px] overflow-hidden shadow-lg">
            {selectedStudent ? (
              <>
                {/* Header Dossiê */}
                <div className="p-4 border-b border-industrial-700 bg-industrial-850 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-industrial-700 border border-primary flex items-center justify-center text-sm font-bold text-on-surface shadow-inner">
                      {selectedStudent.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-on-surface leading-snug">{selectedStudent.name}</h3>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">RA: {selectedStudent.ra}</p>
                    </div>
                  </div>
                  
                  <button 
                    onClick={handleSaveDossier}
                    disabled={saving || loadingDossier}
                    className="bg-accent hover:bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Salvar Dossiê
                  </button>
                </div>

                {/* Corpo Dossiê */}
                <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
                  {loadingDossier ? (
                    <div className="flex items-center justify-center h-full">
                      <Loader2 size={24} className="animate-spin text-primary" />
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        
                        {/* Competências Técnicas */}
                        <div className="bg-industrial-900 border border-industrial-750 rounded-xl p-4">
                          <h4 className="text-xs uppercase font-bold text-slate-400 font-mono tracking-wider mb-3 flex items-center gap-1.5">
                            <FileSignature className="text-primary" size={15} />
                            Competências Técnicas
                          </h4>
                          <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1 custom-scrollbar">
                            {dossier.technicalCompetencies.map((comp, idx) => (
                              <div 
                                key={idx}
                                onClick={() => toggleTechnical(idx)}
                                className={`flex items-start gap-2.5 p-2 rounded border cursor-pointer transition-colors ${
                                  comp.achieved 
                                    ? 'bg-primary/10 border-primary/20 text-on-surface font-medium' 
                                    : 'bg-industrial-800 border-industrial-750 text-slate-400 hover:border-industrial-700'
                                }`}
                              >
                                {comp.achieved ? (
                                  <CheckCircle2 className="text-primary shrink-0 mt-0.5" size={16} />
                                ) : (
                                  <Circle className="text-slate-500 shrink-0 mt-0.5" size={16} />
                                )}
                                <span className="text-xs leading-tight">{comp.name}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Competências Socioemocionais */}
                        <div className="bg-industrial-900 border border-industrial-750 rounded-xl p-4">
                          <h4 className="text-xs uppercase font-bold text-slate-400 font-mono tracking-wider mb-3 flex items-center gap-1.5">
                            <User className="text-accent" size={15} />
                            Socioemocionais
                          </h4>
                          <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1 custom-scrollbar">
                            {dossier.socioEmotional.map((comp, idx) => (
                              <div 
                                key={idx}
                                onClick={() => toggleSocio(idx)}
                                className={`flex items-start gap-2.5 p-2 rounded border cursor-pointer transition-colors ${
                                  comp.achieved 
                                    ? 'bg-accent/10 border-accent/20 text-on-surface font-medium' 
                                    : 'bg-industrial-800 border-industrial-750 text-slate-400 hover:border-industrial-700'
                                }`}
                              >
                                {comp.achieved ? (
                                  <CheckCircle2 className="text-accent shrink-0 mt-0.5" size={16} />
                                ) : (
                                  <Circle className="text-slate-500 shrink-0 mt-0.5" size={16} />
                                )}
                                <span className="text-xs leading-tight">{comp.name}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Parecer Descritivo */}
                      <div className="bg-industrial-900 border border-industrial-750 rounded-xl p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                          <div>
                            <h4 className="text-xs uppercase font-bold text-slate-400 font-mono tracking-wider">Parecer Descritivo</h4>
                            <p className="text-[9px] text-slate-500 mt-0.5">Dite notas ou formate-as com assistência de IA.</p>
                          </div>
                          
                          <div className="flex items-center gap-1.5 self-end sm:self-auto">
                            <button
                              type="button"
                              onClick={handleToggleRecording}
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer border ${
                                isRecording 
                                  ? 'bg-red-500/10 border-red-500/30 text-primary animate-pulse'
                                  : 'bg-industrial-800 border-industrial-750 hover:border-industrial-700 text-on-surface-variant'
                              }`}
                            >
                              {isRecording ? (
                                <>
                                  <MicOff size={11} className="text-primary" />
                                  Gravando...
                                </>
                              ) : (
                                <>
                                  <Mic size={11} className="text-primary" />
                                  Gravar Voz
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={handleProcessVoiceReport}
                              disabled={formattingVoice || !dossier.report.trim()}
                              className="px-3 py-1.5 bg-gradient-to-r from-primary/10 to-accent/10 hover:from-primary/20 hover:to-accent/20 border border-primary/20 hover:border-primary/40 text-primary rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all disabled:opacity-50 cursor-pointer"
                            >
                              {formattingVoice ? (
                                <Loader2 size={11} className="animate-spin text-primary" />
                              ) : (
                                <Sparkles size={11} className="text-primary" />
                              )}
                              Polimento IA
                            </button>
                          </div>
                        </div>

                        {isRecording && (
                          <div className="p-2 bg-red-500/5 border border-red-500/10 rounded-lg text-[9px] text-primary font-mono animate-pulse">
                            Fale pausadamente no microfone... Capturando ditado em português.
                          </div>
                        )}

                        <textarea
                          value={dossier.report}
                          onChange={e => setDossier({ ...dossier, report: e.target.value })}
                          placeholder="Ficha ou parecer individual do aluno..."
                          className="w-full h-32 bg-industrial-800 border border-industrial-750 rounded-lg p-3 text-xs text-on-surface placeholder-slate-500 outline-none focus:border-primary resize-none transition-colors"
                        />
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-500 p-6 text-center">
                <User size={48} className="mb-3 text-industrial-700" />
                <h4 className="text-sm font-semibold text-slate-400">Nenhum Aluno Selecionado</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Selecione um aluno na lista da esquerda para editar as competências e visualizar o dossiê pedagógico.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
