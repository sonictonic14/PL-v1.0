import type {
  GenerativeMemoryData,
  MemoryInference,
  MemorySignal,
  OutcomeEvidence,
  VerdictValue,
} from './types';
import {
  getAppColour,
  getCrossAppColours,
  getEffectiveVerdict,
  getOrderedSignals,
  getSignalTotal,
  MEMORY_HOURS_PER_DAY,
} from './engine';

export type ShapedGroupLabel =
  | 'What you see'
  | "When you're reached"
  | "What you're sold"
  | 'Who can reach you';

export type EvidenceTagLabel = "Company's guess" | 'Documented' | 'Our hypothesis';

export interface InferenceMetadata {
  title: string;
  shapedGroup: ShapedGroupLabel;
  unknownSentence: string;
}

export const INFERENCE_METADATA: Record<string, InferenceMetadata> = {
  i09: {
    title: 'Feed ranking',
    shapedGroup: 'What you see',
    unknownSentence:
      'Whether you liked things for yourself, for work research, or to save for someone else.',
  },
  i11: {
    title: 'Learning from "see less"',
    shapedGroup: "What you're sold",
    unknownSentence: "Whether 'see less' changes the model or only that one ad slot.",
  },
  i10: {
    title: 'Come-back odds',
    shapedGroup: "When you're reached",
    unknownSentence: 'Whether Instagram computes this at all. It does not say.',
  },
  x03: {
    title: 'Same hours, two apps',
    shapedGroup: "When you're reached",
    unknownSentence:
      'Whether the overlap is distraction, research for your work, or chance.',
  },
  i01: {
    title: 'AI interests',
    shapedGroup: 'What you see',
    unknownSentence: 'Which of your actions produced each interest. Meta does not say.',
  },
  i12: {
    title: 'Training on your chats',
    shapedGroup: 'What you see',
    unknownSentence: "Whether your 'Help improve Claude' setting is on.",
  },
  i05: {
    title: 'New phone',
    shapedGroup: "What you're sold",
    unknownSentence:
      'Whether Meta saw the phone change itself or guessed it from network data.',
  },
  i06: {
    title: 'Engaged shopper',
    shapedGroup: "What you're sold",
    unknownSentence: 'Whether those purchases were for you.',
  },
  x01: {
    title: 'Phone switch',
    shapedGroup: "What you're sold",
    unknownSentence:
      "Whether Meta's category came from the phone change or from something else.",
  },
  i07: {
    title: '8,061 advertisers',
    shapedGroup: 'Who can reach you',
    unknownSentence: 'Which of these advertisers actually showed you an ad.',
  },
  i08: {
    title: 'Off-app purchases',
    shapedGroup: "What you're sold",
    unknownSentence: 'Which ads, if any, got the credit.',
  },
  i13: {
    title: 'Nothing disclosed',
    shapedGroup: 'What you see',
    unknownSentence: 'Whether Anthropic keeps guesses it does not export.',
  },
  // Sensitive inferences (hidden by default)
  i02: {
    title: 'Relationship status',
    shapedGroup: "What you're sold",
    unknownSentence: 'Whether those likes or saves reflect your own relationship status.',
  },
  i03: {
    title: 'Household income',
    shapedGroup: "What you're sold",
    unknownSentence: 'Whether your ZIP code reflects your actual household income.',
  },
  i04: {
    title: 'Where you live',
    shapedGroup: 'What you see',
    unknownSentence:
      "That you spent half the year in India, which does not appear in Meta's list.",
  },
  x02: {
    title: 'India to Bay Area',
    shapedGroup: 'What you see',
    unknownSentence: 'Why you moved or whether the change is permanent.',
  },
};

export const CLOTH_MECHANISM_ORDER: readonly string[] = [
  'ranking',
  'targeting',
  'retention',
  'timing',
  'personalisation',
  'classification',
  'matching',
  'attribution',
];

