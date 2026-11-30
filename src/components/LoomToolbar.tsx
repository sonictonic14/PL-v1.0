import React from 'react';
import {
  DAY_START_HOUR,
  formatHour12,
  formatRowTime,
  HOURS_PER_DAY,
  TOTAL_ROWS,
} from '../loom/engine';

export type WeaveScope = 'day' | 'week';

interface LoomToolbarProps {
  scope: WeaveScope;
  wovenRows: number;
  isWeaving: boolean;
  days: string[];
  onChangeScope: (scope: WeaveScope) => void;
}

export const LoomToolbar: React.FC<LoomToolbarProps> = ({
  scope,
  wovenRows,
  isWeaving,
  days,
  onChangeScope,
}) => {
  const isDay = scope === 'day';

  let statusLine: string;
  if (isDay) {
    const isComplete = !isWeaving && wovenRows >= HOURS_PER_DAY;
    if (isComplete) {
      statusLine =
        'Monday is woven, 6 am to midnight. Switch views to weave it again. Nothing is collected from you.';
    } else {
      const currentHour = Math.max(
        DAY_START_HOUR,
        Math.min(HOURS_PER_DAY - 1, wovenRows > DAY_START_HOUR ? wovenRows - 1 : DAY_START_HOUR),
      );
      statusLine = `Weaving Monday, one row per hour. Now at ${formatHour12(currentHour)}.`;
    }
  } else {
    const isComplete = !isWeaving && wovenRows >= TOTAL_ROWS;
    if (isComplete) {
      statusLine =
        'The week is woven: 168 hours. Switch views to weave it again. Nothing is collected from you.';
    } else {
      const currentRow = Math.max(0, Math.min(TOTAL_ROWS - 1, wovenRows > 0 ? wovenRows - 1 : 0));
      const { day, hour } = formatRowTime(currentRow, days);
      statusLine = `Weaving the week, one row per hour. Now at ${day} ${formatHour12(hour)}.`;
    }
  }

  return (
    <div className="border-b border-[#141414] py-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="inline-flex shrink-0" role="group" aria-label="Time span">
          <button
            type="button"
            onClick={() => onChangeScope('day')}
            aria-pressed={scope === 'day'}
            className={`border border-[#141414] px-4 py-1.5 text-[13px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
              scope === 'day'
                ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
            }`}
          >
            Day
          </button>
          <button
            type="button"
            onClick={() => onChangeScope('week')}
            aria-pressed={scope === 'week'}
            className={`-ml-px border border-[#141414] px-4 py-1.5 text-[13px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
              scope === 'week'
                ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
            }`}
          >
            Week
          </button>
        </div>

        <div className="h-6 w-px bg-[#141414] shrink-0" aria-hidden="true" />

        <div className="text-[12.5px] leading-snug text-[#3A3832]" role="status" aria-live="polite">
          {statusLine}
        </div>
      </div>
    </div>
  );
};
