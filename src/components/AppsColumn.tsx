import React, { useMemo } from 'react';
import type { LoomBaseline } from '../loom/types';
import { computeAppDataCounts } from '../loom/engine';

interface AppsColumnProps {
  baseline: LoomBaseline;
  activeAppIds: string[];
  improveHealthAndActivity: boolean;
  onToggleApp: (appId: string) => void;
}

export const AppsColumn: React.FC<AppsColumnProps> = ({
  baseline,
  activeAppIds,
  improveHealthAndActivity,
  onToggleApp,
}) => {
  const activeSet = useMemo(() => new Set(activeAppIds), [activeAppIds]);
  const apps = useMemo(
    () => computeAppDataCounts(baseline, improveHealthAndActivity),
    [baseline, improveHealthAndActivity],
  );

  return (
    <section aria-label="Apps" className="flex flex-col">
      <h2 className="font-sans text-[20px] font-semibold leading-tight text-[#141414] mb-5">
        Apps
      </h2>

      <ul className="space-y-4">
        {apps.map((app) => {
          const isActive = activeSet.has(app.appId);
          return (
            <li key={app.appId}>
              <button
                type="button"
                onClick={() => onToggleApp(app.appId)}
                aria-pressed={isActive}
                title={
                  isActive
                    ? `Hide ${app.appName} threads from the pattern`
                    : `Show ${app.appName} threads on the pattern`
                }
                className={`group flex w-full items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                  isActive ? '' : 'opacity-45'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: app.color }}
                  className="mt-0.5 block h-4 w-4 shrink-0"
                />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span
                    className={`block text-[13.5px] font-bold leading-snug text-[#141414] group-hover:underline underline-offset-2 ${
                      isActive ? '' : 'line-through'
                    }`}
                  >
                    {app.appName}
                  </span>
                  <span className="block text-[11.5px] leading-snug text-[#141414] tabular-nums">
                    {app.countLine}
                  </span>
                  <span className="block text-[11.5px] leading-snug text-[#3A3832]">
                    {app.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
