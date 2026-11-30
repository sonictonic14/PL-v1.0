import React from 'react';
import type { ClothState, LoomBaseline, ThreadState } from '../loom/types';
import { APP_COLORS, getOrderedWarp } from '../loom/engine';

interface WarpLabelsViewProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  currentRow: number;
  onStageCutFromCatalog: (appId: string, category: string) => void;
}

const STATE_LABELS: Record<ThreadState, string> = {
  tracked: 'Tracked',
  linked: 'Linked',
  not_linked: 'Not linked',
  on_device: 'On device',
  none: '—',
};

export const WarpLabelsView: React.FC<WarpLabelsViewProps> = ({
  baseline,
  cloth,
  currentRow,
  onStageCutFromCatalog,
}) => {
  const orderedWarp = getOrderedWarp(baseline);

  return (
    <section className="space-y-12 text-black">
      <div className="space-y-3 max-w-2xl">
        <h2 className="text-2xl font-bold text-black">Warp Labels and Thread Counts</h2>
        <p className="text-sm leading-relaxed text-black">
          The table below lists all seven apps in cloth order across the fourteen App Store privacy label categories retrieved on {baseline.meta.retrieved}.
        </p>
      </div>

      {/* Per-App Summary Counts */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="text-black">
              <th className="py-3 pr-4 font-bold">App</th>
              <th className="py-3 pr-4 font-bold">Information type</th>
              <th className="py-3 pr-4 font-bold text-right">Tracked</th>
              <th className="py-3 pr-4 font-bold text-right">Linked</th>
              <th className="py-3 pr-4 font-bold text-right">Not linked</th>
              <th className="py-3 pr-4 font-bold">On device or encrypted</th>
              <th className="py-3 pr-4 font-bold text-right">Woven lifts</th>
              <th className="py-3 font-bold">Source</th>
            </tr>
          </thead>
          <tbody>
            {cloth.summaries.map((s) => (
              <tr key={s.appId}>
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-2 font-bold text-black">
                    <span
                      className="inline-block h-3 w-3 shrink-0"
                      style={{ backgroundColor: APP_COLORS[s.appId] ?? '#000000' }}
                      aria-hidden="true"
                    />
                    <span>{s.appName}</span>
                  </div>
                  <div className="text-black">{s.owner}</div>
                </td>
                <td className="py-3 pr-4 text-black">{s.kindOfInformation}</td>
                <td className="py-3 pr-4 text-right tabular-nums font-bold text-black">
                  {s.trackedCategories.length}
                </td>
                <td className="py-3 pr-4 text-right tabular-nums font-bold text-black">
                  {s.linkedCategories.length}
                </td>
                <td className="py-3 pr-4 text-right tabular-nums font-bold text-black">
                  {s.notLinkedCategories.length}
                </td>
                <td className="py-3 pr-4 text-black">
                  {s.onDeviceEntries.length > 0 ? s.onDeviceEntries.join(', ') : 'None declared'}
                </td>
                <td className="py-3 pr-4 text-right tabular-nums text-black">
                  {s.totalLiftsWoven}
                </td>
                <td className="py-3">
                  <a
                    href={s.source}
                    target="_blank"
                    rel="noreferrer"
                    className="text-black underline underline-offset-4"
                  >
                    App Store label
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Full Warp Matrix */}
      <div className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-black">Warp Matrix</h2>
          <p className="text-xs text-black">
            Select any active cell below to stage a cut from {currentRow >= 168 ? 'Wed 00:00' : `row ${currentRow}`} onward.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="text-black">
                <th className="py-2.5 pr-4 text-left font-bold">
                  Data category
                </th>
                {orderedWarp.map((app) => (
                  <th key={app.id} className="px-2 py-2.5 text-center font-bold whitespace-nowrap">
                    {app.app}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {baseline.meta.categories.map((category) => (
                <tr key={category}>
                  <td className="py-2 pr-4 font-bold text-black whitespace-nowrap">
                    {category}
                  </td>
                  {orderedWarp.map((app) => {
                    const thread = cloth.warpThreads.find(
                      (t) => t.appId === app.id && t.category === category,
                    );
                    const state = thread?.state ?? 'none';
                    return (
                      <td key={`${app.id}-${category}`} className="px-2 py-1.5 text-center">
                        {state === 'none' ? (
                          <span className="text-black/45">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStageCutFromCatalog(app.id, category)}
                            title={`Stage a cut for ${app.app} ${category}.`}
                            className="border border-[#141414] bg-[#E6E3DA] px-2 py-1 text-[11px] font-normal text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] whitespace-nowrap"
                          >
                            {STATE_LABELS[state]}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Label Notes and Bridges */}
      <div className="grid grid-cols-1 gap-12 md:grid-cols-2">
        <div className="space-y-6">
          <h3 className="text-lg font-bold text-black">Label Notes</h3>
          <dl className="space-y-6 text-xs">
            {orderedWarp.map((app) => (
              <div key={app.id}>
                <dt className="font-bold text-black">
                  {app.app} ({app.owner})
                </dt>
                <dd className="mt-1 text-black leading-relaxed">
                  {app.notes.join(' ')}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="space-y-6">
          <h3 className="text-lg font-bold text-black">Cross-Cloth Bridges</h3>
          <dl className="space-y-6 text-xs">
            {baseline.bridges.map((b, idx) => (
              <div key={idx} className="space-y-1">
                <dt className="font-bold text-black">
                  {b.from.replace('_', ' ')} to {b.to.replace('_', ' ')}
                </dt>
                <dd className="text-black">{b.condition}.</dd>
                <dd className="text-black leading-relaxed">{b.effect}</dd>
                {b.note && <dd className="text-black leading-relaxed">{b.note}</dd>}
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
};
