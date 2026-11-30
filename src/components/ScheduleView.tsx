import React, { useState } from 'react';
import type { LoomBaseline, WeftConfig } from '../loom/types';
import { getOrderedWarp } from '../loom/engine';

interface ScheduleViewProps {
  baseline: LoomBaseline;
  weft: WeftConfig;
  onUpdateWeft: (next: WeftConfig) => void;
  onResetWeft: () => void;
  onApplyAndReturn: () => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  baseline,
  weft,
  onUpdateWeft,
  onResetWeft,
  onApplyAndReturn,
}) => {
  const [templateTab, setTemplateTab] = useState<'weekday' | 'weekend'>('weekday');
  const slots = weft.templates[templateTab];
  const orderedWarp = getOrderedWarp(baseline);

  const handleToggleSlotApp = (hour: number, appId: string) => {
    const existing = slots.find((s) => s.hour === hour);
    let nextSlots = [...slots];

    if (existing) {
      const has = existing.apps.includes(appId);
      const updatedApps = has
        ? existing.apps.filter((id) => id !== appId)
        : [...existing.apps, appId];
      if (updatedApps.length === 0) {
        nextSlots = nextSlots.filter((s) => s.hour !== hour);
      } else {
        nextSlots = nextSlots.map((s) =>
          s.hour === hour ? { ...s, apps: updatedApps } : s,
        );
      }
    } else {
      nextSlots.push({
        hour,
        apps: [appId],
        action: 'Custom app use',
      });
      nextSlots.sort((a, b) => a.hour - b.hour);
    }

    onUpdateWeft({
      ...weft,
      templates: {
        ...weft.templates,
        [templateTab]: nextSlots,
      },
    });
  };

  return (
    <section className="space-y-9 text-black">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl font-bold text-black">Weft Schedule and Persona</h2>
          <p className="text-sm text-black leading-relaxed">
            Each row of the cloth represents one hour of the week. Edit the baseline schedule below to match your own routine and return to the loom.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetWeft}
            className="border border-[#141414] bg-[#E6E3DA] px-4 py-2 text-xs font-normal text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
          >
            Restore baseline
          </button>
          <button
            type="button"
            onClick={onApplyAndReturn}
            className="border border-[#141414] bg-[#141414] px-4 py-2 text-xs font-bold text-[#E6E3DA] hover:bg-[#3A3832]"
          >
            Return to Pattern
          </button>
        </div>
      </div>

      {/* Persona description input */}
      <div className="space-y-2">
        <label htmlFor="persona-input" className="block text-xs font-bold text-black">
          Persona description
        </label>
        <input
          id="persona-input"
          type="text"
          value={weft.persona}
          onChange={(e) => onUpdateWeft({ ...weft, persona: e.target.value })}
          className="w-full max-w-2xl border border-[#141414] bg-[#F0EEE8] px-3 py-2 text-sm text-[#141414] focus:outline-2 focus:outline-offset-2 focus:outline-[#141414]"
        />
      </div>

      {/* Weekday / Weekend hourly matrix */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex" role="tablist" aria-label="Schedule template">
            <button
              type="button"
              role="tab"
              aria-selected={templateTab === 'weekday'}
              onClick={() => setTemplateTab('weekday')}
              className={`border border-[#141414] px-3.5 py-1.5 text-xs ${
                templateTab === 'weekday'
                  ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                  : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414] hover:text-[#E6E3DA]'
              }`}
            >
              Weekday
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={templateTab === 'weekend'}
              onClick={() => setTemplateTab('weekend')}
              className={`-ml-px border border-[#141414] px-3.5 py-1.5 text-xs ${
                templateTab === 'weekend'
                  ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                  : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414] hover:text-[#E6E3DA]'
              }`}
            >
              Weekend
            </button>
          </div>
          <p className="text-xs text-black">
            Select any cell in the table to include or remove an app at that hour.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="text-black">
                <th className="py-2.5 pr-4 text-left font-bold">Hour</th>
                {orderedWarp.map((app) => (
                  <th key={app.id} className="px-2 py-2.5 text-center font-bold whitespace-nowrap">
                    {app.app}
                  </th>
                ))}
                <th className="py-2.5 pl-4 text-left font-bold">Scheduled activity</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 24 }, (_, hour) => {
                const slot = slots.find((s) => s.hour === hour);
                return (
                  <tr key={hour}>
                    <td className="py-1.5 pr-4 tabular-nums text-black">
                      {String(hour).padStart(2, '0')}:00
                    </td>
                    {orderedWarp.map((app) => {
                      const active = slot?.apps.includes(app.id) ?? false;
                      return (
                        <td key={app.id} className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleSlotApp(hour, app.id)}
                            aria-label={`${templateTab} ${String(hour).padStart(2, '0')}:00 ${app.app}`}
                            aria-pressed={active}
                            className={`h-6 w-10 border border-[#141414] text-[11px] ${
                              active
                                ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                                : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414] hover:text-[#E6E3DA]'
                            }`}
                          >
                            {active ? 'On' : 'Off'}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-1.5 pl-4 text-black">
                      {slot?.action ?? 'No scheduled activity.'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weekly Events */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-black">Weekly Events</h3>
        <div className="space-y-3 text-xs">
          {weft.events.map((ev, idx) => (
            <div key={idx} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
              <div className="flex items-baseline gap-3">
                <span className="tabular-nums font-bold text-black">
                  {ev.day} {String(ev.hour).padStart(2, '0')}:00
                </span>
                <span className="text-black">{ev.action}.</span>
              </div>
              <span className="text-black">
                {ev.apps
                  .map((id) => baseline.warp.find((w) => w.id === id)?.app ?? id)
                  .join(', ')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
