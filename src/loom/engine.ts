import type {
  ActiveBridgeHit,
  AppThreadSummary,
  ClothState,
  CutRule,
  LoomBaseline,
  PendingCutProposal,
  SelectedThreadRef,
  ThreadState,
  WarpAppSpec,
  WarpThread,
  WeaveOptions,
  WovenCell,
  WovenRow,
} from './types';

export const HOURS_PER_DAY = 24;
export const DAYS_PER_WEEK = 7;
export const TOTAL_ROWS = HOURS_PER_DAY * DAYS_PER_WEEK; // 168
export const SUNDAY_HEALTH_BRIDGE_ROW = 6 * HOURS_PER_DAY + 21; // Sun 21:00 = row 165

export const DAY_START_HOUR = 6; // 6 am
export const DAY_VISIBLE_HOURS = 18; // 6 am to midnight (hours 6..23)

export const APP_DISPLAY_ORDER: readonly string[] = [
  'instagram',
  'google_maps',
  'spotify',
  'zara',
  'whatsapp',
  'apple_health',
  'claude',
];

export const PATTERN_CATEGORY_ORDER: readonly string[] = [
  'Location',
  'Contact Info',
  'Identifiers',
  'Contacts',
  'Purchases',
  'Financial Info',
  'Search History',
  'Browsing History',
  'User Content',
  'Usage Data',
  'Health & Fitness',
  'Sensitive Info',
  'Message Content',
  'Diagnostics',
  'Other Data',
];

export const APP_COLORS: Record<string, string> = {
  instagram: '#C0717A',
  google_maps: '#C9A514',
  spotify: '#3C8160',
  zara: '#B32A12',
  whatsapp: '#4F7D99',
  apple_health: '#9C4F8E',
  claude: '#C2703D',
};

export const APP_DESCRIPTIONS: Record<string, string> = {
  instagram: 'What you look at, like and follow.',
  google_maps: 'Where you are, where you go, what you search for nearby.',
  spotify: 'What you listen to, when, and for how long.',
  zara: 'What you browse, save and buy, online and in store.',
  whatsapp: 'Who you talk to and when. Message content stays encrypted.',
  apple_health: 'Steps, sleep and heart rate, kept on your phone.',
  claude: 'What you ask, write and upload.',
};

export interface PatternColumn {
  colIndex: number;
  appId: string;
  appName: string;
  owner: string;
  category: string;
  groupIndex: number;
  state: Exclude<ThreadState, 'none'>;
  declaredStates: ThreadState[];
  isHollow: boolean;
  hollowNote: string | null;
}

export interface PatternCategoryGroup {
  groupIndex: number;
  category: string;
  startCol: number;
  endCol: number; // exclusive
  colCount: number;
}

export interface PatternAppGroup {
  groupIndex: number;
  appId: string;
  appName: string;
  startCol: number;
  endCol: number; // exclusive
  colCount: number;
  hasTracked: boolean;
}

export interface AppDataCount {
  appId: string;
  appName: string;
  color: string;
  description: string;
  totalKinds: number;
  trackedCount: number;
  countLine: string;
}

export function formatHour12(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h === 0) return '12 am';
  if (h < 12) return `${h} am`;
  if (h === 12) return '12 pm';
  return `${h - 12} pm`;
}

export function getOrderedWarp(baseline: LoomBaseline): WarpAppSpec[] {
  const rank = new Map<string, number>(APP_DISPLAY_ORDER.map((id, i) => [id, i]));
  return [...baseline.warp].sort((a, b) => {
    const ra = rank.get(a.id) ?? 999;
    const rb = rank.get(b.id) ?? 999;
    return ra - rb;
  });
}

const STATE_VALUES: Record<ThreadState, number> = {
  tracked: 3,
  linked: 2,
  not_linked: 1,
  on_device: 0.5,
  none: 0,
};

