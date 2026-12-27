# Functional testing

## Automated checks

From the project root run `cd backend` and `npm test`. The suite covers timeline boundaries, conversation context and booking overlap calculations. It does not simulate browser audio or database concurrency.

## Two-user browser test

1. Start the backend with `npm run dev` from `backend`. Open the site in two separate browser profiles so each has a different account. Use the same running backend for both.
2. Set opposite known/target languages for an exchange. Book the same start time in both profiles. Confirm both dashboards show the match without refreshing. Repeat with nearly simultaneous submissions.
3. Try booking an overlapping slot. Confirm it is rejected. Cancel an unmatched slot and verify it disappears. Wait for an unmatched slot to expire and verify it disappears.
4. Open the room before the two-minute warm-up. Confirm the countdown and disabled coaching. At opening, confirm both participants appear and audio connects. Test mute, temporary leave, rejoin and microphone retry.
5. At the scheduled start verify both clients show the call-start message. Check the language and topic at the second round, then goodbye and completion. Repeat in same-language mode to check its single round. For faster local testing use the existing development phase-duration settings in your local environment.
6. Speak in alternating turns. Request a manual hint and pause for an automatic hint. Confirm suggestions continue the conversation. Try a browser without speech recognition and request a manual hint with explicit context. Check the warning if speech saving fails.
7. End the call. Confirm feedback appears automatically. Export PDF and CSV and check corrections and tips without a full transcript. Test optional speech editing and older calls from the dashboard. Turn automatic recap off and verify no automatic summary is generated.
8. Close both tabs during a separate call and return after its scheduled end. Allow up to one minute for reconciliation, then check the dashboard recap and booking state.
9. Change website language and theme on each page. Verify the slogan stays unchanged, profile and booking dropdowns display saved values, and the language follows the account in a second browser profile. Check narrow screens and reduced-motion settings.
10. Play and pause every walkthrough chapter. Confirm the join screen stays visible until the speaking chapter, the AI text appears, and the PDF animation targets the PDF button.

Live microphone, speech recognition, TURN connectivity and AI responses depend on browser support and configured providers. Test on two different networks as well as locally.

## Cancel a matched booking

1. Use three accounts with compatible languages and levels. Match A and B, and leave C waiting for the same start time.
2. Before warm-up, cancel A's booking from the dashboard. B should receive a notice and be redirected to the new room with C. A should have no active booking for that slot.
3. Repeat with no third compatible speaker. B should receive a cancellation notice and both bookings should disappear from upcoming sessions.
4. Repeat while B has the old room's countdown open. B should be redirected within about ten seconds of cancellation.
5. After warm-up starts, verify cancellation is unavailable and the room's End Call control remains available.
