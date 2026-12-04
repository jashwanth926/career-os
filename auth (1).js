// Tiny auth layer. Uses Firebase Auth when firebase-config.js is filled in,
// otherwise a local demo mode (NOT secure: accounts live only in this browser).
(() => {
  const cfg = window.FIREBASE_CONFIG;
  const live = !!(cfg && cfg.apiKey);
  const LS = { users: "margadarshi.users", session: "margadarshi.session" };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };
  const fail = (m) => Object.assign(new Error(m), { friendly: true });

  const MSG = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Choose a stronger password (8 or more characters).",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups and try again.",
  };
  const friendly = (e) => (e.friendly ? e : e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request" ? Object.assign(new Error(""), { silent: true }) : new Error(MSG[e.code] || "Something went wrong. Try again."));

  const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const rand = () => crypto.getRandomValues(new Uint32Array(4)).join("-");

  let fbp;
  const fb = () => (fbp ||= (async () => {
    const base = "https://www.gstatic.com/firebasejs/10.12.2/";
    const [app, auth] = await Promise.all([import(base + "firebase-app.js"), import(base + "firebase-auth.js")]);
    return { ...auth, auth: auth.getAuth(app.initializeApp(cfg)) };
  })());
  const shape = (u) => ({ uid: u.uid, name: u.displayName || "", email: u.email || "" });

  window.Auth = {
    live,
    async current() {
      const local = read(LS.session, null);
      if (local) return local;
      if (!live) return null;
      const f = await fb(); await f.auth.authStateReady();
      return f.auth.currentUser ? shape(f.auth.currentUser) : null;
    },
    async signUp(name, email, password) {
      try {
        email = email.trim().toLowerCase();
        write(LS.session, null);
        if (live) {
          const f = await fb();
          const c = await f.createUserWithEmailAndPassword(f.auth, email, password);
          await f.updateProfile(c.user, { displayName: name });
          return shape({ ...c.user, displayName: name });
        }
        const users = read(LS.users, {});
        if (users[email]) throw fail("An account with this email already exists. Try signing in.");
        const salt = rand(), uid = "u-" + rand();
        users[email] = { uid, name, salt, hash: await sha(salt + password) };
        write(LS.users, users);
        const s = { uid, name, email }; write(LS.session, s); return s;
      } catch (e) { throw friendly(e); }
    },
    async signIn(email, password) {
      try {
        email = email.trim().toLowerCase();
        write(LS.session, null);
        if (live) { const f = await fb(); return shape((await f.signInWithEmailAndPassword(f.auth, email, password)).user); }
        const u = read(LS.users, {})[email];
        if (!u || u.hash !== (await sha(u.salt + password))) throw fail("Email or password is incorrect.");
        const s = { uid: u.uid, name: u.name, email }; write(LS.session, s); return s;
      } catch (e) { throw friendly(e); }
    },
    async google() {
      if (!live) throw fail("Google sign-in needs Firebase. See the README.");
      try { write(LS.session, null); const f = await fb(); return shape((await f.signInWithPopup(f.auth, new f.GoogleAuthProvider())).user); }
      catch (e) { throw friendly(e); }
    },
    async reset(email) {
      if (!live) throw fail("Password reset needs Firebase. In demo mode, create a new account.");
      try { const f = await fb(); await f.sendPasswordResetEmail(f.auth, email.trim()); } catch (e) { throw friendly(e); }
    },
    guest() { const s = { uid: "guest", name: "Guest", email: "" }; write(LS.session, s); return s; },
    async signOut() { write(LS.session, null); if (live) { const f = await fb(); await f.signOut(f.auth); } },
  };
})();