export function formatRowTime(row: number, days: string[]): { day: string; dayIndex: number; hour: number; timeLabel: string } {
  const clamped = Math.max(0, Math.min(TOTAL_ROWS - 1, Math.floor(row)));
  const dayIndex = Math.floor(clamped / HOURS_PER_DAY);
  const hour = clamped % HOURS_PER_DAY;
  const day = days[dayIndex] ?? `Day${dayIndex + 1}`;
  const hh = String(hour).padStart(2, '0');
  return { day, dayIndex, hour, timeLabel: `${day} ${hh}:00` };
}

export function getRowIndex(day: string, hour: number, days: string[]): number {
  const dayIndex = days.findIndex((d) => d.toLowerCase() === day.toLowerCase());
  const safeDay = dayIndex >= 0 ? dayIndex : 0;
  const safeHour = Math.max(0, Math.min(23, Math.floor(hour)));
  return safeDay * HOURS_PER_DAY + safeHour;
}

function matchesCategoryEntry(entries: string[], category: string): boolean {
  const target = category.toLowerCase();
  return entries.some((entry) => {
    const lower = entry.toLowerCase();
    return lower === target || lower.startsWith(`${target} (`);
  });
}

export function computePatternColumns(
  baseline: LoomBaseline,
  improveHealthAndActivity = false,
): { columns: PatternColumn[]; groups: PatternCategoryGroup[] } {
  const orderedWarp = getOrderedWarp(baseline);
  const columns: PatternColumn[] = [];
  const groups: PatternCategoryGroup[] = [];

  for (let gIdx = 0; gIdx < PATTERN_CATEGORY_ORDER.length; gIdx++) {
    const category = PATTERN_CATEGORY_ORDER[gIdx];
    const startCol = columns.length;

    for (const appSpec of orderedWarp) {
      const declaredStates: ThreadState[] = [];

      if (matchesCategoryEntry(appSpec.label.tracked, category)) {
        declaredStates.push('tracked');
      }
      if (matchesCategoryEntry(appSpec.label.linked, category)) {
        declaredStates.push('linked');
      }
      if (matchesCategoryEntry(appSpec.label.not_linked, category)) {
        if (appSpec.id !== 'apple_health' || improveHealthAndActivity) {
          declaredStates.push('not_linked');
        }
      }
      if (matchesCategoryEntry(appSpec.label.on_device, category)) {
        declaredStates.push('on_device');
      }

      if (declaredStates.length === 0) continue;

      let primaryState: Exclude<ThreadState, 'none'> = 'on_device';
      if (declaredStates.includes('tracked')) {
        primaryState = 'tracked';
      } else if (declaredStates.includes('linked')) {
        primaryState = 'linked';
      } else if (declaredStates.includes('not_linked')) {
        primaryState = 'not_linked';
      }

      let hollowNote: string | null = null;
      if (appSpec.id === 'whatsapp' && category === 'Message Content' && appSpec.label.on_device.length > 0) {
        hollowNote = appSpec.label.on_device[0];
      } else if (primaryState === 'on_device') {
        hollowNote = `${category} stays on device / end-to-end encrypted`;
      } else if (appSpec.id === 'apple_health' && category === 'Health & Fitness' && declaredStates.includes('on_device')) {
        hollowNote = 'Health record stays on device (end-to-end encrypted); anonymised data shared only if Improve Health & Activity is on';
      }

      columns.push({
        colIndex: columns.length,
        appId: appSpec.id,
        appName: appSpec.app,
        owner: appSpec.owner,
        category,
        groupIndex: gIdx,
        state: primaryState,
        declaredStates,
        isHollow: primaryState === 'on_device',
        hollowNote,
      });
    }

    const endCol = columns.length;
    if (endCol > startCol) {
      groups.push({
        groupIndex: gIdx,
        category,
        startCol,
        endCol,
        colCount: endCol - startCol,
      });
    }
  }

  return { columns, groups };
}

