const express = require("express");
const mongoose = require("mongoose");
const Session = require("../models/session");
const Slot = require("../models/slot");
const { protect } = require("../middleware/authMiddleware");
const { sessionPhase, sessionTimeline } = require("../sessionTimeline");
const { callFreeLLM } = require("./aiRoutes");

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
    recapSummary: session.recapSummary || "",
    feedback: (session.feedback || []).find(f => String(f.user) === String(userId) && f.reviewVersion === 2) || null,
    cueCount: privateCues.length,
    aiCues: privateCues,
    transcriptCount: (session.transcript || []).length,
    transcript: session.transcript || [],
  };
}

async function generateRecapSummary(session) {
  const cues = session.aiCues || [];
  const transcript = session.transcript || [];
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
        timeline: s.timeline,
        utcStart: s.utcStart,
        partnerName: partner ? partner.name : "Matched Partner",
        partnerTimezone: partner ? partner.timezone : "UTC",
      };
    });

    res.json({ sessions: formatted });
  } catch (error) {
    res.status(500).json({ message: "Failed to load upcoming sessions." });
  }
});

// GET /api/sessions/recaps — Fetch completed sessions & real dashboard stats
router.get("/recaps", protect, async (req, res) => {
  try {
    const sessions = await Session.find({
      participants: req.user._id,
      status: "completed",
    })
      .populate("participants", "name timezone")
      .sort({ endedAt: -1, updatedAt: -1 })
      .limit(25);

    const recaps = sessions.map((s) => formatRecap(s, req.user._id));
    const totalSeconds = recaps.reduce((sum, r) => sum + r.durationSeconds, 0);
    const totalCues = recaps.reduce((sum, r) => sum + r.cueCount, 0);

    res.json({
      recaps,
      stats: {
        totalSessions: recaps.length,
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

    const bypassGate = process.env.BYPASS_ROOM_TIME_GATE === "true";
    const opensAt = sessionTimeline(session.utcStart, session.mode).warmupStartAt;
    if (!bypassGate && session.status !== "active" && Date.now() < opensAt.getTime()) {
      return res.status(403).json({ message: "Your room opens 3 minutes before the scheduled start.", opensAt });
    }
    session.timeline = sessionTimeline(session.utcStart, session.mode, Number(session.timeline?.phaseDurationSeconds) || 900);
    if (session.status === "scheduled" && Date.now() >= +session.timeline.warmupStartAt) { session.status = "active"; await session.save(); }
    res.json({ authorized: true, session });
  } catch (error) {
    res.status(400).json({ message: "Invalid room ID." });
  }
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

    res.json({ recap: formatRecap(session, req.user._id) });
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
    const lines = (session.transcript || []).filter(t => String(t.user) === String(req.user._id) && t.round === round).map(t => t.text).filter(Boolean);
    res.json({ lines, language });
  } catch {
    res.status(500).json({ message: "Could not load speech review." });
  }
});

// Generate feedback only from text the speaker has explicitly reviewed.
router.post("/:id/feedback", protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid room ID." });
    const session = await Session.findById(req.params.id);
    if (!session || !isParticipant(session, req.user._id)) return res.status(404).json({ message: "Session not found." });
    if (session.status !== "completed") return res.status(409).json({ message: "Feedback is available after the call." });
    const lines = Array.isArray(req.body?.confirmedLines)
      ? req.body.confirmedLines.filter(t => typeof t === "string").map(t => t.trim().slice(0, 500)).filter(Boolean).slice(0, 150) : [];
    if (req.body?.confirmed !== true || !lines.length) return res.status(422).json({ message: "Review and confirm your words before generating feedback." });
    const round = session.mode === "peer" || String(session.participants[1]) === String(req.user._id) ? 1 : 2;
    const languages = session.participantLanguages?.find(p => String(p.user) === String(req.user._id));
    const language = (round === 1 ? languages?.round1 : languages?.round2) ||
      (session.mode === "peer" || round === 1 ? session.targetLanguage : req.user.targetLanguage);
    const result = await callFreeLLM([
      { role: "system", content: 'You are a language tutor. Return JSON only with corrections (array of {original, suggested, explanation}) and tips (array of strings). The user has reviewed the text. Quote only clear actual mistakes from it. Keep suggested sentences in targetLanguage. Never translate them into another language. Explain in knownLanguage. Omit incomplete fragments, valid alternatives and stylistic preferences. Do not invent errors or pronunciation observations. Give up to 10 corrections and 3 practical conversation tips. An empty corrections array is appropriate.' },
      { role: "user", content: JSON.stringify({ knownLanguage: req.user.knownLanguage, targetLanguage: language, confirmedLearnerText: lines }) }
    ], 1200);
    if (!result) return res.status(503).json({ message: "AI feedback is currently unavailable." });
    let parsed;
    try { parsed = JSON.parse(result.text.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim()); }
    catch { return res.status(502).json({ message: "The coach returned an unreadable response. Please retry." }); }
    const corrections = (Array.isArray(parsed.corrections) ? parsed.corrections : [])
      .filter(c => c && typeof c.original === "string" && lines.some(line => line.includes(c.original)) && c.original.trim() && typeof c.suggested === "string" && typeof c.explanation === "string")
      .slice(0, 10).map(c => ({ original: c.original.slice(0, 500), suggested: c.suggested.slice(0, 500), explanation: c.explanation.slice(0, 500) }));
    const tips = (Array.isArray(parsed.tips) ? parsed.tips : []).filter(t => typeof t === "string").slice(0, 3).map(t => t.slice(0, 500));
    const feedback = { user: req.user._id, reviewVersion: 2, corrections, tips };
    await Session.updateOne({ _id: session._id }, { $pull: { feedback: { user: req.user._id, reviewVersion: 2 } } });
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
    const { phase, phaseEndsAt, timeline } = sessionPhase(session);
    if (phase === "scheduled") return res.status(403).json({ message: "The room is not open yet." });
    if (phase === "complete" && session.status !== "completed") {
      session.status = "completed";
      session.endedAt = timeline.endAt;
      session.durationSeconds = Math.round((+timeline.endAt - +timeline.warmupStartAt) / 1000);
      await Slot.updateMany({ sessionId: session._id }, { $set: { status: "completed" } });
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

    const reportedDuration = Math.max(
      0,
      Math.min(14400, Math.round(Number(req.body?.durationSeconds) || 0))
    );
    const timeline = sessionTimeline(session.utcStart, session.mode, Number(session.timeline?.phaseDurationSeconds) || 900);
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

    if (!session.recapSummary) {
      session.recapSummary = await generateRecapSummary(session);
    }

    await session.save();
    res.json({ recap: formatRecap(session, req.user._id) });
  } catch (error) {
    console.error("Complete session error:", error);
    res.status(500).json({ message: "Failed to finalize session recap." });
  }
});

module.exports = router;
