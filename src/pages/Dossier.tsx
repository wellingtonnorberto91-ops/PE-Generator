import { useState, useEffect, useRef } from 'react';
import { db } from '../firebase/config';
import { collection, getDocs, query, orderBy, where, doc, setDoc, getDoc } from 'firebase/firestore';
import { Search, User, FileSignature, Save, Loader2, CheckCircle2, Circle, Mic, MicOff, Sparkles } from 'lucide-react';
import { formatVoiceReport } from '../features/ai-core/gemini';

interface ClassPlan {
  id: string;
  name: string;
}

interface Student {
  id: string;
  name: string;
  ra: string;
}

interface DossierData {
  technicalCompetencies: { name: string; achieved: boolean }[];
  socioEmotional: { name: string; achieved: boolean }[];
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

const extractCapabilities = (planData: any) => {
  const technical: string[] = [];
  const socioemotional: string[] = [];

  if (planData.msep) {
    if (Array.isArray(planData.msep.capacidadesTecnicas)) {
      technical.push(...planData.msep.capacidadesTecnicas);
    } else if (Array.isArray(planData.msep.technicalCapabilities)) {
      technical.push(...planData.msep.technicalCapabilities);
    }
    
    if (Array.isArray(planData.msep.capacidadesSocioemocionais)) {
      socioemotional.push(...planData.msep.capacidadesSocioemocionais);
    } else if (Array.isArray(planData.msep.socioemotionalCapabilities)) {
      socioemotional.push(...planData.msep.socioemotionalCapabilities);
    }
  }

  if (Array.isArray(planData.modules)) {
    planData.modules.forEach((mod: any) => {
      const techCaps = mod.technicalCapabilities || mod.capacidadesTecnicas || [];
      techCaps.forEach((c: string) => {
        if (c && !technical.includes(c)) technical.push(c);
      });

      const socioCaps = mod.socioemotionalCapabilities || mod.capacidadesSocioemocionais || [];
      socioCaps.forEach((c: string) => {
        if (c && !socioemotional.includes(c)) socioemotional.push(c);
      });
    });
  }

  return { technical, socioemotional };
};

export function Dossier() {
  const [classes, setClasses] = useState<ClassPlan[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>('');
  
  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  
  // Dynamic capabilities state
  const [classTechnicalCaps, setClassTechnicalCaps] = useState<string[]>([]);
  const [classSocioemotionalCaps, setClassSocioemotionalCaps] = useState<string[]>([]);

  // Dossier state
  const [dossier, setDossier] = useState<DossierData>({
    technicalCompetencies: DEFAULT_TECHNICAL.map(n => ({ name: n, achieved: false })),
    socioEmotional: DEFAULT_SOCIOEMOTIONAL.map(n => ({ name: n, achieved: false })),
    report: ''
  });
  
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [saving, setSaving] = useState(false);

  // Voz & Web Speech API States
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechSupported, setIsSpeechSupported] = useState(false);
  const [formattingVoice, setFormattingVoice] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Inicializar Web Speech API
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      setIsSpeechSupported(true);
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'pt-BR';

      rec.onresult = (event: any) => {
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

      rec.onerror = (event: any) => {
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

  useEffect(() => {
    const fetchClasses = async () => {
      const q = query(collection(db, 'teaching_plans'), orderBy('startDate', 'desc'));
      const snap = await getDocs(q);
      const data: ClassPlan[] = [];
      snap.forEach(d => data.push({ id: d.id, name: d.data().name }));
      setClasses(data);
      if (data.length > 0) setSelectedClass(data[0].id);
    };
    fetchClasses();
  }, []);

  // Carregar as capacidades do plano da turma
  useEffect(() => {
    if (!selectedClass) {
      setClassTechnicalCaps([]);
      setClassSocioemotionalCaps([]);
      return;
    }
    const fetchClassPlan = async () => {
      try {
        const docRef = doc(db, 'teaching_plans', selectedClass);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const planData = snap.data();
          const { technical, socioemotional } = extractCapabilities(planData);
          setClassTechnicalCaps(technical);
          setClassSocioemotionalCaps(socioemotional);
        } else {
          setClassTechnicalCaps([]);
          setClassSocioemotionalCaps([]);
        }
      } catch (e) {
        console.error("Erro ao carregar plano de ensino da turma", e);
        setClassTechnicalCaps([]);
        setClassSocioemotionalCaps([]);
      }
    };
    fetchClassPlan();
  }, [selectedClass]);

  useEffect(() => {
    if (!selectedClass) return;
    const fetchStudents = async () => {
      setLoadingList(true);
      setSelectedStudent(null);
      const q = query(collection(db, 'students'), where('classId', '==', selectedClass));
      const snap = await getDocs(q);
      const data: Student[] = [];
      snap.forEach(d => data.push({ id: d.id, ...d.data() } as Student));
      data.sort((a, b) => a.name.localeCompare(b.name));
      setStudents(data);
      setLoadingList(false);
    };
    fetchStudents();
  }, [selectedClass]);

  const filteredStudents = searchQuery
    ? students.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.ra.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : students;

  // Load Dossier merged with dynamic plan capabilities
  useEffect(() => {
    if (!selectedStudent) return;
    const loadDossier = async () => {
      setLoadingDossier(true);
      try {
        const docRef = doc(db, 'dossiers', selectedStudent.id);
        const snap = await getDoc(docRef);
        
        const techList = classTechnicalCaps.length > 0 ? classTechnicalCaps : DEFAULT_TECHNICAL;
        const socioList = classSocioemotionalCaps.length > 0 ? classSocioemotionalCaps : DEFAULT_SOCIOEMOTIONAL;

        if (snap.exists()) {
          const savedData = snap.data() as DossierData;
          
          const mergedTech = techList.map(name => {
            const saved = savedData.technicalCompetencies?.find(t => t.name === name);
            return { name, achieved: saved ? saved.achieved : false };
          });
          
          const mergedSocio = socioList.map(name => {
            const saved = savedData.socioEmotional?.find(s => s.name === name);
            return { name, achieved: saved ? saved.achieved : false };
          });

          setDossier({
            technicalCompetencies: mergedTech,
            socioEmotional: mergedSocio,
            report: savedData.report || ''
          });
        } else {
          setDossier({
            technicalCompetencies: techList.map(n => ({ name: n, achieved: false })),
            socioEmotional: socioList.map(n => ({ name: n, achieved: false })),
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
  }, [selectedStudent, classTechnicalCaps, classSocioemotionalCaps]);

  const handleSave = async () => {
    if (!selectedStudent) return;
    setSaving(true);
    try {
      const docRef = doc(db, 'dossiers', selectedStudent.id);
      await setDoc(docRef, dossier);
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

  return (
    <div className="flex flex-col h-full space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Dossiê Digital do Aluno</h1>
        <p className="text-slate-400 mt-1">Avaliação de competências técnicas, socioemocionais e relatório individual do docente.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-1 min-h-[600px]">
        {/* Sidebar: Class & Students */}
        <div className="lg:col-span-1 bg-industrial-800 border border-industrial-700 rounded-xl flex flex-col h-full overflow-hidden">
          <div className="p-4 border-b border-industrial-700 bg-industrial-800/50">
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Turma Ativa</label>
            <select 
              value={selectedClass} 
              onChange={e => setSelectedClass(e.target.value)}
              className="w-full bg-industrial-900 border border-industrial-700 rounded p-2 text-sm text-white focus:border-primary outline-none"
            >
              <option value="" disabled>Selecione...</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="p-4 border-b border-industrial-700">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input 
                type="text" 
                placeholder="Buscar por Nome ou RA..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-industrial-900 border border-industrial-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
            {loadingList ? (
              <div className="text-center py-8 text-slate-500 text-sm">Carregando...</div>
            ) : filteredStudents.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">Nenhum aluno encontrado.</div>
            ) : (
              filteredStudents.map(student => (
                <button
                  key={student.id}
                  onClick={() => setSelectedStudent(student)}
                  className={`w-full text-left px-3 py-3 rounded-lg flex items-center gap-3 transition-colors ${
                    selectedStudent?.id === student.id 
                      ? 'bg-primary/20 border border-primary/30 text-white' 
                      : 'bg-transparent text-slate-300 hover:bg-industrial-700 border border-transparent'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    selectedStudent?.id === student.id ? 'bg-primary text-white' : 'bg-industrial-700 text-slate-400'
                  }`}>
                    {student.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm font-medium">{student.name}</div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">RA: {student.ra}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Main Content: Dossier Editor */}
        <div className="lg:col-span-3 bg-industrial-800 border border-industrial-700 rounded-xl flex flex-col h-full overflow-hidden shadow-xl">
          {selectedStudent ? (
            <>
              {/* Header */}
              <div className="p-6 border-b border-industrial-700 bg-gradient-to-r from-industrial-800 to-industrial-900 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-industrial-700 border-2 border-primary flex items-center justify-center text-xl font-bold text-white shadow-[0_0_10px_rgba(59,130,246,0.5)]">
                    {selectedStudent.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-white">{selectedStudent.name}</h2>
                    <p className="text-sm text-slate-400 font-mono mt-1">Registro Acadêmico: {selectedStudent.ra}</p>
                  </div>
                </div>
                
                <button 
                  onClick={handleSave}
                  disabled={saving || loadingDossier}
                  className="bg-accent hover:bg-emerald-600 text-white px-5 py-2.5 rounded-lg font-medium flex items-center gap-2 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                  Salvar Dossiê
                </button>
              </div>

              {/* Dossier Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
                {loadingDossier ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 size={32} className="animate-spin text-primary" />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* Technical Competencies */}
                      <div className="bg-industrial-900 border border-industrial-700 rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <FileSignature className="text-primary" size={20} />
                          <h3 className="text-lg font-medium text-white">Competências Técnicas</h3>
                        </div>
                        <div className="space-y-3">
                          {dossier.technicalCompetencies.map((comp, idx) => (
                            <div 
                              key={idx}
                              onClick={() => toggleTechnical(idx)}
                              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                                comp.achieved 
                                  ? 'bg-primary/10 border-primary/30 text-white' 
                                  : 'bg-industrial-800 border-industrial-700 text-slate-400 hover:border-industrial-600'
                              }`}
                            >
                              {comp.achieved ? <CheckCircle2 className="text-primary shrink-0" size={20} /> : <Circle className="text-slate-500 shrink-0" size={20} />}
                              <span className="text-sm leading-tight pt-0.5">{comp.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Socio-Emotional Competencies */}
                      <div className="bg-industrial-900 border border-industrial-700 rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <User className="text-accent" size={20} />
                          <h3 className="text-lg font-medium text-white">Competências Socioemocionais</h3>
                        </div>
                        <div className="space-y-3">
                          {dossier.socioEmotional.map((comp, idx) => (
                            <div 
                              key={idx}
                              onClick={() => toggleSocio(idx)}
                              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                                comp.achieved 
                                  ? 'bg-accent/10 border-accent/30 text-white' 
                                  : 'bg-industrial-800 border-industrial-700 text-slate-400 hover:border-industrial-600'
                              }`}
                            >
                              {comp.achieved ? <CheckCircle2 className="text-accent shrink-0" size={20} /> : <Circle className="text-slate-500 shrink-0" size={20} />}
                              <span className="text-sm leading-tight pt-0.5">{comp.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Descriptive Report */}
                    <div className="bg-industrial-900 border border-industrial-700 rounded-xl p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                        <div className="space-y-1">
                          <h3 className="text-lg font-medium text-white">Relatório Descritivo</h3>
                          <p className="text-xs text-slate-400">Dite as observações ou use o polimento de IA para estruturar um parecer profissional.</p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          {/* Microfone de Gravação */}
                          <button
                            type="button"
                            onClick={handleToggleRecording}
                            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                              isRecording 
                                ? 'bg-red-500/10 border-red-500/30 text-red-400 animate-pulse'
                                : 'bg-industrial-800 border-industrial-700 hover:border-industrial-600 text-slate-300'
                            }`}
                            title={isRecording ? 'Parar gravação por voz' : 'Iniciar ditado por voz (Web Speech API)'}
                          >
                            {isRecording ? (
                              <>
                                <MicOff size={14} className="text-red-400 animate-bounce" />
                                Ouvindo...
                              </>
                            ) : (
                              <>
                                <Mic size={14} className="text-primary" />
                                Ditar por Voz
                              </>
                            )}
                          </button>

                          {/* Polimento com IA */}
                          <button
                            type="button"
                            onClick={handleProcessVoiceReport}
                            disabled={formattingVoice || !dossier.report.trim()}
                            className="px-4 py-2 bg-gradient-to-r from-primary/10 to-accent/10 hover:from-primary/20 hover:to-accent/20 border border-primary/20 hover:border-primary/40 text-primary rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            title="Estruturar texto com metodologia por competências MSEP"
                          >
                            {formattingVoice ? (
                              <>
                                <Loader2 size={13} className="animate-spin text-primary" />
                                Processando...
                              </>
                            ) : (
                              <>
                                <Sparkles size={13} className="text-primary" />
                                Estruturar com IA
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {isRecording && (
                        <div className="flex items-center gap-2 p-2.5 bg-red-500/5 border border-red-500/10 rounded-xl text-[10px] text-red-400 font-mono">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                          </span>
                          Gravando ditado em português (pt-BR)... Fale pausadamente perto do microfone.
                        </div>
                      )}

                      <textarea
                        value={dossier.report}
                        onChange={e => setDossier({ ...dossier, report: e.target.value })}
                        placeholder="Escreva ou dite aqui as observações pedagógicas. Clique em 'Estruturar com IA' para que a IA organize a descrição em uma Ficha Pedagógica formatada."
                        className="w-full h-44 bg-industrial-800 border border-industrial-700 rounded-lg p-4 text-white placeholder-slate-500 outline-none focus:border-primary resize-none transition-colors"
                      ></textarea>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-slate-500">
              <User size={64} className="mb-4 text-industrial-700" />
              <p className="text-lg font-medium">Nenhum Aluno Selecionado</p>
              <p className="text-sm mt-1">Selecione um aluno na lista à esquerda para editar o dossiê.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
