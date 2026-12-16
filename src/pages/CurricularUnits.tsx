import { AppIcon } from '../components/ui/AppIcon';
import { useState, useEffect } from 'react';
import { canUserViewPlan } from '../firebase/config';
import { orderBy } from 'firebase/firestore';
import { TeachingPlanCreator } from '../components/Admin/TeachingPlanCreator';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs } from '../services/firestoreAccess';

interface Module {
  name: string;
  hours: number;
  objective?: string;
  objetivo?: string;
  technicalCapabilities?: string[];
  capacidadesTecnicas?: string[];
  socioemotionalCapabilities?: string[];
  capacidadesSocioemocionais?: string[];
  knowledge?: string[];
  conhecimentos?: string[];
  recommendations?: string;
  recomendacoes?: string;
  aiSuggestions?: string;
}

interface MSEP {
  objetivoGeral?: string;
  capacidadesBasicas?: string[];
  capacidadesTecnicas?: string[];
  capacidadesSocioemocionais?: string[];
  conhecimentos?: string[];
}

interface TeachingPlan {
  id: string;
  name: string;
  totalHours: number;
  modules: Module[];
  msep?: MSEP;
  createdByUid?: string;
  createdByEmail?: string;
}

export function CurricularUnits() {
  const access = useAuthAccess();
  const [plans, setPlans] = useState<TeachingPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [expandedModule, setExpandedModule] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [activeModuleForCreator, setActiveModuleForCreator] = useState<Module | null>(null);

  useEffect(() => {
    if (access.loading) return;
    let active = true;
    const fetchPlans = async () => {
      try {
        const data = await fetchScopedDocs<Omit<TeachingPlan, 'id'>>('teaching_plans', access, [
          orderBy('startDate', 'desc'),
        ]);
        if (!active) return;
        setPlans(data);
        if (data.length > 0) {
          setSelectedPlanId(data[0].id);
        }
      } catch (error) {
        console.error('Erro ao buscar planos', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPlans();
    return () => { active = false; };
  }, [access]);

  const visiblePlans = plans.filter(p => canUserViewPlan(p, access));
  const selectedPlan = visiblePlans.find(p => p.id === selectedPlanId) || visiblePlans[0];

  const toggleModule = (moduleName: string) => {
    setExpandedModule(expandedModule === moduleName ? null : moduleName);
  };

  return (
    <div className="flex flex-col w-full gap-space-lg">
      {/* STITCH EXECUTIVE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-space-xs flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm font-bold uppercase tracking-wider">
              <AppIcon name="verified" className="text-[14px]" />
              Matriz Curricular
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Mapeamento de Competências Técnicas e Socioemocionais
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight mt-1">
            Unidades Curriculares &amp; Capacidades
          </h1>
          <p className="font-body-md text-secondary">
            Detalhamento pedagógico de capacidades técnicas, socioemocionais e objetos de conhecimento por módulo
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-label-sm text-secondary uppercase">Turma Ativa:</span>
          <select
            value={selectedPlan?.id || ''}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="h-10 min-w-[220px] bg-surface-container-low border border-outline-variant/40 text-on-surface font-label-md rounded-lg px-3.5 outline-none cursor-pointer"
          >
            {visiblePlans.length === 0 ? (
              <option value="" disabled>
                Nenhuma turma cadastrada
              </option>
            ) : (
              visiblePlans.map(plan => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))
            )}
          </select>
        </div>
      </section>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <AppIcon name="progress_activity" className="animate-spin text-primary text-[2rem]" />
          <p className="font-body-sm text-secondary">Carregando unidades curriculares...</p>
        </div>
      ) : selectedPlan ? (
        <div className="space-y-3">
          {selectedPlan.modules && selectedPlan.modules.length > 0 ? (
            selectedPlan.modules.map((module, index) => {
              const isOpen = expandedModule === module.name;
              const techCaps =
                module.technicalCapabilities ||
                module.capacidadesTecnicas ||
                selectedPlan.msep?.capacidadesTecnicas ||
                [];
              const socioCaps =
                module.socioemotionalCapabilities ||
                module.capacidadesSocioemocionais ||
                selectedPlan.msep?.capacidadesSocioemocionais ||
                [];
              const knowledges =
                module.knowledge ||
                module.conhecimentos ||
                selectedPlan.msep?.conhecimentos ||
                [];

              return (
                <div
                  key={`${module.name}-${index}`}
                  className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm transition-shadow hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => toggleModule(module.name)}
                    className="w-full flex items-center justify-between p-space-md sm:p-space-lg text-left hover:bg-surface-container-low transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-primary font-bold text-sm">
                        {String(index + 1).padStart(2, '0')}
                      </div>
                      <div>
                        <h3 className="font-headline-sm text-on-surface">{module.name}</h3>
                        <span className="font-label-sm text-secondary uppercase tracking-wider">
                          Carga Horária: {module.hours} Horas • {techCaps.length} Capacidades Técnicas
                        </span>
                      </div>
                    </div>
                    <AppIcon name={isOpen ? 'expand_less' : 'expand_more'} className="text-secondary" />
                  </button>

                  {isOpen && (
                    <div className="p-space-lg border-t border-outline-variant/25 bg-surface-container-low/50 space-y-6">
                      {/* Banner de Criação Assistida por IA */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-space-md bg-surface-container-lowest rounded-xl border border-outline-variant/30 shadow-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-primary-fixed text-primary flex items-center justify-center shrink-0">
                            <AppIcon name="auto_awesome" className="text-[1.25rem]" />
                          </div>
                          <div>
                            <h4 className="font-title-md text-on-surface">
                              Matriz de Avaliação Formativa &amp; Plano por Competências
                            </h4>
                            <p className="font-body-sm text-secondary mt-0.5">
                              Estruture critérios críticos/desejáveis, rubricas de 12 níveis e cronograma desta UC com o Sentry AI.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveModuleForCreator(module);
                            setIsCreatorOpen(true);
                          }}
                          className="px-4 py-2.5 bg-primary-container hover:bg-primary text-on-primary-container rounded-lg font-label-md font-bold transition-all shadow-sm cursor-pointer shrink-0 flex items-center gap-1.5"
                        >
                          <AppIcon name="edit_document" className="text-[1.1rem]" />
                          Criar / Editar Matriz Formativa
                        </button>
                      </div>

                      {/* Objetivos */}
                      <div className="space-y-2">
                        <h4 className="font-label-sm text-primary uppercase tracking-wider flex items-center gap-1.5">
                          <AppIcon name="flag" className="text-[16px]" />
                          Objetivo Geral da Unidade
                        </h4>
                        <p className="font-body-md text-on-surface bg-surface-container-lowest p-4 rounded-lg border border-outline-variant/25">
                          {module.objective || module.objetivo || selectedPlan.msep?.objetivoGeral || 'Não extraído do plano de curso.'}
                        </p>
                      </div>

                      {/* Capacidades Técnicas & Socioemocionais */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                        <div className="space-y-2.5">
                          <h4 className="font-label-sm text-tertiary uppercase tracking-wider flex items-center gap-1.5">
                            <AppIcon name="precision_manufacturing" className="text-[16px]" />
                            Capacidades Técnicas
                          </h4>
                          <ul className="space-y-2">
                            {techCaps.length > 0 ? (
                              techCaps.map((cap: string, i: number) => (
                                <li
                                  key={i}
                                  className="flex items-center justify-between gap-2 font-body-sm text-on-surface bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/25"
                                >
                                  <span>{cap}</span>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-tertiary-fixed text-on-tertiary-fixed shrink-0">
                                    Técnica
                                  </span>
                                </li>
                              ))
                            ) : (
                              <li className="text-secondary italic font-body-sm">Não listadas.</li>
                            )}
                          </ul>
                        </div>

                        <div className="space-y-2.5">
                          <h4 className="font-label-sm text-primary uppercase tracking-wider flex items-center gap-1.5">
                            <AppIcon name="groups" className="text-[16px]" />
                            Capacidades Socioemocionais
                          </h4>
                          <ul className="space-y-2">
                            {socioCaps.length > 0 ? (
                              socioCaps.map((cap: string, i: number) => (
                                <li
                                  key={i}
                                  className="flex items-center justify-between gap-2 font-body-sm text-on-surface bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/25"
                                >
                                  <span>{cap}</span>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-primary-fixed text-primary shrink-0">
                                    Socioemocional
                                  </span>
                                </li>
                              ))
                            ) : (
                              <li className="text-secondary italic font-body-sm">Não listadas.</li>
                            )}
                          </ul>
                        </div>
                      </div>

                      {/* Conhecimentos */}
                      <div className="space-y-2.5">
                        <h4 className="font-label-sm text-on-surface uppercase tracking-wider flex items-center gap-1.5">
                          <AppIcon name="menu_book" className="text-[16px]" />
                          Objetos de Conhecimento
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {knowledges.length > 0 ? (
                            knowledges.map((k: string, i: number) => (
                              <span
                                key={i}
                                className="px-3 py-1 bg-surface-container-lowest text-on-surface border border-outline-variant/30 rounded-full font-label-sm"
                              >
                                {k}
                              </span>
                            ))
                          ) : (
                            <span className="text-secondary italic font-body-sm">Não listados.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="bg-surface-container-lowest p-12 rounded-xl text-center shadow-sm">
              <p className="text-secondary font-body-md">Este plano não possui módulos cadastrados.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-surface-container-lowest p-16 rounded-xl text-center shadow-sm">
          <AppIcon name="menu_book" className="text-[3rem] text-secondary mb-2" />
          <h2 className="font-headline-sm text-on-surface mb-1">Nenhum Plano Encontrado</h2>
          <p className="font-body-sm text-secondary">Importe uma matriz na aba "Turmas &amp; Matrículas" para visualizar suas unidades curriculares.</p>
        </div>
      )}

      {activeModuleForCreator && (
        <TeachingPlanCreator
          isOpen={isCreatorOpen}
          onClose={() => {
            setIsCreatorOpen(false);
            setActiveModuleForCreator(null);
          }}
          module={activeModuleForCreator}
          courseName={selectedPlan?.name || ''}
          planId={selectedPlan?.id || selectedPlanId}
        />
      )}
    </div>
  );
}
