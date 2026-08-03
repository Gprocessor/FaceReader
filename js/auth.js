// =====================================================================
//  auth.js  -  optional Supabase Auth gate for Enroll & Records pages.
//  If REQUIRE_AUTH is true, the page content stays hidden until an
//  HR/admin user signs in with email + password.
// =====================================================================

const Auth = {
  async guard(protectedEl, gateEl) {
    if (!window.APP_CONFIG.REQUIRE_AUTH) {
      protectedEl.style.display = "";
      gateEl.style.display = "none";
      return true;
    }
    const { data } = await sb.auth.getSession();
    if (data.session) {
      protectedEl.style.display = "";
      gateEl.style.display = "none";
      return true;
    }
    protectedEl.style.display = "none";
    gateEl.style.display = "";
    return false;
  },

  async signIn(email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  },

  async signOut() {
    await sb.auth.signOut();
    location.reload();
  },

  // Wire a standard login form (id="loginForm") + protected/gate elements.
  mount({ formId, msgId, protectedId, gateId, signOutId }) {
    const form = document.getElementById(formId);
    const msg = document.getElementById(msgId);
    const protectedEl = document.getElementById(protectedId);
    const gateEl = document.getElementById(gateId);
    const signOutBtn = signOutId ? document.getElementById(signOutId) : null;

    this.guard(protectedEl, gateEl);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "Signing in…";
      try {
        await this.signIn(form.email.value.trim(), form.password.value);
        await this.guard(protectedEl, gateEl);
        msg.textContent = "";
      } catch (err) {
        msg.textContent = "❌ " + (err.message || err);
      }
    });

    if (signOutBtn) signOutBtn.addEventListener("click", () => this.signOut());
  },
};

window.Auth = Auth;
