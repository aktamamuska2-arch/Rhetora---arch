import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySkillDisplayState,
  computeProgressSync,
  filterBankItems,
  formatCountdown,
  getModeScaffoldingConfig,
  getThemeTokens,
  type BankItem,
} from './helpers';

test('getThemeTokens returns distinct light and dark palettes', () => {
  const light = getThemeTokens('light');
  const dark = getThemeTokens('dark');
  assert.notEqual(light.canvas, dark.canvas);
  assert.notEqual(light.accent, dark.accent);
  assert.equal(light.canvas, '#F7F6F2');
  assert.equal(dark.canvas, '#0D1114');
});

test('computeProgressSync keeps counter and percent synchronized', () => {
  const first = computeProgressSync(0, 6);
  assert.equal(first.currentStep, 1);
  assert.equal(first.counterLabel, '1 / 6');
  assert.equal(first.percent, 17);

  const last = computeProgressSync(5, 6);
  assert.equal(last.currentStep, 6);
  assert.equal(last.counterLabel, '6 / 6');
  assert.equal(last.percent, 100);
});

test('classifySkillDisplayState never presents missing data as zero percent', () => {
  const notStarted = classifySkillDisplayState({
    attemptsCount: 0,
    accuracyPercent: null,
    completedLessons: 0,
    totalLessons: 4,
  });
  assert.equal(notStarted.status, 'not_started');
  assert.equal(notStarted.displayMetric, '—');

  const insufficient = classifySkillDisplayState({
    attemptsCount: 2,
    accuracyPercent: 50,
    completedLessons: 0,
    totalLessons: 4,
  });
  assert.equal(insufficient.status, 'insufficient_data');
  assert.match(insufficient.displayMetric, /minimum/);

  const mastered = classifySkillDisplayState({
    attemptsCount: 12,
    accuracyPercent: 92,
    completedLessons: 4,
    totalLessons: 4,
  });
  assert.equal(mastered.status, 'mastered');
});

test('getModeScaffoldingConfig distinguishes all four pedagogical lesson modes', () => {
  const discover = getModeScaffoldingConfig('discover');
  const guided = getModeScaffoldingConfig('guided_practice');
  const mixed = getModeScaffoldingConfig('mixed_drills');
  const mastery = getModeScaffoldingConfig('mastery_challenge');

  assert.equal(discover.hintsAllowed, true);
  assert.equal(guided.strategyBannerVisible, true);
  assert.equal(mixed.hintsAllowed, false);
  assert.equal(mastery.instantFeedback, false);
  assert.equal(mastery.contextNovelty, 'unseen_transfer');
});

test('filterBankItems filters deterministically by query, domain, and type', () => {
  const sample: BankItem[] = [
    {
      id: 'q1',
      title: 'Deep-Sea Vent Chemosynthesis',
      stem: 'Do adult tube worms rely on digestive tracts?',
      domainId: 'natural_sciences',
      domainLabel: 'Natural Sciences & Research',
      exerciseType: 'true_false_not_given',
      exerciseTypeLabel: 'True / False / Not Given',
      cefr: 'B2+',
      difficulty: 2,
      groupContext: 'Group 01 · Facts vs Claims',
      chapterLabel: 'Ch. 08',
      actionLabel: 'Practice TFNG · Ch. 08',
    },
    {
      id: 'q2',
      title: 'Algorithmic Pricing Asymmetry',
      stem: 'Why do competition regulators struggle with tacit coordination?',
      domainId: 'technology_digital',
      domainLabel: 'Technology & Digital Society',
      exerciseType: 'multiple_choice',
      exerciseTypeLabel: 'Multiple Choice',
      cefr: 'C1',
      difficulty: 3,
      groupContext: 'Group 02 · Cause & Mechanism',
      chapterLabel: 'Ch. 02',
      actionLabel: 'Practice Multiple Choice · Ch. 02',
    },
  ];

  assert.equal(filterBankItems(sample, 'vent', 'all', 'all').length, 1);
  assert.equal(filterBankItems(sample, '', 'technology_digital', 'all').length, 1);
  assert.equal(filterBankItems(sample, '', 'all', 'short_answer').length, 0);
});

test('formatCountdown formats mm:ss cleanly', () => {
  assert.equal(formatCountdown(3600), '60:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(-5), '00:00');
});
