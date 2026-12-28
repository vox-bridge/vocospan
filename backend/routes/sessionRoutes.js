const express = require("express");
const mongoose = require("mongoose");
const Session = require("../models/session");
const Slot = require("../models/slot");
const { protect } = require("../middleware/authMiddleware");
const { sessionPhase, sessionTimeline, sessionRoundSeconds } = require("../sessionTimeline");
const { callFreeLLM } = require("./aiRoutes");
const { sentenceUnits, filterCorrections, learnerSpeech } = require('../feedbackQuality');
const { parseFeedbackResponse, feedbackBatches } = require('../feedbackResponse');
const User = require('../models/user');

const router = express.Router();

function isParticipant(session, userId) {
  return session.participants.some(
    (p) => String(p._id || p) === String(userId)
  );
}

function formatRecap(session, userId) {
  const partner = session.participants.find(
    (p) => String(p._id || p) !== String(userId)
  );
  // Keep each user's AI whisper cues private to them
      const privateCues = (session.aiCues || []).filter(
    (c) => String(c.user) === String(userId)
  );

  return {
    id: session._id,
    roomCode: session.roomCode,
    mode: session.mode === "peer" ? "Same-Language Duo" : "Tandem Exchange",
    targetLanguage: session.targetLanguage,
    levelSummary: session.levelSummary || "",
    round1Topic: session.round1Topic || "",
    round2Topic: session.round2Topic || "",
    slotLabel: session.slotLabel,
    levelSummary: session.levelSummary || "",
    round1Topic: session.round1Topic || "",
    round2Topic: session.round2Topic || "",
    status: session.status,
    partnerName: partner?.name || "Matched Partner",
    partnerTimezone: partner?.timezone || "UTC",
    durationSeconds: session.durationSeconds || 0,
    endedAt: session.endedAt || session.updatedAt,
    recapSummary: (session.personalSummaries || []).find(s => String(s.user) === String(userId))?.text || '',
    feedback: (session.feedback || []).find(f => String(f.user) === String(userId) && f.reviewVersion === 4) || null,
    cueCount: privateCues.length,
    aiCues: privateCues,
    transcriptCount: (session.transcript || []).length,
    transcript: session.transcript || [],
  };
}

