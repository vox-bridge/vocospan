const express = require("express");
const crypto = require("crypto");
const Slot = require("../models/slot");
const Session = require("../models/session");
const { sessionTimeline, bookingWindowsOverlap, WARMUP_MS } = require("../sessionTimeline");
const { protect } = require("../middleware/authMiddleware");
const { generateTopics, generateAITopics } = require('../sessionTopics');
const { withBookingLease } = require('../bookingLease');

const router = express.Router();
// Serialize bookings in this server process so simultaneous requests can match.
let bookingQueue = Promise.resolve();
function queueBooking(work) {
  const result = bookingQueue.then(() => withBookingLease(work));
  bookingQueue = result.catch(() => {});
  return result;
}
const LEVEL_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
function acceptsPartnerLevel(myRank, allowHigher, allowLower, partnerRank) {
  return partnerRank === myRank || (partnerRank > myRank && allowHigher) || (partnerRank < myRank && allowLower);
}
function areLevelsMutuallyCompatible(a, b) {
  return acceptsPartnerLevel(a.levelRank, a.allowHigherLevel, a.allowLowerLevel, b.levelRank) && acceptsPartnerLevel(b.levelRank, b.allowHigherLevel, b.allowLowerLevel, a.levelRank);
}

function parseSlotToUtc(slotLabel, timezoneStr) {
  const startPart = (slotLabel || "15:00").split("-")[0].trim();
  const [hourStr, minStr] = startPart.split(":");
  const hour = Number.isFinite(parseInt(hourStr, 10)) ? parseInt(hourStr, 10) : 15;
  const minute = parseInt(minStr, 10) || 0;
  const now = new Date();
  const zone = String(timezoneStr || 'Europe/Berlin').split(' (')[0];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const parts = date => Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]));
  const local = parts(now);
  for (let day = 0; day < 3; day++) {
    const target = Date.UTC(+local.year, +local.month - 1, +local.day + day, hour, minute);
    let candidate = target;
    for (let i = 0; i < 4; i++) {
      const p = parts(new Date(candidate));
      candidate += target - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    }
    const p = parts(new Date(candidate));
    if (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) === target && candidate > +now) return new Date(candidate);
  }
  return new Date(NaN);
}

function baseLangRegex(lang) {
  const base = String(lang || "").split("(")[0].trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("^" + base, "i");
}

