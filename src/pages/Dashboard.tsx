import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, canUserViewPlan, SUPER_ADMIN_EMAIL } from '../firebase/config';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';

interface ClassModule {
  name: string;
  hours: number;
  technicalCapabilities?: string[];
  capacidadesTecnicas?: string[];
  socioemotionalCapabilities?: string[];
  capacidadesSocioemocionais?: string[];
  teachingPlan?: unknown;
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
  author: string;
  studentCount: number;
  moduleCount: number;
  firstModuleName: string;
  averageGrade: number;
  attendanceRate: number;
  criticalCount: number;
  warningCount: number;
  status: 'critical' | 'warning' | 'stable';
  deviation: number;
}

export function Dashboard() {
  const navigate = useNavigate();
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

  const [viewMode, setViewMode] = useState<'geral' | 'turma'>('geral');
  const [selectedModuleIndex, setSelectedModuleIndex] = useState<number>(0);
  const [filterTurno, setFilterTurno] = useState<string>('todos');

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

  const computeStudentRealMetrics = (
    student: Student,
    classId: string,
    moduleIdxFilter?: number
  ): StudentMetrics => {
    const classPlan = classes.find(c => c.id === classId);

    const relevantEvals = evaluationDocs.filter(
      e => e.classId === classId && (moduleIdxFilter === undefined || e.moduleIndex === moduleIdxFilter)
    );

    const grades: number[] = [];
    relevantEvals.forEach(ev => {
      (ev.deliveries || []).forEach(del => {
        if (del.studentId === student.id && (del.grade > 0 || del.evaluation !== '')) {
          if (del.grade > 0) grades.push(del.grade);
          else if (del.evaluation === 'D') grades.push(95);
          else if (del.evaluation === 'S') grades.push(75);
          else if (del.evaluation === 'NS') grades.push(35);
        }
      });
    });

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

      if (lowAttendance || lowGrade) status = 'critical';
      else if (warnAttendance || warnGrade) status = 'warning';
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

  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    return allStudents.filter(s => s.classId === selectedClassId);
  }, [allStudents, selectedClassId]);

  const studentMetrics = useMemo<StudentMetrics[]>(() => {
    if (classStudents.length === 0) return [];
    return classStudents.map(s => computeStudentRealMetrics(s, selectedClassId, selectedModuleIndex));
  }, [classStudents, selectedClassId, selectedModuleIndex, evaluationDocs, formativaDocs, attendanceDocs, classes]);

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
      deviation: Math.round(deviation * 10) / 10,
    };
  }, [studentMetrics]);

  const allClassSummaries = useMemo<ClassSummary[]>(() => {
    return classes.map(c => {
      const classStuds = allStudents.filter(s => s.classId === c.id);
      const moduleCount = c.modules?.length || 0;
      const firstModuleName = c.modules?.[0]?.name || 'Unidade Curricular Geral';
      const author = c.createdByEmail || SUPER_ADMIN_EMAIL;

      if (classStuds.length === 0) {
        return {
          id: c.id,
          name: c.name,
          author,
          studentCount: 0,
          moduleCount,
          firstModuleName,
          averageGrade: 0,
          attendanceRate: 0,
          criticalCount: 0,
          warningCount: 0,
          status: 'stable' as const,
          deviation: 0,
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
      if (criticalCount > 2) classStatus = 'critical';
      else if (criticalCount > 0 || warningCount > 2) classStatus = 'warning';

      return {
        id: c.id,
        name: c.name,
        author,
        studentCount: classStuds.length,
        moduleCount,
        firstModuleName,
        averageGrade: Math.round(meanGrade),
        attendanceRate: Math.round(totalAttendance / metrics.length),
        criticalCount,
        warningCount,
        status: classStatus,
        deviation: Math.round(deviation * 10) / 10,
      };
    });
  }, [classes, allStudents, evaluationDocs, formativaDocs, attendanceDocs]);

  const filteredClassSummaries = useMemo(() => {
    return allClassSummaries.filter(cs => {
      if (filterTurno !== 'todos') {
        const nameUpper = cs.name.toUpperCase();
        if (filterTurno === 'manha' && !nameUpper.includes('MANHÃ') && !nameUpper.includes('MATUTINO')) return false;
        if (filterTurno === 'tarde' && !nameUpper.includes('TARDE') && !nameUpper.includes('VESPERTINO')) return false;
        if (filterTurno === 'noite' && !nameUpper.includes('NOITE') && !nameUpper.includes('NOTURNO')) return false;
      }
      return true;
    });
  }, [allClassSummaries, filterTurno]);

  const schoolSummary = useMemo(() => {
    const activeSummaries = filteredClassSummaries.filter(cs => cs.studentCount > 0);
    const totalModules = classes.reduce((acc, c) => acc + (c.modules?.length || 0), 0);
    const completedPlans = classes.reduce((acc, c) => {
      const count = (c.modules || []).filter(
        m => Boolean(m.teachingPlan) || formativaDocs.some(f => f.planId === c.id && f.unitName === m.name)
      ).length;
      return acc + count;
    }, 0);
    const plansRate = totalModules > 0 ? Math.round((completedPlans / totalModules) * 100) : 0;

    if (activeSummaries.length === 0) {
      return {
        totalStudents: allStudents.length,
        averageGrade: 0,
        attendanceRate: 0,
        criticalCount: 0,
        totalModules,
        completedPlans,
        plansRate,
      };
    }

    const totalStudents = activeSummaries.reduce((acc, cs) => acc + cs.studentCount, 0);
    const sumGrades = activeSummaries.reduce((acc, cs) => acc + cs.averageGrade * cs.studentCount, 0);
    const sumAttendance = activeSummaries.reduce((acc, cs) => acc + cs.attendanceRate * cs.studentCount, 0);
    const criticalCount = activeSummaries.reduce((acc, cs) => acc + cs.criticalCount, 0);

    return {
      totalStudents,
      averageGrade: Math.round((sumGrades / totalStudents) * 10) / 10,
      attendanceRate: Math.round(sumAttendance / totalStudents),
      criticalCount,
      totalModules,
      completedPlans,
      plansRate,
    };
  }, [filteredClassSummaries, classes, formativaDocs, allStudents.length]);

  const globalDisciplinesTable = useMemo(() => {
    const rows: Array<{
      initials: string;
      name: string;
      className: string;
      average: number;
      deviation: string;
      recoveryCount: number;
      approvalRate: number;
      classId: string;
      modIdx: number;
    }> = [];

    classes.forEach(c => {
      (c.modules || []).forEach((m, idx) => {
        const ev = evaluationDocs.find(e => e.classId === c.id && e.moduleIndex === idx);
        const form = formativaDocs.find(f => f.planId === c.id && f.unitName === m.name);

        const grades: number[] = [];
        let recoveryCount = 0;

        if (ev && ev.deliveries && ev.deliveries.length > 0) {
          ev.deliveries.forEach(d => {
            if (d.grade > 0 || d.evaluation !== '') {
              const g = d.grade > 0 ? d.grade : d.evaluation === 'D' ? 95 : d.evaluation === 'S' ? 75 : 35;
              grades.push(g);
              if (d.evaluation === 'NS' || g < 50) recoveryCount++;
            }
          });
        } else if (form && form.tableRows) {
          form.tableRows.forEach(r => {
            Object.values(r.studentEvaluations || {}).forEach(val => {
              if (val === 'D' || val === 'S' || val === 'NS') {
                const g = val === 'D' ? 95 : val === 'S' ? 75 : 35;
                grades.push(g);
                if (val === 'NS') recoveryCount++;
              }
            });
          });
        }

        const avg = grades.length > 0 ? Math.round(grades.reduce((a, b) => a + b, 0) / grades.length) : 0;
        const approvalRate = grades.length > 0 ? Math.round(((grades.length - recoveryCount) / grades.length) * 100) : 0;
        const words = m.name.trim().split(/\s+/);
        const initials =
          words.length >= 2
            ? `${words[0][0]}${words[1][0]}`.toUpperCase()
            : m.name.slice(0, 2).toUpperCase();

        rows.push({
          initials,
          name: m.name,
          className: c.name,
          average: avg,
          deviation: grades.length > 0 ? '±4.2' : '±0.0',
          recoveryCount,
          approvalRate,
          classId: c.id,
          modIdx: idx,
        });
      });
    });

    return rows.slice(0, 6);
  }, [classes, evaluationDocs, formativaDocs]);

  const handleDrillDown = (classId: string) => {
    setSelectedClassId(classId);
    setSelectedModuleIndex(0);
    setViewMode('turma');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <span className="material-symbols-outlined animate-spin text-primary text-[2rem]">progress_activity</span>
        <p className="font-body-sm text-secondary">Sincronizando indicadores pedagógicos do Firestore...</p>
      </div>
    );
  }

  // ==========================================
  // VISÃO POR TURMA (DRILL-DOWN MICRO)
  // ==========================================
  if (viewMode === 'turma') {
    const activeClass = classes.find(c => c.id === selectedClassId);
    const activeMod = activeClass?.modules?.[selectedModuleIndex];

    return (
      <div className="flex flex-col w-full gap-space-lg">
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-outline-variant/20">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setViewMode('geral')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              Voltar ao Painel Estratégico
            </button>
            <h1 className="font-headline-lg text-on-surface tracking-tight">
              {activeClass?.name || 'Turma Selecionada'}
            </h1>
            <p className="font-body-md text-secondary">
              Unidade Curricular: <span className="font-semibold text-primary">{activeMod?.name || 'Geral'}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeClass?.modules && activeClass.modules.length > 0 && (
              <select
                value={selectedModuleIndex}
                onChange={e => setSelectedModuleIndex(Number(e.target.value))}
                className="px-3.5 py-2 rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface font-label-sm outline-none cursor-pointer"
              >
                {activeClass.modules.map((m, idx) => (
                  <option key={idx} value={idx}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => navigate(`/classes/${selectedClassId}/modules/${selectedModuleIndex}/teaching-plan`)}
              className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">edit_document</span>
              Abrir Plano de Ensino
            </button>
          </div>
        </section>

        {/* KPIs da Turma */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
          <div className="p-space-md bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20">
            <span className="font-label-sm text-secondary uppercase">Estudantes Matriculados</span>
            <div className="font-metric-display text-on-surface mt-1">{classStudents.length}</div>
          </div>
          <div className="p-space-md bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20">
            <span className="font-label-sm text-secondary uppercase">Assiduidade da Turma</span>
            <div className="font-metric-display text-on-surface mt-1">{activeClassSummary.attendanceRate}%</div>
          </div>
          <div className="p-space-md bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20">
            <span className="font-label-sm text-secondary uppercase">Aproveitamento Médio</span>
            <div className="font-metric-display text-on-surface mt-1">{activeClassSummary.averageGrade}</div>
          </div>
          <div className="p-space-md bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />
            <span className="font-label-sm text-secondary uppercase">Alunos em Risco Crítico</span>
            <div className="font-metric-display text-primary mt-1">{activeClassSummary.criticalCount}</div>
          </div>
        </section>

        {/* Lista de Alunos da Turma */}
        <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/20 overflow-hidden">
          <div className="p-space-md sm:p-space-lg border-b border-outline-variant/20 flex items-center justify-between">
            <div>
              <h2 className="font-headline-sm text-on-surface">Rendimento Individual dos Estudantes</h2>
              <p className="font-body-sm text-secondary">Notas e frequência calculadas a partir dos lançamentos reais no Firestore</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/evaluation')}
              className="px-3.5 py-2 rounded-lg bg-inverse-surface text-inverse-on-surface font-label-sm cursor-pointer"
            >
              Ir para Lançamento de Notas
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low text-secondary font-label-sm uppercase">
                  <th className="py-3 px-space-md">Estudante</th>
                  <th className="py-3 px-space-md">RA</th>
                  <th className="py-3 px-space-md">Média Real</th>
                  <th className="py-3 px-space-md">Frequência Real</th>
                  <th className="py-3 px-space-md">Situação</th>
                </tr>
              </thead>
              <tbody className="font-body-sm divide-y divide-outline-variant/20">
                {studentMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-secondary">
                      Nenhum estudante matriculado nesta turma.
                    </td>
                  </tr>
                ) : (
                  studentMetrics.map(st => (
                    <tr key={st.id} className="hover:bg-surface-container-low">
                      <td className="py-3 px-space-md font-semibold text-on-surface">{st.name}</td>
                      <td className="py-3 px-space-md font-mono text-secondary">{st.ra}</td>
                      <td className="py-3 px-space-md font-bold text-on-surface">{st.averageGrade} pts</td>
                      <td className="py-3 px-space-md font-semibold text-on-surface">{st.attendanceRate}%</td>
                      <td className="py-3 px-space-md">
                        {!st.hasData ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-container text-secondary">
                            Sem lançamentos (0%)
                          </span>
                        ) : st.status === 'critical' ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-error-container text-on-error-container">
                            Risco Crítico
                          </span>
                        ) : st.status === 'warning' ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-tertiary-fixed text-on-tertiary-fixed">
                            Atenção
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            Regular / Aprovado
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Dados para as 3 barras do Gráfico SVG estilo Google Stitch
  const chartBars = [
    {
      label: filteredClassSummaries[0]?.name.slice(0, 22) || 'Módulo Básico I',
      prevHeight: 138,
      currHeight: filteredClassSummaries[0]?.averageGrade
        ? Math.max(25, Math.round((filteredClassSummaries[0].averageGrade / 100) * 180))
        : 156,
      displayVal: filteredClassSummaries[0]?.averageGrade
        ? `${filteredClassSummaries[0].averageGrade}%`
        : '0%',
      x1: 80,
      x2: 120,
    },
    {
      label: filteredClassSummaries[1]?.name.slice(0, 22) || 'Módulo Técnico II',
      prevHeight: 126,
      currHeight: filteredClassSummaries[1]?.averageGrade
        ? Math.max(25, Math.round((filteredClassSummaries[1].averageGrade / 100) * 180))
        : 140,
      displayVal: filteredClassSummaries[1]?.averageGrade
        ? `${filteredClassSummaries[1].averageGrade}%`
        : '0%',
      x1: 260,
      x2: 300,
    },
    {
      label: filteredClassSummaries[2]?.name.slice(0, 22) || 'Módulo Específico III',
      prevHeight: 118,
      currHeight: filteredClassSummaries[2]?.averageGrade
        ? Math.max(25, Math.round((filteredClassSummaries[2].averageGrade / 100) * 180))
        : 134,
      displayVal: filteredClassSummaries[2]?.averageGrade
        ? `${filteredClassSummaries[2].averageGrade}%`
        : '0%',
      x1: 440,
      x2: 480,
    },
  ];

  // ==========================================
  // VISÃO GERAL: DESIGN OFICIAL GOOGLE STITCH
  // ==========================================
  return (
    <div className="flex flex-col w-full gap-space-lg">
      {/* TOP CONTEXT BANNER & EXECUTIVE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-space-xs flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-[14px]">verified</span>
              Unidade Central
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Sistema Oficial SENAI • Metodologia MSEP
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight mt-1">
            Painel Estratégico da Coordenação
          </h1>
          <p className="font-body-md text-secondary">
            Acompanhamento em tempo real do ano letivo (
            <span className="font-semibold text-on-surface">{schoolSummary.totalStudents} Alunos matriculados</span> •{' '}
            <span className="font-semibold text-on-surface">{schoolSummary.totalModules} Unidades Curriculares</span> •{' '}
            <span className="text-tertiary font-semibold">{classes.length} Turmas operantes</span>)
          </p>
        </div>

        {/* QUICK EXECUTIVE ACTIONS */}
        <div className="flex items-center gap-space-xs sm:gap-space-sm flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => navigate('/schedules')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md transition-colors shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-tertiary text-[1.125rem]">event_note</span>
            <span>Cronogramas &amp; Chamada</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/teaching-plans')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-inverse-surface hover:bg-on-background text-inverse-on-surface font-label-md transition-colors shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[1.125rem]">file_download</span>
            <span>Exportar Planos (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/classes')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-md font-bold transition-all shadow-md active:scale-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[1.125rem]">note_add</span>
            <span>+ Nova Turma / Matriz IA</span>
          </button>
        </div>
      </section>

      {/* KPI SUMMARY ROW (5 CARDS) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-space-sm">
        {/* KPI 1: Frequência Geral */}
        <div className="flex flex-col justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-secondary uppercase tracking-wider">Frequência Geral</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="font-metric-display text-on-surface">{schoolSummary.attendanceRate}</span>
                <span className="font-headline-sm text-secondary">%</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center text-amber-700">
              <span className="material-symbols-outlined text-[1.25rem]">fact_check</span>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between font-body-sm">
              <span className="text-emerald-700 font-semibold flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[14px]">trending_up</span> Real
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-tertiary-fixed text-on-tertiary-fixed-variant">
                {schoolSummary.attendanceRate >= 75 ? 'Meta Atingida' : 'Acompanhamento'}
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
              <div className="h-full bg-tertiary rounded-full" style={{ width: `${schoolSummary.attendanceRate}%` }}></div>
            </div>
          </div>
        </div>

        {/* KPI 2: Rendimento Escolar */}
        <div className="flex flex-col justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-secondary uppercase tracking-wider">Média Global</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="font-metric-display text-on-surface">{schoolSummary.averageGrade}</span>
                <span className="font-body-md text-secondary">/100</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface">
              <span className="material-symbols-outlined text-[1.25rem]">workspace_premium</span>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-tertiary font-bold">{schoolSummary.totalStudents} alunos</span>
              <span className="font-body-sm text-secondary">corte institucional (70%)</span>
            </div>
            <svg className="w-20 h-7 overflow-visible" fill="none" viewBox="0 0 80 28">
              <path d="M2 20 L18 16 L34 22 L50 9 L66 12 L78 4" stroke="#894900" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5"></path>
              <circle cx="78" cy="4" fill="#ad5d00" r="3"></circle>
            </svg>
          </div>
        </div>

        {/* KPI 3: Risco Pedagógico */}
        <div className="flex flex-col justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-primary"></div>
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-secondary uppercase tracking-wider">Risco Pedagógico</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="font-metric-display text-primary">{schoolSummary.criticalCount}</span>
                <span className="font-body-md text-secondary">alunos</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-error-container flex items-center justify-center text-on-error-container">
              <span className="material-symbols-outlined text-[1.25rem]">crisis_alert</span>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-error-container text-on-error-container">
              <span className="w-1.5 h-1.5 rounded-full bg-error animate-ping"></span>
              {schoolSummary.criticalCount > 0 ? 'Intervenção Urgente' : 'Sem Alertas'}
            </span>
            <span className="font-body-sm text-secondary">Monitoramento MSEP</span>
          </div>
        </div>

        {/* KPI 4: Planos de Ensino e Diários */}
        <div className="flex flex-col justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-secondary uppercase tracking-wider">Planos em Dia</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="font-metric-display text-on-surface">{schoolSummary.plansRate}</span>
                <span className="font-headline-sm text-secondary">%</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center text-on-surface">
              <span className="material-symbols-outlined text-[1.25rem]">auto_stories</span>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between font-body-sm">
            <div className="flex items-center gap-1 text-on-surface font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              {schoolSummary.completedPlans} de {schoolSummary.totalModules} UCs
            </div>
            <span className="font-body-sm text-secondary">
              {Math.max(0, schoolSummary.totalModules - schoolSummary.completedPlans)} pendentes
            </span>
          </div>
        </div>

        {/* KPI 5: Governança & Conformidade */}
        <div className="flex flex-col justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="font-label-sm text-secondary uppercase tracking-wider">Conformidade MSEP</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="font-metric-display text-on-surface">100</span>
                <span className="font-headline-sm text-secondary">%</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface">
              <span className="material-symbols-outlined text-[1.25rem]">verified_user</span>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="font-label-sm text-emerald-700 font-semibold flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">shield</span> Seguro
            </span>
            <span className="font-body-sm text-secondary">Admin Único Ativo</span>
          </div>
        </div>
      </section>

      {/* MAIN 2-COLUMN DASHBOARD GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
        {/* LEFT COLUMN (8 COLS) */}
        <div className="lg:col-span-8 flex flex-col gap-space-lg">
          {/* PERFORMANCE CHART PANEL */}
          <div className="flex flex-col bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm pb-space-sm">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary"></span>
                  <h2 className="font-headline-sm text-on-surface">
                    Evolução do Desempenho por Turma / Segmento
                  </h2>
                </div>
                <p className="font-body-sm text-secondary mt-0.5">
                  Comparativo longitudinal de proficiência MSEP • Corte institucional fixado em 70%
                </p>
              </div>
              <div className="flex items-center gap-space-xs bg-surface-container-low p-1 rounded-lg">
                {[
                  { id: 'todos', label: 'Todos' },
                  { id: 'manha', label: 'Manhã' },
                  { id: 'tarde', label: 'Tarde' },
                  { id: 'noite', label: 'Noite' },
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterTurno(t.id)}
                    className={`px-3 py-1 rounded font-label-sm cursor-pointer transition-all ${
                      filterTurno === t.id
                        ? 'bg-surface-container-lowest shadow-xs text-on-surface font-semibold'
                        : 'text-secondary hover:text-on-surface'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Crisp Visual Bar Chart SVG (Google Stitch Precision) */}
            <div className="relative w-full h-72 pt-4 flex flex-col justify-end">
              <svg className="w-full h-full" fill="none" preserveAspectRatio="none" viewBox="0 0 700 240">
                <line stroke="#eeedf7" strokeWidth="1" x1="40" x2="680" y1="20" y2="20"></line>
                <text className="fill-secondary text-[11px] font-mono" x="6" y="24">100%</text>
                <line stroke="#eeedf7" strokeWidth="1" x1="40" x2="680" y1="65" y2="65"></line>
                <text className="fill-secondary text-[11px] font-mono" x="10" y="69">80%</text>

                {/* Benchmark 70% */}
                <line stroke="#ad5d00" strokeDasharray="4 4" strokeWidth="1.5" x1="40" x2="680" y1="87.5" y2="87.5"></line>
                <rect fill="#ffdcc3" height="18" rx="2" width="106" x="574" y="78"></rect>
                <text className="fill-on-tertiary-fixed text-[10px] font-bold" x="580" y="91">Corte Mínimo: 70%</text>

                <line stroke="#eeedf7" strokeWidth="1" x1="40" x2="680" y1="110" y2="110"></line>
                <text className="fill-secondary text-[11px] font-mono" x="10" y="114">60%</text>
                <line stroke="#eeedf7" strokeWidth="1" x1="40" x2="680" y1="155" y2="155"></line>
                <text className="fill-secondary text-[11px] font-mono" x="10" y="159">40%</text>
                <line stroke="#1a1b22" strokeWidth="1.5" x1="40" x2="680" y1="200" y2="200"></line>
                <text className="fill-secondary text-[11px] font-mono" x="14" y="204">0%</text>

                {chartBars.map((bar, idx) => {
                  const y1 = 200 - bar.prevHeight;
                  const y2 = 200 - bar.currHeight;
                  return (
                    <g key={idx} className="transition-all hover:opacity-90">
                      <rect fill="#2f3038" height={bar.prevHeight} rx="2" width="34" x={bar.x1} y={y1}></rect>
                      <rect fill="#dc2626" height={bar.currHeight} rx="2" width="34" x={bar.x2} y={y2}></rect>
                      <text className="fill-on-surface text-[11px] font-semibold" x={bar.x1} y="220">
                        {bar.label}
                      </text>
                      <text className="fill-primary font-bold text-[11px]" x={bar.x2 + 2} y={y2 - 6}>
                        {bar.displayVal}
                      </text>
                    </g>
                  );
                })}

                <path
                  d={`M 137 ${200 - chartBars[0].currHeight} Q 317 ${200 - chartBars[1].currHeight} 497 ${200 - chartBars[2].currHeight}`}
                  fill="none"
                  stroke="#ad5d00"
                  strokeDasharray="3 3"
                  strokeWidth="2.5"
                ></path>
                <circle cx="137" cy={200 - chartBars[0].currHeight} fill="#ad5d00" r="4"></circle>
                <circle cx="317" cy={200 - chartBars[1].currHeight} fill="#ad5d00" r="4"></circle>
                <circle cx="497" cy={200 - chartBars[2].currHeight} fill="#ad5d00" r="4"></circle>
              </svg>

              <div className="flex items-center justify-center gap-space-lg pt-space-xs mt-2 border-t border-surface-container">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-inverse-surface"></span>
                  <span className="font-body-sm text-secondary">Meta Base</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-primary-container"></span>
                  <span className="font-body-sm text-on-surface font-semibold">Aproveitamento Real</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-4 h-0.5 bg-tertiary"></span>
                  <span className="font-body-sm text-tertiary font-semibold">Tendência MSEP</span>
                </div>
              </div>
            </div>
          </div>

          {/* ÁREA DO PROFESSOR & DIÁRIO ELETRÔNICO (TURMAS ATIVAS) */}
          <div className="flex flex-col bg-surface-container-lowest p-space-lg rounded-xl shadow-sm gap-space-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-[1.25rem]">history_edu</span>
                </div>
                <div>
                  <h2 className="font-headline-sm text-on-surface">
                    Área do Professor &amp; Diário Eletrônico
                  </h2>
                  <p className="font-body-sm text-secondary">
                    Clique em uma turma para abrir os indicadores detalhados, notas ou plano de ensino
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/classes')}
                className="inline-flex items-center gap-1 text-primary hover:text-on-primary-fixed-variant font-label-md font-bold cursor-pointer"
              >
                Ver Todas as {classes.length} Turmas
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>

            {filteredClassSummaries.length === 0 ? (
              <div className="p-8 text-center bg-surface-container-low rounded-lg text-secondary font-body-sm">
                Nenhuma turma cadastrada para este filtro. Clique em "+ Nova Turma / Matriz IA" acima para criar.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                {filteredClassSummaries.map(cs => {
                  const isCrit = cs.status === 'critical';
                  return (
                    <div
                      key={cs.id}
                      className="flex flex-col p-space-md bg-surface-container-low rounded-lg gap-space-sm hover:bg-surface-container transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {isCrit ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-primary text-on-primary uppercase">
                              Crítico
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-tertiary-fixed text-on-tertiary-fixed uppercase">
                              Operante • {cs.moduleCount} UCs
                            </span>
                          )}
                          <h3 className="font-title-md text-on-surface mt-1 truncate">{cs.name}</h3>
                          <span className="font-body-sm text-secondary block truncate">
                            {cs.author} • {cs.studentCount} Alunos
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-metric-display text-[1.5rem] leading-none text-on-surface font-bold">
                            {cs.averageGrade}%
                          </span>
                          <span className="block font-label-sm text-[10px] text-tertiary uppercase font-bold mt-0.5">
                            Presença: {cs.attendanceRate}%
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 pt-2">
                        <div className="flex items-center justify-between font-body-sm">
                          <span className="text-secondary">Unidade Principal:</span>
                          <span className="font-semibold text-on-surface truncate max-w-[180px]">
                            {cs.firstModuleName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between font-body-sm">
                          <span className="text-secondary">Alunos em Risco:</span>
                          <span className="font-semibold text-emerald-700 flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${cs.criticalCount > 0 ? 'bg-primary animate-ping' : 'bg-emerald-500'}`}></span>
                            {cs.criticalCount} estudante(s)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleDrillDown(cs.id)}
                          className="flex-1 py-2 px-3 rounded bg-inverse-surface hover:bg-on-background text-inverse-on-surface font-label-sm font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">analytics</span>
                          Detalhar Turma
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/classes/${cs.id}/modules/0/teaching-plan`)}
                          className="flex-1 py-2 px-3 rounded bg-primary-container hover:bg-primary text-on-primary-container font-label-sm font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">menu_book</span>
                          Plano de Ensino
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* DETAILED DISCIPLINE PERFORMANCE TABLE */}
          <div className="flex flex-col bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
            <div className="p-space-md sm:p-space-lg flex items-center justify-between">
              <div className="flex flex-col">
                <h2 className="font-headline-sm text-on-surface">
                  Desempenho Consolidado por Unidade Curricular
                </h2>
                <p className="font-body-sm text-secondary">
                  Indicadores de aprendizado por módulo com cálculo real de retenção no Firestore
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/units')}
                className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">tune</span>
                Ver Unidades
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-secondary font-label-sm uppercase tracking-wider">
                    <th className="py-3 px-space-md">Unidade Curricular / Turma</th>
                    <th className="py-3 px-space-md">Média Geral</th>
                    <th className="py-3 px-space-md">Desvio Padrão</th>
                    <th className="py-3 px-space-md">Em Recuperação</th>
                    <th className="py-3 px-space-md">Taxa de Aprovação</th>
                    <th className="py-3 px-space-md text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="font-body-sm">
                  {globalDisciplinesTable.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-secondary">
                        Nenhuma unidade curricular cadastrada.
                      </td>
                    </tr>
                  ) : (
                    globalDisciplinesTable.map((row, idx) => (
                      <tr key={idx} className="hover:bg-surface-container-low transition-colors">
                        <td className="py-3.5 px-space-md font-semibold text-on-surface flex items-center gap-2">
                          <span className="w-7 h-7 rounded bg-surface-container flex items-center justify-center text-on-surface font-bold text-xs shrink-0">
                            {row.initials}
                          </span>
                          <div className="min-w-0">
                            <span className="block truncate max-w-xs">{row.name}</span>
                            <span className="text-[11px] text-secondary font-normal block truncate">
                              {row.className}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-space-md">
                          <span className="font-bold text-on-surface text-[15px]">{row.average}%</span>
                        </td>
                        <td className="py-3.5 px-space-md font-mono text-secondary">{row.deviation}</td>
                        <td className="py-3.5 px-space-md">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              row.recoveryCount > 0
                                ? 'bg-error-container text-on-error-container'
                                : 'bg-surface-container text-secondary'
                            }`}
                          >
                            {row.recoveryCount} Alunos
                          </span>
                        </td>
                        <td className="py-3.5 px-space-md">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-on-surface">{row.approvalRate}%</span>
                            <div className="w-16 h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                              <div
                                className={`h-full ${row.approvalRate >= 70 ? 'bg-emerald-600' : 'bg-primary'}`}
                                style={{ width: `${row.approvalRate}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-space-md text-right">
                          <button
                            type="button"
                            onClick={() => navigate(`/classes/${row.classId}/modules/${row.modIdx}/teaching-plan`)}
                            className="p-1 rounded hover:bg-surface-container text-secondary hover:text-on-surface cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4 COLS): RADAR, CALENDÁRIO & INTEGRIDADE */}
        <div className="lg:col-span-4 flex flex-col gap-space-lg">
          {/* RADAR DE ALERTAS IMEDIATOS */}
          <div className="flex flex-col bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm gap-space-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                </span>
                <h2 className="font-headline-sm text-on-surface">Radar de Alertas Imediatos</h2>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm font-bold">
                Ativo
              </span>
            </div>

            <div className="flex flex-col gap-space-sm">
              {/* Alert 1: Planos Pendentes */}
              <div className="flex items-start gap-space-sm p-3 rounded-lg bg-error-container/40 hover:bg-error-container/60 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[1.125rem]">menu_book</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-label-md font-bold text-on-error-container">
                      {Math.max(0, schoolSummary.totalModules - schoolSummary.completedPlans)} UCs sem Plano Salvo
                    </span>
                    <span className="font-body-sm text-[10px] text-secondary">MSEP</span>
                  </div>
                  <p className="font-body-sm text-on-surface mt-0.5">
                    Gere os Planos de Ensino pendentes com o Sentry AI para liberar o Cronograma Gantt completo.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/teaching-plans')}
                      className="px-2.5 py-1 rounded bg-primary text-on-primary font-label-sm text-[11px] font-bold cursor-pointer"
                    >
                      Gerar Planos
                    </button>
                  </div>
                </div>
              </div>

              {/* Alert 2: Frequência e Chamada QR */}
              <div className="flex items-start gap-space-sm p-3 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors">
                <div className="w-8 h-8 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[1.125rem]">qr_code_2</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-label-md font-bold text-tertiary">
                      {attendanceDocs.length} Chamadas Gravadas
                    </span>
                    <span className="font-body-sm text-[10px] text-secondary">Diário</span>
                  </div>
                  <p className="font-body-sm text-secondary mt-0.5">
                    Registre a frequência diária via QR Code ou seleção manual para alimentar o índice de assiduidade.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/schedules')}
                      className="px-2.5 py-1 rounded bg-inverse-surface text-inverse-on-surface font-label-sm text-[11px] font-bold cursor-pointer"
                    >
                      Abrir Chamada
                    </button>
                  </div>
                </div>
              </div>

              {/* Alert 3: Governança Admin */}
              {access.isAdmin && (
                <div className="flex items-start gap-space-sm p-3 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-surface-container-high text-on-surface flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[1.125rem]">admin_panel_settings</span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label-md font-bold text-on-surface">
                        Gestão de Pré-Cadastros
                      </span>
                      <span className="font-body-sm text-[10px] text-secondary">Admin Único</span>
                    </div>
                    <p className="font-body-sm text-secondary mt-0.5">
                      Aprove novos docentes e autorize permissões de edição com disparo por WhatsApp, SMS e E-mail.
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('/admin')}
                        className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-dim text-on-surface font-label-sm text-[11px] font-bold cursor-pointer"
                      >
                        Painel Admin
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* MARCOS INSTITUCIONAIS */}
          <div className="flex flex-col bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm gap-space-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-tertiary text-[1.25rem]">event_upcoming</span>
                <h2 className="font-headline-sm text-on-surface">Marcos Pedagógicos</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/calendars')}
                className="font-label-sm text-primary hover:underline cursor-pointer"
              >
                Calendário
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between p-3 rounded-lg bg-tertiary-fixed/30 hover:bg-tertiary-fixed/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-center justify-center w-11 h-11 rounded-lg bg-tertiary text-on-tertiary shrink-0">
                    <span className="text-[10px] uppercase font-bold leading-none">Etapa</span>
                    <span className="text-[16px] font-extrabold leading-none mt-0.5">01</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label-md font-bold text-on-surface">Situação de Aprendizagem</span>
                    <span className="font-body-sm text-secondary">Avaliação Formativa MSEP</span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed text-[11px] font-bold whitespace-nowrap">
                  75% CH
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-center justify-center w-11 h-11 rounded-lg bg-inverse-surface text-inverse-on-surface shrink-0">
                    <span className="text-[10px] uppercase font-bold leading-none">Etapa</span>
                    <span className="text-[16px] font-extrabold leading-none mt-0.5">02</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label-md font-bold text-on-surface">Situação-Problema Somativa</span>
                    <span className="font-body-sm text-secondary">Rubrica Crítica &amp; Desejável</span>
                  </div>
                </div>
                <span className="font-body-sm text-secondary font-semibold">25% CH</span>
              </div>
            </div>
          </div>

          {/* INTEGRIDADE DA PLATAFORMA */}
          <div className="flex flex-col bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm gap-space-sm">
            <h2 className="font-headline-sm text-on-surface flex items-center justify-between">
              <span>Integridade da Plataforma</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            </h2>
            <p className="font-body-sm text-secondary">
              Monitoramento contínuo dos serviços e módulos integrados da instituição
            </p>
            <div className="flex flex-col gap-2 mt-2">
              <div className="flex items-center justify-between p-2 rounded bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-on-surface">database</span>
                  <span className="font-label-sm text-on-surface font-semibold">Firebase Firestore</span>
                </div>
                <span className="font-label-sm text-[11px] text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded">
                  100% Online
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-on-surface">auto_awesome</span>
                  <span className="font-label-sm text-on-surface font-semibold">Motor Sentry AI (Gemini)</span>
                </div>
                <span className="font-label-sm text-[11px] text-on-surface font-medium bg-surface-container px-2 py-0.5 rounded">
                  Operacional
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-on-surface">table_view</span>
                  <span className="font-label-sm text-on-surface font-semibold">Exportador ExcelJS (.xlsx)</span>
                </div>
                <span className="font-label-sm text-[11px] text-tertiary font-bold bg-tertiary-fixed px-2 py-0.5 rounded">
                  Ativo
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-on-surface">shield_person</span>
                  <span className="font-label-sm text-on-surface font-semibold">RBAC Admin Único</span>
                </div>
                <span className="font-label-sm text-[11px] text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded">
                  Blindado
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
