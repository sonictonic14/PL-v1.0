import type {
  GenerativeMemoryData,
  MemoryApp,
  MemoryInference,
  MemoryMechanism,
  MemorySignal,
  OutcomeEvidence,
  VerdictValue,
} from './types';

export const MEMORY_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const MEMORY_TOTAL_HOURS = 168;
export const MEMORY_HOURS_PER_DAY = 24;

export function formatMemoryHour12(hourOfDay: number): string {
  const h = ((Math.floor(hourOfDay) % 24) + 24) % 24;
  if (h === 0) return '12 am';
  if (h < 12) return `${h} am`;
  if (h === 12) return '12 pm';
  return `${h - 12} pm`;
}

export function formatMemoryHourIndex(hourIndex: number): {
  day: string;
  dayIndex: number;
  hourOfDay: number;
  hour12: string;
  label: string;
} {
  const clamped = Math.max(0, Math.min(MEMORY_TOTAL_HOURS - 1, Math.floor(hourIndex)));
  const dayIndex = Math.floor(clamped / MEMORY_HOURS_PER_DAY);
  const hourOfDay = clamped % MEMORY_HOURS_PER_DAY;
  const day = MEMORY_DAYS[dayIndex] ?? 'Mon';
  const hour12 = formatMemoryHour12(hourOfDay);
  return {
    day,
    dayIndex,
    hourOfDay,
    hour12,
    label: `${day} ${hour12}`,
  };
}

export function getSignalTotal(signal: MemorySignal): number {
  return Object.values(signal.hours).reduce((sum, count) => sum + (Number.isFinite(count) ? count : 0), 0);
}

export function getOrderedSignals(data: GenerativeMemoryData): MemorySignal[] {
  const appRank = new Map<string, number>([
    ['instagram', 0],
    ['claude', 1],
    ['maps', 2],
  ]);
  return [...data.signals].sort((a, b) => {
    const ra = appRank.get(a.app) ?? 99;
    const rb = appRank.get(b.app) ?? 99;
    if (ra !== rb) return ra - rb;
    return 0;
  });
}

export function getAppMap(data: GenerativeMemoryData): Map<string, MemoryApp> {
  return new Map(data.apps.map((app) => [app.id, app]));
}

export function getAppColour(data: GenerativeMemoryData, appId: string | null): string {
  if (!appId) return '#141414';
  const found = data.apps.find((a) => a.id === appId);
  return found?.colour ?? '#141414';
}

export function getKnotAttribution(inference: MemoryInference): string {
  if (inference.isDraft) return 'Proposed by Gemini, not yet accepted';
  if (inference.made_by === 'gemini') return "Gemini's hypothesis";
  if (inference.made_by === 'ours') return 'Our hypothesis';
  if (inference.app === 'instagram') return "Meta's guess";
  if (inference.app === 'claude') return "Anthropic's";
  if (inference.app === 'maps') return "Google's guess";
  return "Company's guess";
}

export function getVerdictLabel(verdict: VerdictValue): string {
  switch (verdict) {
    case 'matches':
      return 'Matches me';
    case 'wrong':
      return 'Wrong';
    case 'cant_tell':
      return "Can't tell";
    case 'missing_context':
      return 'Right record, missing context';
  }
}

export function getCrossAppColours(
  data: GenerativeMemoryData,
  inference: MemoryInference,
  allInferences: MemoryInference[],
): [string, string] {
  const signalAppById = new Map(data.signals.map((s) => [s.id, s.app]));
  const recordAppById = new Map(data.records_outside_week.map((r) => [r.id, r.app]));
  const infAppById = new Map(allInferences.map((inf) => [inf.id, inf.app]));

  const appsFound: string[] = [];
  const pushApp = (appId: string | null | undefined) => {
    if (appId && !appsFound.includes(appId)) {
      appsFound.push(appId);
    }
  };

  if (inference.app) pushApp(inference.app);
  for (const [sigId] of inference.fed_by) {
    pushApp(signalAppById.get(sigId));
  }
  for (const linkId of inference.links ?? []) {
    pushApp(recordAppById.get(linkId));
    pushApp(infAppById.get(linkId));
  }

  const first = appsFound[0] ?? 'instagram';
  const second = appsFound[1] ?? (first === 'instagram' ? 'claude' : 'instagram');
  return [getAppColour(data, first), getAppColour(data, second)];
}

export interface MechanismKnotGroup {
  mechanism: MemoryMechanism;
  knots: MemoryInference[];
}

