import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, canUserViewPlan } from '../firebase/config';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { Sparkles, AlertCircle, CheckCircle2, ChevronRight } from 'lucide-react';
import { useAuthAccess } from '../hooks/useAdmin';

interface Module {
  name: string;
  hours: number;
  objective?: string;
  teachingPlan?: unknown;
}

interface TeachingPlan {
  id: string;
  name: string;
  totalHours: number;
  startDate: string;
  modules: Module[];
  createdByUid?: string;
  createdByEmail?: string;
  editAuthorized?: boolean;
}

export function TeachingPlans() {
  const navigate = useNavigate();
  const access = useAuthAccess();
  const [plans, setPlans] = useState<TeachingPlan[]>([]);
  const [formativaKeys, setFormativaKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        const [querySnapshot, formativaSnap] = await Promise.all([
          getDocs(query(collection(db, 'teaching_plans'), orderBy('startDate', 'desc'))),
          getDocs(collection(db, 'assessments_formativa')),
        ]);

        const data: TeachingPlan[] = [];
        querySnapshot.forEach((docSnap) => {
          data.push({ id: docSnap.id, ...docSnap.data() } as TeachingPlan);
        });

        const fKeys = new Set<string>();
        formativaSnap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.planId && d.unitName) {
            fKeys.add(`${d.planId}::${d.unitName}`);
          }
        });

        setPlans(data);
        setFormativaKeys(fKeys);
      } catch (error) {
        console.error('Erro ao buscar planos de ensino:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPlans();
  }, []);

  const hasModulePlan = (planId: string, mod: Module) => {
    return Boolean(mod.teachingPlan) || formativaKeys.has(`${planId}::${mod.name}`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-industrial-900/40 p-4 border border-industrial-800 rounded-xl">
        <h1 className="text-2xl font-semibold text-white">Planos de Ensino</h1>
        <p className="text-slate-400 mt-1 text-xs">
          Gerencie, edite e exporte os planos de ensino detalhados de cada módulo curricular de suas turmas ativas (sincronizados com Unidades Curriculares e Cronogramas).
        </p>
      </div>

      {loading ? (
        <div className="text-center py-8 text-slate-500">Carregando planos de ensino...</div>
      ) : plans.filter(p => canUserViewPlan(p, access)).length === 0 ? (
        <div className="text-center py-12 text-slate-500 border border-dashed border-industrial-700 rounded-lg">
          Nenhuma turma visível para seu perfil. Crie uma turma na aba "Turmas" para começar.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {plans.filter(p => canUserViewPlan(p, access)).map((plan) => {
            const totalModules = plan.modules?.length || 0;
            const completedPlans = plan.modules?.filter(m => hasModulePlan(plan.id, m)).length || 0;
            const progressPercentage = totalModules > 0 ? Math.round((completedPlans / totalModules) * 100) : 0;

            return (
              <div
                key={plan.id}
                className="bg-industrial-800 border border-industrial-700 rounded-xl p-5 flex flex-col justify-between hover:border-industrial-600 transition-all shadow-md"
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-white font-medium text-lg leading-snug">{plan.name}</h3>
                      <p className="text-xs text-slate-400 font-mono mt-1">
                        Carga Horária Total: {plan.totalHours}h
                      </p>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-bold border font-mono ${
                        progressPercentage === 100
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-accent'
                          : progressPercentage > 0
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                          : 'bg-industrial-900 border-industrial-700 text-slate-400'
                      }`}>
                        {progressPercentage}% Preenchido
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono mt-1">
                        {completedPlans} de {totalModules} módulos
                      </span>
                    </div>
                  </div>

                  {/* Barra de Progresso */}
                  <div className="w-full bg-industrial-900 rounded-full h-1.5 mb-6 overflow-hidden border border-industrial-750">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-550 ${
                        progressPercentage === 100 ? 'bg-accent' : 'bg-primary'
                      }`}
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>

                  {/* Lista de Módulos */}
                  <div className="space-y-3">
                    <h4 className="text-xs uppercase font-bold text-slate-400 font-mono tracking-wider mb-2">
                      Módulos da Turma
                    </h4>
                    {plan.modules?.map((module, idx) => {
                      const hasPlan = hasModulePlan(plan.id, module);

                      return (
                        <div
                          key={idx}
                          className="bg-industrial-900 border border-industrial-750 p-3 rounded-lg flex items-center justify-between group hover:border-industrial-700 transition-all"
                        >
                          <div className="flex items-center gap-3">
                            {hasPlan ? (
                              <CheckCircle2 size={16} className="text-accent shrink-0" />
                            ) : (
                              <AlertCircle size={16} className="text-amber-500 shrink-0" />
                            )}
                            <div>
                              <div className="text-sm font-medium text-slate-200">{module.name}</div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">{module.hours}h</div>
                            </div>
                          </div>

                          <button
                            onClick={() => navigate(`/classes/${plan.id}/modules/${idx}/teaching-plan`)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer border ${
                              hasPlan
                                ? 'bg-industrial-800 hover:bg-industrial-750 border-industrial-700 hover:border-industrial-600 text-slate-300'
                                : 'bg-primary/20 hover:bg-primary/30 border-primary/30 hover:border-primary/50 text-primary hover:text-white'
                            }`}
                          >
                            {hasPlan ? (
                              <>
                                Visualizar / Editar
                                <ChevronRight size={12} />
                              </>
                            ) : (
                              <>
                                <Sparkles size={12} className="text-primary group-hover:animate-pulse" />
                                Gerar Plano
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
