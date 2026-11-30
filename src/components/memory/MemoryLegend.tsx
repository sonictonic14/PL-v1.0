import React from 'react';
import type { GenerativeMemoryData } from '../../memory/types';

interface MemoryLegendProps {
  data: GenerativeMemoryData;
}

const INK = '#141414';
const PAPER = '#F0EEE8';
const GRID = '#A8A497';

export const MemoryLegend: React.FC<MemoryLegendProps> = ({ data }) => {
  return (
    <section
      aria-label="How to read this memory"
      className="border-t border-[#141414] pt-4 pb-3"
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-y-4 xl:gap-y-0">
        {/* 1. Colour = app */}
        <div className="xl:pr-3 space-y-1.5">
          <div className="flex items-center gap-1.5 h-4">
            {data.apps.map((app) => (
              <span
                key={app.id}
                className="inline-block h-3.5 w-3.5"
                style={{ backgroundColor: app.colour }}
                title={app.name}
                aria-hidden="true"
              />
            ))}
          </div>
          <div className="text-[11px] font-bold text-[#141414]">Colour = app</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            {data.apps.map((a) => a.name).join(', ')}.
          </p>
        </div>

        {/* 2. Bar width */}
        <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
          <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true" className="block">
            <rect x="0.5" y="1.5" width="27" height="13" fill={PAPER} stroke={GRID} strokeWidth="1" />
            <rect x="1" y="3" width="9" height="3" fill={INK} />
            <rect x="1" y="7" width="18" height="3" fill={INK} />
            <rect x="1" y="11" width="24" height="3" fill={INK} />
          </svg>
          <div className="text-[11px] font-bold text-[#141414]">Bar width = count</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            How many times that hour, one cell per event up to six.
          </p>
        </div>

        {/* 3. Knot border */}
        <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
          <div className="flex items-center gap-2 h-4">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="1" y="1" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="2" />
            </svg>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="1" y="1" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="1.5" />
              <rect x="3.5" y="3.5" width="9" height="9" fill="none" stroke={INK} strokeWidth="1.2" />
            </svg>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="1" y="1" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="2" strokeDasharray="2 2" />
            </svg>
          </div>
          <div className="text-[11px] font-bold text-[#141414]">Knot border = evidence</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            Solid = the company&apos;s own guess; double = the company describes the mechanism; dotted = our hypothesis.
          </p>
        </div>

        {/* 4. Striped knot */}
        <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="block">
            <rect x="0" y="0" width="4" height="16" fill="#C0717A" />
            <rect x="4" y="0" width="4" height="16" fill="#C2703D" />
            <rect x="8" y="0" width="4" height="16" fill="#C0717A" />
            <rect x="12" y="0" width="4" height="16" fill="#C2703D" />
            <rect x="1" y="1" width="14" height="14" fill="none" stroke={INK} strokeWidth="1.5" strokeDasharray="2 2" />
          </svg>
          <div className="text-[11px] font-bold text-[#141414]">Striped knot = experiment</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            Cross-app experiment connecting two exports.
          </p>
        </div>

        {/* 5. Outcome lines */}
        <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
          <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true" className="block">
            <line x1="0" y1="5" x2="28" y2="5" stroke={INK} strokeWidth="2" />
            <line x1="0" y1="12" x2="28" y2="12" stroke={INK} strokeWidth="1.5" strokeDasharray="2 3" />
          </svg>
          <div className="text-[11px] font-bold text-[#141414]">Outcome lines</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            Solid = observed or documented; dotted = could happen.
          </p>
        </div>

        {/* 6. Dashed = cut */}
        <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
          <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true" className="block">
            <line x1="0" y1="8" x2="28" y2="8" stroke={INK} strokeWidth="2" strokeDasharray="5 3" />
          </svg>
          <div className="text-[11px] font-bold text-[#141414]">Dashed = cut</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            A setting you cut or a guess you marked wrong.
          </p>
        </div>

        {/* 7. Empty paper = no evidence */}
        <div className="xl:border-l border-[#C9C5B9] xl:pl-3 space-y-1.5">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="block">
            <rect x="0.5" y="0.5" width="15" height="15" fill={PAPER} stroke={GRID} strokeWidth="1" />
            <line x1="8" y1="0.5" x2="8" y2="15.5" stroke={GRID} strokeWidth="0.75" />
            <line x1="0.5" y1="8" x2="15.5" y2="8" stroke={GRID} strokeWidth="0.75" />
          </svg>
          <div className="text-[11px] font-bold text-[#141414]">Empty paper = no evidence</div>
          <p className="text-[10.5px] leading-snug text-[#3A3832]">
            Missing record or deleted history; never filled in.
          </p>
        </div>
      </div>
    </section>
  );
};
