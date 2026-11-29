import type { LoomBaseline } from './types';
import { getRowIndex, HOURS_PER_DAY, TOTAL_ROWS } from './engine';

export type ParsedCommand =
  | {
      kind: 'weave';
      activeAppIds: string[];
      wovenRows: number;
      description: string;
    }
  | {
      kind: 'inspect';
      appId: string;
      category: string;
      row: number;
      ensureWovenToRow: number;
    }
  | {
      kind: 'stage_cut';
      appId: string;
      category: string;
      fromRow: number;
      ensureWovenToRow: number;
    }
  | {
      kind: 'toggle_claude_training';
      targetValue?: boolean;
      reweave: boolean;
    }
  | {
      kind: 'toggle_bridge';
      bridge: 'health_claude' | 'meta_accounts';
      open: boolean;
    }
  | {
      kind: 'ask';
    };

const DAY_ALIASES: Array<{ day: string; index: number; patterns: RegExp }> = [
  { day: 'Mon', index: 0, patterns: /\b(mon|monday)\b/i },
  { day: 'Tue', index: 1, patterns: /\b(tue|tues|tuesday)\b/i },
  { day: 'Wed', index: 2, patterns: /\b(wed|wednesday)\b/i },
  { day: 'Thu', index: 3, patterns: /\b(thu|thur|thurs|thursday)\b/i },
  { day: 'Fri', index: 4, patterns: /\b(fri|friday)\b/i },
  { day: 'Sat', index: 5, patterns: /\b(sat|saturday)\b/i },
  { day: 'Sun', index: 6, patterns: /\b(sun|sunday)\b/i },
];

function findMentionedApps(text: string, baseline: LoomBaseline): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  for (const app of baseline.warp) {
    const nameLower = app.app.toLowerCase();
    const idNormalized = app.id.replace(/_/g, ' ');
    if (lower.includes(nameLower) || lower.includes(idNormalized)) {
      matched.push(app.id);
    } else if (app.id === 'google_maps' && /\bmaps\b/i.test(text)) {
      matched.push('google_maps');
    } else if (app.id === 'apple_health' && /\bhealth\b/i.test(text) && !/\bhealth\s*&\s*fitness\b/i.test(text)) {
      matched.push('apple_health');
    }
  }
  return matched;
}

function findMentionedCategory(text: string, baseline: LoomBaseline): string | null {
  const lower = text.toLowerCase();
  // Sort longer categories first so "Health & Fitness" matches before shorter substrings
  const sorted = [...baseline.meta.categories].sort((a, b) => b.length - a.length);
  for (const cat of sorted) {
    if (lower.includes(cat.toLowerCase())) return cat;
  }
  if (/\bmessage\b|\bcontent\b/i.test(text)) return 'User Content';
  if (/\bgeo\b|\bgps\b/i.test(text)) return 'Location';
  return null;
}

function findMentionedDay(text: string): { day: string; index: number } | null {
  for (const entry of DAY_ALIASES) {
    if (entry.patterns.test(text)) {
      return { day: entry.day, index: entry.index };
    }
  }
  return null;
}

function findMentionedHour(text: string): number | null {
  // Match "12:00", "21:00", "7am", "8 pm", "hour 12"
  const hhmm = text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    if (h >= 0 && h <= 23) return h;
  }
  const ampm = text.match(/\b(\d{1,2})\s*(am|pm)\b/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const meridiem = ampm[2].toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23) return h;
  }
  const hourWord = text.match(/\bhour\s*(\d{1,2})\b/i);
  if (hourWord) {
    const h = Number(hourWord[1]);
    if (h >= 0 && h <= 23) return h;
  }
  return null;
}