// POST /api/slots
async function bookSlot(req, res) {
  let partnerSlot = null;
  let bookingCommitted = false;
  try {
    const { mode, knownLanguage, targetLanguage, timezone, slot, slotStartAt } = req.body;
    const targetLevel = req.body.targetLevel || req.user.targetLevel || "B1";
    const levelRank = LEVEL_RANK[targetLevel];
    const allowHigherLevel = typeof req.body.allowHigherLevel === "boolean" ? req.body.allowHigherLevel : req.user.allowHigherLevel === true;
    const allowLowerLevel = typeof req.body.allowLowerLevel === "boolean" ? req.body.allowLowerLevel : req.user.allowLowerLevel === true;
    if (!levelRank) return res.status(400).json({ message: "Choose a valid CEFR level." });

    if (!mode || !targetLanguage || !slot) {
      return res.status(400).json({ message: "Mode, target language, and time slot are required." });
    }
    if (!["exchange", "peer"].includes(mode)) {
      return res.status(400).json({ message: "Invalid session mode." });
    }

    const cleanKnown = String(knownLanguage || "English").trim();
    const cleanTarget = String(targetLanguage).trim();
    const cleanTz = String(timezone || "Europe/Berlin (CET)").trim();
    const cleanSlot = String(slot).trim();
    const utcStart = slotStartAt ? new Date(slotStartAt) : parseSlotToUtc(cleanSlot, cleanTz);
    if (!Number.isFinite(utcStart.getTime()) || utcStart.getTime() < Date.now() + WARMUP_MS || utcStart.getUTCMinutes() % 30 !== 0 || utcStart.getUTCSeconds() !== 0) {
      return res.status(400).json({ message: "Choose a 30-minute start at least 2 minutes from now so the meet-up can begin on time." });
    }

    // Check active bookings and auto-release any stale matched slots from completed calls
    const activeOwnSlots = await Slot.find({
      user: req.user._id,
      utcStart,
      status: { $in: ["open", "matched"] },
    });

    for (const existingOwn of activeOwnSlots) {
      if (existingOwn.status === "open") {
        return res.status(409).json({
          message: "You already have an active booking for this time slot.",
        });
      }

      const activeSession = existingOwn.sessionId
        ? await Session.findOne({
            _id: existingOwn.sessionId,
            status: { $in: ["scheduled", "active"] },
          })
        : await Session.findOne({
            participants: req.user._id,
            utcStart,
            status: { $in: ["scheduled", "active"] },
          });

      if (activeSession) {
        return res.status(409).json({
          message: "You already have an active booking for this time slot.",
        });
      }

      // Linked session already ended or was removed — free the slot automatically
      await Slot.updateOne(
        { _id: existingOwn._id },
        { $set: { status: "completed" } }
      );
    }

    const proposed = sessionTimeline(utcStart, mode);
    const nearby = await Slot.find({ user: req.user._id, status: { $in: ["open", "matched"] },
      utcStart: { $gte: new Date(+utcStart - 40 * 60000), $lte: new Date(+utcStart + 40 * 60000) } });
    if (nearby.some(s => {
      const t = sessionTimeline(s.utcStart, s.mode);
      return bookingWindowsOverlap(proposed, t);
    })) return res.status(409).json({ message: "This session overlaps an existing booking." });

    const matchFilter = {
      user: { $ne: req.user._id },
      mode,
      utcStart,
      status: "open",
    };

    if (mode === "exchange") {
      matchFilter.knownLanguage = baseLangRegex(cleanTarget);
      matchFilter.targetLanguage = baseLangRegex(cleanKnown);
    } else {
      matchFilter.targetLanguage = baseLangRegex(cleanTarget);
    }
    const candidates = await Slot.find(matchFilter).populate("user", "name timezone");
    const requesterLevel = { levelRank, allowHigherLevel, allowLowerLevel };
    const compatible = candidates.filter((candidate) => areLevelsMutuallyCompatible(requesterLevel, candidate));
    compatible.sort((a, b) => Math.abs(a.levelRank - levelRank) - Math.abs(b.levelRank - levelRank) || a.createdAt - b.createdAt);
    for (const candidate of compatible) {
      const claimed = await Slot.findOneAndUpdate({ _id: candidate._id, status: "open" }, { $set: { status: "matched" } }, { new: true });
      if (claimed) { partnerSlot = candidate; partnerSlot.status = "matched"; break; }
    }

    // 1. If a partner is found, create the Session first
    let session = null;
    if (partnerSlot) {
      const roomCode = "VB-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      const sharedLevel = Math.min(levelRank, partnerSlot.levelRank);
      const durations = process.env.BYPASS_ROOM_TIME_GATE === "true" && Number(process.env.DEV_PHASE_DURATION_SECONDS) > 0 ? Number(process.env.DEV_PHASE_DURATION_SECONDS) : undefined;
      const sharedLevelName = Object.keys(LEVEL_RANK).find((key) => LEVEL_RANK[key] === sharedLevel);
      const { round1Topic, round2Topic } = generateTopics(cleanTarget, mode === 'exchange' ? cleanKnown : '', sharedLevelName);
      session = await Session.create({
        roomCode,
        attendanceTracked: true,
        mode,
        targetLanguage: cleanTarget,
        levelSummary: `${partnerSlot.levelRank === levelRank ? targetLevel : Object.keys(LEVEL_RANK).find((key) => LEVEL_RANK[key] === partnerSlot.levelRank)} ↔ ${targetLevel}${partnerSlot.levelRank === levelRank ? "" : " (Stretch)"}`,
        round1Topic,
        round2Topic,
        timeline: sessionTimeline(utcStart, mode, durations),
        participantLanguages: [
          { user: req.user._id, round1: cleanTarget, round2: mode === "exchange" ? cleanKnown : "" },
          { user: partnerSlot.user._id, round1: cleanTarget, round2: mode === "exchange" ? cleanKnown : "" },
        ],
        utcStart,
        slotLabel: cleanSlot,
        participants: [partnerSlot.user._id, req.user._id],
        status: "scheduled",
      });
    }

    // 2. Create the current user's slot (roll back the session if creation fails)
    let newSlot;
    try {
      newSlot = await Slot.create({
        user: req.user._id,
        mode,
        knownLanguage: cleanKnown,
        targetLanguage: cleanTarget,
        targetLevel, levelRank, allowHigherLevel, allowLowerLevel,
        timezone: cleanTz,
        slotLabel: cleanSlot,
        utcStart,
        status: session ? "matched" : "open",
        sessionId: session ? session._id : null,
      });
      bookingCommitted = true;
    } catch (slotErr) {
      if (session) {
        await Session.findByIdAndDelete(session._id).catch(() => {});
      }
      throw slotErr;
    }

    // 3. Update partner's slot to matched
    if (partnerSlot && session) {
      await Slot.updateOne({ _id: partnerSlot._id, status: "matched" }, { $set: { sessionId: session._id } });
      // Keep booking responsive. Freeze topics once the room opens.
      generateAITopics(cleanTarget, mode === 'exchange' ? cleanKnown : '', Object.keys(LEVEL_RANK).find(key => LEVEL_RANK[key] === Math.min(levelRank, partnerSlot.levelRank)))
        .then(topics => topics && Session.updateOne({
          _id: session._id, status: 'scheduled', 'timeline.warmupStartAt': { $gt: new Date() }
        }, { $set: topics }))
        .catch(error => console.warn('Topic generation failed:', error.message));

      return res.status(201).json({
        matched: true,
        slot: newSlot,
        session,
        partner: {
          name: partnerSlot.user.name,
          timezone: partnerSlot.user.timezone,
        },
      });
    }

    return res.status(201).json({
      matched: false,
      slot: newSlot,
      message: "Slot saved! Waiting for a matching partner.",
    });
  } catch (error) {
    if (!bookingCommitted && partnerSlot) {
      await Slot.updateOne({ _id: partnerSlot._id, status: "matched", sessionId: null }, { $set: { status: "open" } }).catch(() => {});
    }
    console.error("Slot booking error:", error);
    if (error.code === 11000) {
      return res.status(409).json({ message: "You already booked this time slot." });
    }
    res.status(500).json({ message: error.message || "Server error while booking slot." });
  }
}
router.post('/', protect, (req, res, next) => queueBooking(() => bookSlot(req, res)).catch(next));

