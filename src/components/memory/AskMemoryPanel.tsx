import React, { useEffect, useRef, useState } from 'react';
import type { MemoryChatMessage } from '../../memory/types';

interface AskMemoryPanelProps {
  messages: MemoryChatMessage[];
  isLoading: boolean;
  onAsk: (question: string) => void;
}

const EXAMPLE_QUESTIONS: readonly string[] = [
  'What have my apps guessed that I never told them?',
  'Which guesses have the weakest evidence?',
  'How could these guesses change what I see?',
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#141414]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const AskMemoryPanel: React.FC<AskMemoryPanelProps> = ({
  messages,
  isLoading,
  onAsk,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onAsk(trimmed);
  };

  return (
    <section aria-label="Ask Generative Memory" className="flex flex-col space-y-4">
      <div className="space-y-2">
        <h2 className="font-sans text-[22px] font-bold leading-tight text-[#141414]">
          Ask Generative Memory
        </h2>
        <p className="text-[12px] leading-relaxed text-[#3A3832]">
          Ask about the guesses shown here, their evidence, or what could change. Answers use only
          the visible records and verdicts.
        </p>
      </div>

      {messages.length > 0 && (
        <div
          className="space-y-3 border-t border-[#C9C5B9] pt-3 max-h-[340px] overflow-y-auto pr-1"
          aria-live="polite"
        >
          {messages.map((msg) => (
            <article key={msg.id} className="space-y-1">
              {msg.role === 'user' ? (
                <div className="border-b border-[#C9C5B9] pb-2">
                  <div className="text-[10.5px] font-bold text-[#141414]">You asked</div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#141414]">{msg.text}</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="whitespace-pre-line text-[12px] leading-relaxed text-[#141414]">
                    {renderFormattedText(msg.text)}
                  </div>
                  {msg.isError && (
                    <button
                      type="button"
                      onClick={() => {
                        const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                        if (lastUser) onAsk(lastUser.text);
                      }}
                      className="border border-[#141414] bg-[#E6E3DA] px-2.5 py-1 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
          {isLoading && (
            <div className="text-[12px] text-[#3A3832]">Reading the visible memory now.</div>
          )}
          <div ref={endRef} />
        </div>
      )}

      <div className="space-y-3 pt-1">
        <div className="space-y-1.5">
          <div className="text-[11px] text-[#3A3832]">Try an example</div>
          <div className="flex flex-col gap-1.5">
            {EXAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => onAsk(q)}
                className="w-full border border-[#141414] bg-[#E6E3DA] px-3 py-2 text-left text-[11.5px] leading-snug text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex items-stretch">
          <label htmlFor="ask-memory-input" className="sr-only">
            Ask about the guesses shown here
          </label>
          <input
            id="ask-memory-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Ask about any guess or signal"
            className="min-w-0 flex-1 border border-[#141414] bg-[#F0EEE8] px-3 py-2 text-[12px] text-[#141414] placeholder:text-[#6E6B62] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="-ml-px shrink-0 border border-[#141414] bg-[#141414] px-4 py-2 text-[12px] font-bold text-[#E6E3DA] hover:bg-[#3A3832] disabled:opacity-50"
          >
            Ask
          </button>
        </form>
      </div>
    </section>
  );
};
