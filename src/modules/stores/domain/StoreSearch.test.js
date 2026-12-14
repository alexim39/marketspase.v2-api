import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchVocabulary,
  expandSearchQuery,
  levenshtein,
  tokenizeSearch,
} from './StoreSearch.js';

test('search tokenizer drops noise words but keeps product terms', () => {
  assert.deepEqual(
    tokenizeSearch('I need something for a hydration bottle, please'),
    ['hydration', 'bottle'],
  );
});

test('levenshtein measures typo distance', () => {
  assert.equal(levenshtein('coffee', 'cofee'), 1);
  assert.equal(levenshtein('shoes', 'shoos'), 1);
  assert.equal(levenshtein('cap', 'hat'), 2);
});

test('search vocabulary combines listings, synonyms and intents', () => {
  const words = buildSearchVocabulary([
    { name: 'Liven Coffee', category: 'Wellness drinks', shortDesc: 'Espresso blend' },
  ]);
  assert.ok(words.includes('coffee'));
  assert.ok(words.includes('wellness'));
  assert.ok(words.includes('smartphone'));
  assert.ok(words.includes('hydration'));
});

test('search expansion corrects typos and suggests the corrected query', () => {
  const vocabulary = buildSearchVocabulary([{ name: 'Liven Coffee' }]);
  const expanded = expandSearchQuery('cofee', vocabulary);
  assert.deepEqual(expanded.tokens, ['coffee']);
  assert.equal(expanded.didYouMean, 'coffee');
  assert.ok(expanded.alternatives.coffee.includes('espresso'));
});

test('search expansion understands common shopping intents', () => {
  const expanded = expandSearchQuery('something for thirst', []);
  assert.deepEqual(expanded.tokens, ['thirst']);
  assert.ok(expanded.alternatives.thirst.includes('water'));
  assert.ok(expanded.alternatives.thirst.includes('bottle'));
});

test('search expansion leaves known words alone', () => {
  const expanded = expandSearchQuery('cap', buildSearchVocabulary([]));
  assert.equal(expanded.didYouMean, '');
  assert.ok(expanded.alternatives.cap.includes('hat'));
});
