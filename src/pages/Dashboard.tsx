import { useState, useEffect, useMemo } from 'react';
import { db, canUserViewPlan } from '../firebase/config';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';
import { 
  TrendingUp, Users, Calendar, AlertCircle, BarChart2, 
  Activity, BookOpen, Clock, ChevronDown, ShieldAlert, ArrowLeft
} from 'lucide-react';

interface ClassModule {
  name: string;
  hours: number;
  technicalCapabilities?: string[];
  capacidadesTecnicas?: string[];
  socioemotionalCapabilities?: string[];
  capacidadesSocioemocionais?: string[];
}

interface ClassPlan {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
  hoursPerDay?: number;
  modules?: ClassModule[];
  createdByUid?: string;
  createdByEmail?: string;
}

interface Student {
  id: string;
  name: string;
  ra: string;
  classId: string;
}

interface EvaluationDoc {
  id: string;
  classId: string;
  moduleIndex: number;
  deliveries?: Array<{
    studentId: string;
    activityId: string;
    grade: number;
    evaluation: 'S' | 'NS' | 'D' | '';
  }>;
}

interface FormativaDoc {
  id: string;
  planId: string;
  unitName: string;
  tableRows?: Array<{
    capability: string;
    criterion: string;
    studentEvaluations?: Record<string, string>;
  }>;
}

interface AttendanceRecordDoc {
  id: string;
  classId: string;
  moduleIndex: number;
  date: string;
  presentStudentIds?: string[];
  presentStudentNames?: string[];
  totalStudents?: number;
}

interface StudentMetrics {
  id: string;
  name: string;
  ra: string;
  averageGrade: number;
  attendanceRate: number;
  hasData: boolean;
  status: 'critical' | 'warning' | 'stable';
}

interface ClassSummary {
  id: string;
  name: string;
  studentCount: number;
  averageGrade: number;
  attendanceRate: number;
  criticalCount: number;
  warningCount: number;
  status: 'critical' | 'warning' | 'stable';
  deviation: number;
}

