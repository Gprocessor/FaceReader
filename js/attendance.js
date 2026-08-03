// attendance.js  -  kiosk mode: liveness challenge -> match -> log
(async function () {
  const cfg    = window.APP_CONFIG;
  const video  = document.getElementById("video");
  const canvas = document.getElementById("overlay");
  const status = document.getElementById("status");
  const result = document.getElementById("result");
  const scanBtn = document.getElementById("scanBtn");
  const autoChk = document.getElementById("autoScan");
  const presentEl = document.getElementById("present");

  let busy = false;

  await FaceEngine.loadModels(status);
  await FaceEngine.startCamera(video);
  FaceEngine.startOverlay(video, canvas);
  status.textContent = "Ready. Press Scan and follow the prompts.";
  updateStats();

  async function scanOnce() {
    if (busy) return;
    busy = true;
    scanBtn.disabled = true;
    show("", "");
    try {
      let descriptor;

      if (cfg.REQUIRE_LIVENESS) {
        const live = await Liveness.challenge(video, cfg, (t) => (status.textContent = t));
        if (!live.ok) { show("🚫 " + live.reason, "warn"); return; }
        descriptor = live.descriptor;
      } else {
        status.textContent = "Scanning…";
        const q = await FaceEngine.getQualityDescriptor(video, cfg);
        if (!q.ok) { show(q.reason, "warn"); return; }
        descriptor = q.descriptor;
      }

      status.textContent = "Matching…";
      const match = await DB.matchFace(descriptor, cfg.MATCH_THRESHOLD);
      if (!match) { show("Face not recognised", "warn"); return; }

      // Debounce repeated marks
      const last = await DB.lastEventFor(match.employee_id);
      if (last && Date.now() - last.at.getTime() < cfg.DEBOUNCE_SECONDS * 1000) {
        show(`${match.full_name} already marked moments ago`, "warn");
        return;
      }

      const eventType = await DB.nextEventType(match.employee_id);
      const confidence = Number((1 - match.distance).toFixed(2));
      await DB.markAttendance(match.employee_id, confidence, eventType);

      const verb = eventType === "check_in" ? "checked in" : "checked out";
      const icon = eventType === "check_in" ? "🟢" : "🔴";
      show(`${icon} ${match.full_name} — ${verb} (conf ${confidence})`, "ok");
      updateStats();
    } catch (err) {
      show("❌ " + (err.message || err), "warn");
    } finally {
      busy = false;
      scanBtn.disabled = false;
      status.textContent = "Ready.";
    }
  }

  async function updateStats() {
    try {
      const s = await DB.presentToday();
      presentEl.textContent = `👥 Present today: ${s.present} · Events: ${s.events}`;
    } catch { /* ignore */ }
  }

  function show(msg, cls) {
    result.textContent = msg;
    result.className = "result " + cls;
  }

  scanBtn.addEventListener("click", scanOnce);
  setInterval(() => { if (autoChk.checked && !busy) scanOnce(); }, 3500);
})();
