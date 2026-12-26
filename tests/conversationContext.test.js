const test = require("node:test");
const assert = require("node:assert/strict");
const { conversationContext } = require("../backend/conversationContext");

const turns = [
  { user: "a", speaker: "A", text: "I visited Berlin.", round: 1 },
  { user: "b", speaker: "B", text: "What did you see?", round: 1 },
  { user: "a", speaker: "A", text: "The museum.", round: 2 }
];
test("keeps both speakers in conversation order", () => {
  assert.equal(conversationContext(turns, 1), "A: I visited Berlin.\nB: What did you see?");
});
test("waits for both speakers in the current round", () => {
  assert.equal(conversationContext(turns, 2), null);
});
test("limits the context window", () => {
  assert.equal(conversationContext(turns, 1, 1), null);
});
