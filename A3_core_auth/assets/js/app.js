/* ==========================================================================
   UniTransit — app.js
   Boots every page: seeds demo data on first visit, guards protected
   screens by role, mounts the shell and dispatches to the page module.
   ========================================================================== */

const App = (function () {
  'use strict';

  const REASONS = {
    session: {
      tone: 'info',
      title: 'Sign in required',
      message: 'That page is only available to signed-in users.'
    },
    expired: {
      tone: 'info',
      title: 'Session ended',
      message: 'You were signed out automatically after 30 minutes of inactivity.'
    },
    deactivated: {
      tone: 'warn',
      title: 'Account unavailable',
      message: 'Your account is no longer active. Please contact the transport office.'
    }
  };

  function boot() {
    const root = document.body.dataset.root || './';
    Auth.configure({ root: root });
    Data.bootstrap();

    const parts = String(document.body.dataset.page || '').split('.');
    const scope = parts[0];
    const view = parts[1];

    if (scope === 'public') {
      if (view === 'login') {
        initLogin();
      } else {
        initHome();
      }
      return;
    }

    const groups = { student: StudentPages, driver: DriverPages, admin: AdminPages };
    const group = groups[scope];
    const renderer = group ? group[view] : null;

    if (!renderer) {
      document.body.innerHTML =
        '<main class="content">' +
        UI.alert({ tone: 'danger', title: 'Page not found', message: 'This screen does not exist or is no longer available.' }) +
        '</main>';
      return;
    }

    const ctx = Auth.guard(scope);
    if (!ctx) return;

    const content = UI.mountShell({ role: scope, view: view, ctx: ctx });
    if (!content) return;

    renderer(ctx, content);
  }

  /* ---------- sign in ---------- */

  function initLogin() {
    const form = document.getElementById('login-form');
    if (!form) return;

    const banner = document.getElementById('login-banner');
    const reasonKey = new URLSearchParams(window.location.search).get('reason');
    const reason = REASONS[reasonKey];
    if (reason && banner) {
      banner.classList.remove('hidden');
      banner.innerHTML = UI.alert({ tone: reason.tone, title: reason.title, message: reason.message });
    }

    const existing = Auth.getSession();
    if (existing) {
      window.location.replace(Auth.dashboardPath(existing.role));
      return;
    }

    const passwordInput = form.elements.password;
    const toggle = document.getElementById('password-toggle');
    if (toggle && passwordInput) {
      toggle.innerHTML = UI.icon('eye');
      toggle.addEventListener('click', () => {
        const showing = passwordInput.type === 'text';
        passwordInput.type = showing ? 'password' : 'text';
        toggle.innerHTML = UI.icon(showing ? 'eye' : 'eye-off');
        toggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      });
    }

    document.querySelectorAll('[data-demo-user]').forEach((button) => {
      button.addEventListener('click', () => {
        form.elements.userId.value = button.getAttribute('data-demo-user');
        form.elements.password.value = button.getAttribute('data-demo-pass');
        Validation.clearErrors(form);
        form.elements.password.focus();
      });
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Validation.formData(form);
      const errors = Validation.collect({
        userId: Validation.required(values.userId, 'User ID'),
        password: Validation.required(values.password, 'Password')
      });

      if (Object.keys(errors).length) {
        Validation.showErrors(form, errors);
        return;
      }

      const result = Auth.login(values.userId, values.password);
      if (!result.ok) {
        Validation.showAlert(form, result.error, 'danger', 'Sign-in failed');
        return;
      }

      const submit = form.querySelector('button[type="submit"]');
      UI.setBusy(submit, true);
      window.location.assign(Auth.dashboardPath(result.user.role));
    });

    const reset = document.getElementById('reset-demo');
    if (reset) {
      reset.addEventListener('click', () => {
        UI.confirm({
          title: 'Reset demo data?',
          message: 'Every record in this browser will be replaced with the original demo dataset.',
          detail: 'Any student, bus, route, trip, report or announcement you created will be lost.',
          confirmLabel: 'Reset data',
          tone: 'danger',
          onConfirm: () => {
            Data.reset();
            window.setTimeout(() => window.location.reload(), 300);
            return { ok: true };
          }
        });
      });
    }
  }

  /* ---------- landing page ---------- */

  function initHome() {
    const session = Auth.getSession();
    const cta = document.getElementById('home-cta');
    if (session && cta) {
      cta.textContent = 'Open my dashboard';
      cta.setAttribute('href', Auth.dashboardPath(session.role));
    }

    document.querySelectorAll('[data-year]').forEach((element) => {
      element.textContent = String(new Date().getFullYear());
    });
  }

  return { boot: boot };
})();

document.addEventListener('DOMContentLoaded', App.boot);
