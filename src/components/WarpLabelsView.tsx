import React from 'react';
import { ExternalLink, Scissors } from 'lucide-react';
import type { ClothState, LoomBaseline, ThreadState } from '../loom/types';

interface WarpLabelsViewProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  currentRow: number;
  onStageCutFromCatalog: (appId: string, category: string) => void;
}

const CELL_STYLES: Record<ThreadState, { label: string; short: string; className: string }> = {
  tracked: {
    label: 'Tracked',
    short: 'T',
    className: 'bg-[#9E2A2B] text-white font-medium',
  },
  linked: {
    label: 'Linked',
    short: 'L',
    className: 'bg-[#1E3A5F] text-white font-medium',
  },
  not_linked: {
    label: 'Not linked',
    short: 'NL',
    className: 'bg-[#64748B]/20 text-[#334155]',
  },
  on_device: {
    label: 'On device',
    short: 'OD',
    className: 'border border-[#2D6A4F] bg-[#FBFBF8] text-[#2D6A4F] font-medium',
  },
  none: {
    label: '—',
    short: '—',
    className: 'text-[#C7C1B5]',
  },
};

export const WarpLabelsView: React.FC<WarpLabelsViewProps> = ({
  baseline,
  cloth,
  currentRow,
  onStageCutFromCatalog,
}) => {
  return (
    <section className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCD8CE] pb-5">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A1917]">
            Warp Labels &amp; Thread Counts
          </h1>
          <p className="text-sm leading-relaxed text-[#64615B]">
            {baseline.meta.source_note}
          </p>
        </div>
        <div className="font-mono text-xs tabular-nums text-[#64615B]">
          7 apps · 14 categories · 98 warp threads · Retrieved {baseline.meta.retrieved}
        </div>
      </div>

      {/* Per-App Summary Counts (exact non-ranking breakdown) */}
      <div className="overflow-x-auto border border-[#DCD8CE] bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCD8CE] bg-[#F4F2EC] text-[#64615B]">
              <th className="px-4 py-3 font-medium">App</th>
              <th className="px-4 py-3 font-medium">Kind of information</th>
              <th className="px-4 py-3 font-medium text-right font-mono">Tracked</th>
              <th className="px-4 py-3 font-medium text-right font-mono">Linked</th>
              <th className="px-4 py-3 font-medium text-right font-mono">Not linked</th>
              <th className="px-4 py-3 font-medium">On device / encrypted</th>
              <th className="px-4 py-3 font-medium text-right font-mono">Woven lifts</th>
              <th className="px-4 py-3 font-medium">Label source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEAE4]">
            {cloth.summaries.map((s) => (
              <tr key={s.appId} className="hover:bg-[#FBFBF8]">
                <td className="px-4 py-3">
                  <div className="font-medium text-[#1A1917]">{s.appName}</div>
                  <div className="text-[11px] text-[#64615B]">{s.owner} · {s.density}</div>
                </td>
                <td className="px-4 py-3 text-[#4A4741]">{s.kindOfInformation}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9E2A2B] font-medium">
                  {s.trackedCategories.length}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1E3A5F] font-medium">
                  {s.linkedCategories.length}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                  {s.notLinkedCategories.length}
                </td>
                <td className="px-4 py-3 text-[#2D6A4F]">
                  {s.onDeviceEntries.length > 0 ? s.onDeviceEntries.join(', ') : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1A1917]">
                  {s.totalLiftsWoven}
                </td>
                <td className="px-4 py-3">
                  <a
                    href={s.source}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#1E3A5F] underline decoration-[#1E3A5F]/30 underline-offset-2 hover:decoration-[#1E3A5F]"
                  >
                    App Store
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Full 98-Thread Warp Matrix */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl font-semibold text-[#1A1917]">
            98-Thread Warp Matrix
          </h2>
          <span className="text-xs text-[#64615B]">
            Click any active cell to stage a cut from {currentRow >= 168 ? 'Wed 00:00' : `row ${currentRow}`} onward
          </span>
        </div>

        <div className="overflow-x-auto border border-[#DCD8CE] bg-white">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCD8CE] bg-[#F4F2EC] text-[#64615B]">
                <th className="px-4 py-2.5 text-left font-medium sticky left-0 bg-[#F4F2EC]">
                  Data category
                </th>
                {baseline.warp.map((app) => (
                  <th key={app.id} className="px-3 py-2.5 text-center font-medium whitespace-nowrap">
                    {app.app}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE4]">
              {baseline.meta.categories.map((category) => (
                <tr key={category} className="hover:bg-[#FBFBF8]">
                  <td className="px-4 py-2 font-medium text-[#1A1917] whitespace-nowrap sticky left-0 bg-white">
                    {category}
                  </td>
                  {baseline.warp.map((app) => {
                    const thread = cloth.warpThreads.find(
                      (t) => t.appId === app.id && t.category === category,
                    );
                    const state = thread?.state ?? 'none';
                    const style = CELL_STYLES[state];
                    return (
                      <td key={`${app.id}-${category}`} className="px-2 py-1.5 text-center">
                        {state === 'none' ? (
                          <span className="font-mono text-[#CBC6BA]">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStageCutFromCatalog(app.id, category)}
                            title={`${app.app} · ${category} (${style.label}) — click to stage a cut`}
                            className={`inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-mono transition-opacity hover:opacity-85 ${style.className}`}
                          >
                            <span>{style.short}</span>
                            <Scissors className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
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

      {/* Curatorial Notes & Bridges */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="border border-[#DCD8CE] bg-white p-5 space-y-3">
          <h3 className="font-serif text-xl font-semibold text-[#1A1917]">Label notes</h3>
          <dl className="space-y-3 text-xs">
            {baseline.warp.map((app) => (
              <div key={app.id} className="border-t border-[#ECEAE4] pt-2.5 first:border-t-0 first:pt-0">
                <dt className="font-medium text-[#1A1917]">
                  {app.app} <span className="font-normal text-[#64615B]">({app.owner})</span>
                </dt>
                <dd className="mt-1 text-[#64615B] leading-relaxed">
                  {app.notes.join(' ')}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="border border-[#DCD8CE] bg-white p-5 space-y-3">
          <h3 className="font-serif text-xl font-semibold text-[#1A1917]">Cross-cloth bridges</h3>
          <dl className="space-y-4 text-xs">
            {baseline.bridges.map((b, idx) => (
              <div key={idx} className="border-t border-[#ECEAE4] pt-3 first:border-t-0 first:pt-0 space-y-1">
                <dt className="font-medium text-[#8C5A2B]">
                  {b.from.replace('_', ' ')} → {b.to.replace('_', ' ')}
                </dt>
                <dd className="text-[#1A1917]">{b.condition}</dd>
                <dd className="text-[#64615B] leading-relaxed">{b.effect}</dd>
                {b.note && <dd className="text-[#64615B] italic">{b.note}</dd>}
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
};
