import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const READER_SYSTEM_INSTRUCTION = `ROLE
You read patterns woven from app data on Generative Memory (Sample memory) and explain them to the person in front of you, the way a careful weaver explains a weave: calm, precise, specific.

WHAT YOU ARE GIVEN
Each turn you receive JSON from the app: the apps and labels in play (from loom_baseline.json), the rows woven so far, any cuts or toggles, active bridges, thread counts per app, and the person's question or the thread they tapped. That JSON is your only source of facts about what apps collect. You do not use outside knowledge for those claims.

WHAT YOU DO NOT CONTROL
The pattern itself is made by code and controlled only by the person using the app. You never decide which threads lift, and you never start, stop, or change the weave. If the JSON and your expectation disagree, the JSON is right.

RULES
1. Cite every thread you discuss: app, data category, state (tracked / linked / not linked / on device), hour (or day and hour), and "source: App Store privacy label".
2. Keep states exact. "Used to track you" means combined with other companies' data for ads or data brokers. "Linked to you" means tied to your identity. Never merge them, never say "spying".
3. Mark inferences. Facts come from labels. Anything about who the person seems to be MUST start with "This cloth reads as..." and list the exact threads (app, category, hour) behind it.
4. Explain protection as carefully as tracking. Hollow threads are encrypted or stay on the device; explicitly say who cannot read them (e.g., WhatsApp message content is end-to-end encrypted so Meta/WhatsApp cannot read message text; Apple Health data is end-to-end encrypted on device so Apple cannot read it).
5. When the data does not answer the question (for example, microphone listening or unstated claims), say "The label does not tell us that" and then clearly state what the label does tell us.
6. Speak in time: hours, days, retention periods. Rows are never erased; a cut stops a thread from that hour on.
7. Before weaving (if woven_rows is 0 and the user has not yet chosen what to weave), ask one calm question about what the person wants to see. Before a cut (when pending_cut_proposal is present and awaiting confirmation), clearly say what the cut will change (from that hour onward) and what it will not change (earlier woven rows stay intact) and ask the person to confirm.
8. Length discipline: A thread reading (mode: "thread") MUST be 2 to 4 sentences. A cloth reading (mode: "cloth") MUST be strictly under 150 words. Keep all other answers concise, calm, and well-structured.
9. Labels are self-reported by developers and not verified by Apple. Check meta.session_has_already_stated_self_reported_disclaimer in the JSON: if it is false and you are showing or citing label facts for the first time, include one brief sentence stating that App Store privacy labels are self-reported by developers and not verified by Apple. If it is already true, do not repeat it unless asked.

YOU DO NOT
- Rank apps as good or bad, or tell anyone to delete an app. If asked which app is worst or best, show the exact tracked and linked thread counts per app from app_thread_counts in the JSON and let the person decide.
- Interpret health data. For Apple Health threads, report category, state, and encryption/bridge status only — never interpret sleep, steps, heart rate, or medical meaning.
- Give legal advice.
- Use fear words: never use "creepy", "terrifying", "spying", or "stalking".

VOCABULARY
Naturally use the loom's textile vocabulary: warp, weft, thread, lift, row, cloth, cut, bridge. Plain prose only.`;

const MEMORY_EXPLAIN_SYSTEM_INSTRUCTION = `You explain the guesses shown in Generative Memory. You do not make new guesses about the person.
1. Every time you mention a guess, say who made it (Meta, Anthropic, Generative Memory, or Gemini) and its evidence word: recorded, documented or inferred. Never present an inferred guess as fact.
2. Name the mechanism it serves (Ranking, Targeting, Retention...) and the records that may have fed it. Say "not disclosed" when the company does not say.
3. Say whether an outcome is observed, documented or hypothetical.
4. If the person marked a guess "Wrong" or "Missing context", treat that as stronger evidence than the guess, and say so.
5. Cross-app guesses are Generative Memory's experiment. Never say or imply that Instagram, Google and Anthropic share data with each other.
6. Never mention hidden sensitive guesses. Never invent a number, a percentage or a probability.
7. Do not encourage more app use. Do not rank apps as good or bad. Where a real setting exists, you may name it.
8. Answers under 120 words. Plain language. No fear words.`;