async function generateRecapSummary(session, userId) {
  const cues = (session.aiCues || []).filter(c => String(c.user) === String(userId));
  const transcript = (session.transcript || []).filter(t => String(t.user) === String(userId));
  if (cues.length === 0 && transcript.length === 0) return "";

  const cueLines = cues
    .slice(-15)
    .map((c) => `- [${c.category}] ${c.improved} (${c.notes || ""})`)
    .join("\n");
  const transcriptLines = transcript
    .slice(-20)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join("\n");

  const result = await callFreeLLM(
    [
      {
        role: "user",
        content: `Write 2 concise, encouraging sentences directly to you using the word you. No introduction or preamble (never say Here's a summary or Summary:). Highlight what you should review next.\n\nCues:\n${cueLines}\n\nTranscript snippet:\n${transcriptLines}`,
      },
    ],
    180
  );

  return result ? result.text.replace(/^\s*(?:(?:here(?:'|’)s\s+(?:a\s+)?summary|summary|recap)\s*[:—-].*?(?:\r?\n|$)\s*)+/i, "").replace(/^\s+/, "").slice(0, 600) : "";
}

// GET /api/sessions/upcoming — Fetch matched upcoming/active sessions
router.get("/upcoming", protect, async (req, res) => {
  try {
    const sessions = await Session.find({
      participants: req.user._id,
      status: { $in: ["scheduled", "active"] },
    })
      .populate("participants", "name timezone")
      .sort({ utcStart: 1 });

    const formatted = sessions.map((s) => {
      const partner = s.participants.find(
        (p) => String(p._id) !== String(req.user._id)
      );
      return {
        id: s._id,
        roomCode: s.roomCode,
        mode: s.mode === "peer" ? "Same-Language Duo" : "Tandem Exchange",
        targetLanguage: s.targetLanguage,
        slotLabel: s.slotLabel,
        levelSummary: s.levelSummary || "",
        round1Topic: s.round1Topic || "",
        round2Topic: s.round2Topic || "",
        timeline: sessionPhase(s).timeline,
        utcStart: s.utcStart,
        partnerName: partner ? partner.name : "Matched Partner",
        partnerTimezone: partner ? partner.timezone : "UTC",
      };
    });

    const cancellations = await Session.find({ participants: req.user._id, status: 'cancelled', rematchPending: { $ne: true },
      cancelledBy: { $nin: [req.user._id, null] }, updatedAt: { $gte: new Date(Date.now() - 86400000) } })
      .select('_id replacementSessionId utcStart updatedAt').sort({ updatedAt: -1 }).limit(10);
    res.json({ sessions: formatted, cancellations });
  } catch (error) {
    res.status(500).json({ message: "Failed to load upcoming sessions." });
  }
});

// GET /api/sessions/recaps — Fetch completed sessions & real dashboard stats
router.get("/recaps", protect, async (req, res) => {
  try {
    const offset = Math.max(0, Math.min(100000, Math.floor(Number(req.query.offset) || 0)));
    const sessions = await Session.find({
      participants: req.user._id,
      status: "completed",
    })
      .populate("participants", "name timezone")
      .sort({ endedAt: -1, updatedAt: -1 })
      .skip(offset).limit(26);

    const hasMore = sessions.length > 25;
    const recaps = sessions.slice(0, 25).map(s => {
      const { transcript, aiCues, ...recap } = formatRecap(s, req.user._id);
      return recap;
    });
    const [totals] = await Session.aggregate([
      { $match: { participants: req.user._id, status: 'completed' } },
      { $group: { _id: null, count: { $sum: 1 }, seconds: { $sum: '$durationSeconds' },
        cues: { $sum: { $size: { $filter: { input: { $ifNull: ['$aiCues', []] }, as: 'cue', cond: { $eq: ['$$cue.user', req.user._id] } } } } } } }
    ]);
    const totalSeconds = totals?.seconds || 0;
    const totalCues = totals?.cues || 0;

    res.json({
      recaps,
      hasMore,
      autoFeedbackEnabled: req.user.autoRecapEnabled !== false,
      stats: {
        totalSessions: totals?.count || 0,
        totalMinutes: Math.round(totalSeconds / 60),
        totalCues,
      },
    });
  } catch (error) {
    console.error("Load recaps error:", error);
    res.status(500).json({ message: "Failed to load session recaps." });
  }
});

// GET /api/sessions/:id/authorize — Verify the user is 1 of the 2 participants
router.get("/:id/authorize", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid room ID." });
    }

    const session = await Session.findById(req.params.id).populate(
      "participants",
      "name timezone"
    );
    if (!session) {
      return res.status(404).json({ message: "Room session not found." });
    }

    if (!isParticipant(session, req.user._id)) {
      return res.status(403).json({
        message: "Access denied: You are not assigned to this room.",
      });
    }

    if (session.status === 'cancelled') return res.status(409).json({ message: 'This booking was cancelled.' });

    const bypassGate = process.env.BYPASS_ROOM_TIME_GATE === "true";
    const opensAt = sessionTimeline(session.utcStart, session.mode).warmupStartAt;
    if (!bypassGate && session.status !== "active" && Date.now() < opensAt.getTime()) {
        return res.status(403).json({ message: "Your room opens 2 minutes before the scheduled start.", opensAt });
    }
    session.timeline = sessionTimeline(session.utcStart, session.mode, sessionRoundSeconds(session));
    if (session.status === "scheduled" && Date.now() >= +session.timeline.warmupStartAt) { session.status = "active"; await session.save(); }
    res.json({ authorized: true, session });
  } catch (error) {
    res.status(400).json({ message: "Invalid room ID." });
  }
});

// Booking changes are available even before the room opens.
router.get('/:id/booking-state', protect, async (req, res) => {
  try {
    const session = await Session.findOne({ _id: req.params.id, participants: req.user._id });
    if (!session) return res.status(404).json({ message: 'Booking not found.' });
    const otherCancelled = session.status === 'cancelled' && String(session.cancelledBy) !== String(req.user._id);
    res.json({ status: session.status, rematchPending: session.rematchPending === true, replacementSessionId: otherCancelled ? session.replacementSessionId : null });
  } catch { res.status(400).json({ message: 'Could not load booking state.' }); }
});

// GET /api/sessions/:id/recap — Fetch a single session recap for export
router.get("/:id/recap", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid room ID." });
    }

    const session = await Session.findById(req.params.id).populate(
      "participants",
      "name timezone"
    );
    if (!session) {
      return res.status(404).json({ message: "Session not found." });
    }
    if (!isParticipant(session, req.user._id)) {
      return res.status(403).json({ message: "Access denied." });
    }

    res.json({ recap: formatRecap(session, req.user._id), autoFeedbackEnabled: req.user.autoRecapEnabled !== false });
  } catch (error) {
    res.status(500).json({ message: "Failed to load session recap." });
  }
});

