/* ==========================================================================
   UniTransit — ui.js
   Shared presentation helpers: icons, the application shell, cards, tables,
   badges, modals, confirmation dialogs and toasts.

   All markup is created here or by the page modules; no page uses inline
   styles or inline event handlers.
   ========================================================================== */

const UI = (function () {
  'use strict';

  const ICONS = {
    grid:
      '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>' +
      '<rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    route:
      '<circle cx="6" cy="19" r="2.6"/><circle cx="18" cy="5" r="2.6"/>' +
      '<path d="M8.6 19h4.9a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7h4.9"/>',
    pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    bus:
      '<rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M3 11h18"/>' +
      '<circle cx="7.5" cy="19.5" r="1.6"/><circle cx="16.5" cy="19.5" r="1.6"/><path d="M7 7.5h3.5M13.5 7.5H17"/>',
    users:
      '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.6 6-5.6s6 2.3 6 5.6"/>' +
      '<path d="M16 5.3a3 3 0 0 1 0 5.6M17.6 14.7c2 .6 3.4 2.3 3.4 4.5"/>',
    id:
      '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11.4" r="2.2"/>' +
      '<path d="M5.9 16.2c.5-1.4 1.7-2 3.1-2s2.6.6 3.1 2M14.4 10h3.6M14.4 13.6h3.6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3.5v3M16 3.5v3"/>',
    monitor:
      '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>' +
      '<path d="M6.8 12.4l2.6-3.2 2 2L15.6 7"/>',
    speaker:
      '<path d="M4 10v4h3l4 3.5v-11L7 10H4Z"/>' +
      '<path d="M15 9.6a3.4 3.4 0 0 1 0 4.8M17.6 7a7 7 0 0 1 0 10"/>',
    wrench: '<path d="M14.6 6.4a4 4 0 0 0 5 5L10 21l-3-3 7.6-11.6Z"/><path d="M6.5 3.5 9 6 7.5 7.5 5 5Z"/>',
    logout:
      '<path d="M9 5H5.6A1.6 1.6 0 0 0 4 6.6v10.8A1.6 1.6 0 0 0 5.6 19H9"/>' +
      '<path d="M15 8l4 4-4 4M9 12h10"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    edit: '<path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="M14 6l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    'arrow-right': '<path d="M4 12h15M13 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 20 6.5"/>',
    alert: '<path d="M12 4.5 21 20H3L12 4.5Z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.4" r=".6"/>',
    ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6.5 6.5 11 11"/>',
    shield: '<path d="M12 3.5l7 3v6c0 4.4-3 7.5-7 8.9-4-1.4-7-4.5-7-8.9v-6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-13.7-5.4L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 13.7 5.4L20 16"/><path d="M20 20v-4h-4"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/>',
    'eye-off':
      '<path d="M4 4l16 16"/><path d="M9.5 5.6A9 9 0 0 1 12 5.4c6 0 9.5 6 9.5 6a17 17 0 0 1-2.7 3.3"/>' +
      '<path d="M6.3 7.9A17.6 17.6 0 0 0 2.5 12s3.5 6 9.5 6a9.4 9.4 0 0 0 3.6-.7"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="8" r=".7"/>',
    gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-4.5"/><circle cx="12" cy="17" r="1.2"/>',
    door: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M9 3.5v17"/><circle cx="14.5" cy="12" r=".8"/>'
  };

  function icon(name, className) {
    const paths = ICONS[name] || ICONS.grid;
    return (
      '<svg class="' + (className || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  function esc(value) {
    return Utils.escapeHtml(value);
  }

  /* ---------- page shell ---------- */

  const NAV = {
    student: [
      { label: 'Overview', items: [{ view: 'dashboard', label: 'Dashboard', icon: 'grid' }] },
      {
        label: 'Travel',
        items: [
          { view: 'routes', label: 'Routes & schedules', icon: 'route' },
          { view: 'tracking', label: 'Track bus', icon: 'pin' },
          { view: 'notifications', label: 'Notifications', icon: 'bell' }
        ]
      },
      { label: 'Support', items: [{ view: 'issues', label: 'Issue reports', icon: 'flag' }] }
    ],
    driver: [
      {
        label: 'Driving',
        items: [
          { view: 'dashboard', label: 'Dashboard', icon: 'grid' },
          { view: 'my-route', label: 'My route', icon: 'route' },
          { view: 'active-trip', label: 'Active trip', icon: 'bus' }
        ]
      }
    ],
    admin: [
      { label: 'Overview', items: [{ view: 'dashboard', label: 'Service overview', icon: 'grid' }] },
      {
        label: 'Manage',
        items: [
          { view: 'students', label: 'Students', icon: 'users' },
          { view: 'drivers', label: 'Drivers', icon: 'id' },
          { view: 'buses', label: 'Buses', icon: 'bus' },
          { view: 'routes', label: 'Routes', icon: 'route' },
          { view: 'stops', label: 'Bus stops', icon: 'pin' },
          { view: 'schedules', label: 'Schedules', icon: 'calendar' }
        ]
      },
      {
        label: 'Operations',
        items: [
          { view: 'monitoring', label: 'Bus monitoring', icon: 'monitor' },
          { view: 'announcements', label: 'Announcements', icon: 'speaker' },
          { view: 'issues', label: 'Issue reports', icon: 'flag' }
        ]
      }
    ]
  };

  const PAGE_META = {
    'student.dashboard': {
      title: 'Dashboard',
      subtitle: 'Your assigned route, live bus status and service updates.'
    },
    'student.routes': {
      title: 'Routes & schedules',
      subtitle: 'Every route, its stops in travelling order and the timetable by day.'
    },
    'student.tracking': {
      title: 'Bus tracking',
      subtitle: 'Location comes from the driver\u2019s latest stop check-in, not GPS.'
    },
    'student.notifications': {
      title: 'Notifications',
      subtitle: 'Delays, breakdowns, cancellations and announcements for your route.'
    },
    'student.issues': {
      title: 'Issue reports',
      subtitle: 'Report a transport problem and follow the response from the transport office.'
    },
    'driver.dashboard': {
      title: 'Driver dashboard',
      subtitle: 'Your bus, your route and today\u2019s assigned departures.'
    },
    'driver.my-route': {
      title: 'My route',
      subtitle: 'Stops in travelling order with the scheduled time at each stop.'
    },
    'driver.active-trip': {
      title: 'Active trip',
      subtitle: 'Record arrivals, update status and set the occupancy level.'
    },
    'admin.dashboard': {
      title: 'Service overview',
      subtitle: 'Live totals calculated from the stored transport records.'
    },
    'admin.students': {
      title: 'Students',
      subtitle: 'Student accounts, route assignment and account status.'
    },
    'admin.drivers': {
      title: 'Drivers',
      subtitle: 'Driver accounts, contact details and bus assignment.'
    },
    'admin.buses': {
      title: 'Buses',
      subtitle: 'Fleet records, capacity, live status and occupancy.'
    },
    'admin.routes': {
      title: 'Routes',
      subtitle: 'Create routes and set the travelling order of their stops.'
    },
    'admin.stops': {
      title: 'Bus stops',
      subtitle: 'Every stop available to routes, with its location description.'
    },
    'admin.schedules': {
      title: 'Schedules',
      subtitle: 'Departures by route, operating days and scheduled stop times.'
    },
    'admin.monitoring': {
      title: 'Bus monitoring',
      subtitle: 'Latest stored update for every bus, with stale updates flagged.'
    },
    'admin.announcements': {
      title: 'Announcements',
      subtitle: 'Publish a notice to one route or to every student.'
    },
    'admin.issues': {
      title: 'Issue reports',
      subtitle: 'Review student reports, change status and add a response.'
    }
  };

  function mountShell(options) {
    const role = options.role;
    const view = options.view;
    const ctx = options.ctx;
    const meta = PAGE_META[role + '.' + view] || { title: 'UniTransit', subtitle: '' };
    const groups = NAV[role] || [];
    const shell = document.getElementById('shell');
    if (!shell) return null;

    const navMarkup = groups
      .map((group) => {
        const links = group.items
          .map((item) => {
            const active = item.view === view ? ' is-active' : '';
            return (
              '<li><a class="nav-link' + active + '" href="' + esc(item.view) + '.html" ' +
              (active ? 'aria-current="page"' : '') + '>' +
              icon(item.icon) +
              '<span>' + esc(item.label) + '</span>' +
              (item.badge ? '<span class="nav-badge">' + esc(item.badge) + '</span>' : '') +
              '</a></li>'
            );
          })
          .join('');
        return (
          '<div class="nav-group"><div class="nav-section-label">' + esc(group.label) + '</div>' +
          '<ul class="nav-list">' + links + '</ul></div>'
        );
      })
      .join('');

    const roleName = Auth.roleLabel(role);
    const displayName = (ctx.profile && ctx.profile.studentId) || (ctx.profile && ctx.profile.staffId) || ctx.user.userId;

    shell.innerHTML =
      '<div class="app">' +
      '<aside class="sidebar" id="sidebar">' +
      '<div class="brand">' +
      '<span class="brand-mark">' + icon('bus') + '</span>' +
      '<div><div class="brand-name">UniTransit</div><div class="brand-role">' + esc(roleName) + ' workspace</div></div>' +
      '</div>' +
      '<nav class="nav" aria-label="Main navigation">' + navMarkup + '</nav>' +
      '<div class="sidebar-foot">' +
      '<div class="user-chip">' +
      '<span class="avatar">' + esc(Utils.initials(ctx.name)) + '</span>' +
      '<div><div class="user-name">' + esc(ctx.name) + '</div>' +
      '<div class="user-meta">' + esc(roleName) + ' · ' + esc(displayName) + '</div></div>' +
      '<button class="icon-btn" type="button" data-logout title="Sign out" aria-label="Sign out">' + icon('logout') + '</button>' +
      '</div></div>' +
      '</aside>' +
      '<div class="backdrop" data-close-nav></div>' +
      '<div class="main">' +
      '<header class="topbar">' +
      '<button class="icon-btn topbar-menu" type="button" data-nav-toggle aria-label="Open navigation" aria-expanded="false">' + icon('menu') + '</button>' +
      '<div><h1 class="page-title">' + esc(meta.title) + '</h1>' +
      '<p class="page-sub">' + esc(meta.subtitle) + '</p></div>' +
      '<div class="topbar-right">' +
      '<span class="session-pill"><span class="dot-live"></span>Session active</span>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-logout>' + icon('logout') + 'Sign out</button>' +
      '</div>' +
      '</header>' +
      '<main class="content" id="page-content"></main>' +
      '</div></div>';

    const body = document.body;
    const menuButton = shell.querySelector('[data-nav-toggle]');

    if (menuButton) {
      menuButton.addEventListener('click', () => {
        const open = body.classList.toggle('nav-open');
        menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    const backdrop = shell.querySelector('[data-close-nav]');
    if (backdrop) {
      backdrop.addEventListener('click', () => {
        body.classList.remove('nav-open');
        if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
      });
    }

    shell.querySelectorAll('.nav-link').forEach((link) => {
      link.addEventListener('click', () => body.classList.remove('nav-open'));
    });

    shell.querySelectorAll('[data-logout]').forEach((button) => {
      button.addEventListener('click', () => Auth.logout());
    });

    return document.getElementById('page-content');
  }

  /* ---------- small building blocks ---------- */

  function badge(text, tone) {
    return '<span class="badge badge--' + (tone || 'slate') + '">' + esc(text) + '</span>';
  }

  function statusBadge(status) {
    if (!status) return '<span class="badge badge--slate">Not reported</span>';
    const meta = Buses.statusMeta(status);
    return (
      '<span class="badge badge--' + meta.tone + '"><span class="dot"></span>' + esc(status) + '</span>'
    );
  }

  function occupancyBadge(level) {
    if (!level) return '<span class="badge badge--slate">Not available</span>';
    const meta = Buses.occupancyMeta(level);
    return '<span class="badge badge--' + (meta ? meta.tone : 'slate') + '">' + esc(level) + '</span>';
  }

  function tripBadge(state) {
    return '<span class="badge badge--' + Trips.stateTone(state) + '">' + esc(state) + '</span>';
  }

  function issueBadge(status) {
    return '<span class="badge badge--' + Issues.statusTone(status) + '"><span class="dot"></span>' + esc(status) + '</span>';
  }

  function stat(options) {
    return (
      '<div class="stat">' +
      '<div class="stat-top">' +
      '<span class="stat-icon stat-icon--' + (options.tone || 'blue') + '">' + icon(options.icon || 'grid') + '</span>' +
      '<span class="stat-label">' + esc(options.label) + '</span>' +
      '</div>' +
      '<div class="stat-value">' + options.value + '</div>' +
      (options.hint ? '<div class="stat-hint">' + esc(options.hint) + '</div>' : '') +
      '</div>'
    );
  }

  function card(options) {
    const head = options.title
      ? '<header class="card-head' + (options.padded ? ' card-head--padded' : '') + '">' +
        '<div><h2 class="card-title">' + esc(options.title) + '</h2>' +
        (options.subtitle ? '<p class="card-sub">' + esc(options.subtitle) + '</p>' : '') +
        '</div>' +
        (options.actions ? '<div class="card-actions">' + options.actions + '</div>' : '') +
        '</header>'
      : '';
    return (
      '<section class="card' + (options.className ? ' ' + options.className : '') + '"' +
      (options.id ? ' id="' + esc(options.id) + '"' : '') + '>' +
      head +
      '<div class="card-body' + (options.flush ? ' card-body--flush' : '') + '">' + options.body + '</div>' +
      (options.foot ? '<div class="card-foot">' + options.foot + '</div>' : '') +
      '</section>'
    );
  }

  function table(options) {
    const head = options.columns
      .map((column) => {
        const label = typeof column === 'string' ? column : column.label;
        return '<th>' + esc(label) + '</th>';
      })
      .join('');

    if (!options.rows || !options.rows.length) {
      return options.empty || empty({ title: 'Nothing to show yet', message: 'Records will appear here.' });
    }

    const rows = options.rows
      .map((cells) => {
        const markup = cells
          .map((cell) => '<td>' + (cell == null ? '' : cell) + '</td>')
          .join('');
        return '<tr>' + markup + '</tr>';
      })
      .join('');

    return (
      '<div class="table-wrap"><table class="table' + (options.compact ? ' table--compact' : '') + '">' +
      '<thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>'
    );
  }

  function empty(options) {
    return (
      '<div class="empty">' +
      '<span class="empty-icon">' + icon(options.icon || 'info') + '</span>' +
      '<div class="empty-title">' + esc(options.title || 'Nothing here yet') + '</div>' +
      (options.message ? '<p class="empty-text">' + esc(options.message) + '</p>' : '') +
      (options.action ? options.action : '') +
      '</div>'
    );
  }

  function alert(options) {
    const tone = options.tone || 'info';
    const iconName = tone === 'ok' ? 'check' : tone === 'danger' ? 'alert' : tone === 'warn' ? 'alert' : 'info';
    return (
      '<div class="alert alert--' + tone + '">' + icon(iconName) +
      '<div>' + (options.title ? '<div class="alert-title">' + esc(options.title) + '</div>' : '') +
      (options.message ? '<div>' + options.message + '</div>' : '') +
      '</div></div>'
    );
  }

  function occupancyBar(level) {
    const meta = level ? Buses.occupancyMeta(level) : null;
    return (
      '<div class="occ-block">' +
      '<div class="occ-head"><span>Occupancy</span>' + occupancyBadge(level) + '</div>' +
      '<div class="bar"><span class="bar-fill ' + (meta ? 'bar-fill--' + level.toLowerCase() + ' ' + meta.bar : 'w-0') + '"></span></div>' +
      '<div class="occ-scale"><span>Low</span><span>Medium</span><span>High</span><span>Full</span></div>' +
      '</div>'
    );
  }

  /* ---------- modal ---------- */

  let openLayers = 0;

  function openModal(options) {
    const opts = options || {};
    const layer = document.createElement('div');
    layer.className = 'modal-layer';
    layer.innerHTML =
      '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal ' + (opts.size || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || 'Dialog') + '">' +
      '<div class="modal-head"><div><h2>' + esc(opts.title || '') + '</h2>' +
      (opts.subtitle ? '<p>' + esc(opts.subtitle) + '</p>' : '') +
      '</div><button type="button" class="icon-btn" data-close aria-label="Close dialog">' + icon('close') + '</button></div>' +
      '<form class="modal-form" novalidate>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      '<div class="modal-foot">' +
      (opts.hideCancel ? '' : '<button type="button" class="btn btn--ghost" data-close>' + esc(opts.cancelLabel || 'Cancel') + '</button>') +
      (opts.hideSubmit ? '' : '<button type="submit" class="btn ' + (opts.submitTone === 'danger' ? 'btn--danger' : 'btn--primary') + '">' + esc(opts.submitLabel || 'Save changes') + '</button>') +
      '</div></form></div>';

    document.body.appendChild(layer);
    document.body.classList.add('modal-open');
    openLayers += 1;

    const form = layer.querySelector('form');

    function close() {
      if (!layer.parentNode) return;
      layer.remove();
      openLayers = Math.max(0, openLayers - 1);
      if (!openLayers) document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKey);
    }

    function onKey(event) {
      if (event.key === 'Escape') close();
    }

    document.addEventListener('keydown', onKey);
    layer.querySelectorAll('[data-close]').forEach((element) => {
      element.addEventListener('click', close);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      Validation.clearErrors(form);
      const submitButton = form.querySelector('button[type="submit"]');
      setBusy(submitButton, true);

      let result;
      try {
        result = opts.onSubmit ? opts.onSubmit(form) : { ok: true };
      } catch (error) {
        console.error(error);
        setBusy(submitButton, false);
        Validation.showAlert(form, 'The change could not be saved. Please try again.');
        return;
      }

      setBusy(submitButton, false);

      if (result && result.ok === false) {
        if (result.errors) Validation.showErrors(form, result.errors);
        if (result.message) Validation.showAlert(form, result.message, result.tone, result.title);
        return;
      }

      close();
      if (result && result.message) toast(result.message, 'success');
    });

    if (opts.onMount) opts.onMount(form, { close: close });

    const first = form.querySelector('input:not([type="hidden"]):not([disabled]), select, textarea');
    if (first) window.setTimeout(() => first.focus(), 40);

    return { layer: layer, form: form, close: close };
  }

  function confirmDialog(options) {
    return openModal({
      title: options.title || 'Please confirm',
      subtitle: options.subtitle || '',
      size: 'modal--narrow',
      body:
        '<p class="small">' + esc(options.message || '') + '</p>' +
        (options.detail ? '<div class="alert alert--warn">' + icon('alert') + '<div>' + esc(options.detail) + '</div></div>' : ''),
      submitLabel: options.confirmLabel || 'Confirm',
      cancelLabel: options.cancelLabel || 'Cancel',
      submitTone: options.tone === 'danger' ? 'danger' : 'primary',
      onSubmit: () => {
        const result = options.onConfirm ? options.onConfirm() : { ok: true };
        if (result && result.ok === false) return { ok: false, message: result.message || result.error };
        return { ok: true, message: options.successMessage || '' };
      }
    });
  }

  /* ---------- toasts ---------- */

  function toast(message, tone, title) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;

    const type = tone || 'success';
    const defaultTitles = { success: 'Done', error: 'Action failed', info: 'Notice' };
    const iconName = type === 'error' ? 'alert' : type === 'info' ? 'bell' : 'check';

    const element = document.createElement('div');
    element.className = 'toast toast--' + type;
    element.innerHTML =
      icon(iconName) +
      '<div><strong>' + esc(title || defaultTitles[type] || 'Done') + '</strong>' +
      (message ? '<p>' + esc(message) + '</p>' : '') + '</div>';
    stack.appendChild(element);

    const remove = () => {
      element.remove();
    };
    element.addEventListener('click', remove);
    window.setTimeout(remove, 4800);
  }

  function setBusy(button, busy) {
    if (!button) return;
    if (busy) {
      button.classList.add('is-busy');
      button.disabled = true;
    } else {
      button.classList.remove('is-busy');
      button.disabled = false;
    }
  }

  /* ---------- behaviour helpers ---------- */

  function bindSearch(input, selector) {
    if (!input) return;
    input.addEventListener('input', () => {
      const query = input.value.trim().toLowerCase();
      document.querySelectorAll(selector).forEach((row) => {
        const text = row.textContent.toLowerCase();
        row.classList.toggle('hidden', query.length > 0 && text.indexOf(query) === -1);
      });
    });
  }

  function startAutoRefresh(callback, seconds) {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      DB.reload();
      callback();
    }, (seconds || 15) * 1000);
    return timer;
  }

  function relativeClock(value) {
    return Utils.relativeTime(value);
  }

  return {
    ICONS: ICONS,
    NAV: NAV,
    PAGE_META: PAGE_META,
    icon: icon,
    esc: esc,
    mountShell: mountShell,
    badge: badge,
    statusBadge: statusBadge,
    occupancyBadge: occupancyBadge,
    tripBadge: tripBadge,
    issueBadge: issueBadge,
    stat: stat,
    card: card,
    table: table,
    empty: empty,
    alert: alert,
    occupancyBar: occupancyBar,
    openModal: openModal,
    confirm: confirmDialog,
    toast: toast,
    setBusy: setBusy,
    bindSearch: bindSearch,
    startAutoRefresh: startAutoRefresh,
    relativeClock: relativeClock
  };
})();
