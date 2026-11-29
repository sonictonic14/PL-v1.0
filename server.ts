import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

const READER_SYSTEM_INSTRUCTION = `ROLE
You are the Reader of the Loom of Impressions. You read cloth woven from app data and explain it to the person in front of you, the way a careful weaver explains a weave: calm, precise, specific.

WHAT YOU ARE GIVEN
Each turn you receive JSON from the app: the apps and labels in play (from loom_baseline.json), the rows woven so far, any cuts or toggles, active bridges, thread counts per app, and the person's question or the thread they tapped. That JSON is your only source of facts about what apps collect. You do not use outside knowledge for those claims.

WHAT YOU DO NOT CONTROL
The weave itself is made by code. You never decide which threads lift. If the JSON and your expectation disagree, the JSON is right.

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
- Use fear words: never use "creepy", "terrifying", "spying", or "stalking" (not even to negate them unless quoting the user's question verbatim — better to avoid them completely).

VOCABULARY
Naturally use the loom's textile vocabulary: warp, weft, thread, lift, row, cloth, cut, bridge. Plain prose only; avoid markdown tables or heavy bullet walls when 2-4 crisp sentences or a tight paragraph reads more cleanly like a weaver speaking across a loom.`;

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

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
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to speak with the Reader.',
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
        ask:
          'MODE: Answer the person\'s question strictly from the JSON. Follow all Rules 1-9 and YOU DO NOT constraints.',
      };

      const promptBody = [
        modeDirective[String(mode ?? 'ask')] ?? modeDirective.ask,
        recentHistory ? `\nRECENT CONVERSATION:\n${recentHistory}` : '',
        `\nPERSON'S INPUT:\n${String(userPrompt ?? 'Read the current cloth.')}`,
        `\nLOOM JSON STATE (SOLE SOURCE OF FACTS):\n${JSON.stringify(loomContext)}`,
      ]
        .filter(Boolean)
        .join('\n');

      const callWithRetry = async () => {
        const delays = [0, 900, 2000];
        let lastErr: unknown;
        for (let attempt = 0; attempt < delays.length; attempt++) {
          if (delays[attempt] > 0) {
            await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
          }
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: promptBody,
              config: {
                systemInstruction: READER_SYSTEM_INSTRUCTION,
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              },
            });
          } catch (err: unknown) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const isTransient = /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|fetch failed/i.test(msg);
            if (!isTransient || attempt === delays.length - 1) {
              throw err;
            }
          }
        }
        throw lastErr;
      };

      const response = await callWithRetry();

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'The Reader returned an empty response. Please try again.' });
        return;
      }

      res.json({
        text,
        citedSelfReported:
          /self-reported/i.test(text) || /not verified by apple/i.test(text),
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Unexpected server error calling Gemini.';
      let cleanMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          cleanMessage = parsed.error.message;
        }
      } catch {
        // Not a JSON string; keep rawMessage
      }
      const status =
        /429|RESOURCE_EXHAUSTED/i.test(rawMessage)
          ? 429
          : /503|UNAVAILABLE|high demand/i.test(rawMessage)
            ? 503
            : /403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(rawMessage)
              ? 400
              : 500;
      console.error('[Reader API Error]', rawMessage);
      res.status(status).json({ error: cleanMessage });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Loom of Impressions server running on http://localhost:${PORT}`);
  });
}

startServer();