export function computeDayAppColumns(
  baseline: LoomBaseline,
  improveHealthAndActivity = false,
): { columns: PatternColumn[]; appGroups: PatternAppGroup[] } {
  const orderedWarp = getOrderedWarp(baseline);
  const columns: PatternColumn[] = [];
  const appGroups: PatternAppGroup[] = [];

  for (let aIdx = 0; aIdx < orderedWarp.length; aIdx++) {
    const appSpec = orderedWarp[aIdx];
    const startCol = columns.length;
    let hasTracked = false;

    for (const category of PATTERN_CATEGORY_ORDER) {
      const declaredStates: ThreadState[] = [];

      if (matchesCategoryEntry(appSpec.label.tracked, category)) {
        declaredStates.push('tracked');
      }
      if (matchesCategoryEntry(appSpec.label.linked, category)) {
        declaredStates.push('linked');
      }
      if (matchesCategoryEntry(appSpec.label.not_linked, category)) {
        if (appSpec.id !== 'apple_health' || improveHealthAndActivity) {
          declaredStates.push('not_linked');
        }
      }
      if (matchesCategoryEntry(appSpec.label.on_device, category)) {
        declaredStates.push('on_device');
      }

      if (declaredStates.length === 0) continue;

      let primaryState: Exclude<ThreadState, 'none'> = 'on_device';
      if (declaredStates.includes('tracked')) {
        primaryState = 'tracked';
        hasTracked = true;
      } else if (declaredStates.includes('linked')) {
        primaryState = 'linked';
      } else if (declaredStates.includes('not_linked')) {
        primaryState = 'not_linked';
      }

      let hollowNote: string | null = null;
      if (appSpec.id === 'whatsapp' && category === 'Message Content' && appSpec.label.on_device.length > 0) {
        hollowNote = appSpec.label.on_device[0];
      } else if (primaryState === 'on_device') {
        hollowNote = `${category} stays on device / end-to-end encrypted`;
      } else if (appSpec.id === 'apple_health' && category === 'Health & Fitness' && declaredStates.includes('on_device')) {
        hollowNote = 'Health record stays on device (end-to-end encrypted); anonymised data shared only if Improve Health & Activity is on';
      }

      columns.push({
        colIndex: columns.length,
        appId: appSpec.id,
        appName: appSpec.app,
        owner: appSpec.owner,
        category,
        groupIndex: aIdx,
        state: primaryState,
        declaredStates,
        isHollow: primaryState === 'on_device',
        hollowNote,
      });
    }

    const endCol = columns.length;
    if (endCol > startCol) {
      appGroups.push({
        groupIndex: aIdx,
        appId: appSpec.id,
        appName: appSpec.app,
        startCol,
        endCol,
        colCount: endCol - startCol,
        hasTracked,
      });
    }
  }

  return { columns, appGroups };
}

export function computeAppDataCounts(
  baseline: LoomBaseline,
  improveHealthAndActivity = false,
): AppDataCount[] {
  const { columns } = computePatternColumns(baseline, improveHealthAndActivity);
  const orderedWarp = getOrderedWarp(baseline);

  return orderedWarp.map((appSpec) => {
    const appCols = columns.filter((c) => c.appId === appSpec.id);
    const totalKinds = appCols.length;
    const trackedCount = appCols.filter((c) => c.state === 'tracked').length;
    const kindWord = totalKinds === 1 ? 'kind' : 'kinds';
    const countLine =
      trackedCount > 0
        ? `${totalKinds} ${kindWord} of data, ${trackedCount} tracked`
        : `${totalKinds} ${kindWord} of data`;

    return {
      appId: appSpec.id,
      appName: appSpec.app,
      color: APP_COLORS[appSpec.id] ?? '#141414',
      description: APP_DESCRIPTIONS[appSpec.id] ?? appSpec.what_it_takes,
      totalKinds,
      trackedCount,
      countLine,
    };
  });
}

