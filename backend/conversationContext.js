// Each participant submits their own recognized speech. Keep turn order and
// require evidence from both speakers before offering a continuation.
function conversationContext(transcript = [], round, limit = 16) {
  const turns = transcript.filter(t => t && t.user && t.text && t.round === round).slice(-limit);
  const speakers = new Set(turns.map(t => String(t.user)));
  if (speakers.size < 2) return null;
  return turns.map(t => `${t.speaker || "Speaker"}: ${t.text}`).join("\n");
}

module.exports = { conversationContext };
