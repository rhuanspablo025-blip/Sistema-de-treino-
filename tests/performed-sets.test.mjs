import test from 'node:test';
import assert from 'node:assert/strict';
import { createSetDraft, normalizePerformedSets } from '../lib/performed-sets.mjs';

test('performed sets preserve different repetitions and loads, including decimal comma and bodyweight', () => {
  assert.deepEqual(normalizePerformedSets([{ repetitions: '12', load: '20' }, { repetitions: '10', load: '22,5' }, { repetitions: '8', load: '0' }]), [
    { repetitions: 12, load: 20 }, { repetitions: 10, load: 22.5 }, { repetitions: 8, load: 0 },
  ]);
});

test('ranges and timed prescriptions do not fabricate a repetition count', () => {
  assert.deepEqual(createSetDraft({ sets: 2, repetitions: '8–12', load: null }), [{ repetitions: '', load: '0' }, { repetitions: '', load: '0' }]);
  assert.equal(createSetDraft({ sets: 1, repetitions: '30 segundos' })[0].repetitions, '');
  assert.equal(createSetDraft({ sets: 3, repetitions: '12', load: 20 }).length, 3);
});

test('blank, negative, nonfinite, fractional repetitions and oversized records are rejected', () => {
  for (const rows of [[], Array(21).fill({ repetitions: 12, load: 20 }), [{ repetitions: '', load: 0 }], [{ repetitions: '12', load: ' ' }], [{ repetitions: '12.5', load: 20 }], [{ repetitions: 12, load: -1 }], [{ repetitions: 12, load: Infinity }]]) {
    assert.throws(() => normalizePerformedSets(rows));
  }
});
