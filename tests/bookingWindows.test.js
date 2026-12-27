const test = require('node:test');
const assert = require('node:assert/strict');
const { sessionTimeline, bookingWindowsOverlap } = require('../backend/sessionTimeline');
const start = new Date('2030-01-01T15:00:00Z');
test('exchange overlaps a booking ten minutes later', () => {
  assert.equal(bookingWindowsOverlap(sessionTimeline(start, 'exchange'), sessionTimeline(+start + 600000, 'peer')), true);
});
test('the next half-hour booking does not overlap', () => {
  assert.equal(bookingWindowsOverlap(sessionTimeline(start, 'exchange'), sessionTimeline(+start + 1800000, 'peer')), false);
});
test('separated bookings do not overlap', () => {
  assert.equal(bookingWindowsOverlap(sessionTimeline(start, 'exchange'), sessionTimeline(+start + 3600000, 'peer')), false);
});