export function computeWarpThreads(
  baseline: LoomBaseline,
  improveHealthAndActivity = false,
): WarpThread[] {
  const threads: WarpThread[] = [];
  let index = 0;

  for (const appSpec of getOrderedWarp(baseline)) {
    for (let catIdx = 0; catIdx < baseline.meta.categories.length; catIdx++) {
      const category = baseline.meta.categories[catIdx];
      const declaredStates: ThreadState[] = [];

      if (matchesCategoryEntry(appSpec.label.tracked, category)) {
        declaredStates.push('tracked');
      }
      if (matchesCategoryEntry(appSpec.label.linked, category)) {
        declaredStates.push('linked');
      }
      if (matchesCategoryEntry(appSpec.label.not_linked, category)) {
        // Apple Health's not_linked entry only activates when "Improve Health & Activity" is toggled on
        if (appSpec.id !== 'apple_health' || improveHealthAndActivity) {
          declaredStates.push('not_linked');
        }
      }
      if (matchesCategoryEntry(appSpec.label.on_device, category)) {
        declaredStates.push('on_device');
      }

      let primaryState: ThreadState = 'none';
      if (declaredStates.includes('tracked')) {
        primaryState = 'tracked';
      } else if (declaredStates.includes('linked')) {
        primaryState = 'linked';
      } else if (declaredStates.includes('not_linked')) {
        primaryState = 'not_linked';
      } else if (declaredStates.includes('on_device')) {
        primaryState = 'on_device';
      }

      // WhatsApp contrast case: User Content is linked (profile photo, status, support),
      // while Message content is end-to-end encrypted (hollow on_device).
      let hollowNote: string | null = null;
      if (appSpec.id === 'whatsapp' && category === 'User Content' && appSpec.label.on_device.length > 0) {
        hollowNote = appSpec.label.on_device[0];
      } else if (primaryState === 'on_device') {
        hollowNote = `${category} stays on device / end-to-end encrypted`;
      } else if (appSpec.id === 'apple_health' && category === 'Health & Fitness' && declaredStates.includes('on_device')) {
        hollowNote = 'Health record stays on device (end-to-end encrypted); anonymised data shared only if Improve Health & Activity is on';
      }

      threads.push({
        index,
        appId: appSpec.id,
        appName: appSpec.app,
        owner: appSpec.owner,
        category,
        categoryIndex: catIdx,
        state: primaryState,
        declaredStates,
        value: STATE_VALUES[primaryState],
        isHollow: primaryState === 'on_device',
        hollowNote,
      });

      index += 1;
    }
  }

  return threads;
}

export function getHealthBridgeOpenRow(options: WeaveOptions): number | null {
  if (options.healthClaudeBridgeMode === 'closed') return null;
  if (options.healthClaudeBridgeMode === 'open') return 0;
  // 'auto': opens at Sun 21:00 when both apple_health and claude are active (or when the Sunday event occurs)
  const hasHealth = options.activeAppIds.includes('apple_health');
  const hasClaude = options.activeAppIds.includes('claude');
  if (hasHealth && hasClaude) {
    return SUNDAY_HEALTH_BRIDGE_ROW;
  }
  return null;
}

