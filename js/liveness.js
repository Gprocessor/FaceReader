// =====================================================================
//  liveness.js  -  active anti-spoofing challenge (v2, robust blink)
//
//  Fixes the "no blink detected" timeout by:
//   1. Sampling fast (~60ms) so short blinks aren't missed.
//   2. Auto-calibrating each user's OPEN-eye EAR baseline, then treating
//      a blink as a dip below a RATIO of that baseline (works across
//      faces, cameras and lighting instead of a fixed threshold).
//   3. Tracking a rolling minimum so a single closed frame still counts.
//
//  Passes when the user BLINKS and then TURNS their head. Returns a
//  clean frontal descriptor for matching.
// =====================================================================

const Liveness = {
  async challenge(videoEl, cfg, onStep) {
    const step = (t) => onStep && onStep(t);

    // --- tunables (fall back to sane defaults if not in config) ------
    const timeout   = cfg.LIVENESS_TIMEOUT_MS || 12000;
    const turnRatio = cfg.HEAD_TURN_RATIO || 0.15;
    const dropRatio = cfg.BLINK_EAR_DROP_RATIO || 0.75; // blink = EAR < 75% of baseline
    const sampleMs  = 60;
    const calibMs   = 700; // time spent measuring the open-eye baseline

    const start = Date.now();

    // --- Phase 1: calibrate open-eye baseline -----------------------
    step("👁️ Keep your eyes OPEN — calibrating…");
    let baseline = 0, calibN = 0;
    let bestDescriptor = null;

    while (Date.now() - start < calibMs) {
      const r = await FaceEngine.detect(videoEl);
      if (r) {
        baseline += FaceEngine.earFromLandmarks(r.landmarks);
        calibN++;
        if (Math.abs(FaceEngine.headTurnRatio(r.landmarks, r.detection.box)) < 0.08)
          bestDescriptor = Array.from(r.descriptor);
      }
      await this._sleep(sampleMs);
    }
    if (calibN === 0) return { ok: false, reason: "No face detected — face the camera" };
    baseline = baseline / calibN;
    const blinkLevel = baseline * dropRatio;

    // --- Phase 2: detect a blink ------------------------------------
    step("👀 Now BLINK once…");
    let blinked = false, turned = false;
    let recentMin = baseline;

    while (Date.now() - start < timeout) {
      const r = await FaceEngine.detect(videoEl);
      if (r) {
        const ear  = FaceEngine.earFromLandmarks(r.landmarks);
        const turn = FaceEngine.headTurnRatio(r.landmarks, r.detection.box);

        // keep sharpest frontal frame for the eventual match
        if (Math.abs(turn) < 0.08) bestDescriptor = Array.from(r.descriptor);

        // rolling minimum so a fast closed frame still registers
        recentMin = Math.min(recentMin * 0.7 + ear * 0.3, ear);

        if (!blinked && (ear < blinkLevel || recentMin < blinkLevel)) {
          blinked = true;
          step("✅ Blink detected. Now slowly TURN your head left or right…");
        }

        if (blinked && !turned && Math.abs(turn) > turnRatio) {
          turned = true;
          step("✅ Movement confirmed. Hold still…");
        }

        if (blinked && turned) {
          await this._sleep(300);
          const finalR = await FaceEngine.detect(videoEl);
          const desc = finalR ? Array.from(finalR.descriptor) : bestDescriptor;
          if (!desc) return { ok: false, reason: "Lost face at final capture" };
          return { ok: true, descriptor: desc };
        }
      }
      await this._sleep(sampleMs);
    }

    return {
      ok: false,
      reason: blinked
        ? "Timed out — please turn your head next time"
        : "Timed out — blink a little more deliberately",
    };
  },

  _sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  },
};

window.Liveness = Liveness;
