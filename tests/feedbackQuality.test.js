const test = require('node:test');
const assert = require('node:assert/strict');
const { sentenceUnits, filterCorrections, learnerSpeech } = require('../backend/feedbackQuality');

test('keeps the complete German utterance together', () => {
  const sentence = 'Ich kein gut Deutsch, aber ich man Sprachen lernen';
  assert.deepEqual(sentenceUnits([sentence], 'de'), [sentence]);
  const proposals = [
    { original: 'Ich kein', suggested: 'Ich bin nicht', explanation: 'A verb is missing.' },
    { original: 'gut', suggested: 'gut', explanation: 'Correct as is.' },
    { original: sentence, suggested: 'Ich spreche nicht gut Deutsch, aber ich mag es, Sprachen zu lernen.', explanation: 'Use spreche with ich and mag es, ... zu lernen.' },
    { original: sentence, suggested: 'Ich spreche kein Deutsch.', explanation: 'Another correction.' }
  ];
  assert.equal(filterCorrections(proposals, [sentence]).length, 1);
});

test('drops unchanged and stylistic English alternatives', () => {
  const units = ['By the way', 'Yeah', 'I think that this is useful.'];
  const proposals = [
    { original: units[0], suggested: units[0], explanation: 'This is correct.' },
    { original: units[1], suggested: 'Yes', explanation: 'More formal.' },
    { original: units[2], suggested: 'I think this is useful.', explanation: 'A more natural alternative.' }
  ];
  assert.deepEqual(filterCorrections(proposals, units), []);
});

test('keeps a clear full-sentence correction', () => {
  const original = 'I have landed a interview.';
  const result = filterCorrections([{ original, suggested: 'I have landed an interview.', explanation: 'Use an before a vowel sound.' }], [original]);
  assert.equal(result.length, 1);
});
test('backfills only the learner’s practice speech, including older peer calls', () => {
  const transcript = [
    { user: 'a', round: 1, text: 'Ich lerne Deutsch.' },
    { user: 'b', round: 1, text: 'Hallo zusammen.' },
    { user: 'a', text: 'Ich mag Musik.' },
    { user: 'a', round: 1, text: 'Ich lerne Deutsch.' }
  ];
  assert.deepEqual(learnerSpeech(transcript, 'a', 1, 'peer'), ['Ich lerne Deutsch.', 'Ich mag Musik.']);
  assert.deepEqual(learnerSpeech(transcript, 'a', 1, 'exchange'), ['Ich lerne Deutsch.']);
  assert.deepEqual(learnerSpeech(transcript, 'a', 2, 'exchange'), []);
});
