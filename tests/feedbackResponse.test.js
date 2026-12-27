const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFeedbackResponse, feedbackBatches } = require('../backend/feedbackResponse');
test('accepts fenced JSON and surrounding prose', () => {
  const json = JSON.stringify({ corrections: [{ original: 'I say "hello".', suggested: 'I said "hello".', explanation: 'Past tense.' }], tips: ['Practice {verbs}.'] });
  assert.equal(parseFeedbackResponse('Here is the result:\n```json\n' + json + '\n```').tips[0], 'Practice {verbs}.');
});
test('rejects truncated or incorrectly shaped output', () => {
  assert.equal(parseFeedbackResponse('{"corrections":['), null);
  assert.equal(parseFeedbackResponse('{"corrections":"oops","tips":[]}'), null);
});
test('batches long speech without splitting sentences', () => {
  const units = Array.from({ length: 40 }, (_, i) => 'Sentence ' + i);
  assert.deepEqual(feedbackBatches(units).flat(), units);
  assert.equal(feedbackBatches(units).length, 3);
});
