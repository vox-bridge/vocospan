const test = require('node:test');
const assert = require('node:assert/strict');
const { fallbackTopic, generateTopics } = require('../backend/sessionTopics');

test('fallback topics match the language and level', () => {
  const topic = fallbackTopic('German (Deutsch)', 'A1');
  assert.match(topic, /Beschreibe|Erzähle|Nenne|Wie ist|Was machst/);
  assert.notEqual(fallbackTopic('German (Deutsch)', 'A1', topic), topic);
  assert.notEqual(fallbackTopic('German (Deutsch)', 'C2'), topic);
});
test('tandem supplies two topics and peer supplies one', () => {
  const tandem = generateTopics('English', 'Spanish (Español)', 'B1');
  assert.ok(tandem.round1Topic && tandem.round2Topic);
  assert.equal(generateTopics('Japanese (日本語)', '', 'A1').round2Topic, '');
});