export const UNDISCLOSED_MECHANISM: MemoryMechanism = {
  id: '_none',
  name: 'No disclosed mechanism',
  question: 'No mechanism reported in the export.',
  changes: 'Nothing disclosed',
};

export function groupInferencesByMechanism(
  data: GenerativeMemoryData,
  inferences: MemoryInference[],
  showSensitive: boolean,
): {
  groups: MechanismKnotGroup[];
  visibleKnots: MemoryInference[];
  hiddenSensitiveCount: number;
} {
  const hiddenSensitiveCount = inferences.filter((inf) => inf.sensitive).length;
  const visibleKnots = showSensitive
    ? inferences
    : inferences.filter((inf) => !inf.sensitive);

  const buckets = new Map<string, MemoryInference[]>();
  const validMechIds = new Set(data.mechanisms.map((m) => m.id));

  for (const inf of visibleKnots) {
    const firstMech = inf.mechanisms.find((m) => validMechIds.has(m)) ?? UNDISCLOSED_MECHANISM.id;
    const list = buckets.get(firstMech) ?? [];
    list.push(inf);
    buckets.set(firstMech, list);
  }

  const groups: MechanismKnotGroup[] = [];
  for (const mech of data.mechanisms) {
    const list = buckets.get(mech.id);
    if (list && list.length > 0) {
      groups.push({ mechanism: mech, knots: list });
    }
  }

  const noneList = buckets.get(UNDISCLOSED_MECHANISM.id);
  if (noneList && noneList.length > 0) {
    groups.push({ mechanism: UNDISCLOSED_MECHANISM, knots: noneList });
  }

  return { groups, visibleKnots, hiddenSensitiveCount };
}

export function getEffectiveVerdict(
  inference: MemoryInference,
  savedVerdicts: Record<string, VerdictValue>,
): VerdictValue | null {
  if (Object.prototype.hasOwnProperty.call(savedVerdicts, inference.id)) {
    return savedVerdicts[inference.id] ?? null;
  }
  return inference.verdict ?? null;
}

export function computeLocalHourlyProfile(data: GenerativeMemoryData): {
  instagramByLocalHour: Array<{ hour: string; totalEvents: number }>;
  claudeByLocalHour: Array<{ hour: string; totalMessages: number }>;
} {
  const igHours = new Array<number>(24).fill(0);
  const clHours = new Array<number>(24).fill(0);

  for (const sig of data.signals) {
    for (const [hourKey, count] of Object.entries(sig.hours)) {
      const idx = Number(hourKey);
      if (!Number.isFinite(idx) || idx < 0 || idx >= MEMORY_TOTAL_HOURS) continue;
      const hod = idx % 24;
      if (sig.app === 'instagram') {
        igHours[hod] += count;
      } else if (sig.app === 'claude') {
        clHours[hod] += count;
      }
    }
  }

  const instagramByLocalHour = igHours
    .map((totalEvents, h) => ({ hour: formatMemoryHour12(h), totalEvents }))
    .filter((x) => x.totalEvents > 0)
    .sort((a, b) => b.totalEvents - a.totalEvents);

  const claudeByLocalHour = clHours
    .map((totalMessages, h) => ({ hour: formatMemoryHour12(h), totalMessages }))
    .filter((x) => x.totalMessages > 0)
    .sort((a, b) => b.totalMessages - a.totalMessages);

  return { instagramByLocalHour, claudeByLocalHour };
}

export function buildProposeContextPayload(
  data: GenerativeMemoryData,
  existingInferences: MemoryInference[],
) {
  const signalTotals = getOrderedSignals(data).map((sig) => ({
    id: sig.id,
    app: sig.app,
    name: sig.name,
    weekly_total: getSignalTotal(sig),
    active_hours_count: Object.keys(sig.hours).length,
  }));

  return {
    signals_weekly_totals: signalTotals,
    records_outside_week: data.records_outside_week,
    mechanisms: data.mechanisms,
    evidence_labels: data.evidence_labels,
    existing_statements_to_avoid_duplicating: existingInferences.map((inf) => inf.statement),
  };
}