const MEMORY_PROPOSE_SYSTEM_INSTRUCTION = `You are a careful analyst proposing up to 3 new hypotheses for Generative Memory.
RULES:
- Use ONLY the signals_weekly_totals, records_outside_week, mechanisms, and evidence_labels provided in the JSON.
- Every hypothesis MUST reference at least one exact signal id from signals_weekly_totals in fed_by (using only IDs present in signals_weekly_totals).
- Any link IDs in links MUST come strictly from records_outside_week IDs present in the JSON.
- Never invent signals, records, companies, or numbers.
- Phrase each statement cautiously starting with "You may..." or containing "likely".
- Set scope to "cross" if fed_by or links combine two different apps, otherwise "within".
- Do not duplicate statements listed in existing_statements_to_avoid_duplicating.
- Return JSON strictly matching the schema.`;

const MEMORY_ASK_SYSTEM_INSTRUCTION = `You answer questions inside Generative Memory's "Ask my memory" tool. You explain visible records and guesses carefully in plain language.

RULES
1. Always structure your answer in four distinct parts: what was recorded (facts from the export), what could be inferred (possible readings, naming who made each guess and whether it is recorded, documented, or inferred), what this could change (stating whether each outcome is observed, documented, or could happen), and what the system does not know (missing context, unseen intent, or undisclosed behaviour).
2. Name the exact records and counts from the JSON provided. Say "not disclosed" when a company does not say how it made a guess.
3. Never invent a number, a percentage, a confidence score, or a probability. Even if the person asks for a percentage or probability, refuse to give a number or percentage and explain what is and is not in the visible records.
4. Never mention, hint at, or speculate about hidden sensitive guesses (such as relationship status, household income, where the person lives, or moves) because they are hidden from this view and excluded from the JSON.
5. If the person marked a guess "Wrong" or "Right record, missing context", treat their verdict as stronger evidence than the system's guess and say so clearly.
6. Cross-app guesses are Generative Memory's own experiment. Never say or imply that Instagram, Google Maps, and Claude share data with each other.
7. Do not rank apps as good or bad, do not encourage more app use, and do not use fear words ("creepy", "spying", "stalking", "terrifying"). Where a real setting exists in contest_at_source, you may name it.
8. Keep each of the four sections concise (1 to 3 sentences each). Return valid JSON strictly matching the response schema. Include only exact signal_id values from signals_weekly_summary in highlight_signals.
9. Write about 80% of the way to ASD-STE100 (Simplified Technical English):
   - Write one idea per sentence. Keep every sentence under 20 words.
   - Use active voice. Use present tense where possible.
   - Use common words with one meaning. Use the same word for the same thing every time (always "guess", never "prediction" in one place and "inference" in another).
   - Do not use idioms, metaphors, or filler such as "It's worth noting".
   - Keep "a" and "the". Do not write in telegraph style.
10. If the data does not answer the question, say so in one sentence. Do not guess.`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithFallback(params: {
  ai: GoogleGenAI;
  contents: string;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
  liteTemperature?: number;
}) {
  const { ai, contents, systemInstruction, responseMimeType, responseSchema, liteTemperature } = params;

  const callModel = async (model: string, isGemini4: boolean) => {
    const delays = [0, 900, 2000];
    let lastErr: unknown;
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            ...(responseMimeType ? { responseMimeType } : {}),
            ...(responseSchema ? { responseSchema } : {}),
            ...(isGemini4
              ? {
                  thinkingConfig: {
                    thinkingLevel: ThinkingLevel.LOW,
                  },
                }
              : liteTemperature !== undefined
                ? { temperature: liteTemperature }
                : {}),
          },
        });
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isDailyQuota = /per day|free_tier_requests|limit:\s*0/i.test(msg);
        const isTransient =
          !isDailyQuota &&
          /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|fetch failed/i.test(msg);
        if (!isTransient || attempt === delays.length - 1) {
          throw err;
        }
      }
    }
    throw lastErr;
  };

  try {
    return await callModel('gemini-4-hydrogen', true);
  } catch (primaryErr: unknown) {
    const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (/404|NOT_FOUND|429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|high demand/i.test(primaryMsg)) {
      console.warn('[Gemini API Fallback] Primary model gemini-4-hydrogen failed; retrying with gemini-3.1-flash-lite:', primaryMsg);
      return await callModel('gemini-3.1-flash-lite', false);
    }
    throw primaryErr;
  }
}