export function computeCloth(baseline: LoomBaseline, options: WeaveOptions): ClothState {
  const weft = options.customWeft ?? baseline.weft;
  const warpThreads = computeWarpThreads(baseline, options.improveHealthAndActivity);
  const activeSet = new Set(options.activeAppIds);
  const clampedWovenRows = Math.max(0, Math.min(TOTAL_ROWS, Math.floor(options.wovenRows)));
  const healthBridgeOpenRow = getHealthBridgeOpenRow(options);

  // Index cuts by `${appId}::${category}` keeping the earliest fromRow if duplicates exist
  const cutMap = new Map<string, number>();
  for (const cut of options.cuts) {
    const key = `${cut.appId}::${cut.category}`;
    const existing = cutMap.get(key);
    if (existing === undefined || cut.fromRow < existing) {
      cutMap.set(key, cut.fromRow);
    }
  }

  const orderedWarp = getOrderedWarp(baseline);

  // Summary accumulators per app
  const summaryMap = new Map<string, AppThreadSummary>();
  for (const appSpec of orderedWarp) {
    const appThreads = warpThreads.filter((t) => t.appId === appSpec.id);
    summaryMap.set(appSpec.id, {
      appId: appSpec.id,
      appName: appSpec.app,
      owner: appSpec.owner,
      kindOfInformation: appSpec.kind_of_information,
      density: appSpec.density,
      source: appSpec.source,
      verified: appSpec.verified,
      trackedCategories: [...appSpec.label.tracked],
      linkedCategories: [...appSpec.label.linked],
      notLinkedCategories: appSpec.id === 'apple_health' && !options.improveHealthAndActivity
        ? []
        : [...appSpec.label.not_linked],
      onDeviceEntries: [...appSpec.label.on_device],
      totalLabelThreads: appThreads.filter((t) => t.state !== 'none').length,
      totalLiftsWoven: 0,
      trackedLiftsWoven: 0,
      linkedLiftsWoven: 0,
      notLinkedLiftsWoven: 0,
      hollowLiftsWoven: 0,
      cutSuppressedLifts: 0,
      bridgedInLifts: 0,
      activeHoursWoven: 0,
    });
  }

  const rows: WovenRow[] = [];

  for (let r = 0; r < TOTAL_ROWS; r++) {
    const { day, dayIndex, hour, timeLabel } = formatRowTime(r, weft.days);
    const dayType = weft.schedule[day] ?? 'weekday';
    const templateSlots = weft.templates[dayType] ?? [];
    const matchingTemplate = templateSlots.filter((s) => s.hour === hour);
    const matchingEvents = weft.events.filter((e) => e.day === day && e.hour === hour);

    const rawApps = new Set<string>();
    const rawEventApps = new Set<string>();
    const actions: string[] = [];

    for (const slot of matchingTemplate) {
      for (const appId of slot.apps) rawApps.add(appId);
      if (slot.action) actions.push(slot.action);
    }
    for (const ev of matchingEvents) {
      for (const appId of ev.apps) {
        rawApps.add(appId);
        rawEventApps.add(appId);
      }
      if (ev.action) actions.push(ev.action);
    }

    const activeApps = Array.from(rawApps).filter((id) => activeSet.has(id));
    const eventApps = Array.from(rawEventApps).filter((id) => activeSet.has(id));
    const activeAppSetThisRow = new Set(activeApps);
    const isRowWoven = r < clampedWovenRows;

    const healthBridgeActive =
      healthBridgeOpenRow !== null &&
      r >= healthBridgeOpenRow &&
      activeSet.has('apple_health') &&
      activeSet.has('claude') &&
      (activeAppSetThisRow.has('claude') || activeAppSetThisRow.has('apple_health'));

    const metaBridgeActive =
      options.metaAccountsBridge &&
      activeSet.has('instagram') &&
      activeSet.has('whatsapp') &&
      (activeAppSetThisRow.has('instagram') || activeAppSetThisRow.has('whatsapp'));

    const activeBridges: ActiveBridgeHit[] = [];
    if (healthBridgeActive) {
      activeBridges.push({
        from: 'apple_health',
        to: 'claude',
        category: 'Health & Fitness',
        condition: 'User grants Claude HealthKit read access',
      });
    }
    if (metaBridgeActive) {
      activeBridges.push({
        from: 'instagram',
        to: 'whatsapp',
        category: 'Identifiers',
        condition: 'Accounts linked in Meta Accounts Center',
      });
    }

    if (isRowWoven) {
      for (const appId of activeApps) {
        const s = summaryMap.get(appId);
        if (s) s.activeHoursWoven += 1;
      }
    }

    let liftedCount = 0;
    let hollowCount = 0;
    const cells: WovenCell[] = [];

    for (const thread of warpThreads) {
      const cutKey = `${thread.appId}::${thread.category}`;
      const cutFromRow = cutMap.get(cutKey);
      const isCutHere = cutFromRow !== undefined && r >= cutFromRow;
      const isCutOrigin = cutFromRow !== undefined && r === cutFromRow;

      let effectiveState: ThreadState = thread.state;
      let effectiveDeclared = [...thread.declaredStates];
      let bridgedFrom: string | null = null;
      let appActive = activeAppSetThisRow.has(thread.appId);

      // Bridge 1: Apple Health -> Claude (Health & Fitness woven into Claude as 'linked')
      if (healthBridgeActive && thread.appId === 'claude' && thread.category === 'Health & Fitness') {
        effectiveState = 'linked';
        if (!effectiveDeclared.includes('linked')) effectiveDeclared.push('linked');
        bridgedFrom = 'apple_health';
        appActive = true;
      }

      // Bridge 2: Meta Accounts Center (Instagram <-> WhatsApp Identifiers shared)
      if (metaBridgeActive && thread.category === 'Identifiers') {
        if (thread.appId === 'whatsapp' && activeAppSetThisRow.has('instagram')) {
          bridgedFrom = 'instagram';
          appActive = true;
        } else if (thread.appId === 'instagram' && activeAppSetThisRow.has('whatsapp')) {
          bridgedFrom = 'whatsapp';
          appActive = true;
        }
      }

      const wouldLift = appActive && effectiveState !== 'none';
      const lifted = isRowWoven && wouldLift && !isCutHere;
      const hollow = lifted && effectiveState === 'on_device';

      if (isRowWoven && wouldLift && isCutHere) {
        const summary = summaryMap.get(thread.appId);
        if (summary) summary.cutSuppressedLifts += 1;
      }

      if (lifted) {
        liftedCount += 1;
        if (hollow) hollowCount += 1;

        const summary = summaryMap.get(thread.appId);
        if (summary) {
          summary.totalLiftsWoven += 1;
          if (effectiveState === 'tracked') summary.trackedLiftsWoven += 1;
          else if (effectiveState === 'linked') summary.linkedLiftsWoven += 1;
          else if (effectiveState === 'not_linked') summary.notLinkedLiftsWoven += 1;
          else if (effectiveState === 'on_device') summary.hollowLiftsWoven += 1;

          if (bridgedFrom) summary.bridgedInLifts += 1;
        }
      }

      cells.push({
        row: r,
        threadIndex: thread.index,
        appId: thread.appId,
        category: thread.category,
        lifted,
        state: effectiveState,
        declaredStates: effectiveDeclared,
        hollow,
        hollowNote: thread.hollowNote,
        wasCut: isCutHere,
        isCutOrigin,
        bridgedFrom,
      });
    }

    rows.push({
      row: r,
      day,
      dayIndex,
      hour,
      timeLabel,
      activeApps,
      actions,
      isSpecialEvent: matchingEvents.length > 0,
      eventApps,
      activeBridges,
      liftedCount,
      hollowCount,
      cells,
    });
  }

  return {
    warpThreads,
    rows,
    totalRows: TOTAL_ROWS,
    wovenRows: clampedWovenRows,
    summaries: orderedWarp.map((w) => summaryMap.get(w.id)!),
    healthBridgeOpenRow,
  };
}

