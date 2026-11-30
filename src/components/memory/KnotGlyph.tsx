import React from 'react';
import type { InferenceEvidence, VerdictValue } from '../../memory/types';

interface KnotGlyphProps {
  colour: string;
  secondaryColour?: string;
  isCross: boolean;
  evidence: InferenceEvidence;
  isDraft?: boolean;
  verdict: VerdictValue | null;
  selected?: boolean;
}

const PAPER = '#F0EEE8';
const INK = '#141414';
const DRAFT_GREY = '#6E6B62';

export const KnotGlyph: React.FC<KnotGlyphProps> = ({
  colour,
  secondaryColour,
  isCross,
  evidence,
  isDraft = false,
  verdict,
  selected = false,
}) => {
  const cell = 8; // 5x5 grid inside 40x40 square
  const stripeW = 5; // 8 alternating vertical/diagonal stripes across 40px

  return (
    <div
      className={`relative shrink-0 w-[40px] h-[40px] ${
        selected ? 'outline-2 outline-offset-2 outline-[#141414]' : ''
      }`}
    >
      <svg
        width="40"
        height="40"
        viewBox="0 0 40 40"
        aria-hidden="true"
        className="block w-[40px] h-[40px]"
      >
        {/* Base pale paper */}
        <rect x="0" y="0" width="40" height="40" fill={PAPER} />

        {/* Fill pattern: cross-app alternating stripes OR single-app checkerboard */}
        {isCross ? (
          <>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <rect
                key={i}
                x={i * stripeW}
                y="0"
                width={stripeW}
                height="40"
                fill={i % 2 === 0 ? colour : secondaryColour ?? INK}
              />
            ))}
          </>
        ) : (
          <>
            {[0, 1, 2, 3, 4].map((r) =>
              [0, 1, 2, 3, 4].map((c) =>
                (r + c) % 2 === 0 ? (
                  <rect
                    key={`${r}-${c}`}
                    x={c * cell}
                    y={r * cell}
                    width={cell}
                    height={cell}
                    fill={colour}
                  />
                ) : null,
              ),
            )}
          </>
        )}

        {/* Evidence border */}
        {isDraft ? (
          <rect
            x="1"
            y="1"
            width="38"
            height="38"
            fill="none"
            stroke={DRAFT_GREY}
            strokeWidth="2"
            strokeDasharray="2 3"
          />
        ) : evidence === 'recorded' ? (
          <rect
            x="1"
            y="1"
            width="38"
            height="38"
            fill="none"
            stroke={INK}
            strokeWidth="2"
          />
        ) : evidence === 'documented' ? (
          <>
            <rect
              x="1"
              y="1"
              width="38"
              height="38"
              fill="none"
              stroke={INK}
              strokeWidth="2"
            />
            <rect
              x="4"
              y="4"
              width="32"
              height="32"
              fill="none"
              stroke={PAPER}
              strokeWidth="1.5"
            />
            <rect
              x="5.5"
              y="5.5"
              width="29"
              height="29"
              fill="none"
              stroke={INK}
              strokeWidth="1.5"
            />
          </>
        ) : (
          <rect
            x="1"
            y="1"
            width="38"
            height="38"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeDasharray="2 3"
          />
        )}

        {/* Verdict overlays (never deletes or hides the knot) */}
        {verdict === 'wrong' && (
          <>
            <line
              x1="3"
              y1="37"
              x2="37"
              y2="3"
              stroke={PAPER}
              strokeWidth="5"
            />
            <line
              x1="3"
              y1="37"
              x2="37"
              y2="3"
              stroke={INK}
              strokeWidth="2.5"
              strokeDasharray="5 3"
            />
          </>
        )}

        {verdict === 'matches' && (
          <g>
            <rect x="24" y="24" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="1" />
            <polyline
              points="27,31 30,34 35,27"
              fill="none"
              stroke={INK}
              strokeWidth="2"
              strokeLinecap="square"
            />
          </g>
        )}

        {verdict === 'cant_tell' && (
          <g>
            <rect x="24" y="24" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="1" />
            <text
              x="31"
              y="35"
              textAnchor="middle"
              fill={INK}
              fontSize="11"
              fontWeight="700"
              fontFamily='"IBM Plex Mono", monospace'
            >
              ?
            </text>
          </g>
        )}

        {verdict === 'missing_context' && (
          <g>
            <rect x="24" y="24" width="14" height="14" fill={PAPER} stroke={INK} strokeWidth="1" />
            <rect x="27.5" y="27.5" width="7" height="7" fill="none" stroke={INK} strokeWidth="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
};
