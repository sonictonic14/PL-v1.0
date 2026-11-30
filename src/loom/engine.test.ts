import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { LoomBaseline, WeaveOptions } from './types';
import {
  computeCloth,
  computeWarpThreads,
  previewCutProposal,
  SUNDAY_HEALTH_BRIDGE_ROW,
  TOTAL_ROWS,
} from './engine';
import { parseUserCommand } from './commands';

const baselinePath = path.resolve(process.cwd(), 'public/assets/aistudio/loom_baseline_2f237a96.json');
const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as LoomBaseline;

function makeDefaultOptions(overrides: Partial<WeaveOptions> = {}): WeaveOptions {
  return {
    wovenRows: TOTAL_ROWS,
    activeAppIds: baseline.warp.map((w) => w.id),
    cuts: [],
    claudeTraining: false,
    improveHealthAndActivity: false,
    metaAccountsBridge: false,
    healthClaudeBridgeMode: 'auto',
    ...overrides,
  };
}

test('warp produces exact 98 threads (7 apps x 14 categories)', () => {
  const threads = computeWarpThreads(baseline, false);
  assert.equal(threads.length, 98);

  // Instagram Contact Info is both tracked and linked; primary state must be tracked
  const igContact = threads.find((t) => t.appId === 'instagram' && t.category === 'Contact Info');
  assert.ok(igContact);
  assert.equal(igContact.state, 'tracked');
  assert.deepEqual(igContact.declaredStates, ['tracked', 'linked']);

  // Apple Health Health & Fitness is hollow on_device by default
  const healthFit = threads.find((t) => t.appId === 'apple_health' && t.category === 'Health & Fitness');
  assert.ok(healthFit);
  assert.equal(healthFit.state, 'on_device');
  assert.equal(healthFit.isHollow, true);
});

test('E1: Instagram only for Monday lifts strictly at hours 7, 12, 20, 22', () => {
  const cmd = parseUserCommand('Weave Instagram only for Monday.', baseline, [], 0);
  assert.equal(cmd.kind, 'weave');
  if (cmd.kind !== 'weave') return;
  assert.deepEqual(cmd.activeAppIds, ['instagram']);
  assert.equal(cmd.wovenRows, 24);

  const cloth = computeCloth(baseline, makeDefaultOptions({
    activeAppIds: cmd.activeAppIds,
    wovenRows: cmd.wovenRows,
  }));

  const liftedHours = cloth.rows
    .slice(0, 24)
    .filter((r) => r.liftedCount > 0)
    .map((r) => r.hour);
  assert.deepEqual(liftedHours, [7, 12, 20, 22]);

  // Every non-Instagram thread stays down
  for (const r of cloth.rows.slice(0, 24)) {
    const nonIgLifts = r.cells.filter((c) => c.appId !== 'instagram' && c.lifted);
    assert.equal(nonIgLifts.length, 0);
  }
});

test('E2 & Sunday bridge: full week has 168 rows and opens Apple Health -> Claude bridge at Sun 21:00', () => {
  const cloth = computeCloth(baseline, makeDefaultOptions());
  assert.equal(cloth.rows.length, 168);
  assert.equal(cloth.wovenRows, 168);
  assert.equal(cloth.healthBridgeOpenRow, SUNDAY_HEALTH_BRIDGE_ROW);

  // Before Sunday 21:00, Claude Health & Fitness is NOT lifted
  const wed1 = cloth.rows[2 * 24 + 1]; // Wed 01:00 Claude sleep event
  const claudeHealthWed = wed1.cells.find((c) => c.appId === 'claude' && c.category === 'Health & Fitness');
  assert.ok(claudeHealthWed);
  assert.equal(claudeHealthWed.lifted, false);

  // At Sunday 21:00 (row 165), bridge opens and Claude Health & Fitness lifts as linked!
  const sun21 = cloth.rows[SUNDAY_HEALTH_BRIDGE_ROW];
  const claudeHealthSun = sun21.cells.find((c) => c.appId === 'claude' && c.category === 'Health & Fitness');
  assert.ok(claudeHealthSun);
  assert.equal(claudeHealthSun.lifted, true);
  assert.equal(claudeHealthSun.state, 'linked');
  assert.equal(claudeHealthSun.bridgedFrom, 'apple_health');
});

test('E3: Tue 12:00 WhatsApp lifts linked metadata while preserving hollow encrypted message content note', () => {
  const cmd = parseUserCommand('Tap a WhatsApp thread at Tue 12:00.', baseline, baseline.warp.map((w) => w.id), 168);
  assert.equal(cmd.kind, 'inspect');
  if (cmd.kind !== 'inspect') return;
  assert.equal(cmd.appId, 'whatsapp');
  assert.equal(cmd.row, 36); // Tue 12:00

  const cloth = computeCloth(baseline, makeDefaultOptions());
  const tue12 = cloth.rows[36];
  const waContacts = tue12.cells.find((c) => c.appId === 'whatsapp' && c.category === 'Contacts');
  const waIdentifiers = tue12.cells.find((c) => c.appId === 'whatsapp' && c.category === 'Identifiers');
  const waUserContent = tue12.cells.find((c) => c.appId === 'whatsapp' && c.category === 'User Content');

  assert.equal(waContacts?.lifted, true);
  assert.equal(waContacts?.state, 'linked');
  assert.equal(waIdentifiers?.lifted, true);
  assert.equal(waUserContent?.hollowNote, 'Message content (end-to-end encrypted)');
});

