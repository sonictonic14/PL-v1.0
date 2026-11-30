import React from 'react';
import type { LoomBaseline } from '../loom/types';

interface PromptsViewProps {
  baseline: LoomBaseline;
  onRunPrompt: (input: string) => void;
}

export const PromptsView: React.FC<PromptsViewProps> = ({ baseline, onRunPrompt }) => {
  return (
    <section className="space-y-9 text-black">
      <div className="space-y-2 max-w-2xl">
        <h2 className="text-2xl font-bold text-black">Study Prompts</h2>
        <p className="text-sm leading-relaxed text-black">
          Select any prompt below to ask the reading view about the current cloth without changing the weave.
        </p>
      </div>

      <div className="space-y-6">
        {baseline.eval_prompts.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-4 md:flex-row md:items-center"
          >
            <div className="space-y-1.5 max-w-2xl">
              <h3 className="text-base font-bold text-black">“{item.input}”</h3>
              <p className="text-xs leading-relaxed text-black">{item.expect}</p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => onRunPrompt(item.input)}
                className="border border-[#141414] bg-[#E6E3DA] px-4 py-2 text-xs font-normal text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] whitespace-nowrap"
              >
                Ask Pattern
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
