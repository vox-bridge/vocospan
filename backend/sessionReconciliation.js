const Session = require('./models/session');
const Slot = require('./models/slot');
const { sessionPhase, WARMUP_MS } = require('./sessionTimeline');

async function reconcileExpiredSessions(now = Date.now()) {
  await Session.updateMany({ status: 'cancelled', rematchPending: true, updatedAt: { $lt: new Date(now - 120000) } },
    { $set: { rematchPending: false } });
  const pending = await Session.find({ status: { $in: ['scheduled', 'active'] }, utcStart: { $lte: new Date(now) } })
    .select('utcStart mode timeline status attendanceTracked joinedUsers').lean();
  for (const session of pending) {
    const { phase, timeline } = sessionPhase(session, now);
    if (phase !== 'complete') continue;
    await Session.updateOne({ _id: session._id, status: { $in: ['scheduled', 'active'] } }, {
      $set: { status: session.attendanceTracked && (session.joinedUsers || []).length < 2 ? 'cancelled' : 'completed',
        endedAt: timeline.endAt, durationSeconds: Math.round((+timeline.endAt - +timeline.warmupStartAt) / 1000) }
    });
    await Slot.updateMany({ sessionId: session._id }, { $set: {
      status: session.attendanceTracked && (session.joinedUsers || []).length < 2 ? 'cancelled' : 'completed'
    } });
  }
  await Slot.updateMany({ status: 'open', utcStart: { $lt: new Date(now + WARMUP_MS) } }, { $set: { status: 'completed' } });
}
module.exports = { reconcileExpiredSessions };
