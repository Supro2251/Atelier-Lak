import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  SLOVAK_WEEKDAYS_SHORT,
  buildCalendarMonth,
  formatSlovakDate,
  getSlovakMonthName,
  getTodayIso,
} from '../utils/bookingValidation';

interface BookingCalendarProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  dateError?: string;
}

export function BookingCalendar({
  selectedDate,
  onSelectDate,
  dateError,
}: BookingCalendarProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDate = useMemo(() => {
    const base = selectedDate || todayIso;
    const [y, m] = base.split('-').map(Number);
    return { year: y, monthIndex: m - 1 };
  }, []);

  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.monthIndex);

  const todayYear = Number(todayIso.slice(0, 4));
  const todayMonth = Number(todayIso.slice(5, 7)) - 1;
  const canGoPrev =
    viewYear > todayYear || (viewYear === todayYear && viewMonth > todayMonth);

  const cells = useMemo(
    () => buildCalendarMonth(viewYear, viewMonth, todayIso),
    [viewYear, viewMonth, todayIso]
  );

  function handlePrevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <span id="calendar-heading" className="text-sm font-medium text-[#F4F3EF]">
          Dátum rezervácie <span className="text-[#D49A3A]">*</span>
        </span>
        {selectedDate && (
          <span className="text-xs text-[#D49A3A] font-medium">
            {formatSlovakDate(selectedDate, true)}
          </span>
        )}
      </div>

      <div
        role="group"
        aria-labelledby="calendar-heading"
        aria-describedby={dateError ? 'error-date' : undefined}
        className={`rounded-lg border bg-[#0E0E11] p-3 sm:p-4 ${
          dateError ? 'border-red-500/80' : 'border-[#26262C]'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={!canGoPrev}
            aria-label="Predošlý mesiac"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#26262C] text-[#E4E4E7] transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] disabled:opacity-35 disabled:hover:border-[#26262C] disabled:hover:text-[#E4E4E7] cursor-pointer disabled:cursor-not-allowed touch-manipulation"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="font-display text-sm font-semibold text-[#F4F3EF] tracking-tight sm:text-base">
            {getSlovakMonthName(viewMonth)} {viewYear}
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Ďalší mesiac"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#26262C] text-[#E4E4E7] transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] cursor-pointer touch-manipulation"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-2 text-center sm:gap-1.5">
          {SLOVAK_WEEKDAYS_SHORT.map((dayLabel, idx) => (
            <div
              key={dayLabel}
              className={`py-1 text-xs font-medium ${
                idx === 6 ? 'text-[#6D6D76]' : 'text-[#A7A7B0]'
              }`}
            >
              {dayLabel}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {cells.map((cell) => {
            const disabled = cell.isPast || cell.isClosed;
            const isSelected = cell.isoDate === selectedDate;

            return (
              <button
                key={cell.isoDate}
                type="button"
                disabled={disabled}
                onClick={() => onSelectDate(cell.isoDate)}
                aria-label={`${formatSlovakDate(cell.isoDate, true)}${
                  cell.isClosed ? ' (zatvorené)' : cell.isPast ? ' (minulý dátum)' : ''
                }`}
                aria-pressed={isSelected}
                className={[
                  'flex min-h-[44px] w-full items-center justify-center rounded-md text-sm tabular-nums transition-all duration-150 touch-manipulation',
                  isSelected
                    ? 'bg-[#D49A3A] font-semibold text-[#0A0A0B] cursor-pointer active:scale-[0.96]'
                    : disabled
                    ? 'text-[#4B4B53] line-through decoration-[#3A3A42] cursor-not-allowed'
                    : cell.inCurrentMonth
                    ? 'text-[#F4F3EF] hover:bg-[#1E1E24] hover:text-[#D49A3A] active:bg-[#2A2A33] active:scale-[0.96] cursor-pointer'
                    : 'text-[#6B6B74] hover:bg-[#18181C] hover:text-[#D4D4D8] active:bg-[#22222A] cursor-pointer',
                  cell.isToday && !isSelected ? 'ring-1 ring-[#D49A3A]/60' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-[#1F1F25] pt-3 text-xs text-[#91919B] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
          <span>Pondelok – Sobota otvorené</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span>Nedeľa zatvorené</span>
        </div>
      </div>

      {dateError && (
        <p id="error-date" className="mt-1.5 text-xs font-medium text-red-400">
          {dateError}
        </p>
      )}
    </div>
  );
}