export function buildExplainContextPayload(params: {
  data: GenerativeMemoryData;
  allInferences: MemoryInference[];
  showSensitive: boolean;
  savedVerdicts: Record<string, VerdictValue>;
  changedSettings: Record<string, boolean>;
}) {
  const { data, allInferences, showSensitive, savedVerdicts, changedSettings } = params;
  const visibleKnots = showSensitive
    ? allInferences.filter((inf) => !inf.isDraft)
    : allInferences.filter((inf) => !inf.isDraft && !inf.sensitive);

  const signalNameMap = new Map(data.signals.map((s) => [s.id, `${s.app}: ${s.name}`]));
  const recordTextMap = new Map(data.records_outside_week.map((r) => [r.id, r.text]));
  const mechMap = new Map(data.mechanisms.map((m) => [m.id, m.name]));

  const visibleInferencesPayload = visibleKnots.map((inf) => {
    const verdict = getEffectiveVerdict(inf, savedVerdicts);
    return {
      id: inf.id,
      app: inf.app,
      scope: inf.scope,
      made_by: inf.made_by,
      attribution: getKnotAttribution(inf),
      statement: inf.statement,
      evidence: inf.evidence,
      mechanisms: inf.mechanisms.map((id) => mechMap.get(id) ?? id),
      fed_by: inf.fed_by.map(([sigId, ev]) => ({
        signal_id: sigId,
        signal_name: signalNameMap.get(sigId) ?? sigId,
        evidence: ev,
      })),
      links: (inf.links ?? []).map((linkId) => ({
        id: linkId,
        text: recordTextMap.get(linkId) ?? linkId,
      })),
      outcomes: inf.outcomes.map(([text, label]) => ({ text, label })),
      verdict: verdict ? getVerdictLabel(verdict) : null,
      verdict_note: inf.verdict_note ?? null,
      contest_at_source: inf.contest_at_source,
      setting_marked_changed_by_user: Boolean(changedSettings[inf.id]),
    };
  });

  const { instagramByLocalHour, claudeByLocalHour } = computeLocalHourlyProfile(data);

  return {
    meta: {
      week: data.meta.week,
      timezone: data.meta.timezone,
      exported_hour: data.meta.exported_hour,
      not_contest: data.meta.not_contest,
    },
    evidence_labels: data.evidence_labels,
    sensitive_guesses_currently_visible: showSensitive,
    signals_weekly_totals: getOrderedSignals(data).map((sig) => ({
      id: sig.id,
      app: sig.app,
      name: sig.name,
      weekly_total: getSignalTotal(sig),
    })),
    local_hourly_activity_summary: {
      timezone: data.meta.timezone,
      instagram_top_local_hours: instagramByLocalHour.slice(0, 10),
      claude_top_local_hours: claudeByLocalHour.slice(0, 10),
    },
    records_outside_week: showSensitive
      ? data.records_outside_week
      : data.records_outside_week.filter((r) => r.id !== 'r_claude_logins'),
    visible_knots: visibleInferencesPayload,
    open_threads: data.open_threads,
    cuts: data.cuts,
  };
}

export interface RawGeminiProposal {
  id?: string;
  app?: string | null;
  scope?: string;
  statement?: string;
  mechanisms?: string[];
  fed_by?: Array<[string, string]> | Array<{ signal_id: string; evidence?: string }>;
  links?: string[];
  outcomes?: Array<[string, string]> | Array<{ text: string; label?: string }>;
  sensitive?: boolean;
}

const VALID_OUTCOME_LABELS: ReadonlySet<OutcomeEvidence> = new Set([
  'observed',
  'documented',
  'hypothetical',
]);

