import { describe, it, expect } from 'vitest';
import {
  calculateEndDate,
  calculateDetailedSchedule,
  resolveEffectiveHoursPerDay,
  countScheduleOverrides,
} from './scheduleEngine';

describe('Sentry Logistics Schedule Engine', () => {
  it('calculates end date skipping weekends and holidays', () => {
    // 2026-06-01 is Monday; 2026-06-04 (Thursday) is a holiday.
    // 16h at 4h/day = 4 class days -> Mon(1), Tue(2), Wed(3), [Thu(4) holiday], Fri(5)
    const result = calculateEndDate({
      startDate: '2026-06-01',
      totalHours: 16,
      hoursPerDay: 4,
      classDays: [1, 2, 3, 4, 5],
      holidays: ['2026-06-04'],
    });

    expect(result.endDate).toBe('2026-06-05');
    expect(result.totalClassDays).toBe(4);
    expect(result.history.find((h) => h.date === '2026-06-04')?.type).toBe('holiday');
  });

  it('applies schedule overrides for extra holiday and Saturday makeup class', () => {
    // Start Fri 2026-06-05, 8h at 4h/day = 2 days.
    // Normally Fri(5) + Mon(8), but Saturday(6) is overridden as makeup class -> finishes Sat(6).
    const makeup = calculateEndDate(
      {
        startDate: '2026-06-05',
        totalHours: 8,
        hoursPerDay: 4,
        classDays: [1, 2, 3, 4, 5],
        holidays: [],
      },
      {
        '2026-06-06': { type: 'class', note: 'Reposição de laboratório' },
      }
    );

    expect(makeup.endDate).toBe('2026-06-06');
    expect(makeup.totalClassDays).toBe(2);
    expect(makeup.history.find((h) => h.date === '2026-06-06')?.note).toBe('Reposição de laboratório');

    // Overriding a scheduled class day to off-day shifts completion forward
    const shifted = calculateEndDate(
      {
        startDate: '2026-06-01',
        totalHours: 8,
        hoursPerDay: 4,
        classDays: [1, 2, 3, 4, 5],
        holidays: [],
      },
      {
        '2026-06-02': { type: 'off-day', note: 'Conselho de classe' },
      }
    );

    expect(shifted.endDate).toBe('2026-06-03');
    expect(shifted.history.find((h) => h.date === '2026-06-02')?.type).toBe('off-day');
  });

  it('throws on invalid configuration (zero hours or no classDays)', () => {
    expect(() =>
      calculateEndDate({
        startDate: '2026-06-01',
        totalHours: 20,
        hoursPerDay: 0,
        classDays: [1, 2, 3],
        holidays: [],
      })
    ).toThrow(/Configuração inválida/);

    expect(() =>
      calculateEndDate({
        startDate: '2026-06-01',
        totalHours: 20,
        hoursPerDay: 4,
        classDays: [],
        holidays: [],
      })
    ).toThrow(/Configuração inválida/);
  });

  it('chains multiple modules sequentially without overlapping dates', () => {
    const detailed = calculateDetailedSchedule(
      {
        startDate: '2026-06-01',
        hoursPerDay: 4,
        classDays: [1, 2, 3, 4, 5],
        holidays: ['2026-06-03'],
      },
      [
        { name: 'UC 1 - Fundamentos', hours: 8 },
        { name: 'UC 2 - Prática Industrial', hours: 8 },
      ]
    );

    expect(detailed.modules).toHaveLength(2);
    expect(detailed.modules[0]).toEqual({
      moduleName: 'UC 1 - Fundamentos',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      classDates: ['2026-06-01', '2026-06-02'],
    });
    // Skips 2026-06-03 holiday
    expect(detailed.modules[1]).toEqual({
      moduleName: 'UC 2 - Prática Industrial',
      startDate: '2026-06-04',
      endDate: '2026-06-05',
      classDates: ['2026-06-04', '2026-06-05'],
    });
  });

  it('resolves effective hours per day and summarizes override counts', () => {
    expect(resolveEffectiveHoursPerDay({ aulasPerDay: 4, aulaDurationMinutes: 45 })).toBe(3);
    expect(resolveEffectiveHoursPerDay({ hoursPerDay: 6 })).toBe(6);
    expect(resolveEffectiveHoursPerDay({})).toBe(4);

    expect(
      countScheduleOverrides({
        '2026-06-04': { type: 'holiday' },
        '2026-06-06': { type: 'class' },
        '2026-06-10': { type: 'off-day' },
        '2026-06-13': { type: 'class' },
      })
    ).toEqual({ holidays: 1, offDays: 1, makeupClasses: 2 });
  });
});
