const MINUTE = 60 * 1000;

// Derive every phase from the scheduled start, including older bookings.
function sessionTimeline(utcStart, mode, roundSeconds = 900) {
  const start = new Date(utcStart).getTime();
  const round = roundSeconds * 1000;
  const goodbye = start + round * (mode === "exchange" ? 2 : 1);
  return {
    warmupStartAt: new Date(start - 3 * MINUTE),
    round1StartAt: new Date(start),
    round2StartAt: mode === "exchange" ? new Date(start + round) : null,
    goodbyeStartAt: new Date(goodbye),
    endAt: new Date(goodbye + 3 * MINUTE),
    phaseDurationSeconds: roundSeconds,
  };
}

function sessionPhase(session, now = Date.now()) {
  const timeline = sessionTimeline(session.utcStart, session.mode,
    Number(session.timeline?.phaseDurationSeconds) || 900);
  let phase, end;
  if (now < +timeline.warmupStartAt) { phase = "scheduled"; end = timeline.warmupStartAt; }
  else if (now < +timeline.round1StartAt) { phase = "warmup"; end = timeline.round1StartAt; }
  else if (timeline.round2StartAt && now < +timeline.round2StartAt) { phase = "round1"; end = timeline.round2StartAt; }
  else if (now < +timeline.goodbyeStartAt) { phase = session.mode === "exchange" ? "round2" : "round1"; end = timeline.goodbyeStartAt; }
  else if (now < +timeline.endAt) { phase = "goodbye"; end = timeline.endAt; }
  else { phase = "complete"; end = timeline.endAt; }
  return { phase, phaseEndsAt: end, timeline };
}

module.exports = { sessionTimeline, sessionPhase };
