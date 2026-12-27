// Accept a complete JSON object, including one wrapped in a code fence or prose.
function parseFeedbackResponse(raw) {
  if (typeof raw !== 'string') return null;
  for (let start = raw.indexOf('{'); start !== -1; start = raw.indexOf('{', start + 1)) {
    let depth = 0, quoted = false, escaped = false;
    for (let i = start; i < raw.length; i++) {
      const ch = raw[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) {
        try {
          const value = JSON.parse(raw.slice(start, i + 1));
          if (Array.isArray(value.corrections) && Array.isArray(value.tips)) return value;
        } catch {}
        break;
      }
    }
  }
  return null;
}
function feedbackBatches(units) {
  const batches = [];
  let batch = [], size = 0;
  for (const unit of units) {
    if (batch.length && (batch.length >= 16 || size + unit.length > 3000)) {
      batches.push(batch); batch = []; size = 0;
    }
    batch.push(unit); size += unit.length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}
module.exports = { parseFeedbackResponse, feedbackBatches };
