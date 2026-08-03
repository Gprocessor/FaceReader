// =====================================================================
//  db.js  -  thin wrapper around supabase-js
// =====================================================================

const { createClient } = supabase;
const sb = createClient(
  window.APP_CONFIG.SUPABASE_URL,
  window.APP_CONFIG.SUPABASE_ANON_KEY
);
window.sb = sb; // shared with auth.js

const DB = {
  // ---- Enrollment -------------------------------------------------
  async createEmployee({ kronos_id, full_name, department }) {
    const { data, error } = await sb
      .from("employees")
      .insert({ kronos_id, full_name, department })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async addEmbedding(employee_id, embedding) {
    const { error } = await sb
      .from("face_embeddings")
      .insert({ employee_id, embedding });
    if (error) throw error;
  },

  async countEmployees() {
    const { count, error } = await sb
      .from("employees")
      .select("*", { count: "exact", head: true });
    if (error) throw error;
    return count || 0;
  },

  // ---- Matching (server-side pgvector) ----------------------------
  async matchFace(embedding, threshold) {
    const { data, error } = await sb.rpc("match_face", {
      query_embedding: embedding,
      match_threshold: threshold,
    });
    if (error) throw error;
    return data && data.length ? data[0] : null;
  },

  // ---- Attendance -------------------------------------------------
  async lastEventFor(employee_id) {
    const { data } = await sb
      .from("attendance")
      .select("marked_at, event_type")
      .eq("employee_id", employee_id)
      .order("marked_at", { ascending: false })
      .limit(1);
    return data && data.length
      ? { at: new Date(data[0].marked_at), type: data[0].event_type }
      : null;
  },

  // Decide check_in vs check_out from the person's last event.
  async nextEventType(employee_id) {
    const last = await this.lastEventFor(employee_id);
    if (!last) return "check_in";
    const hrs = (Date.now() - last.at.getTime()) / 36e5;
    if (last.type === "check_in" && hrs < window.APP_CONFIG.SESSION_TOGGLE_HOURS)
      return "check_out";
    return "check_in";
  },

  async markAttendance(employee_id, confidence, event_type) {
    const { error } = await sb
      .from("attendance")
      .insert({ employee_id, confidence, event_type });
    if (error) throw error;
  },

  async recentAttendance(limit = 200, fromDate = null, toDate = null) {
    let q = sb
      .from("attendance")
      .select("marked_at, event_type, confidence, employees(full_name, kronos_id, department)")
      .order("marked_at", { ascending: false })
      .limit(limit);
    if (fromDate) q = q.gte("marked_at", fromDate);
    if (toDate) q = q.lte("marked_at", toDate);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  },

  // Distinct people who checked in today (for the stats bar).
  async presentToday() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const { data, error } = await sb
      .from("attendance")
      .select("employee_id, event_type, marked_at")
      .gte("marked_at", start.toISOString());
    if (error) throw error;
    const ids = new Set(data.map((r) => r.employee_id));
    return { present: ids.size, events: data.length };
  },
};

window.DB = DB;
