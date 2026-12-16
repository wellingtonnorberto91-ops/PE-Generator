import { AppIcon } from '../components/ui/AppIcon';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { useState, useEffect, useCallback } from 'react';
import { Dropzone } from '../components/ui/Dropzone';
import { extractDataFromFile } from '../features/ai-core/gemini';
import { 
  Calendar as CalendarIcon, 
  Plus, 
  Sparkles, 
  Loader2, 
  ChevronLeft, 
  ChevronRight, 
  Info, 
  AlertCircle
} from 'lucide-react';
import { db, isFirestoreReady } from '../firebase/config';
import { collection, addDoc, deleteDoc, doc, orderBy } from 'firebase/firestore';
import { useAuthAccess } from '../hooks/useAdmin';
import { fetchScopedDocs, withOwnerMetadata } from '../services/firestoreAccess';
import { enforceContentSafety } from '../services/contentModeration';
import { showToast } from '../components/ui/toastBus';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  startOfWeek, 
  endOfWeek, 
  addMonths, 
  subMonths, 
  parseISO,
  isToday,
  addWeeks,
  subWeeks,
  getYear,
  getMonth,
  setMonth
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

import type { Holiday, CalendarNote as Note } from '../types';

export function Calendars() {
  const access = useAuthAccess();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  // Navigation and View states
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<'week' | 'month' | 'semester'>('month');

  // Modal states for clicking dates
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDayStr, setSelectedDayStr] = useState<string>('');
  const [modalType, setModalType] = useState<'holiday' | 'note'>('note');
  const [modalDesc, setModalDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    if (access.loading) return;
    try {
      const [holidaysData, notesData] = await Promise.all([
        fetchScopedDocs<Omit<Holiday, 'id'>>('calendars', access, [orderBy('date', 'asc')]),
        fetchScopedDocs<Omit<Note, 'id'>>('calendar_notes', access, [orderBy('date', 'asc')]),
      ]);
      setHolidays(holidaysData);
      setNotes(notesData);
    } catch (error) {
      console.error("Erro ao buscar dados do calendário", error);
    } finally {
      setFetching(false);
    }
  }, [access]);

  useEffect(() => {
    if (access.loading) return;
    let active = true;
    const load = async () => {
      try {
        const [holidaysData, notesData] = await Promise.all([
          fetchScopedDocs<Omit<Holiday, 'id'>>('calendars', access, [orderBy('date', 'asc')]),
          fetchScopedDocs<Omit<Note, 'id'>>('calendar_notes', access, [orderBy('date', 'asc')]),
        ]);
        if (!active) return;
        setHolidays(holidaysData);
        setNotes(notesData);
      } catch (error) {
        console.error("Erro ao buscar dados do calendário", error);
      } finally {
        if (active) setFetching(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [access]);

  const handleFileUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    setLoading(true);
    try {
      const data = await extractDataFromFile(file, 'CALENDAR');
      if (data && data.holidays && Array.isArray(data.holidays)) {
        const newHolidays = data.holidays.filter((h) => h.date && h.description);
        if (!isFirestoreReady() || !db) {
          alert('Modo local sem Firebase configurado: configure o .env para salvar feriados.');
          return;
        }
        for (const holiday of newHolidays) {
          await addDoc(
            collection(db, 'calendars'),
            withOwnerMetadata({ date: holiday.date, description: holiday.description }, access)
          );
        }
        await fetchData();
        alert(`${newHolidays.length} feriados importados com sucesso!`);
      } else {
        alert("A IA não conseguiu encontrar feriados válidos no documento.");
      }
    } catch (error: unknown) {
      const err = error as Error;
      alert(err.message || "Erro ao processar o arquivo.");
    } finally {
      setLoading(false);
    }
  };



  const handleDayClick = (day: Date) => {
    const dayStr = format(day, 'yyyy-MM-dd');
    setSelectedDayStr(dayStr);
    
    const existingHoliday = holidays.find(h => h.date === dayStr);
    const existingNote = notes.find(n => n.date === dayStr);
    
    if (existingHoliday) {
      setModalType('holiday');
      setModalDesc(existingHoliday.description);
    } else if (existingNote) {
      setModalType('note');
      setModalDesc(existingNote.description);
    } else {
      setModalType('note');
      setModalDesc('');
    }
    
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!selectedDayStr) return;
    if (!isFirestoreReady() || !db) {
      alert('Modo local sem Firebase configurado.');
      return;
    }
    const safetyCheck = await enforceContentSafety({
      payload: { selectedDayStr, modalType, modalDesc },
      source: 'Calendário Escolar (Calendars)',
      access: {
        uid: access.uid,
        email: access.email,
        name: access.profile?.name,
        isAdmin: access.isAdmin,
        isSuperAdmin: access.isSuperAdmin,
      },
    });
    if (!safetyCheck.allowed) {
      showToast(
        safetyCheck.suspended
          ? 'Conteúdo malicioso detectado pela Sentinela. Seu perfil foi suspenso para análise.'
          : `Conteúdo bloqueado pela Sentinela: ${safetyCheck.finding.reason}`,
        'error'
      );
      if (safetyCheck.suspended) {
        window.location.assign('/login');
      }
      return;
    }
    setSaving(true);
    try {
      const existingHoliday = holidays.find(h => h.date === selectedDayStr);
      const existingNote = notes.find(n => n.date === selectedDayStr);

      if (!modalDesc.trim()) {
        if (existingHoliday?.id) {
          await deleteDoc(doc(db, 'calendars', existingHoliday.id));
        }
        if (existingNote?.id) {
          await deleteDoc(doc(db, 'calendar_notes', existingNote.id));
        }
      } else {
        if (modalType === 'note') {
          if (existingHoliday?.id) {
            await deleteDoc(doc(db, 'calendars', existingHoliday.id));
          }
          if (existingNote?.id) {
            await deleteDoc(doc(db, 'calendar_notes', existingNote.id));
          }
          await addDoc(
            collection(db, 'calendar_notes'),
            withOwnerMetadata({ date: selectedDayStr, description: modalDesc.trim() }, access)
          );
        } else {
          if (existingNote?.id) {
            await deleteDoc(doc(db, 'calendar_notes', existingNote.id));
          }
          if (existingHoliday?.id) {
            await deleteDoc(doc(db, 'calendars', existingHoliday.id));
          }
          await addDoc(
            collection(db, 'calendars'),
            withOwnerMetadata({ date: selectedDayStr, description: modalDesc.trim() }, access)
          );
        }
      }
      await fetchData();
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erro ao salvar", error);
      alert("Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModal = async () => {
    if (!selectedDayStr) return;
    if (!isFirestoreReady() || !db) return;
    const existingHoliday = holidays.find(h => h.date === selectedDayStr);
    const existingNote = notes.find(n => n.date === selectedDayStr);
    
    if (!confirm('Tem certeza que deseja excluir esta anotação/feriado?')) return;
    
    setSaving(true);
    try {
      if (existingHoliday?.id) {
        await deleteDoc(doc(db, 'calendars', existingHoliday.id));
      }
      if (existingNote?.id) {
        await deleteDoc(doc(db, 'calendar_notes', existingNote.id));
      }
      await fetchData();
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erro ao excluir", error);
      alert("Erro ao excluir.");
    } finally {
      setSaving(false);
    }
  };

  // Navigation handlers
  const handlePrev = () => {
    if (viewMode === 'month') {
      setCurrentDate(subMonths(currentDate, 1));
    } else if (viewMode === 'week') {
      setCurrentDate(subWeeks(currentDate, 1));
    } else {
      setCurrentDate(subMonths(currentDate, 6));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setCurrentDate(addMonths(currentDate, 1));
    } else if (viewMode === 'week') {
      setCurrentDate(addWeeks(currentDate, 1));
    } else {
      setCurrentDate(addMonths(currentDate, 6));
    }
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const handleSelectSemester = (sem: 1 | 2) => {
    const targetMonth = sem === 1 ? 0 : 6;
    setCurrentDate(setMonth(currentDate, targetMonth));
  };

  // Rendering month days helper
  const renderMonthDays = (date: Date) => {
    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(monthStart);
    const startOfWeekDay = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endOfWeekDay = endOfWeek(monthEnd, { weekStartsOn: 0 });
    const days = eachDayOfInterval({ start: startOfWeekDay, end: endOfWeekDay });

    return (
      <div className="grid grid-cols-7 gap-1">
        {days.map((day: Date) => {
          const dayStr = format(day, 'yyyy-MM-dd');
          const isCurrentMonth = getMonth(day) === getMonth(date);
          const dayHoliday = holidays.find(h => h.date === dayStr);
          const dayNote = notes.find(n => n.date === dayStr);
          const isDayToday = isToday(day);

          let cellStyle = 'bg-industrial-900/40 hover:bg-industrial-800 text-slate-350 border-industrial-800';
          if (!isCurrentMonth) {
            cellStyle = 'text-slate-650 opacity-25 hover:bg-transparent cursor-default pointer-events-none';
          } else if (dayHoliday) {
            cellStyle = 'bg-amber-500/10 hover:bg-amber-500/20 text-tertiary border-amber-500/35 font-bold';
          } else if (dayNote) {
            cellStyle = 'bg-accent/10 hover:bg-accent/20 text-accent border-accent/30 font-bold';
          } else if (isDayToday) {
            cellStyle = 'bg-industrial-800 border-primary text-primary font-bold shadow-xs';
          }

          return (
            <div
              key={dayStr}
              onClick={() => isCurrentMonth && handleDayClick(day)}
              className={`min-h-[72px] p-2 border rounded-md transition-all cursor-pointer flex flex-col justify-between group ${cellStyle}`}
            >
              <div className="flex justify-between items-center">
                <span className={`text-xs font-mono ${isDayToday && isCurrentMonth ? 'text-primary' : ''}`}>
                  {format(day, 'd')}
                </span>
                {isDayToday && isCurrentMonth && (
                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                )}
              </div>
              <div className="space-y-1 mt-1 overflow-hidden select-none">
                {isCurrentMonth && dayHoliday && (
                  <div className="text-[9px] bg-amber-500/20 text-tertiary px-1 py-0.5 rounded truncate leading-tight" title={dayHoliday.description}>
                    Feriado: {dayHoliday.description}
                  </div>
                )}
                {isCurrentMonth && dayNote && (
                  <div className="text-[9px] bg-accent/25 text-accent px-1 py-0.5 rounded truncate leading-tight" title={dayNote.description}>
                    Obs: {dayNote.description}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Determine period text for header
  const getHeaderPeriodText = () => {
    if (viewMode === 'month') {
      return format(currentDate, 'MMMM yyyy', { locale: ptBR });
    } else if (viewMode === 'week') {
      const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
      const weekEnd = endOfWeek(weekStart, { weekStartsOn: 0 });
      return `${format(weekStart, 'dd/MM/yyyy')} a ${format(weekEnd, 'dd/MM/yyyy')}`;
    } else {
      const year = getYear(currentDate);
      const sem = getMonth(currentDate) < 6 ? '1º Semestre' : '2º Semestre';
      return `${sem} (${year})`;
    }
  };

  return (
    <div className="space-y-space-lg animate-in fade-in duration-300">
      {/* Executive Header — Google Stitch Pattern */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md bg-surface-container-lowest p-space-lg rounded-xl shadow-sm">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-sm">
            <span className="px-2.5 py-0.5 rounded bg-primary-fixed text-primary font-label-sm uppercase tracking-wider flex items-center gap-1">
              <AppIcon name="verified" className="text-[0.875rem]" />
              Calendário Letivo Institucional
            </span>
            <span className="px-2.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              {holidays.length} Feriado(s) • {notes.length} Observação(ões)
            </span>
          </div>
          <h1 className="font-headline-lg text-on-surface tracking-tight">
            Calendário Escolar &amp; Feriados
          </h1>
          <p className="font-body-md text-secondary max-w-2xl">
            Configure o calendário da unidade letiva, visualize as observações pedagógicas e agende feriados ou recessos integrados ao motor logístico.
          </p>
        </div>

        {/* View mode selectors */}
        <div className="flex bg-surface-container-low p-1 rounded-lg self-start lg:self-auto">
          {(['week', 'month', 'semester'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-4 py-2 font-label-md rounded-lg transition-all cursor-pointer ${
                viewMode === mode
                  ? 'bg-inverse-surface text-inverse-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {mode === 'week' ? 'Semana' : mode === 'month' ? 'Mês' : 'Semestre'}
            </button>
          ))}
        </div>
      </section>

      {/* Main Calendar Card */}
      <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm space-y-6">
        
        {/* Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-industrial-700">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrev}
              className="p-2 bg-industrial-900 border border-industrial-700 hover:border-industrial-500 rounded-lg text-on-surface-variant hover:text-on-surface transition-all cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={handleToday}
              className="px-3 py-2 bg-industrial-900 border border-industrial-700 hover:border-industrial-500 rounded-lg text-xs font-bold text-on-surface-variant hover:text-on-surface transition-all cursor-pointer uppercase"
            >
              Hoje
            </button>
            <button
              onClick={handleNext}
              className="p-2 bg-industrial-900 border border-industrial-700 hover:border-industrial-500 rounded-lg text-on-surface-variant hover:text-on-surface transition-all cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>

            <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider ml-2 capitalize">
              {getHeaderPeriodText()}
            </h2>
          </div>

          {/* Special Semester selectors */}
          {viewMode === 'semester' && (
            <div className="flex bg-industrial-900 p-1 rounded-lg border border-industrial-700">
              <button
                onClick={() => handleSelectSemester(1)}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  getMonth(currentDate) < 6 
                    ? 'bg-industrial-700 text-on-surface shadow-sm' 
                    : 'text-slate-400 hover:text-on-surface'
                }`}
              >
                1º Semestre
              </button>
              <button
                onClick={() => handleSelectSemester(2)}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  getMonth(currentDate) >= 6 
                    ? 'bg-industrial-700 text-on-surface shadow-sm' 
                    : 'text-slate-400 hover:text-on-surface'
                }`}
              >
                2º Semestre
              </button>
            </div>
          )}

          {/* Quick Manual Add button */}
          <button
            onClick={() => handleDayClick(new Date())}
            className="bg-primary hover:bg-blue-600 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus size={14} /> Adicionar Manualmente
          </button>
        </div>

        {fetching ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="text-xs text-slate-500">Sincronizando calendário do Firestore...</p>
          </div>
        ) : (
          <>
            {/* VIEW: MONTH */}
            {viewMode === 'month' && (
              <div className="space-y-2">
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500 uppercase tracking-wider py-1">
                  <span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span>
                </div>
                {renderMonthDays(currentDate)}
              </div>
            )}

            {/* VIEW: WEEK */}
            {viewMode === 'week' && (
              <div className="grid grid-cols-1 md:grid-cols-7 gap-4">
                {eachDayOfInterval({
                  start: startOfWeek(currentDate, { weekStartsOn: 0 }),
                  end: endOfWeek(currentDate, { weekStartsOn: 0 })
                }).map((day: Date) => {
                  const dayStr = format(day, 'yyyy-MM-dd');
                  const isDayToday = isToday(day);
                  const dayHoliday = holidays.find(h => h.date === dayStr);
                  const dayNote = notes.find(n => n.date === dayStr);

                  return (
                    <div
                      key={dayStr}
                      onClick={() => handleDayClick(day)}
                      className={`bg-industrial-900/30 border p-4 rounded-xl cursor-pointer hover:border-industrial-500 transition-all flex flex-col justify-between h-44 group ${
                        isDayToday ? 'border-primary shadow-sm' : 'border-industrial-700'
                      }`}
                    >
                      <div>
                        <div className="flex justify-between items-center mb-3">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            {format(day, 'eee', { locale: ptBR })}
                          </span>
                          <span className={`text-sm font-bold font-mono ${isDayToday ? 'text-primary' : 'text-on-surface'}`}>
                            {format(day, 'dd')}
                          </span>
                        </div>

                        <div className="space-y-1.5 overflow-hidden">
                          {dayHoliday && (
                            <div className="text-[10px] font-medium px-2 py-1 rounded bg-amber-500/10 text-tertiary border border-amber-500/25 leading-normal line-clamp-3">
                              Feriado: {dayHoliday.description}
                            </div>
                          )}
                          {dayNote && (
                            <div className="text-[10px] font-medium px-2 py-1 rounded bg-accent/15 text-accent border border-accent/25 leading-normal line-clamp-3">
                              Obs: {dayNote.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-[9px] text-slate-500 text-right opacity-0 group-hover:opacity-100 transition-opacity mt-2">
                        Clique para editar
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VIEW: SEMESTER */}
            {viewMode === 'semester' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 6 }, (_, i) => {
                  const year = getYear(currentDate);
                  const startMonthIndex = getMonth(currentDate) < 6 ? 0 : 6;
                  const mDate = new Date(year, startMonthIndex + i, 1);
                  
                  const mStart = startOfMonth(mDate);
                  const mEnd = endOfMonth(mStart);
                  const mStartWeek = startOfWeek(mStart, { weekStartsOn: 0 });
                  const mEndWeek = endOfWeek(mEnd, { weekStartsOn: 0 });
                  const mDays = eachDayOfInterval({ start: mStartWeek, end: mEndWeek });

                  return (
                    <div key={mDate.toString()} className="bg-industrial-900/30 border border-industrial-700/80 rounded-xl p-4 shadow-sm space-y-3">
                      <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider text-center capitalize pb-2 border-b border-industrial-800">
                        {format(mDate, 'MMMM yyyy', { locale: ptBR })}
                      </h3>
                      <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                        <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {mDays.map((day: Date) => {
                          const dayStr = format(day, 'yyyy-MM-dd');
                          const isCurrentMonth = getMonth(day) === getMonth(mDate);
                          const dayHoliday = holidays.find(h => h.date === dayStr);
                          const dayNote = notes.find(n => n.date === dayStr);
                          const isDayToday = isToday(day);

                          let dayBg = 'hover:bg-industrial-800 text-slate-350';
                          if (!isCurrentMonth) {
                            dayBg = 'opacity-20 pointer-events-none text-slate-700';
                          } else if (dayHoliday) {
                            dayBg = 'bg-amber-500/10 text-tertiary border border-amber-500/25 font-bold';
                          } else if (dayNote) {
                            dayBg = 'bg-accent/10 text-accent border border-accent/20 font-bold';
                          } else if (isDayToday) {
                            dayBg = 'border border-primary text-primary font-bold';
                          }

                          return (
                            <button
                              key={dayStr}
                              disabled={!isCurrentMonth}
                              onClick={() => handleDayClick(day)}
                              className={`w-full aspect-square rounded-md flex items-center justify-center text-[10px] transition-colors cursor-pointer ${dayBg}`}
                              title={dayHoliday ? `Feriado: ${dayHoliday.description}` : dayNote ? `Obs: ${dayNote.description}` : undefined}
                            >
                              {format(day, 'd')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Legend Panel */}
        {!fetching && (
          <div className="flex flex-wrap items-center gap-6 text-[10px] border-t border-industrial-700 pt-4 text-slate-400">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-amber-500/10 border border-amber-500/35 rounded" />
              <span>Feriado / Recesso (Não letivo)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-accent/15 border border-accent/30 rounded" />
              <span>Observação Especial (Letivo normal)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 border border-primary rounded" />
              <span>Hoje (Dia Atual)</span>
            </div>
            <div className="ml-auto font-mono text-[9px] text-slate-500">
              * Clique em qualquer data útil para cadastrar observações ou recessos.
            </div>
          </div>
        )}
      </div>

      {/* Sentry AI File Import Zone */}
      <div className="bg-industrial-800 border border-industrial-700 rounded-xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 bg-accent/10 text-accent text-[10px] font-bold px-3 py-1 rounded-bl-lg flex items-center gap-1 border-b border-l border-accent/20 tracking-wider">
          <Sparkles size={12} /> SENTRY AI
        </div>
        
        <h2 className="text-base font-bold text-on-surface mb-4 flex items-center gap-2 uppercase tracking-wider">
          <CalendarIcon size={18} className="text-primary" />
          Upload do Calendário Escolar (PDF / Excel / CSV)
          <HelpTooltip
            placement="right"
            title="Onde enviar o Calendário Escolar"
            description="Arraste aqui o PDF ou planilha do Calendário Escolar oficial. A IA lê automaticamente feriados e recessos e bloqueia essas datas nos cronogramas das suas turmas."
            tip="Você também pode clicar diretamente em qualquer dia do calendário acima para adicionar feriados ou anotações manualmente."
          />
        </h2>
        
        {loading ? (
          <div className="h-44 border border-dashed border-primary/50 bg-primary/5 rounded-xl flex flex-col items-center justify-center p-6 space-y-3 animate-pulse">
            <Loader2 className="w-10 h-10 text-primary animate-spin" />
            <p className="text-on-surface text-xs font-bold">O Sentry AI está analisando o calendário escolar...</p>
            <p className="text-[10px] text-slate-500 text-center">Extraindo datas comemorativas, recessos e feriados. Aguarde.</p>
          </div>
        ) : (
          <Dropzone 
            onDrop={handleFileUpload} 
            accept={{
              'application/pdf': ['.pdf'],
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
              'text/csv': ['.csv']
            }} 
            label="Arraste o PDF ou Excel do Calendário Escolar Oficial para importar recessos via IA"
          />
        )}
      </div>

      {/* Modal Dialog for click on day */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-industrial-800 border border-industrial-700 rounded-xl max-w-md w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                  Detalhes do Dia
                </h3>
                <p className="text-xs text-primary font-mono mt-1">
                  {selectedDayStr ? format(parseISO(selectedDayStr), "dd 'de' MMMM 'de' yyyy", { locale: ptBR }) : ''}
                </p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-on-surface transition-colors p-1 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {/* Record type toggle */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Tipo de Registro</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setModalType('note')}
                    className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                      modalType === 'note'
                        ? 'bg-accent/10 border-accent text-accent'
                        : 'bg-industrial-900 border-industrial-700 text-slate-400 hover:text-on-surface'
                    }`}
                  >
                    Observação (Dia Letivo)
                  </button>
                  <button
                    onClick={() => setModalType('holiday')}
                    className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                      modalType === 'holiday'
                        ? 'bg-amber-500/10 border-amber-500/50 text-tertiary'
                        : 'bg-industrial-900 border-industrial-700 text-slate-400 hover:text-on-surface'
                    }`}
                  >
                    Feriado / Recesso
                  </button>
                </div>
              </div>

              {/* Description inputs */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Descrição / Nota</label>
                <textarea
                  value={modalDesc}
                  onChange={(e) => setModalDesc(e.target.value)}
                  placeholder={modalType === 'note' ? 'Ex: Feira de Ciências, Conselho de Classe, Reunião de Pais...' : 'Ex: Recesso Escolar, Feriado Estadual...'}
                  className="w-full bg-industrial-900 border border-industrial-700 text-on-surface rounded-lg p-3 text-xs outline-none focus:border-primary transition-all resize-none h-24"
                />
              </div>

              {/* Helper alert card */}
              <div className="flex gap-2.5 p-3 bg-industrial-900/60 rounded-lg border border-industrial-750 text-[11px] leading-relaxed">
                {modalType === 'note' ? (
                  <>
                    <Info size={16} className="text-accent shrink-0 mt-0.5" />
                    <p className="text-slate-400">
                      Esta <strong className="text-slate-350">Observação</strong> é apenas informativa no calendário. As aulas do cronograma ocorrerão normalmente neste dia.
                    </p>
                  </>
                ) : (
                  <>
                    <AlertCircle size={16} className="text-tertiary shrink-0 mt-0.5" />
                    <p className="text-slate-400">
                      Este <strong className="text-slate-350">Feriado/Recesso</strong> é não letivo. O motor de cronogramas pulará esta data ao planejar as aulas das turmas.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2 border-t border-industrial-800">
              {(holidays.some(h => h.date === selectedDayStr) || notes.some(n => n.date === selectedDayStr)) && (
                <button
                  onClick={handleDeleteModal}
                  disabled={saving}
                  className="px-4 py-2 bg-red-650/10 hover:bg-red-600/20 border border-red-500/35 text-primary rounded-lg text-xs font-bold cursor-pointer transition-all mr-auto"
                >
                  Excluir
                </button>
              )}
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-industrial-900 border border-industrial-700 hover:border-industrial-600 text-on-surface-variant rounded-lg text-xs font-bold cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-primary hover:bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3 h-3 animate-spin" />}
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