// Recognition is a draft. Let each speaker review their own words first.
router.get("/:id/speech-review", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid room ID." });
    const session = await Session.findById(req.params.id);
    if (!session || !isParticipant(session, req.user._id)) return res.status(404).json({ message: "Session not found." });
    if (session.status !== "completed") return res.status(409).json({ message: "Review is available after the call." });
    const round = session.mode === "peer" || String(session.participants[1]) === String(req.user._id) ? 1 : 2;
    const languages = session.participantLanguages?.find(p => String(p.user) === String(req.user._id));
    const language = (round === 1 ? languages?.round1 : languages?.round2) ||
      (session.mode === "peer" || round === 1 ? session.targetLanguage : req.user.targetLanguage);
    const people = await User.find({ _id: { $in: session.participants } }).select('name').lean();
    const legacyName = people.filter(p => p.name === req.user.name).length === 1 ? req.user.name : null;
    const lines = learnerSpeech(session.transcript, req.user._id, round, session.mode, legacyName);
    res.json({ lines, language });
  } catch {
    res.status(500).json({ message: "Could not load speech review." });
  }
});

// Generate from saved speech by default. Reviewed text remains an optional override.
router.post("/:id/feedback", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid room ID." });
    const session = await Session.findById(req.params.id);
    if (!session || !isParticipant(session, req.user._id)) return res.status(404).json({ message: "Session not found." });
    if (session.status !== "completed") return res.status(409).json({ message: "Feedback is available after the call." });
    const round = session.mode === "peer" || String(session.participants[1]) === String(req.user._id) ? 1 : 2;
    const manual = req.body?.confirmed === true;
    const existing = (session.feedback || []).find(f => String(f.user) === String(req.user._id) && f.reviewVersion === 4);
    if (!manual && existing && !existing.partial) return res.json({ feedback: existing });
    let legacyName = null;
    if (!manual && (session.transcript || []).some(t => !t.user && t.speaker)) {
      const people = await User.find({ _id: { $in: session.participants } }).select('name').lean();
      if (people.filter(p => p.name === req.user.name).length === 1) legacyName = req.user.name;
    }
    const source = manual && Array.isArray(req.body?.confirmedLines) ? req.body.confirmedLines
      : learnerSpeech(session.transcript, req.user._id, round, session.mode, legacyName);
    const lines = [...new Set(source.filter(t => typeof t === 'string').map(t => t.trim().slice(0, 500)).filter(t => /[\p{L}]/u.test(t)))].slice(0, 150);
    if (!lines.length) return res.json({ feedback: null, insufficientSpeech: true });
    const languages = session.participantLanguages?.find(p => String(p.user) === String(req.user._id));
    const language = (round === 1 ? languages?.round1 : languages?.round2) ||
      (session.mode === "peer" || round === 1 ? session.targetLanguage : req.user.targetLanguage);
    const locale = ({ German: 'de', Spanish: 'es', French: 'fr', Japanese: 'ja', English: 'en' })[String(language).split(' ')[0]] || 'en';
    const units = sentenceUnits(lines, locale);
    const batches = feedbackBatches(units.slice(0, 150));
    const responses = [];
    let nextBatch = 0;
    async function processBatch() {
      while (nextBatch < batches.length) {
        const index = nextBatch++;
        const batch = batches[index];
        const result = await callFreeLLM([
      { role: 'system', content: 'The speech was automatically transcribed and has not necessarily been verified. Treat unclear or implausible recognition as uncertain, and omit it. Do not infer mistakes from likely transcription errors. Limit this response to at most 4 corrections and 2 tips. Return complete valid JSON without markdown.' },
      { role: "system", content: 'You are a careful language tutor. Return JSON only with corrections (array of {original, suggested, explanation}) and tips (array of strings). Each original MUST be one complete item from reviewedSentences, copied verbatim. Give at most one correction per item. Suggested MUST be the complete corrected sentence in targetLanguage, preserving the intended meaning and changing only clear grammatical or vocabulary errors. Explain the specific error in knownLanguage. Never split a sentence into words or clauses. Never give identical suggestions, stylistic alternatives, translations, or corrections for valid informal speech. If intent is unclear, omit the correction. Do not invent pronunciation observations. Give up to 10 corrections and 3 practical tips. An empty corrections array is appropriate.' },
      { role: "user", content: JSON.stringify({ knownLanguage: req.user.knownLanguage, targetLanguage: language, reviewedSentences: batch }) }
        ], 1600, parseFeedbackResponse);
        responses[index] = result ? parseFeedbackResponse(result.text) : null;
      }
    }
    await Promise.all([processBatch(), processBatch()]);
    if (!responses.some(Boolean)) return res.status(503).json({ message: 'The AI coach could not produce readable feedback. Please retry.' });
    const partial = responses.some(value => !value);
    const corrections = filterCorrections(responses.filter(Boolean).flatMap(r => r.corrections), units);
    const tips = [...new Set(responses.filter(Boolean).flatMap(r => r.tips).filter(t => typeof t === 'string').map(t => t.trim().slice(0, 500)).filter(Boolean))].slice(0, 3);
    const feedback = { user: req.user._id, reviewVersion: 4, partial, corrections, tips };
    await Session.updateOne({ _id: session._id }, { $pull: { feedback: { user: req.user._id } } });
    await Session.updateOne({ _id: session._id }, { $push: { feedback } });
    res.json({ feedback });
  } catch (error) {
    console.error("Feedback generation error:", error);
    res.status(500).json({ message: "Could not generate feedback." });
  }
});

