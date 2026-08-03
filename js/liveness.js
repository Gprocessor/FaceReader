// =====================================================================
//  liveness.js  -  active anti-spoofing challenge
//  The user must (1) BLINK and (2) TURN their head to prove they are a
//  live person, not a printed photo or a static screen image.
//  Returns a captured descriptor only after the challenge passes.
// =====================================================================

const Liveness = {
  // Run the full challenge against a live <video>. `onStep` reports
  // progress text to the UI. Resolves { ok, descriptor, reason }.
  async challenge(videoEl, cfg, onStep) {
    const start = Date.now();
    const step = (t) => onStep && onStep(t);

    let blinked = false;
    let turned = false;
    let eyesWereOpen = false;
    let bestDescriptor = null;

    step("👀 Look at the camera and BLINK…");

    while (Date.now() - start < cfg.LIVENESS_TIMEOUT_MS) {
      const r = await FaceEngine.detect(videoEl);
      if (r) {
        const ear = FaceEngine.earFromLandmarks(r.landmarks);
        const turn = FaceEngine.headTurnRatio(r.landmarks, r.detection.box);

        // Keep the sharpest frontal descriptor for later matching
        if (Math.abs(turn) < 0.08) bestDescriptor = Array.from(r.descriptor);

        // Blink detection: eyes open -> closed -> (open) counts as a blink
        if (ear > cfg.BLINK_EAR_THRESHOLD + 0.05) eyesWereOpen = true;
        if (!blinked && eyesWereOpen && ear < cfg.BLINK_EAR_THRESHOLD) {
          blinked = true;
          step("✅ Blink detected. Now slowly TURN your head left or right…");
        }

        // Head-turn detection
        if (blinked && !turned && Math.abs(turn) > cfg.HEAD_TURN_RATIO) {
          turned = true;
          step("✅ Movement confirmed. Hold still…");
        }

        if (blinked && turned) {
          // Grab a final clean frontal frame for the match
          await this._sleep(300);
          const finalR = await FaceEngine.detect(videoEl);
          const desc = finalR ? Array.from(finalR.descriptor) : bestDescriptor;
          if (!desc) return { ok: false, reason: "Lost face at final capture" };
          return { ok: true, descriptor: desc };
        }
      }
      await this._sleep(120);
    }

    return {
      ok: false,
      reason: blinked
        ? "Timed out — please turn your head next time"
        : "Timed out — no blink detected (possible photo)",
    };
  },

  _sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  },
};

window.Liveness = Liveness;
