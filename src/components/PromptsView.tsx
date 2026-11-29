import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { LoomBaseline } from '../loom/types';

interface PromptsViewProps {
  baseline: LoomBaseline;
  onRunPrompt: (input: string) => void;
}

export const PromptsView: React.FC<PromptsViewProps> = ({ baseline, onRunPrompt }) => {
  return (
    <section className="space-y-6">
      <div className="border-b border-[#DCD8CE] pb-5 space-y-2 max-w-2xl">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A1917]">
          Guided Readings &amp; Study Prompts
        </h1>
        <p className="text-sm leading-relaxed text-[#64615B]">
          Eight baseline scenarios examining single-app weaves, full-week inference, encrypted hollow threads, non-erasing cuts, non-ranking thread counts, retention toggles, and cross-cloth bridges.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {baseline.eval_prompts.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-4 border border-[#DCD8CE] bg-white p-5"
          >
            <div className="space-y-2">
              <div className="font-mono text-xs text-[#64615B]">{item.id}</div>
              <h2 className="font-serif text-xl font-semibold text-[#1A1917]">
                “{item.input}”
              </h2>
              <p className="text-xs leading-relaxed text-[#64615B]">
                {item.expect}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onRunPrompt(item.input)}
                className="inline-flex items-center gap-1.5 border border-[#1E3A5F] bg-[#FBFBF8] px-3.5 py-2 text-xs font-medium text-[#1E3A5F] transition-colors hover:bg-[#1E3A5F] hover:text-white"
              >
                Run on loom
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
