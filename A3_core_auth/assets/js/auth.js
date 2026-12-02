/* ==========================================================================
   UniTransit — auth.js
   Credential verification, role identification, session lifetime and
   role-based access guards.

   Passwords are stored as salted hashes in Local Storage. This is an
   academic simulation only: client-side storage cannot provide the
   security of a server that hashes and verifies credentials itself.
   ========================================================================== */

const Auth = (function () {
  'use strict';

  const SESSION_TIMEOUT = 30 * 60 * 1000;
  const ROLE_LABELS = {
    student: 'Student',
    driver: 'Driver',
    admin: 'Administrator'
  };

  let rootPath = './';
  let activityBound = false;

  function configure(options) {
    rootPath = (options && options.root) || './';
  }

  function root() {
    return rootPath;
  }

  function roleLabel(role) {
    return ROLE_LABELS[role] || role;
  }

  function profileFor(user) {
    if (!user) return null;
    if (user.role === 'student') return DB.getRecordById('students', user.userId);
    if (user.role === 'driver') return DB.getRecordById('drivers', user.userId);
    if (user.role === 'admin') return DB.getRecordById('administrators', user.userId);
    return null;
  }

  function login(userId, password) {
    const identifier = String(userId || '').trim();
    if (!identifier) return { ok: false, error: 'Enter your roll number or user ID to continue.' };
    if (!password) return { ok: false, error: 'Enter your password to continue.' };

    const user = DB.query('users', (item) => item.userId.toLowerCase() === identifier.toLowerCase())[0];
    if (!user) return { ok: false, error: 'No account was found with that roll number or ID.' };
    if (!user.isActive) {
      return { ok: false, error: 'This account has been deactivated. Please contact the transport office.' };
    }
    if (!Utils.verifyPassword(password, user.passwordHash)) {
      return { ok: false, error: 'Incorrect password. Please try again.' };
    }

    DB.setSession({
      userId: user.userId,
      role: user.role,
      name: user.name,
      startedAt: new Date().toISOString(),
      lastActivity: Date.now()
    });

    return { ok: true, user: user };
  }

  function logout(options) {
    DB.clearSession();
    const target = (options && options.redirect) || loginPath(options && options.reason);
    window.location.replace(target);
  }

  function getSession() {
    const session = DB.getSession();
    if (!session) return null;
    const lastActivity = Number(session.lastActivity || 0);
    if (!lastActivity || Date.now() - lastActivity > SESSION_TIMEOUT) {
      DB.clearSession();
      return null;
    }
    return session;
  }

  function touch() {
    const session = DB.getSession();
    if (!session) return;
    session.lastActivity = Date.now();
    DB.setSession(session);
  }

  function context(session) {
    const active = session || getSession();
    if (!active) return null;
    const user = DB.getRecordById('users', active.userId);
    if (!user || !user.isActive) return null;
    return {
      session: active,
      user: user,
      profile: profileFor(user),
      role: user.role,
      name: user.name
    };
  }

  function dashboardPath(role) {
    return rootPath + (role || 'student') + '/dashboard.html';
  }

  function loginPath(reason) {
    const base = rootPath + 'login.html';
    if (!reason) return base;
    return base + '?reason=' + encodeURIComponent(reason);
  }

  /* Guards a protected page. Returns the resolved context or null after
     redirecting the visitor away. */
  function guard(role) {
    const session = getSession();
    if (!session) {
      window.location.replace(loginPath('session'));
      return null;
    }
    if (session.role !== role) {
      window.location.replace(dashboardPath(session.role));
      return null;
    }
    const ctx = context(session);
    if (!ctx) {
      DB.clearSession();
      window.location.replace(loginPath('deactivated'));
      return null;
    }
    touch();
    bindActivity();
    watchExpiry();
    return ctx;
  }

  function bindActivity() {
    if (activityBound) return;
    activityBound = true;

    const activity = Utils.debounce(() => touch(), 5000);
    ['click', 'keydown', 'change', 'submit', 'scroll', 'touchstart'].forEach((eventName) => {
      document.addEventListener(eventName, activity, { passive: true });
    });
  }

  let expiryWatcher = null;

  function watchExpiry() {
    if (expiryWatcher) return;
    expiryWatcher = window.setInterval(() => {
      if (!DB.getSession()) {
        window.clearInterval(expiryWatcher);
        expiryWatcher = null;
        return;
      }
      if (!getSession()) {
        window.clearInterval(expiryWatcher);
        expiryWatcher = null;
        window.location.replace(loginPath('expired'));
      }
    }, 30000);
  }

  return {
    SESSION_TIMEOUT: SESSION_TIMEOUT,
    configure: configure,
    root: root,
    roleLabel: roleLabel,
    login: login,
    logout: logout,
    getSession: getSession,
    context: context,
    profileFor: profileFor,
    guard: guard,
    touch: touch,
    dashboardPath: dashboardPath,
    loginPath: loginPath
  };
})();
