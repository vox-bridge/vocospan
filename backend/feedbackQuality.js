// Keep feedback tied to complete reviewed utterances.
function sentenceUnits(lines, language = 'en') {
  let segmenter;
  try { segmenter = new Intl.Segmenter(language, { granularity: 'sentence' }); }
  catch { segmenter = new Intl.Segmenter('en', { granularity: 'sentence' }); }
  return lines.flatMap(line => Array.from(segmenter.segment(line), s => s.segment.trim())).filter(Boolean);
}
function learnerSpeech(transcript, userId, round, mode, uniqueLegacyName = null) {
  return [...new Set((transcript || [])
    .filter(t => t && (String(t.user) === String(userId) ||
      (!t.user && uniqueLegacyName && t.speaker === uniqueLegacyName)) &&
      (t.round === round || (mode === 'peer' && t.round == null)))
    .map(t => typeof t.text === 'string' ? t.text.trim().slice(0, 500) : '')
    .filter(t => /[\p{L}]/u.test(t)))].slice(0, 150);
}
const normalize = text => String(text).normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const words = text => normalize(text).replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, ' $1 ').match(/[\p{L}\p{N}]+/gu) || [];

function filterCorrections(proposed, units) {
  const originals = new Map(units.map(unit => [normalize(unit), unit]));
  const used = new Set();
  const result = [];
  for (const c of Array.isArray(proposed) ? proposed : []) {
    if (!c || typeof c.original !== 'string' || typeof c.suggested !== 'string' || typeof c.explanation !== 'string') continue;
    const key = normalize(c.original), original = originals.get(key);
    const suggested = c.suggested.trim(), explanation = c.explanation.trim();
    if (!original || used.has(key) || !suggested || !explanation) continue;
    const before = words(original), after = words(suggested);
    // Ignore unchanged text, punctuation-only changes and isolated word corrections.
    if (before.length < 2 || !after.length || before.join(' ') === after.join(' ')) continue;
    if (after.length < Math.max(2, Math.floor(before.length * .4)) || after.length > before.length * 2 + 3) continue;
    if (/\b(?:correct as is|already correct|more formal|more natural|more idiomatic|stylistic preference)\b/i.test(explanation)) continue;
    used.add(key);
    result.push({ original: original.slice(0, 500), suggested: suggested.slice(0, 500), explanation: explanation.slice(0, 500) });
    if (result.length === 10) break;
  }
  return result;
}
module.exports = { sentenceUnits, filterCorrections, learnerSpeech };