router.post("/:id/phase", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid room ID." });
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ message: "Session not found." });
    if (!isParticipant(session, req.user._id)) return res.status(403).json({ message: "Access denied." });
    const state = sessionPhase(session);
    const { timeline } = state;
    const phase = session.status === 'completed' ? 'complete' : state.phase;
    const phaseEndsAt = phase === 'complete' ? (session.endedAt || timeline.endAt) : state.phaseEndsAt;
    if (session.status === 'cancelled') return res.status(409).json({ message: 'This session was cancelled or did not take place.' });
    if (phase === "scheduled") return res.status(403).json({ message: "The room is not open yet." });
    if (phase === "complete" && session.status !== "completed") {
      session.status = session.attendanceTracked && session.joinedUsers.length < 2 ? 'cancelled' : 'completed';
      session.endedAt = timeline.endAt;
      session.durationSeconds = Math.round((+timeline.endAt - +timeline.warmupStartAt) / 1000);
      await Slot.updateMany({ sessionId: session._id }, { $set: { status: session.status } });
      await session.save();
    } else if (session.status === "scheduled") {
      session.status = "active";
      await session.save();
    }
    const languages = session.participantLanguages?.find(p => String(p.user) === String(req.user._id));
    const language = phase === "round2" ? (languages?.round2 || req.user.knownLanguage) : (languages?.round1 || session.targetLanguage);
    res.json({ phase, phaseEndsAt, language, topic: phase === "round2" ? session.round2Topic : session.round1Topic, sessionStatus: session.status });
  } catch (error) { console.error("Session phase error:", error); res.status(500).json({ message: "Could not load session phase." }); }
});

