// enroll.js  -  capture several QUALITY samples of a new person's face
(function () {
  Auth.mount({
    formId: "loginForm", msgId: "loginMsg",
    protectedId: "protected", gateId: "gate", signOutId: "signOut",
  });

  // Only start the camera once the protected area is actually visible.
  const protectedEl = document.getElementById("protected");
  const observer = new MutationObserver(() => {
    if (protectedEl.style.display !== "none") { observer.disconnect(); init(); }
  });
  observer.observe(protectedEl, { attributes: true, attributeFilter: ["style"] });
  if (protectedEl.style.display !== "none") init();

  async function init() {
    const cfg     = window.APP_CONFIG;
    const video   = document.getElementById("video");
    const canvas  = document.getElementById("overlay");
    const status  = document.getElementById("status");
    const form    = document.getElementById("enrollForm");
    const captureBtn = document.getElementById("captureBtn");
    const saveBtn = document.getElementById("saveBtn");
    const counter = document.getElementById("counter");

    let samples = [];
    const NEEDED = cfg.ENROLL_SAMPLES;

    await FaceEngine.loadModels(status);
    await FaceEngine.startCamera(video);
    FaceEngine.startOverlay(video, canvas);
    status.textContent = `Camera ready. Enter details, then capture ${NEEDED} samples.`;

    captureBtn.addEventListener("click", async () => {
      status.textContent = "Analysing…";
      const q = await FaceEngine.getQualityDescriptor(video, cfg);
      if (!q.ok) { status.textContent = "⚠️ " + q.reason; return; }

      // Reject a near-duplicate of an existing sample (encourage variety)
      const dup = samples.some((s) => l2(s, q.descriptor) < 0.2);
      if (dup) { status.textContent = "Too similar — change angle slightly."; return; }

      samples.push(q.descriptor);
      counter.textContent = `${samples.length}/${NEEDED} captured`;
      saveBtn.disabled = samples.length < NEEDED;
      status.textContent = samples.length >= NEEDED
        ? "Enough good samples — you can Save now."
        : "Captured ✔ Turn head slightly and capture again.";
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (samples.length < NEEDED) return;
      saveBtn.disabled = true;
      try {
        status.textContent = "Saving to Supabase…";
        const emp = await DB.createEmployee({
          kronos_id: form.kronos_id.value.trim(),
          full_name: form.full_name.value.trim(),
          department: form.department.value.trim(),
        });
        for (const s of samples) await DB.addEmbedding(emp.id, s);
        status.textContent = `✅ Enrolled ${emp.full_name} (${samples.length} samples).`;
        form.reset();
        samples = [];
        counter.textContent = `0/${NEEDED} captured`;
        saveBtn.disabled = true;
      } catch (err) {
        status.textContent = "❌ " + (err.message || err);
        saveBtn.disabled = false;
      }
    });

    function l2(a, b) {
      let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
      return Math.sqrt(s);
    }
  }
})();
