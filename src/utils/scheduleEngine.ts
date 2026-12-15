import { addDays, isWeekend, format, parseISO } from 'date-fns';
import type {
  CalculationResult,
  DetailedScheduleResult,
  ModuleScheduleResult,
  ScheduleConfig,
  ScheduleDayType,
  ScheduleOverrideMap,
} from '../types/schedule';

export type {
  CalculationResult,
  DetailedScheduleResult,
  ModuleScheduleResult,
  ScheduleConfig,
  ScheduleDayType,
  ScheduleOverrideMap,
};

/**
 * Resolves effective daily hours from either explicit `hoursPerDay`
 * or MSEP `aulasPerDay` + `aulaDurationMinutes`.
 */
export function resolveEffectiveHoursPerDay(params: {
  hoursPerDay?: number;
  aulasPerDay?: number;
  aulaDurationMinutes?: number;
}): number {
  if (params.aulasPerDay && params.aulasPerDay > 0) {
    const minutes = params.aulaDurationMinutes && params.aulaDurationMinutes > 0
      ? params.aulaDurationMinutes
      : 60;
    return Number(((params.aulasPerDay * minutes) / 60).toFixed(2));
  }
  return params.hoursPerDay && params.hoursPerDay > 0 ? params.hoursPerDay : 4;
}

/**
 * Summarizes override counts (holidays, off-days, makeup classes) for analytics cards.
 */
export function countScheduleOverrides(overrides?: ScheduleOverrideMap): {
  holidays: number;
  offDays: number;
  makeupClasses: number;
} {
  const counts = { holidays: 0, offDays: 0, makeupClasses: 0 };
  if (!overrides) return counts;
  for (const entry of Object.values(overrides)) {
    if (entry.type === 'holiday') counts.holidays++;
    else if (entry.type === 'off-day' || entry.type === 'weekend') counts.offDays++;
    else if (entry.type === 'class') counts.makeupClasses++;
  }
  return counts;
}

/**
 * Motor Logístico (Sentry Logistics Engine)
 * Calcula a data exata de término do curso pulando feriados, finais de semana e dias sem aula.
 */
export function calculateEndDate(
  config: ScheduleConfig,
  overrides?: ScheduleOverrideMap
): CalculationResult {
  let currentDate = parseISO(config.startDate);
  let remainingHours = config.totalHours;
  let classDaysCount = 0;
  const history: CalculationResult['history'] = [];

  const days = Array.isArray(config.classDays) ? config.classDays : [];

  if (config.hoursPerDay <= 0 || days.length === 0) {
    throw new Error('Configuração inválida: Defina horas por dia e os dias da semana com aula.');
  }

  const holidaySet = new Set(Array.isArray(config.holidays) ? config.holidays : []);

  let iterations = 0;
  const MAX_ITERATIONS = 3650; // Limite de segurança (10 anos letivos)

  while (remainingHours > 0 && iterations < MAX_ITERATIONS) {
    const dateString = format(currentDate, 'yyyy-MM-dd');
    const dayOfWeek = currentDate.getDay();

    const override = overrides?.[dateString];
    const isHoliday = override ? override.type === 'holiday' : holidaySet.has(dateString);
    const isClass = override
      ? override.type === 'class'
      : !isHoliday && days.some((d) => Number(d) === dayOfWeek);
    const isWeekendDay = isWeekend(currentDate);

    let finalType: ScheduleDayType;
    if (isHoliday) {
      finalType = 'holiday';
    } else if (isClass) {
      finalType = 'class';
      remainingHours -= config.hoursPerDay;
      classDaysCount++;
    } else if (isWeekendDay) {
      finalType = 'weekend';
    } else {
      finalType = 'off-day';
    }

    history.push({ date: dateString, type: finalType, note: override?.note });

    if (remainingHours > 0) {
      currentDate = addDays(currentDate, 1);
    }
    iterations++;
  }

  if (iterations >= MAX_ITERATIONS) {
    throw new Error('Erro no cálculo logístico: O período letivo excede 10 anos.');
  }

  return {
    endDate: format(currentDate, 'yyyy-MM-dd'),
    totalClassDays: classDaysCount,
    history,
  };
}

/**
 * Motor Logístico Avançado
 * Calcula o cronograma sequencial para múltiplos módulos.
 */
export function calculateDetailedSchedule(
  config: Omit<ScheduleConfig, 'totalHours'>,
  modules: { name: string; hours: number }[],
  overrides?: ScheduleOverrideMap
): DetailedScheduleResult {
  const days = Array.isArray(config.classDays) ? config.classDays : [];
  if (config.hoursPerDay <= 0 || days.length === 0) {
    return { modules: [], fullHistory: [] };
  }

  const holidaySet = new Set(Array.isArray(config.holidays) ? config.holidays : []);
  const results: ModuleScheduleResult[] = [];
  const fullHistory: CalculationResult['history'] = [];

  let currentStartDate = parseISO(config.startDate);

  for (const module of modules) {
    let remainingHours = module.hours;
    let currentDate = currentStartDate;
    const classDates: string[] = [];

    if (remainingHours <= 0) continue;

    let iterations = 0;
    while (remainingHours > 0 && iterations < 3650) {
      const dateString = format(currentDate, 'yyyy-MM-dd');
      const dayOfWeek = currentDate.getDay();

      const override = overrides?.[dateString];
      const isHoliday = override ? override.type === 'holiday' : holidaySet.has(dateString);
      const isClass = override
        ? override.type === 'class'
        : !isHoliday && days.some((d) => Number(d) === dayOfWeek);
      const isWeekendDay = isWeekend(currentDate);

      let finalType: ScheduleDayType;
      if (isHoliday) {
        finalType = 'holiday';
      } else if (isClass) {
        finalType = 'class';
        classDates.push(dateString);
        remainingHours -= config.hoursPerDay;
      } else if (isWeekendDay) {
        finalType = 'weekend';
      } else {
        finalType = 'off-day';
      }

      fullHistory.push({ date: dateString, type: finalType, note: override?.note });

      if (remainingHours > 0) {
        currentDate = addDays(currentDate, 1);
      }
      iterations++;
    }

    results.push({
      moduleName: module.name,
      startDate: classDates.length > 0 ? classDates[0] : format(currentDate, 'yyyy-MM-dd'),
      endDate: format(currentDate, 'yyyy-MM-dd'),
      classDates,
    });

    currentStartDate = addDays(currentDate, 1);
  }

  return {
    modules: results,
    fullHistory,
  };
}