export function previewCutProposal(
  baseline: LoomBaseline,
  cloth: ClothState,
  appId: string,
  category: string,
  fromRow: number,
): PendingCutProposal {
  const appSpec = baseline.warp.find((w) => w.id === appId);
  const clampedFrom = Math.max(0, Math.min(TOTAL_ROWS - 1, Math.floor(fromRow)));
  const { timeLabel } = formatRowTime(clampedFrom, baseline.weft.days);

  let alreadyWovenLifts = 0;
  let futureSuppressedLifts = 0;

  for (const row of cloth.rows) {
    const cell = row.cells.find((c) => c.appId === appId && c.category === category);
    if (!cell) continue;
    if (row.row < clampedFrom) {
      if (cell.lifted) alreadyWovenLifts += 1;
    } else {
      // Count lifts across the full week schedule from fromRow onward that would be suppressed
      const isAppActive = row.activeApps.includes(appId);
      if (isAppActive && cell.state !== 'none') {
        futureSuppressedLifts += 1;
      }
    }
  }

  return {
    appId,
    appName: appSpec?.app ?? appId,
    category,
    fromRow: clampedFrom,
    fromTimeLabel: timeLabel,
    alreadyWovenLifts,
    futureSuppressedLifts,
  };
}

export function buildReaderContextPayload(params: {
  baseline: LoomBaseline;
  cloth: ClothState;
  options: WeaveOptions;
  selectedThread: SelectedThreadRef | null;
  pendingCut: PendingCutProposal | null;
  sessionHasCitedSelfReported: boolean;
}) {
  const { baseline, cloth, options, selectedThread, pendingCut, sessionHasCitedSelfReported } = params;
  const claudeSpec = baseline.warp.find((w) => w.id === 'claude');
  const claudeRetention = options.claudeTraining
    ? claudeSpec?.retention_toggle?.training_on ?? { retention_days: 1825, label: '5 years' }
    : claudeSpec?.retention_toggle?.training_off ?? { retention_days: 30, label: '30 days' };

  let selectedDetail: Record<string, unknown> | null = null;
  if (selectedThread) {
    const rowObj = cloth.rows[selectedThread.row];
    const cell = rowObj?.cells.find(
      (c) => c.appId === selectedThread.appId && c.category === selectedThread.category,
    );
    const appSpec: WarpAppSpec | undefined = baseline.warp.find((w) => w.id === selectedThread.appId);
    const otherLiftedCategories = rowObj
      ? rowObj.cells
          .filter((c) => c.appId === selectedThread.appId && c.lifted)
          .map((c) => ({ category: c.category, state: c.state, hollow: c.hollow, bridged_from: c.bridgedFrom }))
      : [];

    const isWhatsAppMessageContent =
      selectedThread.appId === 'whatsapp' &&
      selectedThread.category.toLowerCase() === 'message content';
    const appActiveAtRow = rowObj?.activeApps.includes(selectedThread.appId) ?? false;
    const rowIsWoven = selectedThread.row < cloth.wovenRows;

    selectedDetail = {
      row: selectedThread.row,
      day: rowObj?.day,
      hour: rowObj?.hour,
      time_label: rowObj?.timeLabel,
      row_is_woven: rowIsWoven,
      actions_at_hour: rowObj?.actions ?? [],
      app_id: selectedThread.appId,
      app_name: appSpec?.app ?? selectedThread.appId,
      owner: appSpec?.owner ?? '',
      category: selectedThread.category,
      lifted: isWhatsAppMessageContent ? rowIsWoven && appActiveAtRow : (cell?.lifted ?? false),
      state: isWhatsAppMessageContent ? 'on_device' : (cell?.state ?? 'none'),
      declared_states: isWhatsAppMessageContent ? ['on_device'] : (cell?.declaredStates ?? []),
      hollow: isWhatsAppMessageContent ? rowIsWoven && appActiveAtRow : (cell?.hollow ?? false),
      hollow_note: isWhatsAppMessageContent
        ? (appSpec?.label.on_device[0] ?? 'Message content (end-to-end encrypted)')
        : (cell?.hollowNote ?? null),
      was_cut: cell?.wasCut ?? false,
      bridged_from: cell?.bridgedFrom ?? null,
      app_on_device_entries: appSpec?.label.on_device ?? [],
      app_notes: appSpec?.notes ?? [],
      other_lifted_categories_for_this_app_at_this_hour: otherLiftedCategories,
      source: 'App Store privacy label',
      source_url: appSpec?.source ?? '',
    };
  }

  const { columns: patternCols, groups: patternGroups } = computePatternColumns(
    baseline,
    options.improveHealthAndActivity,
  );
  const categoryAppCounts = patternGroups.map((g) => ({
    category: g.category,
    app_count: g.colCount,
    apps: patternCols.slice(g.startCol, g.endCol).map((c) => `${c.appName} (${c.state})`),
  }));

  const wovenActiveRows = cloth.rows
    .slice(0, cloth.wovenRows)
    .filter((r) => r.activeApps.length > 0 || r.activeBridges.length > 0)
    .map((r) => ({
      t: r.timeLabel,
      apps: r.activeApps,
      act: r.actions.join('; '),
      ...(r.isSpecialEvent ? { ev: true } : {}),
      ...(r.activeBridges.length > 0
        ? { bridges: r.activeBridges.map((b) => `${b.from}->${b.to} (${b.category})`) }
        : {}),
    }));

  const overlapByHour = cloth.rows
    .slice(0, cloth.wovenRows)
    .filter((r) => r.activeApps.length >= 2)
    .sort((a, b) => b.activeApps.length - a.activeApps.length || a.row - b.row)
    .slice(0, 12)
    .map((r) => ({
      time: r.timeLabel,
      app_count: r.activeApps.length,
      apps: r.activeApps,
      actions: r.actions.join('; '),
    }));

  const warpById = new Map(baseline.warp.map((w) => [w.id, w]));

  return {
    meta: {
      retrieved: baseline.meta.retrieved,
      source_note: baseline.meta.source_note,
      states: baseline.meta.states,
      session_has_already_stated_self_reported_disclaimer: sessionHasCitedSelfReported,
    },
    weave_state: {
      woven_rows: cloth.wovenRows,
      total_rows: cloth.totalRows,
      persona: (options.customWeft ?? baseline.weft).persona,
      active_apps: options.activeAppIds,
      cuts: options.cuts.map((c) => ({
        app_id: c.appId,
        category: c.category,
        from_time: formatRowTime(c.fromRow, baseline.weft.days).timeLabel,
      })),
      toggles: {
        claude_training: options.claudeTraining,
        claude_retention_label: claudeRetention.label,
        improve_health_and_activity: options.improveHealthAndActivity,
        meta_accounts_bridge: options.metaAccountsBridge,
        health_claude_bridge_mode: options.healthClaudeBridgeMode,
        health_claude_bridge_open_time:
          cloth.healthBridgeOpenRow !== null
            ? formatRowTime(cloth.healthBridgeOpenRow, baseline.weft.days).timeLabel
            : null,
      },
    },
    app_thread_counts: cloth.summaries.map((s) => {
      const spec = warpById.get(s.appId);
      return {
        app: s.appName,
        app_id: s.appId,
        owner: s.owner,
        active_on_loom: options.activeAppIds.includes(s.appId),
        label_tracked: s.trackedCategories,
        label_linked: s.linkedCategories,
        label_not_linked: s.notLinkedCategories,
        label_on_device: s.onDeviceEntries,
        woven_active_hours: s.activeHoursWoven,
        woven_total_lifts: s.totalLiftsWoven,
        retention_toggle: spec?.retention_toggle ?? null,
        notes: spec?.notes ?? [],
      };
    }),
    category_app_counts: categoryAppCounts,
    top_overlap_hours: overlapByHour,
    bridges_catalog: baseline.bridges,
    woven_timeline_digest: wovenActiveRows,
    selected_thread: selectedDetail,
    pending_cut_proposal: pendingCut,
  };
}