export function validateGeminiProposals(
  rawProposals: unknown,
  data: GenerativeMemoryData,
  existingIds: Set<string>,
): { accepted: MemoryInference[]; rejectedCount: number } {
  if (!Array.isArray(rawProposals)) {
    return { accepted: [], rejectedCount: 0 };
  }

  const validSignalIds = new Set(data.signals.map((s) => s.id));
  const validRecordIds = new Set(data.records_outside_week.map((r) => r.id));
  const validInferenceIds = new Set(data.inferences.map((i) => i.id));
  const validMechIds = new Set(data.mechanisms.map((m) => m.id));
  const validAppIds = new Set(data.apps.map((a) => a.id));

  const accepted: MemoryInference[] = [];
  let rejectedCount = 0;
  let seq = 1;

  for (const item of rawProposals) {
    if (accepted.length >= 3) break;
    if (!item || typeof item !== 'object') {
      rejectedCount += 1;
      continue;
    }

    const raw = item as RawGeminiProposal;
    const statement = typeof raw.statement === 'string' ? raw.statement.trim() : '';
    if (!statement) {
      rejectedCount += 1;
      continue;
    }

    // Parse and strictly validate fed_by: every referenced signal MUST exist in data.signals
    const rawFedBy = Array.isArray(raw.fed_by) ? raw.fed_by : [];
    const normalizedFedBy: Array<[string, 'inferred']> = [];
    let hasInvalidReference = false;

    for (const entry of rawFedBy) {
      let sigId = '';
      if (Array.isArray(entry) && typeof entry[0] === 'string') {
        sigId = entry[0].trim();
      } else if (entry && typeof entry === 'object' && 'signal_id' in entry && typeof entry.signal_id === 'string') {
        sigId = entry.signal_id.trim();
      } else {
        hasInvalidReference = true;
        break;
      }

      if (!validSignalIds.has(sigId)) {
        hasInvalidReference = true;
        break;
      }
      if (!normalizedFedBy.some(([id]) => id === sigId)) {
        normalizedFedBy.push([sigId, 'inferred']);
      }
    }

    // Require at least one valid fed_by signal and reject any unknown reference
    if (hasInvalidReference || normalizedFedBy.length === 0) {
      rejectedCount += 1;
      continue;
    }

    // Strictly validate links if present: every link MUST exist in records_outside_week or inferences
    const rawLinks = Array.isArray(raw.links) ? raw.links : [];
    const normalizedLinks: string[] = [];
    for (const linkId of rawLinks) {
      if (typeof linkId !== 'string' || (!validRecordIds.has(linkId) && !validInferenceIds.has(linkId))) {
        hasInvalidReference = true;
        break;
      }
      if (!normalizedLinks.includes(linkId)) {
        normalizedLinks.push(linkId);
      }
    }

    if (hasInvalidReference) {
      rejectedCount += 1;
      continue;
    }

    // Mechanisms must be valid IDs from data.mechanisms
    const rawMechs = Array.isArray(raw.mechanisms) ? raw.mechanisms : [];
    const normalizedMechs = rawMechs
      .filter((m): m is string => typeof m === 'string' && validMechIds.has(m))
      .filter((m, idx, arr) => arr.indexOf(m) === idx);
    if (normalizedMechs.length === 0) {
      normalizedMechs.push('ranking');
    }

    // Outcomes
    const rawOutcomes = Array.isArray(raw.outcomes) ? raw.outcomes : [];
    const normalizedOutcomes: Array<[string, OutcomeEvidence]> = [];
    for (const out of rawOutcomes) {
      let text = '';
      let label: OutcomeEvidence = 'hypothetical';
      if (Array.isArray(out) && typeof out[0] === 'string') {
        text = out[0].trim();
        if (typeof out[1] === 'string' && VALID_OUTCOME_LABELS.has(out[1] as OutcomeEvidence)) {
          label = out[1] as OutcomeEvidence;
        }
      } else if (out && typeof out === 'object' && 'text' in out && typeof out.text === 'string') {
        text = out.text.trim();
        if ('label' in out && typeof out.label === 'string' && VALID_OUTCOME_LABELS.has(out.label as OutcomeEvidence)) {
          label = out.label as OutcomeEvidence;
        }
      }
      if (text) {
        normalizedOutcomes.push([text, label]);
      }
    }
    if (normalizedOutcomes.length === 0) {
      normalizedOutcomes.push(['Could shape what you see next', 'hypothetical']);
    }

    // Determine scope & app from fed_by signals
    const fedApps = new Set(
      normalizedFedBy.map(([sigId]) => data.signals.find((s) => s.id === sigId)?.app ?? 'instagram'),
    );
    const scope = raw.scope === 'cross' || fedApps.size > 1 ? 'cross' : 'within';
    const app =
      scope === 'cross'
        ? null
        : typeof raw.app === 'string' && validAppIds.has(raw.app)
          ? raw.app
          : Array.from(fedApps)[0] ?? 'instagram';

    let nextId = `g${String(seq).padStart(2, '0')}`;
    while (existingIds.has(nextId)) {
      seq += 1;
      nextId = `g${String(seq).padStart(2, '0')}`;
    }
    existingIds.add(nextId);
    seq += 1;

    accepted.push({
      id: nextId,
      app,
      scope,
      made_by: 'gemini',
      statement,
      evidence: 'inferred',
      mechanisms: normalizedMechs,
      fed_by: normalizedFedBy,
      links: normalizedLinks,
      outcomes: normalizedOutcomes,
      sensitive: false,
      verdict: null,
      contest_at_source: null,
      isDraft: true,
    });
  }

  return { accepted, rejectedCount };
}
