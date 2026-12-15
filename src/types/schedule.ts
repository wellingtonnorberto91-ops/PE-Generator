export type ScheduleDayType = 'class' | 'holiday' | 'weekend' | 'off-day';

export interface ScheduleOverride {
  type?: ScheduleDayType;
  note?: string;
}

export type ScheduleOverrideMap = Record<string, ScheduleOverride>;

export interface ScheduleConfig {
  startDate: string; // YYYY-MM-DD
  totalHours: number;
  hoursPerDay: number;
  classDays: number[]; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  holidays: string[]; // Array of YYYY-MM-DD strings
}

export interface ScheduleHistoryDay {
  date: string;
  type: ScheduleDayType;
  note?: string;
}

export interface CalculationResult {
  endDate: string; // YYYY-MM-DD
  totalClassDays: number;
  history: ScheduleHistoryDay[];
}

export interface ModuleScheduleResult {
  moduleName: string;
  startDate: string;
  endDate: string;
  classDates: string[];
}

export interface DetailedScheduleResult {
  modules: ModuleScheduleResult[];
  fullHistory: ScheduleHistoryDay[];
}

export interface CalendarEvent {
  id?: string;
  date: string;
  description: string;
  kind?: 'holiday' | 'note';
  createdByUid?: string;
  createdByEmail?: string;
}

export type Holiday = CalendarEvent;
export type CalendarNote = CalendarEvent;
