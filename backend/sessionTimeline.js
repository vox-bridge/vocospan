const MINUTE = 60 * 1000;
const WARMUP_MS = 2 * MINUTE;
const defaultRoundSeconds = mode => mode === 'exchange' ? 240 : 480;
function sessionRoundSeconds(session) {
  const saved = Number(session.timeline?.phaseDurationSeconds);
  // Older bookings used the 15-minute default. Apply the new default to them too.
  return saved > 0 && saved !== 900 ? saved : defaultRoundSeconds(session.mode);
}

// Derive every phase from the scheduled start, including older bookings.
function sessionTimeline(utcStart, mode, roundSeconds = defaultRoundSeconds(mode)) {
  const start = new Date(utcStart).getTime();
  const round = roundSeconds * 1000;
  const goodbye = start + round * (mode === "exchange" ? 2 : 1);
  return {
    warmupStartAt: new Date(start - WARMUP_MS),
    round1StartAt: new Date(start),
    round2StartAt: mode === "exchange" ? new Date(start + round) : null,
    goodbyeStartAt: new Date(goodbye),
    endAt: new Date(goodbye + 2 * MINUTE),
    phaseDurationSeconds: roundSeconds,
  };
}

function sessionPhase(session, now = Date.now()) {
  const timeline = sessionTimeline(session.utcStart, session.mode, sessionRoundSeconds(session));
  let phase, end;
  if (now < +timeline.warmupStartAt) { phase = "scheduled"; end = timeline.warmupStartAt; }
  else if (now < +timeline.round1StartAt) { phase = "warmup"; end = timeline.round1StartAt; }
  else if (timeline.round2StartAt && now < +timeline.round2StartAt) { phase = "round1"; end = timeline.round2StartAt; }
  else if (now < +timeline.goodbyeStartAt) { phase = session.mode === "exchange" ? "round2" : "round1"; end = timeline.goodbyeStartAt; }
  else if (now < +timeline.endAt) { phase = "goodbye"; end = timeline.endAt; }
  else { phase = "complete"; end = timeline.endAt; }
  return { phase, phaseEndsAt: end, timeline };
}

function bookingWindowsOverlap(a, b) {
  return +a.warmupStartAt < +b.endAt && +b.warmupStartAt < +a.endAt;
}
module.exports = { sessionTimeline, sessionPhase, bookingWindowsOverlap, sessionRoundSeconds, WARMUP_MS };