test('E4: Cut Location for Google Maps from Wednesday keeps Mon-Tue lifted and drops Wed-Sun', () => {
  const cmd = parseUserCommand('Cut Location for Google Maps from Wednesday.', baseline, baseline.warp.map((w) => w.id), 168);
  assert.equal(cmd.kind, 'stage_cut');
  if (cmd.kind !== 'stage_cut') return;
  assert.equal(cmd.appId, 'google_maps');
  assert.equal(cmd.category, 'Location');
  assert.equal(cmd.fromRow, 48); // Wed 00:00

  const beforeCloth = computeCloth(baseline, makeDefaultOptions());
  const proposal = previewCutProposal(baseline, beforeCloth, cmd.appId, cmd.category, cmd.fromRow);
  assert.equal(proposal.alreadyWovenLifts, 6); // Mon (8, 13, 18) + Tue (8, 13, 18)
  assert.ok(proposal.futureSuppressedLifts > 0);

  const afterCloth = computeCloth(
    baseline,
    makeDefaultOptions({
      cuts: [{ id: 'c1', appId: 'google_maps', category: 'Location', fromRow: 48 }],
    }),
  );

  // Mon 08:00 (row 8) and Tue 18:00 (row 42) remain lifted
  const mon8 = afterCloth.rows[8].cells.find((c) => c.appId === 'google_maps' && c.category === 'Location');
  const tue18 = afterCloth.rows[42].cells.find((c) => c.appId === 'google_maps' && c.category === 'Location');
  assert.equal(mon8?.lifted, true);
  assert.equal(tue18?.lifted, true);

  // Wed 08:00 (row 56) and Sat 12:00 (row 132) stay down and marked cut
  const wed8 = afterCloth.rows[56].cells.find((c) => c.appId === 'google_maps' && c.category === 'Location');
  const sat12 = afterCloth.rows[132].cells.find((c) => c.appId === 'google_maps' && c.category === 'Location');
  assert.equal(wed8?.lifted, false);
  assert.equal(wed8?.wasCut, true);
  assert.equal(sat12?.lifted, false);
  assert.equal(sat12?.wasCut, true);

  // Non-cut Google Maps category (e.g. Search History) still lifts on Wed 08:00
  const wed8Search = afterCloth.rows[56].cells.find((c) => c.appId === 'google_maps' && c.category === 'Search History');
  assert.equal(wed8Search?.lifted, true);
});

test('app sections follow required display order with Zara before WhatsApp', () => {
  const cloth = computeCloth(baseline, makeDefaultOptions());
  assert.deepEqual(
    cloth.summaries.map((s) => s.appId),
    ['instagram', 'google_maps', 'spotify', 'zara', 'whatsapp', 'apple_health', 'claude'],
  );
});

test('Pattern columns group 67 threads across 15 categories in exact required order', async () => {
  const { computePatternColumns, PATTERN_CATEGORY_ORDER, formatHour12 } = await import('./engine');
  const { columns, groups } = computePatternColumns(baseline, false);

  assert.equal(groups.length, 15);
  assert.deepEqual(
    groups.map((g) => g.category),
    [...PATTERN_CATEGORY_ORDER],
  );
  assert.equal(columns.length, 67);

  // Message Content group has WhatsApp only, in on_device state
  const msgGroup = groups.find((g) => g.category === 'Message Content');
  assert.ok(msgGroup);
  assert.equal(msgGroup.colCount, 1);
  const msgCol = columns[msgGroup.startCol];
  assert.equal(msgCol.appId, 'whatsapp');
  assert.equal(msgCol.state, 'on_device');
  assert.equal(msgCol.isHollow, true);

  // Within Location group, order is Instagram, Google Maps, Spotify, WhatsApp, Claude (Zara & Apple Health omitted)
  const locGroup = groups[0];
  assert.deepEqual(
    columns.slice(locGroup.startCol, locGroup.endCol).map((c) => c.appId),
    ['instagram', 'google_maps', 'spotify', 'whatsapp', 'claude'],
  );

  // 12-hour formatting
  assert.equal(formatHour12(0), '12 am');
  assert.equal(formatHour12(12), '12 pm');
  assert.equal(formatHour12(18), '6 pm');
});

test('App data counts are computed strictly from loom_baseline.json and omit tracked when 0', async () => {
  const { computeAppDataCounts } = await import('./engine');
  const counts = computeAppDataCounts(baseline, false);

  assert.deepEqual(
    counts.map((c) => [c.appName, c.countLine]),
    [
      ['Instagram', '14 kinds of data, 3 tracked'],
      ['Google Maps', '13 kinds of data'],
      ['Spotify', '12 kinds of data, 3 tracked'],
      ['Zara', '8 kinds of data, 1 tracked'],
      ['WhatsApp', '11 kinds of data'],
      ['Apple Health', '1 kind of data'],
      ['Claude', '8 kinds of data'],
    ],
  );
});

test('Day columns group 67 threads by app in exact order with tracked float apps identified', async () => {
  const { computeDayAppColumns, APP_COLORS } = await import('./engine');
  const { columns, appGroups } = computeDayAppColumns(baseline, false);

  assert.equal(columns.length, 67);
  assert.equal(appGroups.length, 7);
  assert.deepEqual(
    appGroups.map((g) => [g.appId, g.colCount, g.hasTracked]),
    [
      ['instagram', 14, true],
      ['google_maps', 13, false],
      ['spotify', 12, true],
      ['zara', 8, true],
      ['whatsapp', 11, false],
      ['apple_health', 1, false],
      ['claude', 8, false],
    ],
  );
  assert.equal(APP_COLORS.google_maps, '#C9A514');
});