export const MECHANISM_PLAIN_SENTENCES: Record<string, string> = {
  ranking: 'Ranking: orders what appears first in your feed and search results.',
  recommendation: 'Recommendation: picks new accounts, posts, and topics to suggest.',
  targeting: 'Targeting: chooses which ads and offers are shown to you.',
  retention: 'Retention: estimates whether you will come back.',
  timing: 'Timing: chooses when to send notifications or prompts.',
  persuasion: 'Persuasion: chooses which framing or message might get a response.',
  personalisation: 'Personalisation: adjusts answers, feeds, and defaults to match your profile.',
  classification: 'Classification: places you into audience segments and categories.',
  matching: 'Matching: links your account to advertisers who uploaded a customer list.',
  attribution: 'Attribution: connects purchases on other sites back to ads you saw.',
};

export interface SignalWeeklyStats {
  signalId: string;
  appId: string;
  appName: string;
  name: string;
  colour: string;
  weeklyTotal: number;
  daysActive: number;
  summaryText: string;
}

export function computeSignalStats(
  data: GenerativeMemoryData,
  signal: MemorySignal,
): SignalWeeklyStats {
  const weeklyTotal = getSignalTotal(signal);
  const daysSet = new Set<number>();
  for (const [hourKey, count] of Object.entries(signal.hours)) {
    const h = Number(hourKey);
    if (Number.isFinite(h) && count > 0) {
      daysSet.add(Math.floor(h / MEMORY_HOURS_PER_DAY));
    }
  }
  const daysActive = daysSet.size;
  const app = data.apps.find((a) => a.id === signal.app);
  return {
    signalId: signal.id,
    appId: signal.app,
    appName: app?.name ?? signal.app,
    name: signal.name,
    colour: app?.colour ?? '#141414',
    weeklyTotal,
    daysActive,
    summaryText: `${weeklyTotal} this week, ${daysActive} of 7 days`,
  };
}

export function getMadeByLabel(inference: MemoryInference): string {
  if (inference.made_by === 'gemini') return "Gemini's hypothesis";
  if (inference.made_by === 'ours') return 'Our hypothesis';
  if (inference.app === 'instagram') return "Meta's guess";
  if (inference.app === 'claude') return "Anthropic's";
  if (inference.app === 'maps') return "Google's guess";
  return "Company's guess";
}

export function getEvidenceTagLabel(inference: MemoryInference): EvidenceTagLabel {
  if (inference.evidence === 'recorded') return "Company's guess";
  if (inference.evidence === 'documented') return 'Documented';
  return 'Our hypothesis';
}

export function formatOutcomeLabel(label: OutcomeEvidence): string {
  if (label === 'hypothetical') return 'could happen';
  return label;
}

export function getMechanismSentence(inference: MemoryInference, data: GenerativeMemoryData): string {
  const firstId = inference.mechanisms[0];
  if (!firstId) {
    return 'No mechanism disclosed in your export.';
  }
  if (MECHANISM_PLAIN_SENTENCES[firstId]) {
    return MECHANISM_PLAIN_SENTENCES[firstId];
  }
  const mech = data.mechanisms.find((m) => m.id === firstId);
  if (mech) {
    return `${mech.name}: ${mech.changes.toLowerCase()}.`;
  }
  return `${firstId}: mechanism listed in export.`;
}

export function getInferenceTitle(inference: MemoryInference): string {
  return INFERENCE_METADATA[inference.id]?.title ?? inference.id;
}

export function getInferenceUnknown(inference: MemoryInference): string {
  return (
    INFERENCE_METADATA[inference.id]?.unknownSentence ??
    'The export does not explain the context behind these records.'
  );
}

export function getInferenceShapedGroup(inference: MemoryInference): ShapedGroupLabel {
  return INFERENCE_METADATA[inference.id]?.shapedGroup ?? 'What you see';
}

export interface ClothBlockLayout {
  inference: MemoryInference;
  title: string;
  madeByLabel: string;
  evidenceTag: EvidenceTagLabel;
  shapedGroup: ShapedGroupLabel;
  unknownSentence: string;
  appLabel: string;
  primaryColour: string;
  secondaryColour?: string;
  isCross: boolean;
  y: number;
  height: number;
  midY: number;
  weight: number;
  showInBlockLabel: boolean;
  floatIsSolid: boolean;
  feedingSignalIds: string[];
  feedingColIndices: number[];
}

