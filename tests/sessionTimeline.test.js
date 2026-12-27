const test = require("node:test");
const assert = require("node:assert/strict");
const { sessionTimeline, sessionPhase } = require("../backend/sessionTimeline");

const start = Date.UTC(2026, 11, 26, 12);
for (const mode of ["exchange", "peer"]) {
  test(`${mode} follows the scheduled phase boundaries`, () => {
    const timeline = sessionTimeline(start, mode);
    const session = { utcStart: start, mode, timeline };
    const phaseAt = offset => sessionPhase(session, start + offset).phase;
    assert.equal(phaseAt(-120001), "scheduled");
    assert.equal(phaseAt(-120000), "warmup");
    assert.equal(phaseAt(0), "round1");
    assert.equal(phaseAt(240000), mode === "exchange" ? "round2" : "round1");
    const goodbye = 480000;
    assert.equal(phaseAt(goodbye), "goodbye");
    assert.equal(phaseAt(goodbye + 120000), "complete");
    assert.equal((+timeline.endAt - +timeline.warmupStartAt) / 60000, 12);
  });
}

test("legacy warm-up dates are normalized", () => {
  const session = { utcStart: start, mode: "peer", timeline: { warmupStartAt: start - 900000, phaseDurationSeconds: 900 } };
  assert.equal(sessionPhase(session, start - 600000).phase, "scheduled");
  assert.equal(sessionPhase(session, start + 480000).phase, 'goodbye');
});
