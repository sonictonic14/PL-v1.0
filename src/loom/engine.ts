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
  return entries.some((entry) => entry === category || entry.startsWith(`${category} (`));
}

export function computeWarpThreads(
  baseline: LoomBaseline,
  improveHealthAndActivity = false,
): WarpThread[] {
  const threads: WarpThread[] = [];
  let index = 0;

  for (const appSpec of baseline.warp) {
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

  // Summary accumulators per app
  const summaryMap = new Map<string, AppThreadSummary>();
  for (const appSpec of baseline.warp) {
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
    const actions: string[] = [];

    for (const slot of matchingTemplate) {
      for (const appId of slot.apps) rawApps.add(appId);
      if (slot.action) actions.push(slot.action);
    }
    for (const ev of matchingEvents) {
      for (const appId of ev.apps) rawApps.add(appId);
      if (ev.action) actions.push(ev.action);
    }

    const activeApps = Array.from(rawApps).filter((id) => activeSet.has(id));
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
    summaries: baseline.warp.map((w) => summaryMap.get(w.id)!),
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

  const wovenActiveRows = cloth.rows
    .slice(0, cloth.wovenRows)
    .filter((r) => r.activeApps.length > 0 || r.activeBridges.length > 0)
    .map((r) => ({
      row: r.row,
      time: r.timeLabel,
      apps: r.activeApps,
      actions: r.actions,
      special_event: r.isSpecialEvent,
      bridges: r.activeBridges.map((b) => `${b.from} -> ${b.to} (${b.category})`),
      lifted_threads: r.liftedCount,
      hollow_threads: r.hollowCount,
    }));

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

    selectedDetail = {
      row: selectedThread.row,
      day: rowObj?.day,
      hour: rowObj?.hour,
      time_label: rowObj?.timeLabel,
      row_is_woven: selectedThread.row < cloth.wovenRows,
      actions_at_hour: rowObj?.actions ?? [],
      app_id: selectedThread.appId,
      app_name: appSpec?.app ?? selectedThread.appId,
      owner: appSpec?.owner ?? '',
      category: selectedThread.category,
      lifted: cell?.lifted ?? false,
      state: cell?.state ?? 'none',
      declared_states: cell?.declaredStates ?? [],
      hollow: cell?.hollow ?? false,
      hollow_note: cell?.hollowNote ?? null,
      was_cut: cell?.wasCut ?? false,
      bridged_from: cell?.bridgedFrom ?? null,
      app_on_device_entries: appSpec?.label.on_device ?? [],
      app_notes: appSpec?.notes ?? [],
      other_lifted_categories_for_this_app_at_this_hour: otherLiftedCategories,
      source: 'App Store privacy label',
      source_url: appSpec?.source ?? '',
    };
  }

  return {
    meta: {
      project: baseline.meta.project,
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
        from_row: c.fromRow,
        from_time: formatRowTime(c.fromRow, baseline.weft.days).timeLabel,
      })),
      toggles: {
        claude_training: options.claudeTraining,
        claude_retention_days: claudeRetention.retention_days,
        claude_retention_label: claudeRetention.label,
        improve_health_and_activity: options.improveHealthAndActivity,
        meta_accounts_bridge: options.metaAccountsBridge,
        health_claude_bridge_mode: options.healthClaudeBridgeMode,
        health_claude_bridge_open_row: cloth.healthBridgeOpenRow,
        health_claude_bridge_open_time:
          cloth.healthBridgeOpenRow !== null
            ? formatRowTime(cloth.healthBridgeOpenRow, baseline.weft.days).timeLabel
            : null,
      },
    },
    app_thread_counts: cloth.summaries.map((s) => ({
      app: s.appName,
      app_id: s.appId,
      owner: s.owner,
      active_on_loom: options.activeAppIds.includes(s.appId),
      label_tracked_count: s.trackedCategories.length,
      label_tracked_categories: s.trackedCategories,
      label_linked_count: s.linkedCategories.length,
      label_linked_categories: s.linkedCategories,
      label_not_linked_count: s.notLinkedCategories.length,
      label_not_linked_categories: s.notLinkedCategories,
      label_on_device_entries: s.onDeviceEntries,
      woven_active_hours: s.activeHoursWoven,
      woven_total_lifts: s.totalLiftsWoven,
      woven_tracked_lifts: s.trackedLiftsWoven,
      woven_linked_lifts: s.linkedLiftsWoven,
      woven_not_linked_lifts: s.notLinkedLiftsWoven,
      woven_hollow_lifts: s.hollowLiftsWoven,
      cut_suppressed_lifts: s.cutSuppressedLifts,
      bridged_in_lifts: s.bridgedInLifts,
    })),
    apps_catalog: baseline.warp.map((w) => ({
      id: w.id,
      app: w.app,
      owner: w.owner,
      kind_of_information: w.kind_of_information,
      what_it_takes: w.what_it_takes,
      manifests_into: w.manifests_into,
      label: w.label,
      retention_toggle: w.retention_toggle ?? null,
      notes: w.notes,
      density: w.density,
      source: w.source,
      verified: w.verified,
    })),
    bridges_catalog: baseline.bridges,
    woven_timeline_digest: wovenActiveRows,
    selected_thread: selectedDetail,
    pending_cut_proposal: pendingCut,
  };
}
