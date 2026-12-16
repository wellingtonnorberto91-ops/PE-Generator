import { AppIcon } from '../components/ui/AppIcon';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { canUserViewPlan, SUPER_ADMIN_EMAIL } from '../firebase/config';
import { orderBy } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs } from '../services/firestoreAccess';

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
    if (access.loading) return;
    let active = true;
    const fetchPlans = async () => {
      try {
        const [data, formativaDocs] = await Promise.all([
          fetchScopedDocs<Omit<TeachingPlan, 'id'>>('teaching_plans', access, [orderBy('startDate', 'desc')]),
          fetchScopedDocs<{ planId?: string; unitName?: string }>('assessments_formativa', access),
        ]);

        if (!active) return;

        const fKeys = new Set<string>();
        formativaDocs.forEach((d) => {
          if (d.planId && d.unitName) {
            fKeys.add(`${d.planId}::${d.unitName}`);
          }
        });

        setPlans(data);
        setFormativaKeys(fKeys);
      } catch (error) {
        console.error('Erro ao buscar planos de ensino:', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPlans();
    return () => { active = false; };
  }, [access]);

  const hasModulePlan = (planId: string, mod: Module) => {
    return Boolean(mod.teachingPlan) || formativaKeys.has(`${planId}::${mod.name}`);
  };

  const visiblePlans = plans.filter(p => canUserViewPlan(p, access));

  return (
    <div className="flex flex-col w-full gap-space-lg">
      {/* STITCH EXECUTIVE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-space-xs flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm font-bold uppercase tracking-wider">
              <AppIcon name="verified" className="text-[14px]" />
              Planejamento Docente
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Sincronizado com Unidades Curriculares &amp; Cronograma Gantt
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight mt-1">
            Planos de Ensino por Competências
          </h1>
          <p className="font-body-md text-secondary">
            Gerencie, edite inline e exporte em Excel (.xlsx) ou PDF A4 os planos detalhados de cada módulo curricular
          </p>
        </div>

        <div className="flex items-center gap-space-sm shrink-0">
          <HelpTooltip
            placement="bottom"
            title="Ver Cronogramas de Aulas"
            description="Abre a distribuição aula a aula calculada automaticamente com base na carga horária de cada unidade curricular e nos feriados."
          >
            <button
              type="button"
              onClick={() => navigate('/schedules')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md transition-colors shadow-sm cursor-pointer"
            >
              <AppIcon name="event_note" className="text-tertiary text-[1.125rem]" />
              <span>Ver Cronogramas Gantt</span>
            </button>
          </HelpTooltip>
          <HelpTooltip
            placement="bottom"
            title="Criar Nova Turma"
            description="Leva você à tela de Turmas & Matrículas para fazer o upload do Plano de Curso e gerar automaticamente os módulos."
          >
            <button
              type="button"
              onClick={() => navigate('/classes')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-label-md font-bold transition-all shadow-md cursor-pointer"
            >
              <AppIcon name="add_circle" className="text-[1.125rem]" />
              <span>+ Nova Turma</span>
            </button>
          </HelpTooltip>
        </div>
      </section>

      {loading ? (
        <div className="text-center py-12 text-secondary font-body-md">
          Carregando planos de ensino...
        </div>
      ) : visiblePlans.length === 0 ? (
        <div className="text-center py-12 bg-surface-container-lowest rounded-xl shadow-sm text-secondary font-body-md">
          Nenhuma turma visível para seu perfil. Crie uma turma na aba "Turmas &amp; Matrículas" para começar.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
          {visiblePlans.map((plan) => {
            const totalModules = plan.modules?.length || 0;
            const completedPlans = plan.modules?.filter(m => hasModulePlan(plan.id, m)).length || 0;
            const progressPercentage = totalModules > 0 ? Math.round((completedPlans / totalModules) * 100) : 0;

            return (
              <div
                key={plan.id}
                className="bg-surface-container-lowest rounded-xl p-space-lg flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex justify-between items-start gap-3 mb-3">
                    <div>
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-surface-container text-secondary uppercase">
                        Carga Total: {plan.totalHours}h
                      </span>
                      <h3 className="font-headline-sm text-on-surface mt-1.5">{plan.name}</h3>
                      <p className="font-body-sm text-secondary mt-0.5">
                        Titular: {plan.createdByEmail || SUPER_ADMIN_EMAIL}
                      </p>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full font-label-sm font-bold ${
                          progressPercentage === 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : progressPercentage > 0
                            ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                            : 'bg-surface-container text-secondary'
                        }`}
                      >
                        {progressPercentage}% Concluído
                      </span>
                      <span className="font-body-sm text-secondary mt-1">
                        {completedPlans} de {totalModules} UCs
                      </span>
                    </div>
                  </div>

                  {/* Barra de Progresso Stitch */}
                  <div className="w-full bg-surface-container-high rounded-full h-1.5 mb-5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        progressPercentage === 100 ? 'bg-emerald-600' : 'bg-tertiary'
                      }`}
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>

                  {/* Lista de Módulos */}
                  <div className="space-y-2.5">
                    <h4 className="font-label-sm uppercase text-secondary tracking-wider">
                      Unidades Curriculares da Turma
                    </h4>
                    {plan.modules?.map((module, idx) => {
                      const hasPlan = hasModulePlan(plan.id, module);

                      return (
                        <div
                          key={idx}
                          className="bg-surface-container-low hover:bg-surface-container p-3 rounded-lg flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                hasPlan
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-tertiary-fixed text-on-tertiary-fixed'
                              }`}
                            >
                              <AppIcon name={hasPlan ? 'task_alt' : 'pending_actions'} className="text-[1.1rem]" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-title-md text-on-surface truncate">{module.name}</div>
                              <div className="font-body-sm text-secondary">{module.hours}h • {hasPlan ? 'Plano Sincronizado' : 'Aguardando Geração'}</div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => navigate(`/classes/${plan.id}/modules/${idx}/teaching-plan`)}
                            className={`px-3.5 py-2 rounded-lg font-label-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                              hasPlan
                                ? 'bg-inverse-surface hover:bg-on-background text-inverse-on-surface'
                                : 'bg-primary-container hover:bg-primary text-on-primary-container shadow-xs'
                            }`}
                          >
                            <AppIcon name={hasPlan ? 'edit_document' : 'auto_awesome'} className="text-[15px]" />
                            {hasPlan ? 'Visualizar / Editar' : 'Gerar com IA'}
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