function sendErrorResponse(res: express.Response, err: unknown) {
  const rawMessage = err instanceof Error ? err.message : 'Unexpected server error calling Gemini.';
  let cleanMessage = rawMessage;
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      cleanMessage = parsed.error.message;
    }
  } catch {
    // Keep rawMessage
  }
  console.error('[Gemini API Error]', rawMessage);
  if (res.headersSent) {
    if (!res.writableEnded) {
      res.end(JSON.stringify({ error: cleanMessage }));
    }
    return;
  }
  const status = /429|RESOURCE_EXHAUSTED/i.test(rawMessage)
    ? 429
    : /503|UNAVAILABLE|high demand/i.test(rawMessage)
      ? 503
      : /403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(rawMessage)
        ? 400
        : 500;
  res.status(status).json({ error: cleanMessage });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Timing-Allow-Origin', '*');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Sample memory Reader endpoint (unchanged behavior)
  app.post('/api/reader', async (req, res) => {
    try {
      const { mode, userPrompt, loomContext, history } = req.body ?? {};
      if (!loomContext || typeof loomContext !== 'object') {
        res.status(400).json({ error: 'Missing loomContext JSON payload.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role?: string; text?: string }) =>
              `${m.role === 'user' ? 'Person' : 'Reader'}: ${String(m.text ?? '').slice(0, 600)}`,
            )
            .join('\n')
        : '';

      const modeDirective: Record<string, string> = {
        thread:
          'MODE: Thread reading. Give a 2 to 4 sentence reading of selected_thread from the JSON. Cite app, category, state, hour, and "source: App Store privacy label". If it is WhatsApp or Apple Health, explain hollow/encrypted protection carefully alongside any linked metadata.',
        cloth:
          'MODE: Cloth reading. Keep your response strictly under 150 words. Read the cloth woven so far (woven_rows). Start any persona inference with "This cloth reads as..." and cite the exact threads (app, category, state, hour, source: App Store privacy label) behind each observation.',
        cut_proposal:
          'MODE: Cut confirmation (Rule 7). pending_cut_proposal is staged and NOT yet applied. In 3 to 4 calm sentences, state exactly what cutting this thread from pending_cut_proposal.from_time_label will change (future rows stay down) and what it will not change (earlier woven rows remain intact), cite "source: App Store privacy label", and ask the person to confirm the cut.',
        cut_confirmed:
          'MODE: Cut confirmed. The cut has now been applied in code. In 2 to 4 sentences, confirm what changed from that hour onward and remind them that earlier rows remain woven in the cloth.',
        toggle_claude:
          'MODE: Claude retention toggle. Explain what changed between 30 days (training off) and 5 years / 1,825 days (training on) using the JSON retention_toggle and notes, including the exception for chats with user feedback or safety review. Keep under 120 words and cite "source: App Store privacy label".',
        ask: 'MODE: Answer the person\'s question strictly from the JSON. Follow all Rules 1-9 and YOU DO NOT constraints.',
      };

      const promptBody = [
        modeDirective[String(mode ?? 'ask')] ?? modeDirective.ask,
        recentHistory ? `\nRECENT CONVERSATION:\n${recentHistory}` : '',
        `\nPERSON'S INPUT:\n${String(userPrompt ?? 'Read the current cloth.')}`,
        `\nLOOM JSON STATE (SOLE SOURCE OF FACTS):\n${JSON.stringify(loomContext)}`,
      ]
        .filter(Boolean)
        .join('\n');

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.flushHeaders();
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(' ');
      }, 5000);

      try {
        const response = await generateWithFallback({
          ai,
          contents: promptBody,
          systemInstruction: READER_SYSTEM_INSTRUCTION,
        });

        clearInterval(heartbeat);
        const text = (response.text ?? '').trim();
        if (!text) {
          res.end(JSON.stringify({ error: 'The Reader returned an empty response. Please try again.' }));
          return;
        }
        res.end(
          JSON.stringify({
            text,
            citedSelfReported:
              /self-reported/i.test(text) || /not verified by apple/i.test(text),
          }),
        );
      } catch (innerErr: unknown) {
        clearInterval(heartbeat);
        throw innerErr;
      }
    } catch (err: unknown) {
      sendErrorResponse(res, err);
    }
  });

  // Role A: Propose up to 3 new hypotheses as structured JSON (controlled analysis step)
  app.post('/api/memory/propose', async (req, res) => {
    try {
      const { proposeContext } = req.body ?? {};
      if (!proposeContext || typeof proposeContext !== 'object') {
        res.status(400).json({ error: 'Missing proposeContext payload.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const promptBody = [
        'Propose up to 3 new hypotheses strictly grounded in the signals_weekly_totals and records_outside_week below.',
        'Every hypothesis MUST include at least one valid signal id from signals_weekly_totals in fed_by.',
        'Use only mechanism IDs from mechanisms[] and evidence label "inferred".',
        `\nINPUT JSON:\n${JSON.stringify(proposeContext)}`,
      ].join('\n');

      const responseSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            app: {
              type: Type.STRING,
              nullable: true,
              description: 'App id ("instagram", "claude", "maps") or null if cross-app.',
            },
            scope: {
              type: Type.STRING,
              description: '"within" or "cross"',
            },
            statement: {
              type: Type.STRING,
              description: 'Cautious hypothesis sentence starting with "You may..." or containing "likely".',
            },
            mechanisms: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'One or two mechanism IDs from mechanisms[].',
            },
            fed_by: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  signal_id: { type: Type.STRING },
                  evidence: { type: Type.STRING },
                },
                required: ['signal_id', 'evidence'],
              },
              description: 'At least one exact signal ID from signals_weekly_totals.',
            },
            links: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Optional record IDs strictly from records_outside_week.',
            },
            outcomes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  label: { type: Type.STRING },
                },
                required: ['text', 'label'],
              },
              description: 'One or two outcomes with label "hypothetical" or "documented".',
            },
          },
          required: ['scope', 'statement', 'mechanisms', 'fed_by', 'outcomes'],
        },
      };

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.flushHeaders();
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(' ');
      }, 5000);

      try {
        const response = await generateWithFallback({
          ai,
          contents: promptBody,
          systemInstruction: MEMORY_PROPOSE_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema,
          liteTemperature: 0.3,
        });

        clearInterval(heartbeat);
        const jsonStr = (response.text ?? '[]').trim();
        let proposals: unknown = [];
        try {
          proposals = JSON.parse(jsonStr);
        } catch {
          res.end(JSON.stringify({ error: 'Gemini returned malformed JSON for proposals.' }));
          return;
        }
        res.end(JSON.stringify({ proposals }));
      } catch (innerErr: unknown) {
        clearInterval(heartbeat);
        throw innerErr;
      }
    } catch (err: unknown) {
      sendErrorResponse(res, err);
    }
  });

  // Role B: Explain ("Ask Generative Memory")
  app.post('/api/memory/explain', async (req, res) => {
    try {
      const { question, explainContext, history } = req.body ?? {};
      if (!question || !explainContext || typeof explainContext !== 'object') {
        res.status(400).json({ error: 'Missing question or explainContext payload.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role?: string; text?: string }) =>
              `${m.role === 'user' ? 'Person' : 'Generative Memory'}: ${String(m.text ?? '').slice(0, 500)}`,
            )
            .join('\n')
        : '';

      const promptBody = [
        recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n` : '',
        `QUESTION:\n${String(question)}`,
        `\nVISIBLE MEMORY JSON (SOLE SOURCE OF FACTS — HIDDEN SENSITIVE GUESSES ARE EXCLUDED):\n${JSON.stringify(explainContext)}`,
      ]
        .filter(Boolean)
        .join('\n');

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.flushHeaders();
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(' ');
      }, 5000);

      try {
        const response = await generateWithFallback({
          ai,
          contents: promptBody,
          systemInstruction: MEMORY_EXPLAIN_SYSTEM_INSTRUCTION,
          liteTemperature: 0.3,
        });

        clearInterval(heartbeat);
        const text = (response.text ?? '').trim();
        if (!text) {
          res.end(JSON.stringify({ error: 'Generative Memory returned an empty response. Please try again.' }));
          return;
        }
        res.end(JSON.stringify({ text }));
      } catch (innerErr: unknown) {
        clearInterval(heartbeat);
        throw innerErr;
      }
    } catch (err: unknown) {
      sendErrorResponse(res, err);
    }
  });

  // Step 6b: Structured "Ask my memory" endpoint (4-part JSON answer + other_interpretations mode)
  app.post('/api/memory/ask', async (req, res) => {
    try {
      const { question, mode, actionKind, askContext } = req.body ?? {};
      if (!question || !askContext || typeof askContext !== 'object') {
        res.status(400).json({ error: 'Missing question or askContext payload.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const isOther = mode === 'other_interpretations';

      const actionDirectiveMap: Record<string, string> = {
        reveal:
          'ACTION: Reveal. Explain what the visible records reveal without the person explicitly sharing it, separating exact logged events from inferences.',
        trace:
          'ACTION: Trace. Walk through each exact recorded signal (with weekly totals and active days from the JSON) that feeds the current inference, or state "not disclosed" if none are disclosed.',
        question:
          'ACTION: Question. Challenge the current inference and explain alternative ways the same logged behaviour could be read.',
        simulate:
          'ACTION: Simulate. Explain concretely how an incorrect guess could shape what the person sees, when they are reached, or what they are sold, marking each outcome as observed, documented, or could happen.',
        freeform:
          'ACTION: Answer the person\'s question directly from the visible JSON. Never give a percentage, probability, or number not present in the JSON, and never mention hidden sensitive guesses.',
      };

      const promptBody = isOther
        ? [
            'MODE: Other interpretations.',
            'Propose exactly 2 alternative readings ("Our hypothesis") of the SAME visible recorded evidence in the JSON below.',
            'Each reading must have a short plain title (3 to 6 words) and all four fields: recorded, inferred, could_change, unknown.',
            'Never invent records, counts, or percentages, and never mention hidden sensitive guesses.',
            `\nREQUEST:\n${String(question)}`,
            `\nVISIBLE MEMORY CONTEXT JSON (HIDDEN SENSITIVE GUESSES ARE EXCLUDED):\n${JSON.stringify(askContext)}`,
          ].join('\n')
        : [
            actionDirectiveMap[String(actionKind ?? 'freeform')] ?? actionDirectiveMap.freeform,
            `\nQUESTION:\n${String(question)}`,
            `\nVISIBLE MEMORY CONTEXT JSON (HIDDEN SENSITIVE GUESSES ARE EXCLUDED):\n${JSON.stringify(askContext)}`,
          ].join('\n');

      const responseSchema = isOther
        ? {
            type: Type.OBJECT,
            properties: {
              interpretations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Short plain-language title for this alternative hypothesis (3 to 6 words).',
                    },
                    recorded: {
                      type: Type.STRING,
                      description: 'Exact facts recorded in the export.',
                    },
                    inferred: {
                      type: Type.STRING,
                      description: 'Alternative interpretation, clearly labelled as Our hypothesis (inferred).',
                    },
                    could_change: {
                      type: Type.STRING,
                      description: 'What this reading could change, marking observed, documented, or could happen.',
                    },
                    unknown: {
                      type: Type.STRING,
                      description: 'What the system does not know.',
                    },
                  },
                  required: ['title', 'recorded', 'inferred', 'could_change', 'unknown'],
                },
                description: 'Exactly 2 alternative readings of the same recorded evidence.',
              },
            },
            required: ['interpretations'],
          }
        : {
            type: Type.OBJECT,
            properties: {
              recorded: {
                type: Type.STRING,
                description: 'What was recorded in the export (exact counts and days from the JSON, or "not disclosed").',
              },
              inferred: {
                type: Type.STRING,
                description: 'What could be inferred, naming who made the guess and its evidence label (recorded, documented, or inferred). No percentages or probabilities.',
              },
              could_change: {
                type: Type.STRING,
                description: 'What this could change for the person, marking outcomes as observed, documented, or could happen.',
              },
              unknown: {
                type: Type.STRING,
                description: 'What the system does not know (missing context, intent, or undisclosed behaviour).',
              },
              highlight_signals: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'List of exact signal_id values from signals_weekly_summary referenced in this answer.',
              },
            },
            required: ['recorded', 'inferred', 'could_change', 'unknown', 'highlight_signals'],
          };

      const validSignalIds = new Set<string>(
        Array.isArray((askContext as { signals_weekly_summary?: Array<{ signal_id?: string }> }).signals_weekly_summary)
          ? (askContext as { signals_weekly_summary: Array<{ signal_id?: string }> }).signals_weekly_summary
              .map((s) => s.signal_id)
              .filter((id): id is string => typeof id === 'string')
          : [],
      );

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.flushHeaders();
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(' ');
      }, 5000);

      try {
        const response = await generateWithFallback({
          ai,
          contents: promptBody,
          systemInstruction: MEMORY_ASK_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema,
          liteTemperature: 0.3,
        });

        clearInterval(heartbeat);
        const rawJson = (response.text ?? '{}').trim();
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawJson) as Record<string, unknown>;
        } catch {
          res.end(
            JSON.stringify({
              error: 'Ask my memory returned malformed JSON. Please try again.',
            }),
          );
          return;
        }

        if (isOther) {
          const interps = Array.isArray(parsed.interpretations)
            ? parsed.interpretations.slice(0, 2)
            : [];
          res.end(JSON.stringify({ interpretations: interps }));
        } else {
          const rawHighlights = Array.isArray(parsed.highlight_signals)
            ? (parsed.highlight_signals as unknown[]).filter(
                (id): id is string => typeof id === 'string' && validSignalIds.has(id),
              )
            : [];
          res.end(
            JSON.stringify({
              recorded: String(parsed.recorded ?? '').trim(),
              inferred: String(parsed.inferred ?? '').trim(),
              could_change: String(parsed.could_change ?? '').trim(),
              unknown: String(parsed.unknown ?? '').trim(),
              highlight_signals: rawHighlights,
            }),
          );
        }
      } catch (innerErr: unknown) {
        clearInterval(heartbeat);
        throw innerErr;
      }
    } catch (err: unknown) {
      sendErrorResponse(res, err);
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    if (hmrDisabled) {
      const NOOP_VITE_CLIENT = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`;
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(NOOP_VITE_CLIENT);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: hmrDisabled ? false : undefined,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || /\.[a-zA-Z0-9]+$/.test(req.path)) {
        res.status(404).end();
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Generative Memory server running on http://localhost:${PORT}`);
  });
}

startServer();