// Cancel a future match, then try the remaining speaker against the same queue.
router.post('/session/:id/cancel', protect, (req, res, next) => queueBooking(async () => {
  let cancellingId = null;
  try {
    const session = await Session.findOne({ _id: req.params.id, participants: req.user._id });
    if (!session) return res.status(404).json({ message: 'Match not found.' });
    if (session.status === 'cancelled') return res.json({ cancelled: true, replacementSessionId: null });
    if (session.status !== 'scheduled' || Date.now() >= +sessionTimeline(session.utcStart, session.mode).warmupStartAt)
      return res.status(409).json({ message: 'This room has already opened. Use End Call in the room.' });
    const remaining = await Slot.findOne({ sessionId: session._id, user: { $ne: req.user._id }, status: 'matched' });
    session.status = 'cancelled';
    session.cancelledBy = req.user._id;
    session.rematchPending = true;
    await session.save();
    cancellingId = session._id;
    await Slot.updateMany({ sessionId: session._id }, { $set: { status: 'cancelled' } });
    let replacementSessionId = null;
    if (remaining && +session.utcStart >= Date.now() + WARMUP_MS) {
      let result;
      const capture = { status() { return this; }, json(value) { result = value; return this; } };
      await bookSlot({ user: { _id: remaining.user }, body: {
        mode: remaining.mode, knownLanguage: remaining.knownLanguage, targetLanguage: remaining.targetLanguage,
        timezone: remaining.timezone, slot: remaining.slotLabel, slotStartAt: remaining.utcStart,
        targetLevel: remaining.targetLevel, allowHigherLevel: remaining.allowHigherLevel, allowLowerLevel: remaining.allowLowerLevel
      } }, capture);
      if (result?.matched) replacementSessionId = result.session._id;
      else if (result?.slot) await Slot.updateOne({ _id: result.slot._id }, { $set: { status: 'cancelled' } });
    }
    session.replacementSessionId = replacementSessionId;
    session.rematchPending = false;
    await session.save();
    return res.json({ cancelled: true, replacementSessionId });
  } catch (error) {
    if (cancellingId) await Session.updateOne({ _id: cancellingId }, { $set: { rematchPending: false } }).catch(() => {});
    console.error('Cancel match error:', error);
    return res.status(500).json({ message: 'Could not finish cancelling the match.' });
  }
}).catch(next));

// GET /api/slots/my
router.get("/my", protect, async (req, res) => {
  try {
    await Slot.updateMany({ user: req.user._id, status: "open", utcStart: { $lt: new Date(Date.now() + WARMUP_MS) } }, { $set: { status: "completed" } });
    const slots = await Slot.find({ user: req.user._id, status: "open" }).sort({ utcStart: 1 });
    res.json({ slots });
  } catch (error) {
    res.status(500).json({ message: "Failed to load open slots." });
  }
});

// DELETE /api/slots/:id
router.delete("/:id", protect, async (req, res) => {
  try {
    const slot = await Slot.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
      status: "open",
    });
    if (!slot) {
      return res.status(404).json({ message: "Open slot not found." });
    }
    res.json({ message: "Slot cancelled." });
  } catch (error) {
    res.status(500).json({ message: "Failed to cancel slot." });
  }
});

module.exports = router;
