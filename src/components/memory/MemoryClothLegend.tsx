import React from 'react';
import type { GenerativeMemoryData } from '../../memory/types';

interface MemoryClothLegendProps {
  data: GenerativeMemoryData;
}

const INK = '#141414';
const PAPER = '#F0EEE8';
const GRID = '#A8A497';

export const MemoryClothLegend: React.FC<MemoryClothLegendProps> = ({ data }) => {
  return (
    <section
      aria-label="How to read the cloth"
      className="border-t border-[#141414] pt-4 pb-3"
    >
      <div className="flex flex-col xl:flex-row xl:items-stretch gap-4 xl:gap-0">
        <div className="xl:w-[170px] xl:pr-4 shrink-0">
          <h2 className="font-sans text-[17px] font-bold leading-tight text-[#141414]">
            How to read the cloth
          </h2>
        </div>

        <div className="grid flex-1 grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-y-4 xl:gap-y-0">
          {/* 1. Colour = app */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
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
              Instagram, Google Maps, Claude.
            </p>
          </div>

          {/* 2. Solid bar = recorded */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
            <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true" className="block">
              <rect x="0.5" y="1.5" width="25" height="13" fill={PAPER} stroke={GRID} strokeWidth="1" />
              <rect x="1" y="4" width="18" height="4" fill={INK} />
              <rect x="1" y="10" width="10" height="4" fill={INK} />
            </svg>
            <div className="text-[11px] font-bold text-[#141414]">Solid bar = recorded</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              What your apps logged, one cell per event up to six.
            </p>
          </div>

          {/* 3. Checked block = a guess */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="block">
              <rect x="0" y="0" width="16" height="16" fill={PAPER} />
              <rect x="0" y="0" width="8" height="8" fill={INK} />
              <rect x="8" y="8" width="8" height="8" fill={INK} />
              <rect x="0.5" y="0.5" width="15" height="15" fill="none" stroke={INK} strokeWidth="1" />
            </svg>
            <div className="text-[11px] font-bold text-[#141414]">Checked block = a guess</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              Bigger means more records feed it.
            </p>
          </div>

          {/* 4. Border = evidence */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
            <div className="flex items-center gap-1.5 h-4">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="1" y="1" width="12" height="12" fill={PAPER} stroke={INK} strokeWidth="2" />
              </svg>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="0.75" y="0.75" width="12.5" height="12.5" fill={PAPER} stroke={INK} strokeWidth="1.2" />
                <rect x="3" y="3" width="8" height="8" fill="none" stroke={INK} strokeWidth="1.2" />
              </svg>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="1" y="1" width="12" height="12" fill={PAPER} stroke={INK} strokeWidth="2" strokeDasharray="2 2" />
              </svg>
            </div>
            <div className="text-[11px] font-bold text-[#141414]">Border = evidence</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              Company&apos;s guess, documented, our hypothesis.
            </p>
          </div>

          {/* 5. Weft = what feeds it */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
            <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true" className="block">
              <line x1="0" y1="8" x2="28" y2="8" stroke={INK} strokeWidth="2" />
              <rect x="5" y="4" width="8" height="8" fill="#C0717A" stroke={INK} strokeWidth="1" />
              <rect x="17" y="4" width="8" height="8" fill="#C2703D" stroke={INK} strokeWidth="1" />
            </svg>
            <div className="text-[11px] font-bold text-[#141414]">Weft = what feeds it</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              Knots mark each record used.
            </p>
          </div>

          {/* 6. Float = shaped */}
          <div className="xl:border-l border-[#C9C5B9] xl:px-3 space-y-1.5">
            <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true" className="block">
              <line x1="0" y1="5" x2="28" y2="5" stroke={INK} strokeWidth="3" />
              <line x1="0" y1="12" x2="28" y2="12" stroke={INK} strokeWidth="3" strokeDasharray="6 3" />
            </svg>
            <div className="text-[11px] font-bold text-[#141414]">Float = shaped</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              Solid: documented; dashed: could happen.
            </p>
          </div>

          {/* 7. Empty = no evidence */}
          <div className="xl:border-l border-[#C9C5B9] xl:pl-3 space-y-1.5">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="block">
              <rect x="0.5" y="0.5" width="15" height="15" fill={PAPER} stroke={GRID} strokeWidth="1" />
              <line x1="8" y1="0.5" x2="8" y2="15.5" stroke={GRID} strokeWidth="0.75" />
              <line x1="0.5" y1="8" x2="15.5" y2="8" stroke={GRID} strokeWidth="0.75" />
            </svg>
            <div className="text-[11px] font-bold text-[#141414]">Empty = no evidence</div>
            <p className="text-[10.5px] leading-snug text-[#3A3832]">
              Missing or cut by you.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
