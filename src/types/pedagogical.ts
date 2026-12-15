import type { ScheduleOverrideMap } from './schedule';

export interface MSEP {
  objetivoGeral?: string;
  capacidadesBasicas?: string[];
  capacidadesTecnicas?: string[];
  capacidadesSocioemocionais?: string[];
  conhecimentos?: string[];
  infraestrutura?: string;
  situacoesAprendizagem?: string;
  criteriosAvaliacao?: string;
  estrategiasEnsino?: string;
  atividadesPraticas?: string[];
  instrumentosAvaliacao?: string[];
}

export interface Module {
  name: string;
  hours: number;
  // Backward-compatible English & Portuguese aliases persisted in Firestore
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
  teachingPlan?: unknown;
}

export interface TeachingPlan {
  id?: string;
  name: string;
  totalHours?: number;
  startDate?: string;
  endDate?: string;
  hoursPerDay?: number;
  aulasPerDay?: number;
  aulaDurationMinutes?: number;
  classDays?: number[];
  semester?: string;
  modules?: Module[];
  msep?: MSEP | null;
  scheduleOverrides?: ScheduleOverrideMap;
  createdByUid?: string;
  createdByEmail?: string;
  editAuthorized?: boolean;
}

export interface Student {
  id?: string;
  name: string;
  ra: string;
  classId?: string;
  createdByUid?: string;
  createdByEmail?: string;
}

export interface CompetencyItem {
  name: string;
  achieved: boolean;
}

export interface DossierData {
  technicalCompetencies: CompetencyItem[];
  socioEmotional: CompetencyItem[];
  report: string;
}

export interface Activity {
  id: string;
  title: string;
  description: string;
  resources: string;
  expectedResult: string;
  weight: number;
}

export interface StudentDelivery {
  studentId: string;
  activityId: string;
  grade: number;
  evaluation: 'S' | 'NS' | 'D' | '';
  fileName?: string;
  fileUrl?: string;
}

export interface EvaluationDoc {
  id: string;
  classId: string;
  moduleIndex: number;
  activities?: Activity[];
  deliveries?: StudentDelivery[];
  aiReportText?: string;
}

export interface FormativaTableRow {
  capability: string;
  criterion: string;
  studentEvaluations?: Record<string, string>;
}

export interface FormativaDoc {
  id: string;
  planId: string;
  unitName: string;
  schoolName?: string;
  courseName?: string;
  semester?: string;
  learningContext?: string;
  capabilities?: string[];
  knowledgeList?: string[];
  tableRows?: FormativaTableRow[];
  planejamentoDidatico?: unknown[];
  rubricLevels?: Array<{ nivel: number; description: string; type: string; grade: number }>;
  subjectName?: string;
  createdAt?: { seconds?: number } | Date;
}

export interface AttendanceRecordDoc {
  id: string;
  classId: string;
  moduleIndex: number;
  moduleName?: string;
  date: string;
  presentStudentIds?: string[];
  presentStudentNames?: string[];
  totalStudents?: number;
}

export function normalizeModuleObjective(mod?: Module | null): string {
  if (!mod) return '';
  return mod.objective || mod.objetivo || '';
}

export function normalizeModuleTechnicalCapabilities(mod?: Module | null, fallback?: MSEP | null): string[] {
  return (
    mod?.technicalCapabilities ||
    mod?.capacidadesTecnicas ||
    fallback?.capacidadesTecnicas ||
    []
  );
}

export function normalizeModuleSocioemotionalCapabilities(mod?: Module | null, fallback?: MSEP | null): string[] {
  return (
    mod?.socioemotionalCapabilities ||
    mod?.capacidadesSocioemocionais ||
    fallback?.capacidadesSocioemocionais ||
    []
  );
}

export function normalizeModuleKnowledge(mod?: Module | null, fallback?: MSEP | null): string[] {
  return (
    mod?.knowledge ||
    mod?.conhecimentos ||
    fallback?.conhecimentos ||
    []
  );
}
