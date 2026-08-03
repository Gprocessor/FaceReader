// =====================================================================
//  CONFIG  -  fill in your own Supabase project details below.
//  Project Settings -> API  ->  URL  and  anon/public key
//  (The anon key is safe to expose in a static site; protect data with RLS.)
// =====================================================================
window.APP_CONFIG = {
  SUPABASE_URL: "https://iwxeqnxowxfhchqakoio.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_iVx99to0cpF2G-36w4uxlQ_XoIuT8HO",

  // --- Matching -----------------------------------------------------
  // L2 distance. Lower = stricter. face-api.js recommends 0.6.
  MATCH_THRESHOLD: 0.55,

  // Seconds before the SAME person can be marked again
  DEBOUNCE_SECONDS: 30,

  // --- Liveness (anti-spoofing) ------------------------------------
  // Require a live challenge (blink + head turn) before marking.
  REQUIRE_LIVENESS: true,
  BLINK_EAR_THRESHOLD: 0.23,   // eye-aspect-ratio below this = closed eye
  HEAD_TURN_RATIO: 0.15,       // nose offset needed to count as a turn
  LIVENESS_TIMEOUT_MS: 8000,   // fail the challenge if not completed in time

  // --- Enrollment quality gates ------------------------------------
  MIN_FACE_SIZE: 110,          // px; reject faces smaller than this
  MIN_DETECTION_SCORE: 0.6,    // reject low-confidence detections
  ENROLL_SAMPLES: 3,           // samples required per person

  // --- Check-in / check-out ----------------------------------------
  // If last event within this window was a check_in, next becomes check_out.
  SESSION_TOGGLE_HOURS: 16,

  // --- Auth ---------------------------------------------------------
  // Require login (Supabase Auth) to open Enroll & Records pages.
  REQUIRE_AUTH: true,
};