// POST /api/sessions/:id/transcript — Save a spoken transcript snippet
router.post("/:id/transcript", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid room ID." });
    }

    const cleanText = String(req.body?.text || "").trim().slice(0, 500);
    if (!cleanText) {
      return res.status(400).json({ message: "Transcript text is required." });
    }

    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: "Session not found." });
    }
    if (!isParticipant(session, req.user._id)) {
      return res.status(403).json({ message: "Access denied." });
    }

    const { phase } = sessionPhase(session);
    if (!["warmup", "round1", "round2"].includes(phase) || session.status === "completed") {
      return res.status(409).json({ message: "Speech capture is not active." });
    }
    await Session.updateOne({ _id: session._id }, {
      $push: { transcript: { $each: [{
        speaker: req.user.name || "Speaker",
        user: req.user._id,
        text: cleanText,
        round: phase === "warmup" ? 0 : phase === "round2" ? 2 : 1,
        createdAt: new Date(),
      }], $slice: -2000 } }
    });
    res.status(201).json({ saved: true });
  } catch (error) {
    console.error("Save transcript error:", error);
    res.status(500).json({ message: "Failed to save transcript snippet." });
  }
});

// POST /api/sessions/:id/complete — Save duration, generate AI summary, mark completed
router.post("/:id/complete", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid room ID." });
    }

    const session = await Session.findById(req.params.id).populate(
      "participants",
      "name timezone"
    );
    if (!session) {
      return res.status(404).json({ message: "Session not found." });
    }
    if (!isParticipant(session, req.user._id)) {
      return res.status(403).json({ message: "Access denied." });
    }

    if (session.status === 'cancelled') return res.status(409).json({ message: 'This session was cancelled.' });
    if (session.attendanceTracked && session.joinedUsers.length < 2) {
      await Session.updateOne({ _id: session._id }, { $set: { status: 'cancelled', endedAt: new Date() } });
      await Slot.updateMany({ sessionId: session._id }, { $set: { status: 'cancelled' } });
      return res.status(409).json({ message: 'Both speakers did not join this session.' });
    }

    const reportedDuration = Math.max(
      0,
      Math.min(14400, Math.round(Number(req.body?.durationSeconds) || 0))
    );
    const timeline = sessionTimeline(session.utcStart, session.mode, sessionRoundSeconds(session));
    if (session.status !== "completed") {
      session.status = "completed";
      session.endedAt = new Date();
    }
    session.durationSeconds = Math.max(0, Math.round((Math.min(Date.now(), +timeline.endAt) - +timeline.warmupStartAt) / 1000));
    // Release both participants' slots so the time window can be booked again
    await Slot.updateMany(
      {
        user: { $in: session.participants.map((p) => p._id || p) },
        utcStart: session.utcStart,
        status: { $in: ["open", "matched"] },
      },
      { $set: { status: "completed" } }
    );

    let personal = (session.personalSummaries || []).find(s => String(s.user) === String(req.user._id));
    if (!personal && req.user.autoRecapEnabled !== false) {
      const text = await generateRecapSummary(session, req.user._id);
      if (text) {
        personal = { user: req.user._id, text };
        await Session.updateOne({ _id: session._id }, { $pull: { personalSummaries: { user: req.user._id } } });
        await Session.updateOne({ _id: session._id }, { $push: { personalSummaries: personal } });
      }
    }

    await session.save();
    res.json({ recap: { ...formatRecap(session, req.user._id), recapSummary: personal?.text || '' } });
  } catch (error) {
    console.error("Complete session error:", error);
    res.status(500).json({ message: "Failed to finalize session recap." });
  }
});

module.exports = router;