export function parseUserCommand(
  input: string,
  baseline: LoomBaseline,
  currentActiveApps: string[],
  currentWovenRows: number,
): ParsedCommand {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();

  // 1. Cut command (e.g. "Cut Location for Google Maps from Wednesday.")
  if (/\bcut\b/i.test(trimmed)) {
    const apps = findMentionedApps(trimmed, baseline);
    const category = findMentionedCategory(trimmed, baseline);
    if (apps.length > 0 && category) {
      const dayMatch = findMentionedDay(trimmed);
      const hourMatch = findMentionedHour(trimmed) ?? 0;
      const fromRow = dayMatch
        ? getRowIndex(dayMatch.day, hourMatch, baseline.weft.days)
        : Math.max(0, currentWovenRows);
      return {
        kind: 'stage_cut',
        appId: apps[0],
        category,
        fromRow,
        ensureWovenToRow: Math.max(currentWovenRows, TOTAL_ROWS),
      };
    }
  }

  // 2. Claude training toggle (e.g. "Toggle Claude training on vs off and reweave.")
  if (/\bclaude\b/i.test(trimmed) && /\b(training|retention|toggle|improve claude)\b/i.test(trimmed)) {
    let targetValue: boolean | undefined;
    if (/\b(turn|set|switch)\s+(claude\s+)?training\s+off\b/i.test(lower) || /\b30\s*days?\b/i.test(lower)) {
      targetValue = false;
    } else if (/\b(turn|set|switch)\s+(claude\s+)?training\s+on\b/i.test(lower) || /\b5\s*years?\b/i.test(lower)) {
      targetValue = true;
    }
    return {
      kind: 'toggle_claude_training',
      targetValue,
      reweave: true,
    };
  }

  // 3. Tap / inspect thread command (e.g. "Tap a WhatsApp thread at Tue 12:00.")
  if (/\b(tap|inspect|select|read thread|check thread)\b/i.test(trimmed)) {
    const apps = findMentionedApps(trimmed, baseline);
    if (apps.length > 0) {
      const appId = apps[0];
      const dayMatch = findMentionedDay(trimmed) ?? { day: 'Mon', index: 0 };
      const hourMatch = findMentionedHour(trimmed) ?? 12;
      const row = getRowIndex(dayMatch.day, hourMatch, baseline.weft.days);
      const explicitCategory = findMentionedCategory(trimmed, baseline);
      const appSpec = baseline.warp.find((w) => w.id === appId);
      // Pick sensible default category for the tapped app if user said "a WhatsApp thread"
      const defaultCategory =
        explicitCategory ??
        (appId === 'whatsapp'
          ? 'User Content'
          : appSpec?.label.tracked[0] ??
            appSpec?.label.linked[0] ??
            appSpec?.label.on_device[0] ??
            'Contact Info');

      return {
        kind: 'inspect',
        appId,
        category: defaultCategory,
        row,
        ensureWovenToRow: Math.max(currentWovenRows, row + 1),
      };
    }
  }

  // 4. Bridge commands
  if (/\bbridge\b/i.test(trimmed) && /\b(open|close|enable|disable|turn on|turn off)\b/i.test(trimmed)) {
    const open = /\b(open|enable|turn on)\b/i.test(trimmed);
    if (/\bmeta\b|\bwhatsapp\b|\binstagram\b/i.test(trimmed)) {
      return { kind: 'toggle_bridge', bridge: 'meta_accounts', open };
    }
    return { kind: 'toggle_bridge', bridge: 'health_claude', open };
  }

  // 5. Weave command (e.g. "Weave Instagram only for Monday.", "Weave the full week.")
  if (/\b(weave|reweave|shuttle)\b/i.test(trimmed)) {
    const allAppIds = baseline.warp.map((w) => w.id);
    const mentionedApps = findMentionedApps(trimmed, baseline);
    const isFullWeek = /\b(full week|whole week|all week|7 days|168)\b/i.test(trimmed);
    const dayMatch = findMentionedDay(trimmed);

    const activeAppIds =
      mentionedApps.length > 0
        ? mentionedApps
        : isFullWeek
          ? allAppIds
          : currentActiveApps.length > 0
            ? currentActiveApps
            : allAppIds;

    let wovenRows = TOTAL_ROWS;
    if (!isFullWeek && dayMatch) {
      wovenRows = (dayMatch.index + 1) * HOURS_PER_DAY;
    }

    const description = isFullWeek
      ? 'Full week (168 rows)'
      : dayMatch
        ? `Through ${dayMatch.day} (${wovenRows} rows)`
        : `${wovenRows} rows`;

    return {
      kind: 'weave',
      activeAppIds,
      wovenRows,
      description,
    };
  }

  return { kind: 'ask' };
}
