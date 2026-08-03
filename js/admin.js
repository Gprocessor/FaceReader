// admin.js  -  dashboard: stats, filterable records, CSV export
(function () {
  Auth.mount({
    formId: "loginForm", msgId: "loginMsg",
    protectedId: "protected", gateId: "gate", signOutId: "signOut",
  });

  const protectedEl = document.getElementById("protected");
  const observer = new MutationObserver(() => {
    if (protectedEl.style.display !== "none") { observer.disconnect(); init(); }
  });
  observer.observe(protectedEl, { attributes: true, attributeFilter: ["style"] });
  if (protectedEl.style.display !== "none") init();

  function init() {
    const tbody   = document.querySelector("#table tbody");
    const status  = document.getElementById("status");
    const refresh = document.getElementById("refresh");
    const exportBtn = document.getElementById("export");
    const fromEl  = document.getElementById("from");
    const toEl    = document.getElementById("to");
    const statPresent = document.getElementById("statPresent");
    const statStaff   = document.getElementById("statStaff");
    const statEvents  = document.getElementById("statEvents");

    async function loadStats() {
      try {
        const [s, staff] = await Promise.all([DB.presentToday(), DB.countEmployees()]);
        statPresent.textContent = s.present;
        statEvents.textContent = s.events;
        statStaff.textContent = staff;
      } catch { /* ignore */ }
    }

    async function load() {
      status.textContent = "Loading…";
      const from = fromEl.value ? new Date(fromEl.value).toISOString() : null;
      const to = toEl.value ? new Date(toEl.value + "T23:59:59").toISOString() : null;
      const rows = await DB.recentAttendance(500, from, to);
      tbody.innerHTML = "";
      rows.forEach((r) => {
        const e = r.employees || {};
        const badge = r.event_type === "check_in"
          ? '<span class="pill in">check in</span>'
          : '<span class="pill out">check out</span>';
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${new Date(r.marked_at).toLocaleString()}</td>
          <td>${e.full_name || "—"}</td>
          <td>${e.kronos_id || "—"}</td>
          <td>${e.department || "—"}</td>
          <td>${badge}</td>
          <td>${r.confidence ?? "—"}</td>`;
        tbody.appendChild(tr);
      });
      status.textContent = `${rows.length} records.`;
      window._rows = rows;
    }

    function toCSV(rows) {
      const head = ["Time", "Name", "KronosID", "Department", "Event", "Confidence"];
      const lines = rows.map((r) => {
        const e = r.employees || {};
        return [
          new Date(r.marked_at).toISOString(),
          e.full_name || "", e.kronos_id || "", e.department || "",
          r.event_type, r.confidence ?? "",
        ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
      });
      return [head.join(","), ...lines].join("\n");
    }

    exportBtn.addEventListener("click", () => {
      const csv = toCSV(window._rows || []);
      const blob = new Blob([csv], { type: "text/csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `attendance_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    });

    refresh.addEventListener("click", () => { load(); loadStats(); });
    load();
    loadStats();
  }
})();
