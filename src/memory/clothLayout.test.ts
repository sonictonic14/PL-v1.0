import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { GenerativeMemoryData } from './types';
import {
  buildAskMemoryPopupContext,
  CLOTH_TOTAL_HEIGHT,
  computeClothBlocks,
  computeOverviewCounts,
  computeSignalStats,
} from './clothLayout';

const dataPath = path.resolve(process.cwd(), 'public/assets/aistudio/generative_memory_361ad388.json');
const memoryData = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as GenerativeMemoryData;

test('computeClothBlocks orders 12 visible inferences by exact mechanism order and fills exact 672px', () => {
  const blocks = computeClothBlocks(memoryData, false);
  assert.equal(blocks.length, 12);
  assert.deepEqual(
    blocks.map((b) => b.title),
    [
      'Feed ranking',
      'Learning from "see less"',
      'Come-back odds',
      'Same hours, two apps',
      'AI interests',
      'Training on your chats',
      'New phone',
      'Engaged shopper',
      'Phone switch',
      '8,061 advertisers',
      'Off-app purchases',
      'Nothing disclosed',
    ],
  );

  // Full 672px coverage with zero gaps
  const totalHeight = blocks.reduce((sum, b) => sum + b.height, 0);
  assert.equal(totalHeight, CLOTH_TOTAL_HEIGHT);
  assert.equal(blocks[0].y, 0);
  const last = blocks[blocks.length - 1];
  assert.equal(last.y + last.height, CLOTH_TOTAL_HEIGHT);

  // Feed ranking has 5 feeding signals -> weight 6 -> 126px tall
  assert.equal(blocks[0].feedingColIndices.length, 5);
  assert.equal(blocks[0].height, 126);
  assert.equal(blocks[0].showInBlockLabel, true);

  // Off-app purchases has 0 feeding signals -> weight 1 -> 21px tall (< 24px -> hides in-block label)
  const offApp = blocks.find((b) => b.inference.id === 'i08')!;
  assert.equal(offApp.height, 21);
  assert.equal(offApp.showInBlockLabel, false);

  // Come-back odds default block exists with 2 feeding signals (ig_stories, ig_logins)
  const comeback = blocks.find((b) => b.title === 'Come-back odds')!;
  assert.deepEqual(comeback.feedingSignalIds, ['ig_stories', 'ig_logins']);
  assert.equal(comeback.evidenceTag, 'Our hypothesis');
  assert.equal(comeback.floatIsSolid, false);
});

test('computeSignalStats computes real weekly totals and active days out of 7', () => {
  const stories = memoryData.signals.find((s) => s.id === 'ig_stories')!;
  const stats = computeSignalStats(memoryData, stories);
  assert.equal(stats.weeklyTotal, 171);
  assert.equal(stats.daysActive, 7);
  assert.equal(stats.summaryText, '171 this week, 7 of 7 days');

  const logins = memoryData.signals.find((s) => s.id === 'ig_logins')!;
  const loginStats = computeSignalStats(memoryData, logins);
  assert.equal(loginStats.weeklyTotal, 2);
  assert.equal(loginStats.daysActive, 1);
  assert.equal(loginStats.summaryText, '2 this week, 1 of 7 days');
});

test('computeOverviewCounts totals all 8 signals and categorises visible + hidden guesses', () => {
  const counts = computeOverviewCounts(memoryData);
  assert.equal(counts.totalRecordsThisWeek, 171 + 75 + 64 + 21 + 33 + 19 + 2 + 190);
  assert.equal(counts.companiesOwnGuesses, 6);
  assert.equal(counts.documentedMechanisms, 1);
  assert.equal(counts.ourHypotheses, 5);
  assert.equal(counts.sensitiveHidden, 4);
});

test('buildAskMemoryPopupContext never includes hidden sensitive guesses', () => {
  const visibleBlocks = computeClothBlocks(memoryData, false);
  const comeback = visibleBlocks.find((b) => b.title === 'Come-back odds')!;
  const payload = buildAskMemoryPopupContext({
    data: memoryData,
    visibleBlocks,
    selectedBlock: comeback,
    savedVerdicts: {},
  });
  const json = JSON.stringify(payload);
  assert.equal(/single|relationship|Albany|income|India/i.test(json), false);
  assert.equal(payload.visible_blocks.length, 12);
});