export const CLOTH_TOTAL_HEIGHT = 672; // 168 hours x 4px

export function computeClothBlocks(
  data: GenerativeMemoryData,
  showSensitive = false,
): ClothBlockLayout[] {
  const orderedSignals = getOrderedSignals(data);
  const signalColIndex = new Map(orderedSignals.map((s, idx) => [s.id, idx]));
  const appNameById = new Map(data.apps.map((a) => [a.id, a.name]));

  const visible = showSensitive
    ? [...data.inferences]
    : data.inferences.filter((inf) => !inf.sensitive);

  const mechRank = new Map<string, number>(
    CLOTH_MECHANISM_ORDER.map((id, idx) => [id, idx]),
  );

  // Preserve original relative order within each mechanism bucket
  const origIndex = new Map<string, number>(
    data.inferences.map((inf, idx) => [inf.id, idx]),
  );

  visible.sort((a, b) => {
    const ra = a.mechanisms[0] ? (mechRank.get(a.mechanisms[0]) ?? 98) : 99;
    const rb = b.mechanisms[0] ? (mechRank.get(b.mechanisms[0]) ?? 98) : 99;
    if (ra !== rb) return ra - rb;
    return (origIndex.get(a.id) ?? 0) - (origIndex.get(b.id) ?? 0);
  });

  const weights = visible.map((inf) => 1 + inf.fed_by.length);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  const blocks: ClothBlockLayout[] = [];
  let cursorY = 0;

  for (let i = 0; i < visible.length; i++) {
    const inf = visible[i];
    const weight = weights[i];
    const isLast = i === visible.length - 1;
    const rawH = Math.round((weight / totalWeight) * CLOTH_TOTAL_HEIGHT);
    const height = isLast ? Math.max(12, CLOTH_TOTAL_HEIGHT - cursorY) : Math.max(12, rawH);

    const isCross = inf.scope === 'cross';
    const [primaryColour, secondaryColour] = isCross
      ? getCrossAppColours(data, inf, data.inferences)
      : [getAppColour(data, inf.app), undefined];

    const feedingSignalIds = inf.fed_by
      .map(([sigId]) => sigId)
      .filter((sigId) => signalColIndex.has(sigId));

    const feedingColIndices = feedingSignalIds
      .map((sigId) => signalColIndex.get(sigId)!)
      .sort((a, b) => a - b);

    const floatIsSolid = inf.outcomes.some(
      ([, label]) => label === 'observed' || label === 'documented',
    );

    let appLabel = 'Cross-app';
    if (!isCross && inf.app) {
      appLabel = appNameById.get(inf.app) ?? inf.app;
    } else if (isCross) {
      const linkedApps = new Set<string>();
      for (const sigId of feedingSignalIds) {
        const sig = orderedSignals.find((s) => s.id === sigId);
        if (sig) linkedApps.add(appNameById.get(sig.app) ?? sig.app);
      }
      for (const linkId of inf.links ?? []) {
        const rec = data.records_outside_week.find((r) => r.id === linkId);
        if (rec) linkedApps.add(appNameById.get(rec.app) ?? rec.app);
        const linkedInf = data.inferences.find((item) => item.id === linkId);
        if (linkedInf?.app) linkedApps.add(appNameById.get(linkedInf.app) ?? linkedInf.app);
      }
      appLabel = Array.from(linkedApps).join(' and ') || 'Cross-app';
    }

    blocks.push({
      inference: inf,
      title: getInferenceTitle(inf),
      madeByLabel: getMadeByLabel(inf),
      evidenceTag: getEvidenceTagLabel(inf),
      shapedGroup: getInferenceShapedGroup(inf),
      unknownSentence: getInferenceUnknown(inf),
      appLabel,
      primaryColour,
      secondaryColour,
      isCross,
      y: cursorY,
      height,
      midY: cursorY + height / 2,
      weight,
      showInBlockLabel: height >= 24,
      floatIsSolid,
      feedingSignalIds,
      feedingColIndices,
    });

    cursorY += height;
  }

  return blocks;
}

