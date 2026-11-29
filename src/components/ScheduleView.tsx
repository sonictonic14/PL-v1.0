import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { LoomBaseline, WeftConfig } from '../loom/types';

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
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCD8CE] pb-5">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A1917]">
            Weft Schedule &amp; Persona
          </h1>
          <p className="text-sm text-[#64615B]">
            Each row of the cloth is one hour of the week (168 rows total). Edit the baseline schedule below to reflect your own routine, then reweave.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetWeft}
            className="inline-flex items-center gap-1.5 border border-[#DCD8CE] bg-white px-3.5 py-2 text-xs font-medium text-[#64615B] hover:text-[#1A1917]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore baseline
          </button>
          <button
            type="button"
            onClick={onApplyAndReturn}
            className="bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
          >
            Reweave on loom
          </button>
        </div>
      </div>

      {/* Persona description input */}
      <div className="border border-[#DCD8CE] bg-white p-5 space-y-2">
        <label htmlFor="persona-input" className="block text-xs font-medium text-[#64615B]">
          Persona description
        </label>
        <input
          id="persona-input"
          type="text"
          value={weft.persona}
          onChange={(e) => onUpdateWeft({ ...weft, persona: e.target.value })}
          className="w-full max-w-2xl border border-[#DCD8CE] bg-[#FBFBF8] px-3 py-2 text-sm text-[#1A1917] focus:border-[#1E3A5F] focus:outline-none"
        />
      </div>

      {/* Weekday / Weekend hourly matrix */}
      <div className="border border-[#DCD8CE] bg-white">
        <div className="flex items-center justify-between border-b border-[#DCD8CE] bg-[#F4F2EC] px-5 py-3">
          <div className="flex items-center gap-2" role="tablist" aria-label="Schedule template">
            <button
              type="button"
              role="tab"
              aria-selected={templateTab === 'weekday'}
              onClick={() => setTemplateTab('weekday')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                templateTab === 'weekday'
                  ? 'bg-white text-[#1A1917] border border-[#DCD8CE]'
                  : 'text-[#64615B] hover:text-[#1A1917]'
              }`}
            >
              Weekday (Mon–Fri)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={templateTab === 'weekend'}
              onClick={() => setTemplateTab('weekend')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                templateTab === 'weekend'
                  ? 'bg-white text-[#1A1917] border border-[#DCD8CE]'
                  : 'text-[#64615B] hover:text-[#1A1917]'
              }`}
            >
              Weekend (Sat–Sun)
            </button>
          </div>
          <span className="font-mono text-xs text-[#64615B]">
            Click cells to toggle app use at each hour
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCD8CE] text-[#64615B]">
                <th className="px-4 py-2.5 text-left font-mono font-medium">Hour</th>
                {baseline.warp.map((app) => (
                  <th key={app.id} className="px-2.5 py-2.5 text-center font-medium whitespace-nowrap">
                    {app.app}
                  </th>
                ))}
                <th className="px-4 py-2.5 text-left font-medium">Activity note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE4]">
              {Array.from({ length: 24 }, (_, hour) => {
                const slot = slots.find((s) => s.hour === hour);
                return (
                  <tr key={hour} className={slot ? 'bg-[#FBFBF8]' : ''}>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#64615B]">
                      {String(hour).padStart(2, '0')}:00
                    </td>
                    {baseline.warp.map((app) => {
                      const active = slot?.apps.includes(app.id) ?? false;
                      return (
                        <td key={app.id} className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleSlotApp(hour, app.id)}
                            aria-label={`${templateTab} ${String(hour).padStart(2, '0')}:00 ${app.app}`}
                            aria-pressed={active}
                            className={`h-6 w-8 border text-[10px] font-mono transition-colors ${
                              active
                                ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                                : 'border-[#E2DFD7] bg-white text-[#C7C1B5] hover:border-[#9E9A92]'
                            }`}
                          >
                            {active ? 'ON' : '·'}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-4 py-1.5 text-[#64615B]">
                      {slot?.action ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Special Weekly Events */}
      <div className="border border-[#DCD8CE] bg-white p-5 space-y-3">
        <h2 className="font-serif text-xl font-semibold text-[#1A1917]">
          Weekly Turning-Point Events
        </h2>
        <div className="divide-y divide-[#ECEAE4] text-xs">
          {weft.events.map((ev, idx) => (
            <div key={idx} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono tabular-nums font-medium text-[#8C5A2B]">
                  ◆ {ev.day} {String(ev.hour).padStart(2, '0')}:00
                </span>
                <span className="text-[#1A1917]">{ev.action}</span>
              </div>
              <span className="font-mono text-[#64615B]">
                {ev.apps
                  .map((id) => baseline.warp.find((w) => w.id === id)?.app ?? id)
                  .join(' · ')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
