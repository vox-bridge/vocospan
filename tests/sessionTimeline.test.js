const test = require("node:test");
const assert = require("node:assert/strict");
const { sessionTimeline, sessionPhase } = require("../backend/sessionTimeline");

const start = Date.UTC(2026, 11, 26, 12);
for (const mode of ["exchange", "peer"]) {
  test(`${mode} follows the scheduled phase boundaries`, () => {
    const timeline = sessionTimeline(start, mode);
    const session = { utcStart: start, mode, timeline };
    const phaseAt = offset => sessionPhase(session, start + offset).phase;
    assert.equal(phaseAt(-180001), "scheduled");
    assert.equal(phaseAt(-180000), "warmup");
    assert.equal(phaseAt(0), "round1");
    assert.equal(phaseAt(900000), mode === "exchange" ? "round2" : "goodbye");
    const goodbye = mode === "exchange" ? 1800000 : 900000;
    assert.equal(phaseAt(goodbye), "goodbye");
    assert.equal(phaseAt(goodbye + 180000), "complete");
  });
}

test("legacy warm-up dates are normalized", () => {
  const session = { utcStart: start, mode: "peer", timeline: { warmupStartAt: start - 900000 } };
  assert.equal(sessionPhase(session, start - 600000).phase, "scheduled");
});