export interface OverviewSummaryCounts {
  totalRecordsThisWeek: number;
  companiesOwnGuesses: number;
  documentedMechanisms: number;
  ourHypotheses: number;
  sensitiveHidden: number;
}

export function computeOverviewCounts(data: GenerativeMemoryData): OverviewSummaryCounts {
  const totalRecordsThisWeek = data.signals.reduce(
    (sum, sig) => sum + getSignalTotal(sig),
    0,
  );
  const visible = data.inferences.filter((inf) => !inf.sensitive);
  const sensitiveHidden = data.inferences.filter((inf) => inf.sensitive).length;
  const companiesOwnGuesses = visible.filter((inf) => inf.evidence === 'recorded').length;
  const documentedMechanisms = visible.filter((inf) => inf.evidence === 'documented').length;
  const ourHypotheses = visible.filter((inf) => inf.evidence === 'inferred').length;

  return {
    totalRecordsThisWeek,
    companiesOwnGuesses,
    documentedMechanisms,
    ourHypotheses,
    sensitiveHidden,
  };
}

export function buildAskMemoryPopupContext(params: {
  data: GenerativeMemoryData;
  visibleBlocks: ClothBlockLayout[];
  selectedBlock: ClothBlockLayout | null;
  savedVerdicts: Record<string, VerdictValue>;
}) {
  const { data, visibleBlocks, selectedBlock, savedVerdicts } = params;
  const signalMap = new Map(data.signals.map((s) => [s.id, s]));
  const recordMap = new Map(data.records_outside_week.map((r) => [r.id, r]));

  let currentBlockPayload: Record<string, unknown> | null = null;
  if (selectedBlock) {
    const inf = selectedBlock.inference;
    const verdict = getEffectiveVerdict(inf, savedVerdicts);
    const fedByDetailed = inf.fed_by.map(([sigId, ev]) => {
      const sig = signalMap.get(sigId);
      const stats = sig ? computeSignalStats(data, sig) : null;
      return {
        signal_id: sigId,
        name: stats?.name ?? sigId,
        app: stats?.appName ?? '',
        evidence: ev,
        weekly_total: stats?.weeklyTotal ?? 0,
        days_active: stats?.daysActive ?? 0,
        summary: stats?.summaryText ?? '',
      };
    });
    const linkedRecords = (inf.links ?? [])
      .map((linkId) => recordMap.get(linkId))
      .filter(Boolean)
      .map((rec) => ({ id: rec!.id, app: rec!.app, text: rec!.text }));

    currentBlockPayload = {
      id: inf.id,
      title: selectedBlock.title,
      app: selectedBlock.appLabel,
      scope: inf.scope,
      statement: inf.statement,
      evidence: inf.evidence,
      evidence_tag: selectedBlock.evidenceTag,
      made_by: inf.made_by,
      made_by_label: selectedBlock.madeByLabel,
      mechanism: getMechanismSentence(inf, data),
      fed_by: fedByDetailed,
      linked_records_outside_week: linkedRecords,
      outcomes: inf.outcomes.map(([text, label]) => ({
        text,
        label: formatOutcomeLabel(label),
      })),
      unknown: selectedBlock.unknownSentence,
      verdict: verdict ?? null,
      verdict_note: inf.verdict_note ?? null,
      contest_at_source: inf.contest_at_source,
    };
  }

  return {
    scope_mode: selectedBlock ? 'selected_block' : 'whole_memory',
    current_block: currentBlockPayload,
    visible_blocks: visibleBlocks.map((b) => ({
      id: b.inference.id,
      title: b.title,
      app: b.appLabel,
      made_by_label: b.madeByLabel,
      evidence_tag: b.evidenceTag,
      verdict: getEffectiveVerdict(b.inference, savedVerdicts),
    })),
    signals_weekly_summary: getOrderedSignals(data).map((sig) => {
      const s = computeSignalStats(data, sig);
      return {
        signal_id: s.signalId,
        app: s.appName,
        name: s.name,
        weekly_total: s.weeklyTotal,
        days_active: s.daysActive,
      };
    }),
    cuts: data.cuts,
    open_threads: data.open_threads,
  };
}
