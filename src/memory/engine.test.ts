import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { GenerativeMemoryData } from './types';
import {
  buildExplainContextPayload,
  formatMemoryHourIndex,
  getCrossAppColours,
  getOrderedSignals,
  getSignalTotal,
  groupInferencesByMechanism,
  validateGeminiProposals,
} from './engine';

const dataPath = path.resolve(process.cwd(), 'public/assets/aistudio/generative_memory_361ad388.json');
const memoryData = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as GenerativeMemoryData;

test('dataset has 8 signals (7 Instagram, 1 Claude) and exact weekly totals', () => {
  const ordered = getOrderedSignals(memoryData);
  assert.equal(ordered.length, 8);
  assert.deepEqual(
    ordered.map((s) => s.id),
    ['ig_stories', 'ig_posts', 'ig_videos', 'ig_likes', 'ig_saves', 'ig_ads', 'ig_logins', 'cl_messages'],
  );
  assert.ok(getSignalTotal(ordered[0]) > 0);
  assert.equal(getSignalTotal(ordered[6]), 2); // ig_logins
});

test('16 total knots, 4 sensitive hidden by default, 3 cross-app striped knots, exact evidence borders', () => {
  const hiddenView = groupInferencesByMechanism(memoryData, memoryData.inferences, false);
  const shownView = groupInferencesByMechanism(memoryData, memoryData.inferences, true);

  assert.equal(memoryData.inferences.length, 16);
  assert.equal(hiddenView.hiddenSensitiveCount, 4);
  assert.equal(hiddenView.visibleKnots.length, 12);
  assert.equal(shownView.visibleKnots.length, 16);

  // Ensure every single knot (including i13 with empty mechanisms) is placed in a group
  const groupedCountShown = shownView.groups.reduce((sum, g) => sum + g.knots.length, 0);
  assert.equal(groupedCountShown, 16);

  // Three cross-app knots: x01, x02 (hidden by default), x03
  const crossShown = shownView.visibleKnots.filter((k) => k.scope === 'cross');
  const crossHidden = hiddenView.visibleKnots.filter((k) => k.scope === 'cross');
  assert.deepEqual(crossShown.map((k) => k.id), ['x01', 'x02', 'x03']);
  assert.deepEqual(crossHidden.map((k) => k.id), ['x01', 'x03']);

  // Dotted border knots: i09..i11 and x01..x03 have evidence === 'inferred'
  const dottedIds = memoryData.inferences.filter((k) => k.evidence === 'inferred').map((k) => k.id);
  assert.deepEqual(dottedIds, ['i09', 'i10', 'i11', 'x01', 'x02', 'x03']);

  // i04 has pre-selected wrong verdict and India note
  const i04 = memoryData.inferences.find((k) => k.id === 'i04');
  assert.equal(i04?.verdict, 'wrong');
  assert.match(i04?.verdict_note ?? '', /India/);
});

test('cross-app knots derive alternating colours from their two linked apps', () => {
  const x01 = memoryData.inferences.find((k) => k.id === 'x01')!;
  const x02 = memoryData.inferences.find((k) => k.id === 'x02')!;
  const x03 = memoryData.inferences.find((k) => k.id === 'x03')!;

  assert.deepEqual(getCrossAppColours(memoryData, x01, memoryData.inferences), ['#C0717A', '#C9A514']);
  assert.deepEqual(getCrossAppColours(memoryData, x02, memoryData.inferences), ['#C2703D', '#C0717A']);
  assert.deepEqual(getCrossAppColours(memoryData, x03, memoryData.inferences), ['#C0717A', '#C2703D']);
});

test('hour index formatting matches Tue 9 pm = hour 45', () => {
  const tue9pm = formatMemoryHourIndex(24 + 21);
  assert.equal(tue9pm.label, 'Tue 9 pm');
  const mon12am = formatMemoryHourIndex(0);
  assert.equal(mon12am.label, 'Mon 12 am');
  const sun11pm = formatMemoryHourIndex(167);
  assert.equal(sun11pm.label, 'Sun 11 pm');
});

test('validateGeminiProposals rejects unknown signals, unknown links, or empty fed_by', () => {
  const existing = new Set(memoryData.inferences.map((i) => i.id));
  const result = validateGeminiProposals(
    [
      {
        statement: 'Valid hypothesis grounded in saves and likes.',
        app: 'instagram',
        scope: 'within',
        mechanisms: ['ranking'],
        fed_by: [['ig_saves', 'inferred'], ['ig_likes', 'inferred']],
        links: ['r_ig_year'],
        outcomes: [['Similar creative posts appear earlier', 'hypothetical']],
      },
      {
        statement: 'Invalid hypothesis referencing fake signal.',
        app: 'instagram',
        scope: 'within',
        mechanisms: ['targeting'],
        fed_by: [['ig_nonexistent_signal', 'inferred']],
        outcomes: [['Should be rejected', 'hypothetical']],
      },
      {
        statement: 'Invalid hypothesis with empty fed_by.',
        app: 'claude',
        scope: 'within',
        mechanisms: ['personalisation'],
        fed_by: [],
        outcomes: [['Should be rejected', 'hypothetical']],
      },
      {
        statement: 'Invalid hypothesis referencing unknown record link.',
        app: 'claude',
        scope: 'within',
        mechanisms: ['retention'],
        fed_by: [['cl_messages', 'inferred']],
        links: ['r_made_up'],
        outcomes: [['Should be rejected', 'hypothetical']],
      },
    ],
    memoryData,
    existing,
  );

  assert.equal(result.accepted.length, 1);
  assert.equal(result.rejectedCount, 3);
  assert.equal(result.accepted[0].made_by, 'gemini');
  assert.equal(result.accepted[0].evidence, 'inferred');
  assert.equal(result.accepted[0].isDraft, true);
});

test('buildExplainContextPayload never leaks hidden sensitive knots when showSensitive is false', () => {
  const hiddenPayload = buildExplainContextPayload({
    data: memoryData,
    allInferences: memoryData.inferences,
    showSensitive: false,
    savedVerdicts: {},
    changedSettings: {},
  });
  const hiddenIds = hiddenPayload.visible_knots.map((k) => k.id);
  assert.equal(hiddenIds.includes('i02'), false);
  assert.equal(hiddenIds.includes('i03'), false);
  assert.equal(hiddenIds.includes('i04'), false);
  assert.equal(hiddenIds.includes('x02'), false);

  const shownPayload = buildExplainContextPayload({
    data: memoryData,
    allInferences: memoryData.inferences,
    showSensitive: true,
    savedVerdicts: {},
    changedSettings: {},
  });
  const i04 = shownPayload.visible_knots.find((k) => k.id === 'i04');
  assert.ok(i04);
  assert.equal(i04.verdict, 'Wrong');
  assert.match(i04.verdict_note ?? '', /India/);
});
