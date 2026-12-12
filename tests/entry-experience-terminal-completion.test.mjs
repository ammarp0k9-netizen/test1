import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(
  new URL('../js/entry-experience-contract.js', import.meta.url),
  'utf8'
);
const root = {};
const evaluateContract = new Function(
  'window',
  'globalThis',
  `${source}\nreturn window.LootLinguaEntryExperience;`
);
evaluateContract(root, root);
const entry = root.LootLinguaEntryExperience;
const FIXED_NOW = 1_800_000_000_000;

function discoverDraft(journeyStatus = 'pending') {
  let state = entry.createEntryDraft({
    audience: 'new',
    classification: 'brand-new',
  }, {});
  state = entry.transitionState(state, { type: 'continue-welcome' }, FIXED_NOW);
  state = entry.transitionState(state, { type: 'continue-theme' }, FIXED_NOW + 1);
  state = entry.transitionState(state, { type: 'skip-interests' }, FIXED_NOW + 2);
  if (journeyStatus !== 'pending') {
    state = entry.normalizeEntryState({ ...state, journeyStatus });
  }
  return state;
}

test('completing Discover promotes pending Journey proof without selecting a world', () => {
  const completed = entry.transitionState(
    discoverDraft(),
    { type: 'complete' },
    FIXED_NOW + 3
  );

  assert.equal(completed.status, 'completed');
  assert.equal(completed.currentStep, 'discover');
  assert.equal(completed.journeyStatus, 'structure-explored');
  assert.equal(completed.selectedWorldId, '');
  assert.equal(completed.completedAt, FIXED_NOW + 3);
  assert.equal(entry.shouldPresent(completed), false);
});

test('completing Discover preserves the stronger return-reviewed Journey proof', () => {
  const completed = entry.transitionState(
    discoverDraft('return-reviewed'),
    { type: 'complete' },
    FIXED_NOW + 4
  );

  assert.equal(completed.status, 'completed');
  assert.equal(completed.journeyStatus, 'return-reviewed');
});