export function Dashboard() {
  const access = useAuthAccess();
  const [rawClasses, setClasses] = useState<ClassPlan[]>([]);
  const classes = useMemo(
    () => rawClasses.filter(c => canUserViewPlan(c, access)),
    [rawClasses, access]
  );
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [evaluationDocs, setEvaluationDocs] = useState<EvaluationDoc[]>([]);
  const [formativaDocs, setFormativaDocs] = useState<FormativaDoc[]>([]);
  const [attendanceDocs, setAttendanceDocs] = useState<AttendanceRecordDoc[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Controle de Visualização (Drill-Down)
  const [viewMode, setViewMode] = useState<'geral' | 'turma'>('geral');
  const [selectedModuleIndex, setSelectedModuleIndex] = useState<number>(0);
  
  // Filtros Globais (Visão Geral)
  const [filterTurno, setFilterTurno] = useState<string>('todos');
  const [filterPeriodo, setFilterPeriodo] = useState<string>('todos');

  // Carregar dados reais de turmas, alunos, avaliações e chamadas em lote
  useEffect(() => {
    const fetchAllData = async () => {
      setLoading(true);
      try {
        const [plansSnap, studentsSnap, evalSnap, formativaSnap, attendanceSnap] = await Promise.all([
          getDocs(query(collection(db, 'teaching_plans'), orderBy('startDate', 'desc'))),
          getDocs(collection(db, 'students')),
          getDocs(collection(db, 'evaluation_data')),
          getDocs(collection(db, 'assessments_formativa')),
          getDocs(collection(db, 'attendance_records')),
        ]);

        const loadedClasses: ClassPlan[] = [];
        plansSnap.forEach(d => {
          const docData = d.data();
          loadedClasses.push({ 
            id: d.id, 
            name: docData.name || 'Sem Nome',
            startDate: docData.startDate,
            endDate: docData.endDate,
            hoursPerDay: docData.hoursPerDay || 4,
            modules: docData.modules || [],
            createdByUid: docData.createdByUid,
            createdByEmail: docData.createdByEmail,
          });
        });
        setClasses(loadedClasses);
        if (loadedClasses.length > 0) {
          setSelectedClassId(loadedClasses[0].id);
        }

        const studentList: Student[] = [];
        studentsSnap.forEach(d => {
          studentList.push({ id: d.id, ...d.data() } as Student);
        });
        setAllStudents(studentList);

        const evalList: EvaluationDoc[] = [];
        evalSnap.forEach(d => {
          evalList.push({ id: d.id, ...d.data() } as EvaluationDoc);
        });
        setEvaluationDocs(evalList);

        const formList: FormativaDoc[] = [];
        formativaSnap.forEach(d => {
          formList.push({ id: d.id, ...d.data() } as FormativaDoc);
        });
        setFormativaDocs(formList);

        const attList: AttendanceRecordDoc[] = [];
        attendanceSnap.forEach(d => {
          attList.push({ id: d.id, ...d.data() } as AttendanceRecordDoc);
        });
        setAttendanceDocs(attList);
      } catch (e) {
        console.error('Erro ao carregar dados consolidados no Dashboard', e);
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, []);

  // Helper para calcular nota e frequência reais de um estudante (Opção B: 0 quando sem lançamentos)
  const computeStudentRealMetrics = (
    student: Student,
    classId: string,
    moduleIdxFilter?: number
  ): StudentMetrics => {
    const classPlan = classes.find(c => c.id === classId);

    // 1. Notas em evaluation_data
    const relevantEvals = evaluationDocs.filter(
      e => e.classId === classId && (moduleIdxFilter === undefined || e.moduleIndex === moduleIdxFilter)
    );

    const grades: number[] = [];
    relevantEvals.forEach(ev => {
      (ev.deliveries || []).forEach(del => {
        if (del.studentId === student.id && (del.grade > 0 || del.evaluation !== '')) {
          if (del.grade > 0) {
            grades.push(del.grade);
          } else if (del.evaluation === 'D') {
            grades.push(95);
          } else if (del.evaluation === 'S') {
            grades.push(75);
          } else if (del.evaluation === 'NS') {
            grades.push(35);
          }
        }
      });
    });

    // Fallback para avaliações lançadas diretamente na matriz formativa (assessments_formativa)
    if (grades.length === 0) {
      const targetUnitName =
        moduleIdxFilter !== undefined ? classPlan?.modules?.[moduleIdxFilter]?.name : undefined;
      const relevantFormativas = formativaDocs.filter(
        f => f.planId === classId && (!targetUnitName || f.unitName === targetUnitName)
      );
      relevantFormativas.forEach(f => {
        (f.tableRows || []).forEach(row => {
          const concept = row.studentEvaluations?.[student.id];
          if (concept === 'D') grades.push(95);
          else if (concept === 'S') grades.push(75);
          else if (concept === 'NS') grades.push(35);
        });
      });
    }

    const hasEvaluation = grades.length > 0;
    const averageGrade = hasEvaluation
      ? Math.round(grades.reduce((a, b) => a + b, 0) / grades.length)
      : 0;

    // 2. Frequência real em attendance_records
    const relevantAttendance = attendanceDocs.filter(
      a => a.classId === classId && (moduleIdxFilter === undefined || a.moduleIndex === moduleIdxFilter)
    );

    const hasAttendance = relevantAttendance.length > 0;
    let attendanceRate = 0;
    if (hasAttendance) {
      let presentSessions = 0;
      relevantAttendance.forEach(rec => {
        const isPresent =
          (rec.presentStudentIds || []).includes(student.id) ||
          (rec.presentStudentNames || []).includes(student.name);
        if (isPresent) presentSessions++;
      });
      attendanceRate = Math.round((presentSessions / relevantAttendance.length) * 100);
    }

    const hasData = hasEvaluation || hasAttendance;
    let status: 'critical' | 'warning' | 'stable' = 'stable';

    if (hasData) {
      const lowAttendance = hasAttendance && attendanceRate < 75;
      const warnAttendance = hasAttendance && attendanceRate < 85;
      const lowGrade = hasEvaluation && averageGrade < 50;
      const warnGrade = hasEvaluation && averageGrade < 70;

      if (lowAttendance || lowGrade) {
        status = 'critical';
      } else if (warnAttendance || warnGrade) {
        status = 'warning';
      }
    }

    return {
      id: student.id,
      name: student.name,
      ra: student.ra,
      averageGrade,
      attendanceRate,
      hasData,
      status,
    };
  };

  // Filtrar estudantes pertencentes à turma selecionada na Visão Turma
  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    return allStudents.filter(s => s.classId === selectedClassId);
  }, [allStudents, selectedClassId]);

  // Consolidar métricas reais para cada estudante da turma selecionada (Visão Turma)
  const studentMetrics = useMemo<StudentMetrics[]>(() => {
    if (classStudents.length === 0) return [];
    return classStudents.map(s => computeStudentRealMetrics(s, selectedClassId, selectedModuleIndex));
  }, [classStudents, selectedClassId, selectedModuleIndex, evaluationDocs, formativaDocs, attendanceDocs, classes]);

  // Métricas Consolidadas para a Turma Selecionada (Visão Turma)
  const activeClassSummary = useMemo(() => {
    if (studentMetrics.length === 0) {
      return { averageGrade: 0, attendanceRate: 0, criticalCount: 0, warningCount: 0, deviation: 0 };
    }

    const totalGrade = studentMetrics.reduce((acc, m) => acc + m.averageGrade, 0);
    const totalAttendance = studentMetrics.reduce((acc, m) => acc + m.attendanceRate, 0);
    const criticalCount = studentMetrics.filter(m => m.status === 'critical').length;
    const warningCount = studentMetrics.filter(m => m.status === 'warning').length;

    const meanGrade = totalGrade / studentMetrics.length;
    const variance = studentMetrics.reduce((acc, m) => acc + Math.pow(m.averageGrade - meanGrade, 2), 0) / studentMetrics.length;
    const deviation = Math.sqrt(variance);

    return {
      averageGrade: Math.round(meanGrade * 10) / 10,
      attendanceRate: Math.round(totalAttendance / studentMetrics.length),
      criticalCount,
      warningCount,
      deviation: Math.round(deviation * 10) / 10
    };
  }, [studentMetrics]);

  // Consolidar métricas reais de TODAS as turmas para a Visão Geral (Macro)
  const allClassSummaries = useMemo<ClassSummary[]>(() => {
    return classes.map(c => {
      const classStuds = allStudents.filter(s => s.classId === c.id);
      
      if (classStuds.length === 0) {
        return {
          id: c.id,
          name: c.name,
          studentCount: 0,
          averageGrade: 0,
          attendanceRate: 0,
          criticalCount: 0,
          warningCount: 0,
          status: 'stable' as const,
          deviation: 0
        };
      }

      const metrics = classStuds.map(s => computeStudentRealMetrics(s, c.id));

      const totalGrade = metrics.reduce((acc, m) => acc + m.averageGrade, 0);
      const totalAttendance = metrics.reduce((acc, m) => acc + m.attendanceRate, 0);
      const criticalCount = metrics.filter(m => m.status === 'critical').length;
      const warningCount = metrics.filter(m => m.status === 'warning').length;
      
      const meanGrade = totalGrade / metrics.length;
      const variance = metrics.reduce((acc, m) => acc + Math.pow(m.averageGrade - meanGrade, 2), 0) / metrics.length;
      const deviation = Math.sqrt(variance);

      let classStatus: 'critical' | 'warning' | 'stable' = 'stable';
      if (criticalCount > 2) {
        classStatus = 'critical';
      } else if (criticalCount > 0 || warningCount > 2) {
        classStatus = 'warning';
      }

      return {
        id: c.id,
        name: c.name,
        studentCount: classStuds.length,
        averageGrade: Math.round(meanGrade),
        attendanceRate: Math.round(totalAttendance / metrics.length),
        criticalCount,
        warningCount,
        status: classStatus,
        deviation: Math.round(deviation * 10) / 10
      };
    });
  }, [classes, allStudents, evaluationDocs, formativaDocs, attendanceDocs]);

  // Aplicar Filtros Globais na Visão Geral
  const filteredClassSummaries = useMemo(() => {
    return allClassSummaries.filter(cs => {
      if (filterTurno !== 'todos') {
        const nameUpper = cs.name.toUpperCase();
        if (filterTurno === 'manha' && !nameUpper.includes('MANHÃ') && !nameUpper.includes('MATUTINO')) return false;
        if (filterTurno === 'tarde' && !nameUpper.includes('TARDE') && !nameUpper.includes('VESPERTINO')) return false;
        if (filterTurno === 'noite' && !nameUpper.includes('NOITE') && !nameUpper.includes('NOTURNO')) return false;
      }
      if (filterPeriodo !== 'todos') {
        const nameUpper = cs.name.toUpperCase();
        if (filterPeriodo === '1' && !nameUpper.includes('1º') && !nameUpper.includes('1/') && !nameUpper.includes('MÓDULO 1')) return false;
        if (filterPeriodo === '2' && !nameUpper.includes('2º') && !nameUpper.includes('2/') && !nameUpper.includes('MÓDULO 2')) return false;
      }
      return true;
    });
  }, [allClassSummaries, filterTurno, filterPeriodo]);

  // Métricas Consolidadas da Escola
  const schoolSummary = useMemo(() => {
    const activeSummaries = filteredClassSummaries.filter(cs => cs.studentCount > 0);
    if (activeSummaries.length === 0) {
      return { totalStudents: 0, averageGrade: 0, attendanceRate: 0, criticalCount: 0 };
    }

    const totalStudents = activeSummaries.reduce((acc, cs) => acc + cs.studentCount, 0);
    const sumGrades = activeSummaries.reduce((acc, cs) => acc + (cs.averageGrade * cs.studentCount), 0);
    const sumAttendance = activeSummaries.reduce((acc, cs) => acc + (cs.attendanceRate * cs.studentCount), 0);
    const criticalCount = activeSummaries.reduce((acc, cs) => acc + cs.criticalCount, 0);

    return {
      totalStudents,
      averageGrade: Math.round((sumGrades / totalStudents) * 10) / 10,
      attendanceRate: Math.round(sumAttendance / totalStudents),
      criticalCount
    };
  }, [filteredClassSummaries]);

  // Ranking de Aproveitamento Geral das Turmas
  const classRanking = useMemo(() => {
    return [...filteredClassSummaries]
      .filter(cs => cs.studentCount > 0)
      .sort((a, b) => b.averageGrade - a.averageGrade);
  }, [filteredClassSummaries]);

  // Ranking Real de Disciplinas/Módulos da Instituição
  const globalDisciplinesGargalos = useMemo(() => {
    const moduleStats: Array<{ name: string; average: number; code: string; reprovRate: number }> = [];

    classes.forEach(c => {
      (c.modules || []).forEach((m, idx) => {
        const ev = evaluationDocs.find(e => e.classId === c.id && e.moduleIndex === idx);
        const form = formativaDocs.find(f => f.planId === c.id && f.unitName === m.name);

        let totalChecks = 0;
        let failedChecks = 0;
        let gradeSum = 0;

        if (ev && ev.deliveries && ev.deliveries.length > 0) {
          ev.deliveries.forEach(d => {
            if (d.grade > 0 || d.evaluation !== '') {
              totalChecks++;
              gradeSum += d.grade;
              if (d.evaluation === 'NS' || (d.grade > 0 && d.grade < 50)) {
                failedChecks++;
              }
            }
          });
        } else if (form && form.tableRows) {
          form.tableRows.forEach(r => {
            Object.values(r.studentEvaluations || {}).forEach(val => {
              if (val === 'D' || val === 'S' || val === 'NS') {
                totalChecks++;
                gradeSum += val === 'D' ? 95 : val === 'S' ? 75 : 35;
                if (val === 'NS') failedChecks++;
              }
            });
          });
        }

        const reprovRate = totalChecks > 0 ? Math.round((failedChecks / totalChecks) * 100) : 0;
        const average = totalChecks > 0 ? Math.round(gradeSum / totalChecks) : 0;
        const code = `UC-${idx + 1}`;

        moduleStats.push({
          name: `${m.name} (${c.name})`,
          average,
          code,
          reprovRate,
        });
      });
    });

    return moduleStats.sort((a, b) => b.reprovRate - a.reprovRate).slice(0, 6);
  }, [classes, evaluationDocs, formativaDocs]);

  // Alunos Críticos (Visão Turma)
  const criticalStudents = useMemo(() => {
    return studentMetrics.filter(m => m.status === 'critical').slice(0, 4);
  }, [studentMetrics]);

  // Mapa de Calor de Faltas Reais (Visão Turma)
  const heatmapData = useMemo(() => {
    const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
    const periods = ['1º Tempo', '2º Tempo', '3º Tempo', '4º Tempo', '5º Tempo'];
    
    const baseGrid: Record<string, Record<string, number>> = {
      'Segunda': { '1º Tempo': 0, '2º Tempo': 0, '3º Tempo': 0, '4º Tempo': 0, '5º Tempo': 0 },
      'Terça': { '1º Tempo': 0, '2º Tempo': 0, '3º Tempo': 0, '4º Tempo': 0, '5º Tempo': 0 },
      'Quarta': { '1º Tempo': 0, '2º Tempo': 0, '3º Tempo': 0, '4º Tempo': 0, '5º Tempo': 0 },
      'Quinta': { '1º Tempo': 0, '2º Tempo': 0, '3º Tempo': 0, '4º Tempo': 0, '5º Tempo': 0 },
      'Sexta': { '1º Tempo': 0, '2º Tempo': 0, '3º Tempo': 0, '4º Tempo': 0, '5º Tempo': 0 }
    };

    const dayMap: Record<number, string> = {
      1: 'Segunda',
      2: 'Terça',
      3: 'Quarta',
      4: 'Quinta',
      5: 'Sexta',
    };

    const records = attendanceDocs.filter(
      a => a.classId === selectedClassId && a.moduleIndex === selectedModuleIndex
    );

    records.forEach(rec => {
      if (!rec.date) return;
      const d = new Date(rec.date + 'T12:00:00');
      const dayLabel = dayMap[d.getDay()];
      if (!dayLabel) return;

      const total = rec.totalStudents ?? classStudents.length;
      const presentCount = (rec.presentStudentNames || rec.presentStudentIds || []).length;
      const absentCount = Math.max(0, total - presentCount);

      periods.forEach(p => {
        baseGrid[dayLabel][p] += absentCount;
      });
    });

    return { days, periods, grid: baseGrid };
  }, [attendanceDocs, selectedClassId, selectedModuleIndex, classStudents.length]);

  // Gargalos de Aprendizado Reais (Visão Turma)
  const curricularCompetencies = useMemo(() => {
    const activeClass = classes.find(c => c.id === selectedClassId);
    const activeMod = activeClass?.modules?.[selectedModuleIndex];
    const form = formativaDocs.find(
      f => f.planId === selectedClassId && f.unitName === activeMod?.name
    );

    if (form && form.tableRows && form.tableRows.length > 0) {
      return form.tableRows
        .map(row => {
          const evals = Object.values(row.studentEvaluations || {}).filter(
            v => v === 'D' || v === 'S' || v === 'NS'
          );
          let avg = 0;
          if (evals.length > 0) {
            const sum = evals.reduce((acc, v) => acc + (v === 'D' ? 100 : v === 'S' ? 75 : 25), 0);
            avg = Math.round(sum / evals.length);
          }
          return {
            name: row.capability,
            average: avg,
            type: 'Technical',
          };
        })
        .sort((a, b) => a.average - b.average);
    }

    const rawCaps =
      activeMod?.technicalCapabilities ||
      activeMod?.capacidadesTecnicas ||
      [];

    return rawCaps.map(cap => ({
      name: cap,
      average: 0,
      type: 'Technical',
    }));
  }, [classes, selectedClassId, selectedModuleIndex, formativaDocs]);

  // Progresso Real do Cronograma (baseado em chamadas gravadas vs aulas planejadas)
  const cronometro = useMemo(() => {
    const activeClass = classes.find(c => c.id === selectedClassId);
    const activeMod = activeClass?.modules?.[selectedModuleIndex];
    const hoursPerDay = activeClass?.hoursPerDay || 4;
    const planned = Math.max(1, Math.ceil((activeMod?.hours || 60) / hoursPerDay));
    const completed = attendanceDocs.filter(
      a => a.classId === selectedClassId && a.moduleIndex === selectedModuleIndex
    ).length;
    const rate = Math.min(100, Math.round((completed / planned) * 100));
    return { planned, completed, rate };
  }, [classes, selectedClassId, selectedModuleIndex, attendanceDocs]);

  // Gatilho de Drill-down
  const handleDrillDown = (classId: string) => {
    setSelectedClassId(classId);
    setSelectedModuleIndex(0);
    setViewMode('turma');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <Activity className="animate-spin text-primary" size={32} />
        <p className="text-sm text-slate-400 font-mono">Carregando painel de business intelligence...</p>
      </div>
    );
  }

  if (classes.length === 0) {
    return (
      <div className="bg-industrial-800 border border-industrial-700 rounded-lg p-12 text-center max-w-2xl mx-auto space-y-6">
        <AlertCircle className="text-amber-500 mx-auto" size={48} />
        <h2 className="text-xl font-bold text-white uppercase tracking-wider">Nenhuma Turma Cadastrada</h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Para visualizar os painéis analíticos, cadastre planos de curso e alunos no sistema escolar.
        </p>
        <div className="flex justify-center">
          <a href="/classes" className="px-6 py-2.5 bg-primary hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer">
            Cadastrar Turmas
          </a>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDERIZAÇÃO: VISÃO GERAL (MACRO)
  // ==========================================
  const renderVisaoGeral = () => (
    <div className="space-y-8">
      {/* Topo / Filtros Globais */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 bg-industrial-800 p-6 border border-industrial-700 border-l-4 border-l-primary rounded-2xl shadow-lg">
        <div>
          <h1 className="text-2xl font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <BarChart2 className="text-primary" size={24} />
            Saúde Pedagógica Escolar (Visão Geral)
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Cockpit analítico conectado em tempo real aos lançamentos de avaliações e chamadas no Firestore.
          </p>
        </div>

        {/* Filtros em Cascata */}
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-[9px] uppercase font-bold text-slate-500 mb-1 font-mono">Filtrar por Turno</label>
            <div className="relative">
              <select
                value={filterTurno}
                onChange={e => setFilterTurno(e.target.value)}
                className="bg-industrial-950 border-2 border-industrial-750 hover:border-primary text-white text-xs font-bold px-4 py-2 pr-8 outline-none rounded-2xl shadow-lg transition-all cursor-pointer appearance-none uppercase tracking-wider"
              >
                <option value="todos">Todos os Turnos</option>
                <option value="manha">Manhã</option>
                <option value="tarde">Tarde</option>
                <option value="noite">Noite</option>
              </select>
              <ChevronDown className="absolute right-2.5 top-3.5 text-slate-400 pointer-events-none" size={12} />
            </div>
          </div>

          <div>
            <label className="block text-[9px] uppercase font-bold text-slate-500 mb-1 font-mono">Filtrar por Período</label>
            <div className="relative">
              <select
                value={filterPeriodo}
                onChange={e => setFilterPeriodo(e.target.value)}
                className="bg-industrial-950 border-2 border-industrial-750 hover:border-primary text-white text-xs font-bold px-4 py-2 pr-8 outline-none rounded-2xl shadow-lg transition-all cursor-pointer appearance-none uppercase tracking-wider"
              >
                <option value="todos">Todos Semestres</option>
                <option value="1">1º Semestre</option>
                <option value="2">2º Semestre</option>
              </select>
              <ChevronDown className="absolute right-2.5 top-3.5 text-slate-400 pointer-events-none" size={12} />
            </div>
          </div>
        </div>
      </div>

      {/* Cards de KPIs Escolares */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className={`p-6 border-2 rounded-2xl shadow-lg transition-colors ${schoolSummary.criticalCount > 0 ? 'bg-red-950/20 border-red-900/60' : 'bg-industrial-800 border-industrial-700'}`}>
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Alunos em Risco Global</span>
            <ShieldAlert className={schoolSummary.criticalCount > 0 ? 'text-red-500 animate-pulse' : 'text-slate-500'} size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{schoolSummary.criticalCount}</span>
            <span className="text-xs text-slate-400 font-mono">alunos</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 font-mono leading-relaxed">
            Consolidado escolar de estudantes com risco de reprovação.
          </p>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Assiduidade Geral</span>
            <Users className="text-primary" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{schoolSummary.attendanceRate}%</span>
            <span className="text-xs text-slate-500 font-mono">frequência</span>
          </div>
          <div className="w-full bg-industrial-950 h-1.5 mt-3 overflow-hidden rounded-2xl shadow-lg border border-industrial-750">
            <div className="bg-emerald-500 h-full" style={{ width: `${schoolSummary.attendanceRate}%` }} />
          </div>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Aproveitamento Médio</span>
            <TrendingUp className="text-primary" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{schoolSummary.averageGrade}</span>
            <span className="text-xs text-slate-500 font-mono">média geral</span>
          </div>
          <div className="w-full bg-industrial-950 h-1.5 mt-3 overflow-hidden rounded-2xl shadow-lg border border-industrial-750">
            <div className="bg-primary h-full" style={{ width: `${schoolSummary.averageGrade}%` }} />
          </div>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Capacidade Instalada</span>
            <Users className="text-amber-500" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{schoolSummary.totalStudents}</span>
            <span className="text-xs text-slate-400 font-mono">estudantes ativos</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 font-mono leading-relaxed">
            Volume de matriculados nos segmentos selecionados.
          </p>
        </div>
      </div>

      {/* Grade de Cartões de Turmas (Nível Macro) */}
      <div>
        <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-industrial-700 pb-2">
          Monitoramento Consolidado de Turmas (Clique na Turma para Detalhar)
        </h3>
        
        {filteredClassSummaries.length === 0 ? (
          <div className="bg-industrial-800 border border-industrial-700 p-12 text-center text-slate-400 text-xs italic">
            Nenhuma turma corresponde aos filtros selecionados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredClassSummaries.map(cs => {
              let statusBorder = 'border-industrial-700 hover:border-primary/60';
              let statusTag = <span className="text-[9px] font-mono bg-industrial-950 text-slate-400 px-2 py-0.5 border border-industrial-750 uppercase">Estável</span>;
              
              if (cs.status === 'critical') {
                statusBorder = 'border-red-900/60 bg-red-950/5 hover:border-red-500';
                statusTag = <span className="text-[9px] font-mono bg-red-950 text-red-400 px-2 py-0.5 border border-red-900/50 uppercase font-bold animate-pulse">Crítica</span>;
              } else if (cs.status === 'warning') {
                statusBorder = 'border-amber-900/60 bg-amber-950/5 hover:border-amber-500';
                statusTag = <span className="text-[9px] font-mono bg-amber-950 text-amber-400 px-2 py-0.5 border border-amber-900/50 uppercase font-bold">Atenção</span>;
              }

              return (
                <div 
                  key={cs.id}
                  onClick={() => handleDrillDown(cs.id)}
                  className={`bg-industrial-800 border-2 p-5 flex flex-col justify-between cursor-pointer transition-all ${statusBorder}`}
                >
                  <div className="space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="text-sm font-bold text-white uppercase tracking-wider truncate">{cs.name}</h4>
                      {statusTag}
                    </div>
                    <p className="text-[10px] text-slate-500 font-mono">Volume: {cs.studentCount} Alunos</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-6 pt-3 border-t border-industrial-750 text-xs font-mono">
                    <div>
                      <p className="text-slate-500 text-[9px] uppercase tracking-wider">Aproveitamento</p>
                      <p className="text-sm font-bold text-white mt-0.5">{cs.averageGrade}%</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[9px] uppercase tracking-wider">Presença Média</p>
                      <p className="text-sm font-bold text-white mt-0.5">{cs.attendanceRate}%</p>
                    </div>
                  </div>
                  
                  {cs.criticalCount > 0 && (
                    <div className="mt-4 flex items-center gap-1.5 text-[9px] text-red-400 bg-red-950/30 p-1.5 border border-red-900/20">
                      <AlertCircle size={10} />
                      <span>{cs.criticalCount} alunos sob atenção crítica na sala</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Linha Inferior: Rankings de Turmas e Disciplinas Gargalo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ranking de Turmas */}
        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
              <TrendingUp size={16} className="text-primary" />
              Ranking de Desempenho (Proficiência de Turmas)
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-4">Turmas organizadas pela média geral acumulada nos lançamentos reais.</p>
          </div>

          <div className="space-y-3.5 flex-1">
            {classRanking.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">Nenhuma turma com estudantes matriculados.</p>
            ) : (
              classRanking.map((item, idx) => (
                <div key={item.id} className="flex justify-between items-center bg-industrial-900/40 p-2.5 border border-industrial-750 text-xs font-mono">
                  <span className="flex items-center gap-2 truncate">
                    <span className="w-5 h-5 bg-industrial-950 text-[10px] flex items-center justify-center font-bold text-slate-400 border border-industrial-750">
                      {idx + 1}
                    </span>
                    <span className="text-white font-bold truncate uppercase">{item.name}</span>
                  </span>
                  <span className="text-primary font-bold">{item.averageGrade}%</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Disciplinas com Maior Reprovação (Gargalos) */}
        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-red-400 uppercase tracking-wider mb-1 flex items-center gap-2">
              <ShieldAlert size={16} />
              Gargalos Institucionais (Módulos / UCs)
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-4">Unidades curriculares ordenadas pela taxa real de retenção (N.S. / Nota &lt; 50).</p>
          </div>

          <div className="space-y-4 flex-1">
            {globalDisciplinesGargalos.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">Nenhum módulo cadastrado nas turmas.</p>
            ) : (
              globalDisciplinesGargalos.map((disc, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-300 truncate max-w-sm" title={disc.name}>
                      {disc.code} - {disc.name}
                    </span>
                    <span className="text-red-400 font-bold">
                      {disc.reprovRate}% Retenção
                    </span>
                  </div>
                  <div className="w-full bg-industrial-950 h-2.5 overflow-hidden rounded-2xl shadow-lg border border-industrial-750 flex">
                    <div className="bg-red-500/80 h-full" style={{ width: `${disc.reprovRate}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // ==========================================
  // RENDERIZAÇÃO: VISÃO POR TURMA (MICRO)
  // ==========================================
  const renderVisaoTurma = () => (
    <div className="space-y-8">
      {/* Botão de Retorno e Identificação */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-industrial-900/40 p-6 border border-industrial-700 rounded-2xl shadow-lg">
        <div className="space-y-2">
          <button 
            onClick={() => setViewMode('geral')}
            className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 hover:text-white uppercase tracking-wider border-2 border-industrial-750 bg-industrial-950 px-3 py-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft size={12} /> Voltar ao Painel Geral
          </button>
          
          <h1 className="text-2xl font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <BarChart2 className="text-primary" size={24} />
            Indicadores de Turma: {classes.find(c => c.id === selectedClassId)?.name}
          </h1>
          <p className="text-xs text-slate-400 font-mono">
            Módulo selecionado: <span className="text-primary font-bold">{classes.find(c => c.id === selectedClassId)?.modules?.[selectedModuleIndex]?.name || 'Geral'}</span>
          </p>
        </div>

        {/* Seletores de Módulo (Subnível) */}
        <div className="flex flex-wrap items-center gap-3">
          {classes.find(c => c.id === selectedClassId)?.modules && (classes.find(c => c.id === selectedClassId)?.modules?.length ?? 0) > 0 && (
            <div className="relative">
              <select
                value={selectedModuleIndex}
                onChange={e => setSelectedModuleIndex(Number(e.target.value))}
                className="bg-industrial-950 border-2 border-industrial-750 hover:border-primary text-white text-xs font-bold px-4 py-2.5 pr-8 outline-none rounded-2xl shadow-lg transition-all cursor-pointer appearance-none uppercase tracking-wider"
              >
                {classes.find(c => c.id === selectedClassId)?.modules?.map((m, idx) => (
                  <option key={idx} value={idx}>
                    {m.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-3.5 text-slate-400 pointer-events-none" size={12} />
            </div>
          )}
        </div>
      </div>

      {/* Grid de KPIs Consolidados */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className={`p-6 border-2 rounded-2xl shadow-lg transition-colors ${activeClassSummary.criticalCount > 0 ? 'bg-red-950/20 border-red-900/60' : 'bg-industrial-800 border-industrial-700'}`}>
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500">Risco Crítico</span>
            <ShieldAlert className={activeClassSummary.criticalCount > 0 ? 'text-red-500 animate-pulse' : 'text-slate-500'} size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{activeClassSummary.criticalCount}</span>
            <span className="text-xs text-slate-400 font-mono">estudantes</span>
          </div>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Assiduidade Turma</span>
            <Users className="text-primary" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{activeClassSummary.attendanceRate}%</span>
          </div>
          <div className="w-full bg-industrial-950 h-1.5 mt-3 overflow-hidden rounded-2xl shadow-lg border border-industrial-750">
            <div className="bg-emerald-500 h-full" style={{ width: `${activeClassSummary.attendanceRate}%` }} />
          </div>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Aulas c/ Chamada Gravada</span>
            <Calendar className="text-amber-500" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{cronometro.rate}%</span>
            <span className="text-xs text-slate-400 font-mono">{cronometro.completed}/{cronometro.planned} aulas</span>
          </div>
          <div className="w-full bg-industrial-950 h-1.5 mt-3 overflow-hidden rounded-2xl shadow-lg border border-industrial-750">
            <div className="bg-amber-500 h-full" style={{ width: `${cronometro.rate}%` }} />
          </div>
        </div>

        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-start mb-4">
            <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">Média Geral / Dispersão</span>
            <TrendingUp className="text-primary" size={20} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{activeClassSummary.averageGrade}</span>
            <span className="text-[10px] text-slate-400 font-mono">DP: ±{activeClassSummary.deviation}</span>
          </div>
        </div>
      </div>

      {/* Scatter Plot e Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Scatter Plot */}
        <div className="xl:col-span-2 bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
              <Activity size={16} className="text-primary" />
              Matriz de Risco Individual (Presença Real vs. Média de Notas)
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-6">Passe o mouse nos pontos para obter os dados de identificação do aluno.</p>
          </div>

          <div className="relative border-b-2 border-l-2 border-industrial-600 h-80 flex-1 my-4 mx-4">
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 opacity-15 pointer-events-none">
              <div className="border-r border-b border-dashed border-red-500 bg-red-500/10" />
              <div className="border-b border-dashed border-amber-500 bg-amber-500/5" />
              <div className="border-r border-dashed border-amber-500 bg-amber-500/5" />
              <div className="bg-emerald-500/10" />
            </div>

            <span className="absolute bottom-2 left-2 text-[9px] font-bold text-red-500 uppercase tracking-widest bg-red-950/40 px-1.5 py-0.5 rounded-2xl shadow-lg border border-red-900/30">Área Crítica</span>
            <span className="absolute top-2 right-2 text-[9px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-950/40 px-1.5 py-0.5 rounded-2xl shadow-lg border border-emerald-900/30">Excelente/Estável</span>

            {studentMetrics.map((st) => {
              const bottomPercent = st.averageGrade;
              const leftPercent = st.attendanceRate;

              let dotColor = 'bg-emerald-500 shadow-emerald-500/40 ring-emerald-500/20';
              if (!st.hasData) {
                dotColor = 'bg-slate-500 shadow-slate-500/40 ring-slate-500/20';
              } else if (st.status === 'critical') {
                dotColor = 'bg-red-500 shadow-red-500/40 ring-red-500/20';
              } else if (st.status === 'warning') {
                dotColor = 'bg-amber-500 shadow-amber-500/40 ring-amber-500/20';
              }

              return (
                <div 
                  key={st.id}
                  className={`absolute w-3.5 h-3.5 rounded-full ring-4 cursor-pointer hover:scale-150 transition-all z-10 flex items-center justify-center group ${dotColor}`}
                  style={{ 
                    bottom: `${Math.max(2, Math.min(98, bottomPercent))}%`, 
                    left: `${Math.max(2, Math.min(98, leftPercent))}%` 
                  }}
                >
                  <div className="hidden group-hover:block absolute bottom-6 left-1/2 -translate-x-1/2 bg-industrial-950 border-2 border-industrial-700 px-3 py-2 text-[10px] rounded-2xl shadow-lg text-white whitespace-nowrap z-50 font-mono shadow-2xl">
                    <p className="font-bold text-slate-200">{st.name.toUpperCase()}</p>
                    <p className="text-slate-400 mt-1">Nota: <span className="text-white font-bold">{st.averageGrade}</span> | Presença: <span className="text-white font-bold">{st.attendanceRate}%</span></p>
                    <p className={`mt-1 font-bold ${!st.hasData ? 'text-slate-400' : st.status === 'critical' ? 'text-red-400' : st.status === 'warning' ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {!st.hasData ? 'SEM LANÇAMENTOS (0%)' : st.status === 'critical' ? 'RISCO CRÍTICO' : st.status === 'warning' ? 'ATENÇÃO' : 'APROVADO'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between items-center text-[10px] text-slate-500 font-mono px-4">
            <span className="flex items-center gap-1"><Clock size={10} /> Frequência (0%)</span>
            <span className="text-center font-bold text-slate-400">FREQUÊNCIA REAL (Eixo X)</span>
            <span className="flex items-center gap-1">Frequência Máxima (100%) <Clock size={10} /></span>
          </div>
        </div>

        {/* Heatmap de Absenteísmo */}
        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
              <Clock size={16} className="text-amber-500" />
              Mapa de Calor de Absenteísmo
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-4">Volume real de faltas acumuladas por dia da semana nas chamadas gravadas.</p>
          </div>

          <div className="grid grid-cols-6 gap-1.5 text-center my-2">
            <div />
            {heatmapData.periods.map(p => (
              <div key={p} className="text-[9px] text-slate-500 font-mono leading-tight flex items-center justify-center font-bold">
                {p.split(' ')[0]}
              </div>
            ))}

            {heatmapData.days.map(day => (
              <div key={day} className="contents">
                <div className="text-[9px] text-slate-400 font-bold text-left py-2 font-mono truncate">{day}</div>
                {heatmapData.periods.map(period => {
                  const count = heatmapData.grid[day]?.[period] || 0;
                  let colorClass = 'bg-industrial-950 text-slate-600 border border-industrial-750';
                  if (count > 15) {
                    colorClass = 'bg-red-500/90 text-white font-bold animate-pulse';
                  } else if (count > 10) {
                    colorClass = 'bg-red-900/60 text-red-200 border border-red-800/40';
                  } else if (count > 5) {
                    colorClass = 'bg-amber-500/30 text-amber-300 border border-amber-500/20';
                  } else if (count > 0) {
                    colorClass = 'bg-industrial-900 text-slate-300 border border-industrial-750';
                  }

                  return (
                    <div 
                      key={`${day}-${period}`}
                      className="h-9 flex items-center justify-center rounded-2xl shadow-lg text-xs transition-colors font-mono"
                      title={`${day} no ${period}: ${count} faltas`}
                    >
                      <div className={`w-full h-full flex items-center justify-center ${colorClass}`}>
                        {count}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="text-[9px] text-slate-500 font-mono leading-relaxed mt-2 pt-2 border-t border-industrial-700/60">
            * Calculado a partir das chamadas gravadas na aba Cronogramas &amp; Chamada Inteligente.
          </div>
        </div>
      </div>

      {/* Lista de Alunos e Gargalos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Alunos sob Risco */}
        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-red-400 uppercase tracking-wider mb-1 flex items-center gap-2">
              <ShieldAlert size={16} />
              Ações Preventivas (Estudantes sob Risco Crítico)
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-4">Estudantes com avaliações/frequências reais abaixo do limite mínimo.</p>
          </div>

          {criticalStudents.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-500 italic">
              Nenhum aluno em situação de risco crítico registrado para este módulo.
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {criticalStudents.map(st => (
                <div key={st.id} className="bg-industrial-900/60 border border-industrial-750 p-3.5 flex justify-between items-center rounded-2xl shadow-lg hover:border-red-900/50 transition-colors">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-white">{st.name.toUpperCase()}</p>
                    <p className="text-[10px] text-slate-500 font-mono">RA: {st.ra}</p>
                  </div>
                  
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-xs font-mono text-red-400 font-bold">{st.averageGrade}</p>
                      <p className="text-[8px] uppercase tracking-wider text-slate-500 font-bold">Média</p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-mono text-red-400 font-bold">{st.attendanceRate}%</p>
                      <p className="text-[8px] uppercase tracking-wider text-slate-500 font-bold">Presença</p>
                    </div>

                    <a href="/evaluation" className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900/50 border border-red-900/50 text-red-400 text-[10px] font-bold transition-all uppercase tracking-wider">
                      Intervir
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Gargalos Pedagógicos */}
        <div className="bg-industrial-800 border border-industrial-700 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
              <BookOpen size={16} className="text-primary" />
              Proficiência por Competência (MSEP)
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mb-6">Média real de aproveitamento da turma nas capacidades do módulo selecionado.</p>
          </div>

          <div className="space-y-4 flex-1">
            {curricularCompetencies.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">Nenhuma capacidade cadastrada neste módulo.</p>
            ) : (
              curricularCompetencies.map((comp, idx) => {
                const isGargalo = comp.average > 0 && comp.average < 50;
                const barColor = comp.average === 0 ? 'bg-industrial-700' : isGargalo ? 'bg-red-500' : comp.average < 75 ? 'bg-amber-500' : 'bg-emerald-500';
                const textGradeColor = comp.average === 0 ? 'text-slate-500 font-bold' : isGargalo ? 'text-red-400 font-bold' : comp.average < 75 ? 'text-amber-400 font-bold' : 'text-emerald-400 font-bold';

                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-slate-300 truncate max-w-sm" title={comp.name}>
                        {comp.name}
                      </span>
                      <span className={textGradeColor}>
                        {comp.average}% {isGargalo ? ' (Gargalo Crítico)' : comp.average === 0 ? ' (Sem lançamentos)' : ''}
                      </span>
                    </div>

                    <div className="w-full bg-industrial-950 h-3 overflow-hidden rounded-2xl shadow-lg border border-industrial-750 flex">
                      <div 
                        className={`h-full ${barColor} transition-all duration-500`}
                        style={{ width: `${comp.average}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return viewMode === 'geral' ? renderVisaoGeral() : renderVisaoTurma();
}
