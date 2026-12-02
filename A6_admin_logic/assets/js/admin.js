/* ==========================================================================
   UniTransit — admin.js
   Administrator workspace: service overview, student/driver/bus records,
   route and stop management, schedules, monitoring, announcements and
   issue reports.

   Every action writes through the shared data layer, so a change made here
   is immediately visible to students and drivers.
   ========================================================================== */

const AdminPages = (function () {
  'use strict';

  /* ---------- shared form helpers ---------- */

  function field(label, name, inputHtml, options) {
    const opts = options || {};
    const required = opts.required ? ' <em class="req">*</em>' : '';
    const hint = opts.hint ? '<span class="field-hint">' + Utils.escapeHtml(opts.hint) + '</span>' : '';
    return (
      '<label class="field' + (opts.full ? ' field--full' : '') + '">' +
      '<span class="field-label">' + Utils.escapeHtml(label) + required + '</span>' +
      inputHtml + hint +
      '<span class="field-error" data-error-for="' + name + '"></span></label>'
    );
  }

  function textInput(name, value, extra) {
    return (
      '<input class="input" type="text" name="' + name + '" value="' + Utils.escapeHtml(value || '') + '" ' +
      (extra || '') + '>'
    );
  }

  function selectInput(name, options) {
    return '<select class="input" name="' + name + '">' + options + '</select>';
  }

  function activeBadge(isActive) {
    return isActive ? UI.badge('Active', 'ok') : UI.badge('Deactivated', 'slate');
  }

  function userName(userId) {
    const user = DB.getRecordById('users', userId);
    return user ? user.name : '—';
  }

  function driverOptions(selectedId, placeholder) {
    const list = DB.getAllRecords('drivers')
      .map((driver) => {
        const user = DB.getRecordById('users', driver.userId) || {};
        const selected = driver.staffId === selectedId ? ' selected' : '';
        return '<option value="' + Utils.escapeHtml(driver.staffId) + '"' + selected + '>' +
          Utils.escapeHtml((user.name || driver.staffId) + ' · ' + driver.staffId) + '</option>';
      })
      .join('');
    return (placeholder ? '<option value="">' + Utils.escapeHtml(placeholder) + '</option>' : '') + list;
  }

  function busOptions(selectedId, placeholder) {
    return Buses.options(selectedId, { includeInactive: true, placeholder: placeholder });
  }

  function pageCard(title, subtitle, toolbar, body) {
    return (
      '<section class="page-toolbar-card">' +
      '<div class="toolbar">' + toolbar + '</div>' +
      body +
      '</section>'
    );
  }

  /* ---------- 1. Overview ---------- */

  function dashboard(ctx, root) {
    const buses = Buses.all();
    const activeBuses = buses.filter((bus) => bus.isActive);
    const activeTrips = Trips.activeTrips();
    const studentsActive = DB.query('users', (user) => user.role === 'student' && user.isActive).length;
    const driversActive = DB.query('users', (user) => user.role === 'driver' && user.isActive).length;
    const routes = Routes.all();
    const completedToday = DB.query(
      'trips',
      (trip) => trip.tripState === 'Completed' && trip.tripDate === Utils.dateKey()
    ).length;
    const delayed = activeBuses.filter((bus) => bus.busStatus === 'Delayed').length;
    const breakdown = activeBuses.filter((bus) => bus.busStatus === 'Breakdown').length;
    const notInService = activeBuses.filter((bus) => bus.busStatus === 'Not in Service').length;
    const reports = Issues.all();
    const openReports = reports.filter((report) => report.status !== 'Resolved');

    const tripRows = activeTrips.map((trip) => {
      const bus = Buses.get(trip.busId);
      const route = Routes.get(trip.routeId);
      return [
        '<span class="cell-strong">' + Utils.escapeHtml(bus ? bus.busNumber : '—') + '</span>' +
          '<span class="cell-sub">' + Utils.escapeHtml(bus ? bus.registrationNumber : '') + '</span>',
        Utils.escapeHtml(route ? route.routeName : '—'),
        Utils.escapeHtml(userName(trip.driverId)),
        UI.tripBadge(trip.tripState),
        Utils.escapeHtml(bus && bus.lastReportedStopId ? Routes.stopName(bus.lastReportedStopId) : 'Not reported'),
        '<span class="small muted">' + Utils.escapeHtml(bus ? Utils.relativeTime(bus.lastUpdateTime) : '—') + '</span>'
      ];
    });

    const statusCounts = [
      { label: 'On time', className: 'dot--ok', value: activeBuses.filter((bus) => bus.busStatus === 'On Time').length },
      { label: 'Delayed', className: 'dot--warn', value: delayed },
      { label: 'Breakdown', className: 'dot--danger', value: breakdown },
      { label: 'Not in service', className: 'dot--slate', value: notInService }
    ];

    const fleetMix = statusCounts
      .map((item) => {
        const percent = activeBuses.length ? Math.round((item.value / activeBuses.length) * 100) : 0;
        return (
          '<div class="fleet-mix-row">' +
          '<span class="fleet-mix-label"><span class="dot ' + item.className + '"></span>' + Utils.escapeHtml(item.label) + '</span>' +
          '<div class="bar"><span class="bar-fill ' + (item.className === 'dot--ok' ? 'bar-fill--low' : item.className === 'dot--warn' ? 'bar-fill--medium' : item.className === 'dot--danger' ? 'bar-fill--full' : '') + ' w-' + Math.round(percent / 5) * 5 + '"></span></div>' +
          '<span class="fleet-mix-count">' + item.value + '</span></div>'
        );
      })
      .join('');

    const attention = openReports.slice(0, 3);
    const attentionMarkup = attention.length
      ? attention
        .map((report) => {
          const route = report.relatedRouteId ? Routes.name(report.relatedRouteId) : 'General';
          return (
            '<div class="list-item">' +
            '<span class="list-icon">' + UI.icon('flag') + '</span>' +
            '<div class="list-body"><div class="list-title">' + Utils.escapeHtml(report.category) +
            ' · ' + Utils.escapeHtml(report.reportId) + '</div>' +
            '<div class="list-text">' + Utils.escapeHtml(report.description) + '</div>' +
            '<div class="list-meta">' + Utils.escapeHtml(userName(report.submitterId)) +
            ' · ' + Utils.escapeHtml(route) + ' · ' + Utils.escapeHtml(Utils.relativeTime(report.createdAt)) + '</div></div>' +
            '<span class="list-aside">' + UI.issueBadge(report.status) + '</span></div>'
          );
        })
        .join('')
      : UI.empty({ icon: 'check', title: 'No open reports', message: 'Every submitted report has been resolved.' });

    root.innerHTML =
      '<div class="section-head"><div><span class="eyebrow">Operations snapshot</span>' +
      '<h2>Everything running today</h2>' +
      '<p>' + Utils.escapeHtml(Utils.formatDate(new Date())) + ' · values calculated from stored records</p></div>' +
      '<div class="inline"><a class="btn btn--ghost btn--sm" href="monitoring.html">Open monitoring</a>' +
      '<a class="btn btn--primary btn--sm" href="schedules.html">' + UI.icon('plus') + 'New schedule</a></div></div>' +
      '<div class="stat-grid stat-grid--5">' +
      UI.stat({ label: 'Students', value: studentsActive, hint: 'Active accounts', icon: 'users', tone: 'blue' }) +
      UI.stat({ label: 'Active buses', value: activeBuses.length, hint: 'of ' + buses.length + ' in the fleet', icon: 'bus', tone: 'teal' }) +
      UI.stat({ label: 'Drivers', value: driversActive, hint: 'Active accounts', icon: 'id', tone: 'blue' }) +
      UI.stat({ label: 'Routes', value: routes.length, hint: 'Published routes', icon: 'route', tone: 'green' }) +
      UI.stat({ label: 'Active trips', value: activeTrips.length, hint: 'On the road now', icon: 'pin', tone: 'amber' }) +
      UI.stat({ label: 'Completed trips', value: completedToday, hint: 'Finished today', icon: 'check', tone: 'green' }) +
      UI.stat({ label: 'Delayed buses', value: delayed, hint: 'Reported delay', icon: 'clock', tone: 'amber' }) +
      UI.stat({ label: 'Breakdowns', value: breakdown, hint: 'Awaiting recovery', icon: 'alert', tone: 'red' }) +
      UI.stat({ label: 'Not in service', value: notInService, hint: 'Withdrawn today', icon: 'ban', tone: 'slate' }) +
      UI.stat({ label: 'Open reports', value: openReports.length, hint: 'Open or in review', icon: 'flag', tone: 'red' }) +
      '</div>' +
      '<div class="overview-top">' +
      UI.card({
        title: 'Active trips',
        subtitle: 'Live journeys and their latest reported stop',
        flush: true,
        actions: '<a class="link-btn" href="monitoring.html">All buses</a>',
        body: UI.table({
          columns: ['Bus', 'Route', 'Driver', 'Trip state', 'Last stop', 'Updated'],
          rows: tripRows,
          compact: true,
          empty: UI.empty({
            icon: 'bus',
            title: 'No active trips',
            message: 'Buses appear here as soon as a driver starts a trip.'
          })
        })
      }) +
      '<div class="stack">' +
      UI.card({
        title: 'Fleet status mix',
        subtitle: activeBuses.length + ' active vehicles',
        body: '<div class="fleet-mix">' + fleetMix + '</div>'
      }) +
      UI.card({
        title: 'Issues needing attention',
        subtitle: openReports.length + ' unresolved',
        flush: true,
        actions: '<a class="link-btn" href="issues.html">Manage</a>',
        body: attentionMarkup
      }) +
      '</div></div>';
  }

  /* ---------- 2. Students ---------- */

  function openStudentDialog(studentId, onSaved) {
    const existing = studentId ? DB.getRecordById('students', studentId) : null;
    const user = existing ? DB.getRecordById('users', existing.userId) : null;

    const body =
      '<div class="form-grid">' +
      field('Roll number', 'studentId',
        textInput('studentId', existing ? existing.studentId : '', existing ? 'disabled' : 'placeholder="e.g. 25F-1234" maxlength="20"'),
        { required: !existing, hint: existing ? 'The roll number cannot be changed.' : 'The student signs in with this roll number.' }) +
      field('Full name', 'name', textInput('name', user ? user.name : '', 'placeholder="Student name" maxlength="60"'), { required: true }) +
      field('Assigned route', 'assignedRouteId', selectInput('assignedRouteId', Routes.options(existing ? existing.assignedRouteId : '', 'No route assigned')), { full: true }) +
      (existing
        ? ''
        : field('Password', 'password', textInput('password', '', 'type="text" placeholder="e.g. student123" maxlength="40" autocomplete="off"'),
            { full: true, required: true, hint: 'Set the password you will give the student. They sign in with the roll number and this password.' })) +
      '</div>' +
      (existing
        ? '<label class="check-pill"><input type="checkbox" name="isActive"' + (user && user.isActive ? ' checked' : '') +
          '><span>Account is active</span></label>'
        : '');

    UI.openModal({
      title: existing ? 'Edit student' : 'Add student',
      subtitle: existing ? 'Roll number ' + existing.studentId : 'Create a login with a roll number and password, then assign a route.',
      body: body,
      submitLabel: existing ? 'Save student' : 'Create student',
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const studentIdValue = existing ? existing.studentId : String(values.studentId || '').toUpperCase();
        const errors = Validation.collect({
          studentId:
            existing ? null :
            Validation.required(values.studentId, 'Roll number') ||
            (/^[0-9A-Za-z-]{3,20}$/.test(studentIdValue) ? null : 'Use 3–20 letters, numbers or dashes.') ||
            (DB.getRecordById('users', studentIdValue) ? 'That roll number already has an account.' : null),
          name: Validation.required(values.name, 'Name') || Validation.minLength(values.name, 3, 'Name') ||
            Validation.maxLength(values.name, 60, 'Name'),
          password:
            existing ? null :
            Validation.required(values.password, 'Password') || Validation.minLength(values.password, 4, 'Password')
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };

        if (existing) {
          DB.updateRecord('users', existing.userId, { name: values.name, isActive: Boolean(values.isActive) });
          DB.updateRecord('students', existing.studentId, { assignedRouteId: values.assignedRouteId || null });
          if (onSaved) onSaved();
          return { ok: true, message: 'Student record updated.' };
        }

        const createdAt = new Date().toISOString();
        DB.createRecord('users', {
          userId: studentIdValue,
          name: values.name,
          role: 'student',
          passwordHash: Utils.createPasswordHash(values.password),
          isActive: true,
          createdAt: createdAt
        });
        DB.createRecord('students', {
          studentId: studentIdValue,
          userId: studentIdValue,
          assignedRouteId: values.assignedRouteId || null,
          createdAt: createdAt
        });
        if (onSaved) onSaved();
        return { ok: true, message: 'Account created for ' + values.name + '. Roll number ' + studentIdValue + ', password as entered — share both with the student.' };
      }
    });
  }

  function students(ctx, root) {
    function render() {
      const records = DB.getAllRecords('students').sort((a, b) => a.studentId.localeCompare(b.studentId));
      const rows = records.map((student) => {
        const user = DB.getRecordById('users', student.userId) || {};
        const route = student.assignedRouteId ? Routes.get(student.assignedRouteId) : null;
        const reports = DB.query('issueReports', (report) => report.submitterId === student.studentId).length;
        return [
          '<div class="record-main"><span class="avatar avatar--sm">' + Utils.escapeHtml(Utils.initials(user.name)) + '</span>' +
            '<div><div class="record-title">' + Utils.escapeHtml(user.name || '—') + '</div>' +
            '<div class="record-sub">' + Utils.escapeHtml(student.studentId) + '</div></div></div>',
          route
            ? '<span class="cell-strong">' + Utils.escapeHtml(route.routeName) + '</span>' +
              '<span class="cell-sub">' + Utils.escapeHtml(route.routeId) + '</span>'
            : '<span class="badge badge--warn">Unassigned</span>',
          activeBadge(user.isActive),
          '<span class="small muted">' + reports + '</span>',
          '<div class="cell-actions">' +
            '<button class="link-btn" type="button" data-view="' + Utils.escapeHtml(student.studentId) + '">View</button>' +
            '<button class="link-btn" type="button" data-edit="' + Utils.escapeHtml(student.studentId) + '">Edit</button>' +
            '<button class="link-btn link-btn--danger" type="button" data-toggle="' + Utils.escapeHtml(student.studentId) + '">' +
            (user.isActive ? 'Deactivate' : 'Reactivate') + '</button>' +
            '</div>'
        ];
      });

      root.innerHTML = pageCard(
        'Students',
        records.length + ' records',
        '<input class="input input--search" id="student-search" type="search" placeholder="Search name or roll number" aria-label="Search students">' +
          '<span class="count-pill">' + records.length + ' students</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<button class="btn btn--primary btn--sm" type="button" id="add-student">' + UI.icon('plus') + 'Add student</button>',
        UI.table({
          columns: ['Student', 'Assigned route', 'Account', 'Reports', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'users',
            title: 'No students yet',
            message: 'Add the first student record to assign a route and create a login.',
            action: '<button class="btn btn--primary btn--sm" type="button" id="add-student-empty">Add student</button>'
          })
        })
      );

      const addButtons = root.querySelectorAll('#add-student, #add-student-empty');
      addButtons.forEach((button) => {
        button.addEventListener('click', () => {
          openStudentDialog(null, render);
        });
      });

      root.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          openStudentDialog(button.getAttribute('data-edit'), render);
        });
      });

      root.querySelectorAll('[data-view]').forEach((button) => {
        button.addEventListener('click', () => {
          const student = DB.getRecordById('students', button.getAttribute('data-view'));
          const user = student ? DB.getRecordById('users', student.userId) : null;
          if (!student || !user) return;
          const route = student.assignedRouteId ? Routes.get(student.assignedRouteId) : null;
          const reports = DB.query('issueReports', (report) => report.submitterId === student.studentId);
          UI.openModal({
            title: user.name,
            subtitle: 'Roll number ' + student.studentId,
            hideSubmit: true,
            cancelLabel: 'Close',
            body:
              '<div class="kv">' +
              '<div class="kv-item"><div class="kv-label">Roll number</div><div class="kv-value">' + Utils.escapeHtml(student.studentId) + '</div></div>' +
              '<div class="kv-item"><div class="kv-label">Account</div><div class="kv-value">' + activeBadge(user.isActive) + '</div></div>' +
              '<div class="kv-item"><div class="kv-label">Assigned route</div><div class="kv-value">' +
              Utils.escapeHtml(route ? route.routeName + ' (' + route.routeId + ')' : 'Not assigned') + '</div></div>' +
              '<div class="kv-item"><div class="kv-label">Reports submitted</div><div class="kv-value">' + reports.length + '</div></div>' +
              '<div class="kv-item"><div class="kv-label">Account created</div><div class="kv-value">' + Utils.escapeHtml(Utils.formatDate(user.createdAt)) + '</div></div>' +
              '<div class="kv-item"><div class="kv-label">Password</div><div class="kv-value">Stored as a hash (demo)</div></div>' +
              '</div>'
          });
        });
      });

      root.querySelectorAll('[data-toggle]').forEach((button) => {
        button.addEventListener('click', () => {
          const student = DB.getRecordById('students', button.getAttribute('data-toggle'));
          const user = student ? DB.getRecordById('users', student.userId) : null;
          if (!user) return;
          const turningOff = user.isActive;
          UI.confirm({
            title: turningOff ? 'Deactivate student?' : 'Reactivate student?',
            message: turningOff
              ? user.name + ' will no longer be able to sign in.'
              : user.name + ' will be able to sign in again.',
            confirmLabel: turningOff ? 'Deactivate' : 'Reactivate',
            tone: turningOff ? 'danger' : 'primary',
            onConfirm: () => {
              DB.updateRecord('users', user.userId, { isActive: !turningOff });
              render();
              UI.toast(turningOff ? 'Student deactivated.' : 'Student reactivated.', 'success');
              return { ok: true };
            }
          });
        });
      });

      UI.bindSearch(root.querySelector('#student-search'), 'table tbody tr');
    }

    render();
  }

  /* ---------- 3. Drivers ---------- */

  function openDriverDialog(staffId, onSaved) {
    const existing = staffId ? DB.getRecordById('drivers', staffId) : null;
    const user = existing ? DB.getRecordById('users', existing.userId) : null;

    const body =
      '<div class="form-grid">' +
      field('Staff ID', 'staffId',
        textInput('staffId', existing ? existing.staffId : '', existing ? 'disabled' : 'placeholder="e.g. D-104" maxlength="20"'),
        { required: !existing, hint: existing ? 'The login ID cannot be changed.' : 'The driver signs in with this ID.' }) +
      field('Full name', 'name', textInput('name', user ? user.name : '', 'placeholder="Driver name" maxlength="60"'), { required: true }) +
      field('Contact number', 'contactNumber', textInput('contactNumber', existing ? existing.contactNumber : '', 'placeholder="0300 1234567" maxlength="18"'), { required: true }) +
      field('Assigned bus', 'assignedBusId', selectInput('assignedBusId', busOptions(existing ? existing.assignedBusId : '', 'No bus assigned')), {}) +
      (existing
        ? field('Account', 'isActive', '<label class="check-pill"><input type="checkbox" name="isActive"' +
            (user && user.isActive ? ' checked' : '') + '><span>Account is active</span></label>', {})
        : field('Password', 'password', textInput('password', 'driver123', 'type="text" maxlength="40"'),
            { hint: 'Demo password for the first sign in.' })) +
      '</div>';

    UI.openModal({
      title: existing ? 'Edit driver' : 'Add driver',
      subtitle: existing ? existing.staffId : 'Create a driver account and assign a bus.',
      body: body,
      submitLabel: existing ? 'Save driver' : 'Create driver',
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const staffIdValue = existing ? existing.staffId : String(values.staffId || '').toUpperCase();

        const errors = Validation.collect({
          staffId:
            existing ? null :
            Validation.required(values.staffId, 'Staff ID') ||
            (/^[0-9A-Za-z-]{3,20}$/.test(staffIdValue) ? null : 'Use 3–20 letters, numbers or dashes.') ||
            (DB.getRecordById('users', staffIdValue) ? 'That staff ID already exists.' : null),
          name: Validation.required(values.name, 'Name') || Validation.minLength(values.name, 3, 'Name'),
          contactNumber:
            Validation.required(values.contactNumber, 'Contact number') ||
            (Validation.isPhone(values.contactNumber) ? null : 'Enter a valid contact number.')
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };

        if (values.assignedBusId) {
          const other = DB.query(
            'drivers',
            (driver) => driver.assignedBusId === values.assignedBusId && driver.staffId !== staffIdValue
          )[0];
          if (other) {
            DB.updateRecord('drivers', other.staffId, { assignedBusId: null });
          }
        }

        if (existing) {
          DB.updateRecord('users', existing.userId, {
            name: values.name,
            isActive: Boolean(values.isActive)
          });
          DB.updateRecord('drivers', existing.staffId, {
            contactNumber: values.contactNumber,
            assignedBusId: values.assignedBusId || null
          });
          if (onSaved) onSaved();
          return { ok: true, message: 'Driver record updated.' };
        }

        const createdAt = new Date().toISOString();
        DB.createRecord('users', {
          userId: staffIdValue,
          name: values.name,
          role: 'driver',
          passwordHash: Utils.createPasswordHash(values.password || 'driver123'),
          isActive: true,
          createdAt: createdAt
        });
        DB.createRecord('drivers', {
          staffId: staffIdValue,
          userId: staffIdValue,
          contactNumber: values.contactNumber,
          assignedBusId: values.assignedBusId || null,
          createdAt: createdAt
        });
        if (onSaved) onSaved();
        return { ok: true, message: 'Driver created. Share the ID and password with the driver.' };
      }
    });
  }

  function drivers(ctx, root) {
    function render() {
      const records = DB.getAllRecords('drivers').sort((a, b) => a.staffId.localeCompare(b.staffId));
      const rows = records.map((driver) => {
        const user = DB.getRecordById('users', driver.userId) || {};
        const bus = driver.assignedBusId ? Buses.get(driver.assignedBusId) : null;
        const route = driver.assignedBusId ? Buses.routeFor(driver.assignedBusId) : null;
        const activeTrip = Trips.activeForDriver(driver.staffId);
        return [
          '<div class="record-main"><span class="avatar avatar--sm">' + Utils.escapeHtml(Utils.initials(user.name)) + '</span>' +
            '<div><div class="record-title">' + Utils.escapeHtml(user.name || '—') + '</div>' +
            '<div class="record-sub">' + Utils.escapeHtml(driver.staffId) + '</div></div></div>',
          '<span class="small">' + Utils.escapeHtml(driver.contactNumber || '—') + '</span>',
          bus
            ? '<span class="cell-strong">' + Utils.escapeHtml(bus.busNumber) + '</span>' +
              '<span class="cell-sub">' + Utils.escapeHtml(bus.registrationNumber) + '</span>'
            : '<span class="badge badge--slate">No bus</span>',
          route ? Utils.escapeHtml(route.routeName) : '<span class="small muted">—</span>',
          activeTrip ? UI.tripBadge(activeTrip.tripState) : activeBadge(user.isActive),
          '<div class="cell-actions">' +
            '<button class="link-btn" type="button" data-edit="' + Utils.escapeHtml(driver.staffId) + '">Edit</button>' +
            '<button class="link-btn link-btn--danger" type="button" data-toggle="' + Utils.escapeHtml(driver.staffId) + '">' +
            (user.isActive ? 'Deactivate' : 'Reactivate') + '</button>' +
            '</div>'
        ];
      });

      root.innerHTML = pageCard(
        'Drivers',
        records.length + ' records',
        '<input class="input input--search" id="driver-search" type="search" placeholder="Search staff ID or name" aria-label="Search drivers">' +
          '<span class="count-pill">' + records.length + ' drivers</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<button class="btn btn--primary btn--sm" type="button" id="add-driver">' + UI.icon('plus') + 'Add driver</button>',
        UI.table({
          columns: ['Driver', 'Contact', 'Assigned bus', 'Route', 'Account', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'id',
            title: 'No drivers yet',
            message: 'Add a driver account so a bus can be assigned and a trip started.',
            action: '<button class="btn btn--primary btn--sm" type="button" id="add-driver-empty">Add driver</button>'
          })
        })
      );

      root.querySelectorAll('#add-driver, #add-driver-empty').forEach((button) => {
        button.addEventListener('click', () => {
          openDriverDialog(null, () => {
            render();
            UI.toast('Driver account created.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          openDriverDialog(button.getAttribute('data-edit'), () => {
            render();
            UI.toast('Driver record updated.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-toggle]').forEach((button) => {
        button.addEventListener('click', () => {
          const driver = DB.getRecordById('drivers', button.getAttribute('data-toggle'));
          const user = driver ? DB.getRecordById('users', driver.userId) : null;
          if (!user) return;
          const turningOff = user.isActive;
          UI.confirm({
            title: turningOff ? 'Deactivate driver?' : 'Reactivate driver?',
            message: turningOff
              ? user.name + ' will no longer be able to sign in or start trips.'
              : user.name + ' will be able to sign in again.',
            confirmLabel: turningOff ? 'Deactivate' : 'Reactivate',
            tone: turningOff ? 'danger' : 'primary',
            onConfirm: () => {
              DB.updateRecord('users', user.userId, { isActive: !turningOff });
              render();
              UI.toast(turningOff ? 'Driver deactivated.' : 'Driver reactivated.', 'success');
              return { ok: true };
            }
          });
        });
      });

      UI.bindSearch(root.querySelector('#driver-search'), 'table tbody tr');
    }

    render();
  }

  /* ---------- 4. Buses ---------- */

  function openBusDialog(busId, onSaved) {
    const existing = busId ? Buses.get(busId) : null;
    const currentDriver = existing ? Buses.driverFor(existing.busId) : null;

    const body =
      '<div class="form-grid">' +
      field('Bus number', 'busNumber',
        textInput('busNumber', existing ? existing.busNumber : '', 'placeholder="e.g. UT-21" maxlength="12"'),
        { required: true }) +
      field('Registration number', 'registrationNumber',
        textInput('registrationNumber', existing ? existing.registrationNumber : '', 'placeholder="e.g. LEB-1234" maxlength="16"'),
        { required: true }) +
      field('Capacity (seats)', 'capacity',
        '<input class="input" type="number" name="capacity" min="10" max="120" value="' +
          Utils.escapeHtml(existing ? existing.capacity : 40) + '">',
        { required: true, hint: 'Between 10 and 120 seats.' }) +
      field('Current bus status', 'busStatus',
        '<select class="input" name="busStatus">' + Buses.statusOptions(existing ? existing.busStatus : 'On Time') + '</select>',
        {}) +
      field('Assigned driver', 'assignedDriverId',
        selectInput('assignedDriverId', driverOptions(currentDriver ? currentDriver.staffId : '', 'No driver assigned')),
        { full: true, hint: 'Assigning a driver here also updates the driver record.' }) +
      (existing
        ? field('Fleet', 'isActive',
            '<label class="check-pill"><input type="checkbox" name="isActive"' +
            (existing.isActive ? ' checked' : '') + '><span>Bus is in service</span></label>',
            { full: true })
        : '') +
      '</div>';

    UI.openModal({
      title: existing ? 'Edit bus' : 'Add bus',
      subtitle: existing ? existing.busNumber + ' · ' + existing.registrationNumber : 'Add a vehicle to the fleet.',
      body: body,
      submitLabel: existing ? 'Save bus' : 'Create bus',
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const capacity = Number(values.capacity);
        const duplicateNumber = DB.query(
          'buses',
          (bus) => bus.busNumber.toLowerCase() === String(values.busNumber).toLowerCase() && bus.busId !== busId
        )[0];
        const duplicateRegistration = DB.query(
          'buses',
          (bus) => bus.registrationNumber.toLowerCase() === String(values.registrationNumber).toLowerCase() && bus.busId !== busId
        )[0];

        const errors = Validation.collect({
          busNumber:
            Validation.required(values.busNumber, 'Bus number') ||
            Validation.maxLength(values.busNumber, 12, 'Bus number') ||
            (duplicateNumber ? 'Another bus already uses this number.' : null),
          registrationNumber:
            Validation.required(values.registrationNumber, 'Registration number') ||
            Validation.maxLength(values.registrationNumber, 16, 'Registration number') ||
            (duplicateRegistration ? 'Another bus already has this registration.' : null),
          capacity: !Validation.isPositiveInteger(values.capacity)
            ? 'Enter the seat capacity.'
            : capacity < 10 || capacity > 120
              ? 'Capacity must be between 10 and 120 seats.'
              : null
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };

        let bus;
        if (existing) {
          const previousStatus = existing.busStatus;
          bus = DB.updateRecord('buses', existing.busId, {
            busNumber: values.busNumber,
            registrationNumber: values.registrationNumber,
            capacity: capacity,
            busStatus: values.busStatus,
            isActive: Boolean(values.isActive)
          });
          if (bus.busStatus !== previousStatus) {
            Notifications.busStatusChanged(bus, previousStatus);
          }
        } else {
          bus = DB.createRecord('buses', {
            busNumber: values.busNumber,
            registrationNumber: values.registrationNumber,
            capacity: capacity,
            isActive: true,
            busStatus: values.busStatus,
            occupancyLevel: null,
            lastReportedStopId: null,
            lastUpdateTime: null,
            createdAt: new Date().toISOString()
          });
        }

        const previousDriver = currentDriver;
        if (values.assignedDriverId) {
          if (previousDriver && previousDriver.staffId !== values.assignedDriverId) {
            DB.updateRecord('drivers', previousDriver.staffId, { assignedBusId: null });
          }
          DB.updateRecord('drivers', values.assignedDriverId, { assignedBusId: bus.busId });
        } else if (previousDriver) {
          DB.updateRecord('drivers', previousDriver.staffId, { assignedBusId: null });
        }

        if (onSaved) onSaved();
        return { ok: true, message: existing ? 'Bus record updated.' : 'Bus added to the fleet.' };
      }
    });
  }

  function buses(ctx, root) {
    function render() {
      const records = Buses.all().sort((a, b) => a.busNumber.localeCompare(b.busNumber));
      const rows = records.map((bus) => {
        const driver = Buses.driverFor(bus.busId);
        const driverUser = driver ? DB.getRecordById('users', driver.userId) : null;
        return [
          '<span class="cell-strong">' + Utils.escapeHtml(bus.busNumber) + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(bus.registrationNumber) + '</span>',
          '<span class="mono">' + Utils.escapeHtml(bus.capacity) + '</span>',
          driver
            ? '<span class="small">' + Utils.escapeHtml(driverUser ? driverUser.name : driver.staffId) + '</span>' +
              '<span class="cell-sub">' + Utils.escapeHtml(driver.staffId) + '</span>'
            : '<span class="badge badge--slate">Unassigned</span>',
          UI.statusBadge(bus.busStatus) + (bus.isActive ? '' : '<span class="cell-sub">Out of fleet</span>'),
          UI.occupancyBadge(bus.occupancyLevel),
          '<span class="small">' + Utils.escapeHtml(bus.lastReportedStopId ? Routes.stopName(bus.lastReportedStopId) : '—') + '</span>',
          '<span class="small muted">' + Utils.escapeHtml(bus.lastUpdateTime ? Utils.relativeTime(bus.lastUpdateTime) : '—') + '</span>',
          '<div class="cell-actions">' +
            '<button class="link-btn" type="button" data-edit="' + Utils.escapeHtml(bus.busId) + '">Edit</button>' +
            '<button class="link-btn link-btn--danger" type="button" data-toggle="' + Utils.escapeHtml(bus.busId) + '">' +
            (bus.isActive ? 'Deactivate' : 'Reactivate') + '</button>' +
            '</div>'
        ];
      });

      root.innerHTML = pageCard(
        'Fleet',
        records.length + ' vehicles',
        '<input class="input input--search" id="bus-search" type="search" placeholder="Search bus number or registration" aria-label="Search buses">' +
          '<span class="count-pill">' + records.filter((bus) => bus.isActive).length + ' in service</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<button class="btn btn--primary btn--sm" type="button" id="add-bus">' + UI.icon('plus') + 'Add bus</button>',
        UI.table({
          columns: ['Bus', 'Seats', 'Driver', 'Status', 'Occupancy', 'Last stop', 'Updated', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'bus',
            title: 'No buses yet',
            message: 'Add a bus so drivers can be assigned and schedules created.',
            action: '<button class="btn btn--primary btn--sm" type="button" id="add-bus-empty">Add bus</button>'
          })
        })
      );

      root.querySelectorAll('#add-bus, #add-bus-empty').forEach((button) => {
        button.addEventListener('click', () => {
          openBusDialog(null, () => {
            render();
            UI.toast('Bus added to the fleet.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          openBusDialog(button.getAttribute('data-edit'), () => {
            render();
            UI.toast('Bus record updated.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-toggle]').forEach((button) => {
        button.addEventListener('click', () => {
          const bus = Buses.get(button.getAttribute('data-toggle'));
          if (!bus) return;
          const takingOut = bus.isActive;
          UI.confirm({
            title: takingOut ? 'Take bus out of service?' : 'Return bus to service?',
            message: takingOut
              ? bus.busNumber + ' will stop appearing in tracking and cannot be assigned to new trips.'
              : bus.busNumber + ' will become available again with the status On Time.',
            confirmLabel: takingOut ? 'Deactivate' : 'Reactivate',
            tone: takingOut ? 'danger' : 'primary',
            onConfirm: () => {
              if (takingOut && Trips.activeForBus(bus.busId)) {
                return { ok: false, message: 'The bus has an active trip. Ask the driver to end it first.' };
              }
              const previousStatus = bus.busStatus;
              const updated = DB.updateRecord('buses', bus.busId, {
                isActive: !takingOut,
                busStatus: takingOut ? 'Not in Service' : 'On Time',
                lastUpdateTime: new Date().toISOString()
              });
              if (takingOut) Notifications.busStatusChanged(updated, previousStatus);
              render();
              UI.toast(takingOut ? 'Bus taken out of service.' : 'Bus returned to service.', 'success');
              return { ok: true };
            }
          });
        });
      });

      UI.bindSearch(root.querySelector('#bus-search'), 'table tbody tr');
    }

    render();
  }

  /* ---------- 5. Routes & stop order ---------- */

  function openRouteDialog(route, onSaved) {
    const body =
      '<div class="stack">' +
      field('Route name', 'routeName', textInput('routeName', route ? route.routeName : '', 'placeholder="e.g. North Campus Express" maxlength="50"'), { required: true }) +
      field('Description', 'description',
        '<textarea class="input" name="description" rows="3" maxlength="200" placeholder="Short description shown to students.">' +
        Utils.escapeHtml(route ? route.description || '' : '') + '</textarea>',
        { hint: 'Up to 200 characters.' }) +
      '</div>';

    UI.openModal({
      title: route ? 'Edit route' : 'New route',
      subtitle: route ? route.routeId : 'Create a route, then add its stops in travelling order.',
      body: body,
      submitLabel: route ? 'Save route' : 'Create route',
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const errors = Validation.collect({
          routeName:
            Validation.required(values.routeName, 'Route name') ||
            Validation.minLength(values.routeName, 3, 'Route name') ||
            Validation.maxLength(values.routeName, 50, 'Route name')
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };

        if (route) {
          const changed = route.routeName !== values.routeName || (route.description || '') !== values.description;
          DB.updateRecord('routes', route.routeId, { routeName: values.routeName, description: values.description });
          if (changed) {
            Notifications.routeUpdated(Routes.get(route.routeId), 'The details of this route have been updated.');
          }
        } else {
          Routes.create({ routeName: values.routeName, description: values.description, stops: [] });
        }
        if (onSaved) onSaved();
        return { ok: true, message: route ? 'Route updated.' : 'Route created. Add its stops next.' };
      }
    });
  }

  function routes(ctx, root) {
    let selectedId = (Routes.all()[0] || {}).routeId || null;

    function render() {
      const allRoutes = Routes.all();
      if (!allRoutes.some((route) => route.routeId === selectedId)) {
        selectedId = allRoutes.length ? allRoutes[0].routeId : null;
      }
      const route = selectedId ? Routes.get(selectedId) : null;
      const stops = route ? Routes.stopsOf(route.routeId) : [];
      const unusedStops = DB.getAllRecords('busStops').filter(
        (stop) => !route || route.stops.indexOf(stop.stopId) === -1
      );

      const routeList = allRoutes.length
        ? allRoutes
          .map((item) => {
            const assigned = DB.query('students', (student) => student.assignedRouteId === item.routeId).length;
            return (
              '<button type="button" class="route-pick-item' + (item.routeId === selectedId ? ' is-selected' : '') + '" data-route="' +
              Utils.escapeHtml(item.routeId) + '">' +
              '<span class="route-pick-name">' + Utils.escapeHtml(item.routeName) + '</span>' +
              '<span class="route-pick-meta">' + Utils.escapeHtml(item.routeId + ' · ' + item.stops.length + ' stops · ' + assigned + ' students') + '</span>' +
              '</button>'
            );
          })
          .join('')
        : UI.empty({ icon: 'route', title: 'No routes yet', message: 'Create the first route to start planning departures.' });

      const stopRows = stops.length
        ? stops
          .map((stop, index) => {
            return (
              '<div class="stop-editor-row">' +
              '<span class="stop-editor-index">' + (index + 1) + '</span>' +
              '<div><div class="stop-editor-name">' + Utils.escapeHtml(stop.stopName) + '</div>' +
              '<div class="stop-editor-loc">' + Utils.escapeHtml(stop.locationDescription || '') + '</div></div>' +
              '<div class="stop-editor-actions">' +
              '<button class="icon-btn" type="button" data-move="up" data-stop="' + Utils.escapeHtml(stop.stopId) + '"' +
              (index === 0 ? ' disabled' : '') + ' aria-label="Move stop up">' + UI.icon('up') + '</button>' +
              '<button class="icon-btn" type="button" data-move="down" data-stop="' + Utils.escapeHtml(stop.stopId) + '"' +
              (index === stops.length - 1 ? ' disabled' : '') + ' aria-label="Move stop down">' + UI.icon('down') + '</button>' +
              '<button class="icon-btn icon-btn--danger" type="button" data-remove="' + Utils.escapeHtml(stop.stopId) + '" aria-label="Remove stop from route">' + UI.icon('trash') + '</button>' +
              '</div></div>'
            );
          })
          .join('')
        : UI.empty({ icon: 'pin', title: 'No stops yet', message: 'Add stops below to build the travelling order.' });

      const addStopSelect = unusedStops.length
        ? '<select class="input" id="add-stop-select" aria-label="Choose a stop to add">' +
          unusedStops
            .map((stop) => '<option value="' + Utils.escapeHtml(stop.stopId) + '">' + Utils.escapeHtml(stop.stopName) + '</option>')
            .join('') +
          '</select><button class="btn btn--primary btn--sm" type="button" id="add-stop-button">' + UI.icon('plus') + 'Add stop</button>'
        : '<span class="small muted">Every stop is already part of this route. Create a new stop on the Bus stops page.</span>';

      root.innerHTML =
        '<div class="route-manager">' +
        UI.card({
          title: 'All routes',
          subtitle: allRoutes.length + ' published',
          padded: true,
          actions: '<button class="btn btn--primary btn--sm" type="button" id="add-route">' + UI.icon('plus') + 'New route</button>',
          body: '<div class="route-pick">' + routeList + '</div>'
        }) +
        (route
          ? UI.card({
              title: route.routeName,
              subtitle: route.routeId + ' · ' + stops.length + ' stops in travelling order',
              actions:
                '<button class="btn btn--ghost btn--sm" type="button" id="edit-route">' + UI.icon('edit') + 'Edit</button>' +
                '<button class="btn btn--danger btn--sm" type="button" id="delete-route">' + UI.icon('trash') + 'Delete</button>',
              body:
                '<p class="small muted">' + Utils.escapeHtml(route.description || 'No description yet.') + '</p>' +
                '<div class="stop-editor">' + stopRows + '</div>' +
                '<div class="add-stop-row">' + addStopSelect + '</div>'
            })
          : UI.card({ title: 'Routes', body: UI.empty({ icon: 'route', title: 'Nothing selected' }) })) +
        '</div>';

      root.querySelectorAll('[data-route]').forEach((button) => {
        button.addEventListener('click', () => {
          selectedId = button.getAttribute('data-route');
          render();
        });
      });

      const addRoute = root.querySelector('#add-route');
      if (addRoute) {
        addRoute.addEventListener('click', () => {
          openRouteDialog(null, () => {
            const created = Routes.all()[Routes.all().length - 1];
            if (created) selectedId = created.routeId;
            render();
            UI.toast('Route created.', 'success');
          });
        });
      }

      const editRoute = root.querySelector('#edit-route');
      if (editRoute && route) {
        editRoute.addEventListener('click', () => {
          openRouteDialog(route, () => {
            render();
            UI.toast('Route updated. Students and drivers see the change immediately.', 'success');
          });
        });
      }

      const deleteRoute = root.querySelector('#delete-route');
      if (deleteRoute && route) {
        deleteRoute.addEventListener('click', () => {
          UI.confirm({
            title: 'Delete route?',
            message: 'Route ' + route.routeName + ' will be removed permanently.',
            detail: 'Routes that are used by schedules or students cannot be deleted.',
            confirmLabel: 'Delete route',
            tone: 'danger',
            onConfirm: () => {
              const result = Routes.remove(route.routeId);
              if (!result.ok) return { ok: false, message: result.error };
              selectedId = null;
              render();
              UI.toast('Route deleted.', 'success');
              return { ok: true };
            }
          });
        });
      }

      root.querySelectorAll('[data-move]').forEach((button) => {
        button.addEventListener('click', () => {
          const result = Routes.moveStop(selectedId, button.getAttribute('data-stop'), button.getAttribute('data-move'));
          if (!result.ok) {
            UI.toast(result.error, 'error');
            return;
          }
          render();
        });
      });

      root.querySelectorAll('[data-remove]').forEach((button) => {
        button.addEventListener('click', () => {
          const stopId = button.getAttribute('data-remove');
          UI.confirm({
            title: 'Remove stop from route?',
            message: 'Remove ' + Routes.stopName(stopId) + ' from ' + route.routeName + '?',
            detail: 'The stop stays in the system and its timetable entries on this route are deleted.',
            confirmLabel: 'Remove stop',
            tone: 'danger',
            onConfirm: () => {
              Routes.removeStop(selectedId, stopId);
              Notifications.routeUpdated(Routes.get(selectedId), 'A stop was removed from this route. Check the timetable before travelling.');
              render();
              UI.toast('Stop removed from the route.', 'success');
              return { ok: true };
            }
          });
        });
      });

      const addStopButton = root.querySelector('#add-stop-button');
      if (addStopButton) {
        addStopButton.addEventListener('click', () => {
          const select = root.querySelector('#add-stop-select');
          if (!select) return;
          const result = Routes.addStop(selectedId, select.value);
          if (!result.ok) {
            UI.toast(result.error, 'error');
            return;
          }
          Notifications.routeUpdated(Routes.get(selectedId), 'A new stop was added to this route.');
          render();
          UI.toast('Stop added to the route.', 'success');
        });
      }
    }

    render();
  }

  /* ---------- 6. Bus stops ---------- */

  function openStopDialog(stopId, onSaved) {
    const existing = stopId ? DB.getRecordById('busStops', stopId) : null;

    UI.openModal({
      title: existing ? 'Edit stop' : 'Add bus stop',
      subtitle: existing ? existing.stopId : 'Stops can then be added to any route.',
      body:
        '<div class="stack">' +
        field('Stop name', 'stopName', textInput('stopName', existing ? existing.stopName : '', 'placeholder="e.g. Library Chowk" maxlength="50"'), { required: true }) +
        field('Location description', 'locationDescription',
          textInput('locationDescription', existing ? existing.locationDescription : '', 'placeholder="e.g. Central library roundabout" maxlength="90"'),
          { hint: 'Helps students recognise the stop.' }) +
        '</div>',
      submitLabel: existing ? 'Save stop' : 'Create stop',
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const errors = Validation.collect({
          stopName:
            Validation.required(values.stopName, 'Stop name') ||
            Validation.minLength(values.stopName, 2, 'Stop name') ||
            Validation.maxLength(values.stopName, 50, 'Stop name')
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };

        if (existing) {
          DB.updateRecord('busStops', existing.stopId, {
            stopName: values.stopName,
            locationDescription: values.locationDescription
          });
        } else {
          DB.createRecord('busStops', {
            stopName: values.stopName,
            locationDescription: values.locationDescription,
            createdAt: new Date().toISOString()
          });
        }
        if (onSaved) onSaved();
        return { ok: true, message: existing ? 'Stop updated.' : 'Stop created.' };
      }
    });
  }

  function stops(ctx, root) {
    function render() {
      const records = DB.getAllRecords('busStops').sort((a, b) => a.stopName.localeCompare(b.stopName));
      const rows = records.map((stop) => {
        const used = Routes.all().filter((route) => route.stops.indexOf(stop.stopId) !== -1);
        return [
          '<div><div class="record-title">' + Utils.escapeHtml(stop.stopName) + '</div>' +
            '<div class="record-sub">' + Utils.escapeHtml(stop.locationDescription || 'No description') + '</div></div>',
          '<span class="cell-sub">' + Utils.escapeHtml(stop.stopId) + '</span>',
          used.length
            ? used.map((route) => UI.badge(route.routeName, 'outline')).join(' ')
            : '<span class="badge badge--slate">Not used</span>',
          '<div class="cell-actions">' +
            '<button class="link-btn" type="button" data-edit="' + Utils.escapeHtml(stop.stopId) + '">Edit</button>' +
            '<button class="link-btn link-btn--danger" type="button" data-remove="' + Utils.escapeHtml(stop.stopId) + '">Delete</button>' +
            '</div>'
        ];
      });

      root.innerHTML = pageCard(
        'Bus stops',
        records.length + ' stops',
        '<input class="input input--search" id="stop-search" type="search" placeholder="Search stop name" aria-label="Search stops">' +
          '<span class="count-pill">' + records.length + ' stops</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<button class="btn btn--primary btn--sm" type="button" id="add-stop">' + UI.icon('plus') + 'Add stop</button>',
        UI.table({
          columns: ['Stop', 'ID', 'Used by routes', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'pin',
            title: 'No stops yet',
            message: 'Create stops before building a route.',
            action: '<button class="btn btn--primary btn--sm" type="button" id="add-stop-empty">Add stop</button>'
          })
        })
      );

      root.querySelectorAll('#add-stop, #add-stop-empty').forEach((button) => {
        button.addEventListener('click', () => {
          openStopDialog(null, () => {
            render();
            UI.toast('Bus stop created.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          openStopDialog(button.getAttribute('data-edit'), () => {
            render();
            UI.toast('Stop updated.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-remove]').forEach((button) => {
        button.addEventListener('click', () => {
          const stopId = button.getAttribute('data-remove');
          const used = Routes.all().filter((route) => route.stops.indexOf(stopId) !== -1);
          if (used.length) {
            UI.toast(
              'This stop is used by ' + used.map((route) => route.routeName).join(', ') + '. Remove it from those routes first.',
              'error'
            );
            return;
          }
          UI.confirm({
            title: 'Delete bus stop?',
            message: Routes.stopName(stopId) + ' will be removed permanently.',
            confirmLabel: 'Delete stop',
            tone: 'danger',
            onConfirm: () => {
              DB.deleteRecord('busStops', stopId);
              render();
              UI.toast('Bus stop deleted.', 'success');
              return { ok: true };
            }
          });
        });
      });

      UI.bindSearch(root.querySelector('#stop-search'), 'table tbody tr');
    }

    render();
  }

  /* ---------- 7. Schedules ---------- */

  function stopTimeRows(routeId, times) {
    const route = routeId ? Routes.get(routeId) : null;
    if (!route || !route.stops.length) {
      return '<div class="add-stop-row"><span class="small muted">Choose a route with stops to set arrival times.</span></div>';
    }
    return route.stops
      .map((stopId, index) => {
        const stop = Routes.stop(stopId) || {};
        const value = times && times[stopId] ? times[stopId] : '';
        return (
          '<div class="stop-time-row" data-stop-row="' + Utils.escapeHtml(stopId) + '">' +
          '<span class="stop-editor-index">' + (index + 1) + '</span>' +
          '<span class="stop-time-name">' + Utils.escapeHtml(stop.stopName || stopId) + '</span>' +
          '<input class="input" type="time" name="stopTime_' + Utils.escapeHtml(stopId) + '" value="' +
          Utils.escapeHtml(value) + '" aria-label="Arrival time at ' + Utils.escapeHtml(stop.stopName || stopId) + '">' +
          '<span class="field-error" data-error-for="stopTime_' + Utils.escapeHtml(stopId) + '"></span>' +
          '</div>'
        );
      })
      .join('');
  }

  /* Sensible starting times for a new entry: the departure time at the first
     stop and eight minutes between stops. Administrators can edit every value. */
  function defaultStopTimes(routeId, departure) {
    const route = routeId ? Routes.get(routeId) : null;
    const times = {};
    if (!route) return times;
    route.stops.forEach((stopId, index) => {
      times[stopId] = ETA.addMinutes(departure || '07:30', index * 8);
    });
    return times;
  }

  function readStopTimes(form, routeId) {
    const route = routeId ? Routes.get(routeId) : null;
    const times = {};
    if (!route) return times;
    route.stops.forEach((stopId) => {
      const input = form.elements['stopTime_' + stopId];
      times[stopId] = input ? String(input.value || '') : '';
    });
    return times;
  }

  function openScheduleDialog(scheduleId, presetRouteId, onSaved) {
    const existing = scheduleId ? Schedules.get(scheduleId) : null;
    const initialRoute = existing ? existing.routeId : presetRouteId || (Routes.all()[0] || {}).routeId || '';
    const initialDeparture = existing ? existing.departureTime : '07:30';
    const initialTimes = existing ? existing.stopTimes : defaultStopTimes(initialRoute, initialDeparture);

    const dayPills = Utils.DAY_KEYS.map((day) => {
      const checked = existing ? existing.operatingDays.indexOf(day) !== -1 : day !== 'Sun';
      return (
        '<label class="check-pill"><input type="checkbox" name="operatingDays" data-multi="true" value="' +
        day + '"' + (checked ? ' checked' : '') + '><span>' + Utils.dayLabel(day).slice(0, 3) + '</span></label>'
      );
    }).join('');

    const body =
      '<div class="form-grid">' +
      field('Route', 'routeId',
        '<select class="input" name="routeId" id="schedule-route" data-current="' +
        Utils.escapeHtml(initialRoute) + '">' + Routes.options(initialRoute) + '</select>',
        { full: true, required: true }) +
      field('Bus', 'busId', '<select class="input" name="busId">' +
        Schedules.busOptions(existing ? existing.busId : '') + '</select>', { required: true }) +
      field('Driver', 'driverId', '<select class="input" name="driverId">' +
        Schedules.driverOptions(existing ? existing.driverId : '') + '</select>', { required: true }) +
      field('Departure time', 'departureTime',
        '<input class="input" type="time" name="departureTime" value="' +
        Utils.escapeHtml(initialDeparture) + '">', { required: true }) +
      field('Operating days', 'operatingDays', '<div class="check-row">' + dayPills + '</div>',
        { full: true, required: true, hint: 'A schedule entry is only visible on the selected days.' }) +
      '</div>' +
      '<div class="stop-times" id="stop-times">' +
      '<div class="stop-times-head"><span>Arrival time at each stop</span>' +
      '<button class="link-btn" type="button" id="auto-fill">Auto-fill from departure</button></div>' +
      '<div id="stop-time-list">' + stopTimeRows(initialRoute, initialTimes) + '</div></div>';

    UI.openModal({
      title: existing ? 'Edit schedule entry' : 'New schedule entry',
      subtitle: existing ? existing.scheduleId + ' · ' + Routes.name(existing.routeId) : 'Assign a bus and driver to a departure.',
      size: 'modal--wide',
      body: body,
      submitLabel: existing ? 'Save schedule' : 'Create schedule',
      onMount: (form) => {
        const routeSelect = form.querySelector('#schedule-route');
        const list = form.querySelector('#stop-time-list');
        const autoFill = form.querySelector('#auto-fill');

        if (routeSelect) {
          routeSelect.addEventListener('change', () => {
            const previousRoute = routeSelect.getAttribute('data-current') || initialRoute;
            const kept = readStopTimes(form, previousRoute);
            const merged = defaultStopTimes(routeSelect.value, form.elements.departureTime.value || '07:30');
            Object.keys(kept).forEach((stopId) => {
              if (merged[stopId]) merged[stopId] = kept[stopId];
            });
            routeSelect.setAttribute('data-current', routeSelect.value);
            list.innerHTML = stopTimeRows(routeSelect.value, merged);
          });
        }

        if (autoFill) {
          autoFill.addEventListener('click', () => {
            const departure = form.elements.departureTime.value;
            if (!Validation.isTime(departure)) {
              UI.toast('Set a valid departure time first.', 'error');
              return;
            }
            const route = Routes.get(routeSelect.value);
            if (!route) return;
            route.stops.forEach((stopId, index) => {
              const input = form.elements['stopTime_' + stopId];
              if (input) input.value = ETA.addMinutes(departure, index * 8);
            });
          });
        }
      },
      onSubmit: (form) => {
        const values = Validation.formData(form);
        const route = values.routeId ? Routes.get(values.routeId) : null;
        const days = Array.isArray(values.operatingDays) ? values.operatingDays : [];
        const times = readStopTimes(form, values.routeId);
        const errors = Validation.collect({
          routeId: Validation.required(values.routeId, 'Route'),
          busId: Validation.required(values.busId, 'Bus'),
          driverId: Validation.required(values.driverId, 'Driver'),
          departureTime:
            Validation.required(values.departureTime, 'Departure time') ||
            (Validation.isTime(values.departureTime) ? null : 'Enter a valid time.')
        });

        if (!days.length) errors.operatingDays = 'Select at least one operating day.';
        if (!route) errors.routeId = 'Choose a valid route.';

        if (route) {
          route.stops.forEach((stopId) => {
            const value = times[stopId];
            if (!value) errors['stopTime_' + stopId] = 'Enter an arrival time.';
            else if (!Validation.isTime(value)) errors['stopTime_' + stopId] = 'Invalid time.';
          });
        }

        if (Object.keys(errors).length) return { ok: false, errors: errors };

        /* Arrival times must follow the travelling order. Times that wrap
           past midnight are allowed (for example 23:50 → 00:05). */
        let previous = null;
        let orderError = null;
        route.stops.forEach((stopId) => {
          if (orderError) return;
          let minutes = ETA.toMinutes(times[stopId]);
          if (previous !== null) {
            if (minutes <= previous) minutes += 1440;
            if (minutes - previous > 720) {
              orderError = 'Arrival times must follow the stop order. Check ' + Routes.stopName(stopId) + '.';
            }
          }
          previous = minutes;
        });
        if (orderError) return { ok: false, message: orderError, title: 'Check the stop times' };

        const busId = values.busId;
        const driverId = values.driverId;
        const conflict = Schedules.conflicts({
          ignoreId: scheduleId,
          busId: busId,
          driverId: driverId,
          operatingDays: days,
          departureTime: values.departureTime
        });

        const describeConflict = (schedule, kind) => {
          if (!schedule) return null;
          const shared = days.filter((day) => schedule.operatingDays.indexOf(day) !== -1);
          const label = kind === 'bus' ? 'Bus ' + Buses.label(schedule.busId) : 'Driver ' + userName(schedule.driverId);
          return label + ' is already assigned to the ' + Utils.to12Hour(schedule.departureTime) +
            ' departure on ' + Utils.formatDays(shared) + '.';
        };

        const conflictMessage = describeConflict(conflict.bus, 'bus') || describeConflict(conflict.driver, 'driver');
        if (conflictMessage) {
          return {
            ok: false,
            title: 'Schedule conflict',
            message: conflictMessage + ' Choose a different bus, driver or departure time.'
          };
        }

        const payload = {
          routeId: values.routeId,
          busId: busId,
          driverId: driverId,
          operatingDays: days,
          departureTime: values.departureTime,
          stopTimes: times
        };

        if (existing) {
          DB.updateRecord('schedules', existing.scheduleId, payload);
          Notifications.scheduleChanged(
            Schedules.get(existing.scheduleId),
            'updated',
            'The timetable and stop times may have changed.'
          );
        } else {
          Schedules.create(payload);
        }

        if (onSaved) onSaved();
        return { ok: true, message: existing ? 'Schedule entry updated.' : 'Schedule entry created.' };
      }
    });
  }

  function schedules(ctx, root) {
    let routeFilter = 'all';

    function render() {
      const allSchedules = Schedules.all().slice().sort((a, b) => {
        if (a.routeId !== b.routeId) return a.routeId.localeCompare(b.routeId);
        return ETA.toMinutes(a.departureTime) - ETA.toMinutes(b.departureTime);
      });

      const visible = allSchedules.filter((schedule) => routeFilter === 'all' || schedule.routeId === routeFilter);

      const rows = visible.map((schedule) => {
        const route = Routes.get(schedule.routeId);
        const trip = Trips.todayForSchedule(schedule.scheduleId);
        const stopCount = route ? route.stops.length : 0;
        return [
          '<span class="cell-strong">' + Utils.escapeHtml(route ? route.routeName : '—') + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(schedule.routeId) + '</span>',
          '<span class="mono cell-strong">' + Utils.to12Hour(schedule.departureTime) + '</span>',
          '<span class="small">' + Utils.escapeHtml(Utils.formatDays(schedule.operatingDays)) + '</span>',
          '<span class="small">' + Utils.escapeHtml(Buses.label(schedule.busId)) + '</span>',
          '<span class="small">' + Utils.escapeHtml(userName(schedule.driverId)) + '</span>',
          '<span class="small mono">' + stopCount + '</span>',
          schedule.isCancelled
            ? UI.badge('Cancelled', 'danger')
            : trip
              ? UI.tripBadge(trip.tripState)
              : UI.badge('Active', 'ok'),
          '<div class="cell-actions">' +
            (schedule.isCancelled
              ? ''
              : '<button class="link-btn" type="button" data-edit="' + Utils.escapeHtml(schedule.scheduleId) + '">Edit</button>' +
                '<button class="link-btn link-btn--danger" type="button" data-cancel="' + Utils.escapeHtml(schedule.scheduleId) + '">Cancel</button>') +
            '</div>'
        ];
      });

      const routeFilterOptions = '<option value="all">All routes</option>' +
        Routes.all().map((route) => '<option value="' + Utils.escapeHtml(route.routeId) + '"' +
          (route.routeId === routeFilter ? ' selected' : '') + '>' + Utils.escapeHtml(route.routeName) + '</option>').join('');

      root.innerHTML = pageCard(
        'Schedules',
        visible.length + ' entries',
        '<select class="input toolbar-select" id="route-filter" aria-label="Filter by route">' + routeFilterOptions + '</select>' +
          '<span class="count-pill">' + visible.filter((schedule) => !schedule.isCancelled).length + ' active</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<button class="btn btn--primary btn--sm" type="button" id="add-schedule">' + UI.icon('plus') + 'New schedule</button>',
        UI.table({
          columns: ['Route', 'Departure', 'Days', 'Bus', 'Driver', 'Stops', 'Status', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'calendar',
            title: 'No schedule entries',
            message: 'Create a departure so students can see a timetable and drivers can start a trip.',
            action: '<button class="btn btn--primary btn--sm" type="button" id="add-schedule-empty">New schedule</button>'
          })
        })
      );

      const filterSelect = root.querySelector('#route-filter');
      if (filterSelect) {
        filterSelect.addEventListener('change', () => {
          routeFilter = filterSelect.value;
          render();
        });
      }

      root.querySelectorAll('#add-schedule, #add-schedule-empty').forEach((button) => {
        button.addEventListener('click', () => {
          openScheduleDialog(null, routeFilter === 'all' ? null : routeFilter, () => {
            render();
            UI.toast('Schedule entry created.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          openScheduleDialog(button.getAttribute('data-edit'), null, () => {
            render();
            UI.toast('Schedule updated. Students and drivers see the new times.', 'success');
          });
        });
      });

      root.querySelectorAll('[data-cancel]').forEach((button) => {
        button.addEventListener('click', () => {
          const schedule = Schedules.get(button.getAttribute('data-cancel'));
          if (!schedule) return;
          UI.confirm({
            title: 'Cancel this departure?',
            message: Utils.to12Hour(schedule.departureTime) + ' on ' + Routes.name(schedule.routeId) +
              ' (' + Utils.formatDays(schedule.operatingDays) + ') will stop operating.',
            detail: 'Students on this route receive a notification and any trip in progress is cancelled.',
            confirmLabel: 'Cancel departure',
            tone: 'danger',
            onConfirm: () => {
              const result = Schedules.cancel(schedule.scheduleId, 'Cancelled by the transport office');
              if (!result.ok) return { ok: false, message: result.error };
              render();
              UI.toast('Departure cancelled and students notified.', 'success');
              return { ok: true };
            }
          });
        });
      });
    }

    render();
  }

  /* ---------- 8. Bus monitoring ---------- */

  function monitoring(ctx, root) {
    let statusFilter = 'all';

    function render() {
      const buses = Buses.all().slice().sort((a, b) => a.busNumber.localeCompare(b.busNumber));

      const enriched = buses.map((bus) => {
        const trip = Trips.activeForBus(bus.busId);
        const route = trip ? Routes.get(trip.routeId) : Buses.routeFor(bus.busId);
        const driver = Buses.driverFor(bus.busId);
        const driverUser = driver ? DB.getRecordById('users', driver.userId) : null;
        const stale = Boolean(trip) && ETA.isStale(bus.lastUpdateTime);
        return { bus: bus, trip: trip, route: route, driver: driver, driverUser: driverUser, stale: stale };
      });

      const visible = enriched.filter((item) => {
        if (statusFilter === 'delayed') return item.bus.busStatus === 'Delayed';
        if (statusFilter === 'breakdown') return item.bus.busStatus === 'Breakdown';
        if (statusFilter === 'not-service') return item.bus.busStatus === 'Not in Service';
        if (statusFilter === 'stale') return item.stale;
        return true;
      });

      const rows = visible.map((item) => {
        const bus = item.bus;
        return [
          '<span class="cell-strong">' + Utils.escapeHtml(bus.busNumber) + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(bus.registrationNumber) + '</span>',
          item.route ? Utils.escapeHtml(item.route.routeName) : '<span class="small muted">—</span>',
          item.driverUser
            ? '<span class="small">' + Utils.escapeHtml(item.driverUser.name) + '</span>'
            : '<span class="small muted">Unassigned</span>',
          item.trip ? UI.tripBadge(item.trip.tripState) : UI.badge('Not started', 'slate'),
          UI.statusBadge(bus.busStatus),
          UI.occupancyBadge(bus.occupancyLevel),
          '<span class="small">' + Utils.escapeHtml(bus.lastReportedStopId ? Routes.stopName(bus.lastReportedStopId) : 'Not reported') + '</span>',
          '<span class="small mono">' + Utils.escapeHtml(bus.lastUpdateTime ? Utils.formatTime(bus.lastUpdateTime) : '—') + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(bus.lastUpdateTime ? Utils.relativeTime(bus.lastUpdateTime) : 'No update received') + '</span>' +
            (item.stale ? '<span class="tag-notice">Not recently updated</span>' : '')
        ];
      });

      const staleCount = enriched.filter((item) => item.stale).length;

      root.innerHTML =
        pageCard(
          'Live fleet',
          enriched.length + ' buses',
          '<select class="input toolbar-select" id="status-filter" aria-label="Filter buses by status">' +
            '<option value="all"' + (statusFilter === 'all' ? ' selected' : '') + '>All buses</option>' +
            '<option value="delayed"' + (statusFilter === 'delayed' ? ' selected' : '') + '>Delayed</option>' +
            '<option value="breakdown"' + (statusFilter === 'breakdown' ? ' selected' : '') + '>Breakdown</option>' +
            '<option value="not-service"' + (statusFilter === 'not-service' ? ' selected' : '') + '>Not in service</option>' +
            '<option value="stale"' + (statusFilter === 'stale' ? ' selected' : '') + '>Not recently updated</option>' +
            '</select>' +
            '<input class="input input--search" id="monitor-search" type="search" placeholder="Search bus, route or driver" aria-label="Search buses">' +
            '<span class="toolbar-spacer"></span>' +
            '<span class="refresh-note">' + UI.icon('refresh') + 'Refreshes every 15 s</span>',
          UI.table({
            columns: ['Bus', 'Route', 'Driver', 'Trip state', 'Status', 'Occupancy', 'Last stop', 'Last update'],
            rows: rows,
            empty: UI.empty({
              icon: 'monitor',
              title: 'No buses match this view',
              message: 'Change the filter to see the rest of the fleet.'
            })
          }) +
            '<div class="monitor-legend">' +
            '<span><span class="live-dot"></span>' + enriched.filter((item) => item.trip).length + ' on the road</span>' +
            '<span>' + staleCount + ' with an update older than five minutes</span>' +
            '<span>Status is never changed automatically because an update is old.</span>' +
            '</div>'
        );

      const filter = root.querySelector('#status-filter');
      if (filter) {
        filter.addEventListener('change', () => {
          statusFilter = filter.value;
          render();
        });
      }

      UI.bindSearch(root.querySelector('#monitor-search'), 'table tbody tr');
    }

    render();
    UI.startAutoRefresh(render, 15);
  }

  /* ---------- 9. Announcements ---------- */

  function announcements(ctx, root) {
    function render() {
      const list = DB.getAllRecords('announcements')
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const listMarkup = list.length
        ? list
          .map((item) => {
            const target = item.targetType === 'all' ? 'All students' : Routes.name(item.targetRouteId);
            return (
              '<article class="announce-item">' +
              '<div class="announce-head"><span class="announce-title">' + Utils.escapeHtml(item.title) + '</span>' +
              UI.badge(item.targetType === 'all' ? 'Everyone' : 'Route', item.targetType === 'all' ? 'info' : 'outline') +
              '</div>' +
              '<p class="announce-body">' + Utils.escapeHtml(item.message) + '</p>' +
              '<div class="announce-meta"><span>' + Utils.escapeHtml(target) + '</span><span>·</span>' +
              '<span>' + Utils.escapeHtml(Utils.formatDateTime(item.createdAt)) + '</span><span>·</span>' +
              '<span>' + Utils.escapeHtml(userName(item.createdBy)) + '</span></div></article>'
            );
          })
          .join('')
        : UI.empty({
            icon: 'speaker',
            title: 'No announcements yet',
            message: 'Published notices appear in the notifications of the students you target.'
          });

      root.innerHTML =
        '<div class="composer-grid">' +
        UI.card({
          title: 'New announcement',
          subtitle: 'Sent to student notifications immediately',
          body:
            '<form id="announce-form" class="composer" novalidate>' +
            field('Title', 'title', textInput('title', '', 'placeholder="e.g. Extra evening service" maxlength="80"'), { required: true }) +
            field('Message', 'message',
              '<textarea class="input" name="message" rows="5" maxlength="500" ' +
              'placeholder="Write the notice exactly as students should read it."></textarea>',
              { required: true, hint: 'Up to 500 characters.' }) +
            '<div class="form-grid">' +
            field('Audience', 'targetType',
              '<select class="input" name="targetType" id="announce-target">' +
              '<option value="all">All students</option><option value="route">Students on one route</option>' +
              '</select>', {}) +
            '<div id="announce-route-wrap" class="hidden">' +
            field('Route', 'targetRouteId', '<select class="input" name="targetRouteId">' + Routes.options('') + '</select>', {}) +
            '</div></div>' +
            '<div class="composer-actions"><span class="small muted">Students only see notices for their own route or for everyone.</span>' +
            '<button class="btn btn--primary" type="submit">' + UI.icon('speaker') + 'Publish</button></div>' +
            '</form>'
        }) +
        UI.card({
          title: 'Published announcements',
          subtitle: list.length + ' notices',
          flush: true,
          body: listMarkup
        }) +
        '</div>';

      const form = root.querySelector('#announce-form');
      const targetSelect = root.querySelector('#announce-target');
      const routeWrap = root.querySelector('#announce-route-wrap');

      if (targetSelect && routeWrap) {
        targetSelect.addEventListener('change', () => {
          routeWrap.classList.toggle('hidden', targetSelect.value !== 'route');
        });
      }

      if (form) {
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const values = Validation.formData(form);
          const errors = Validation.collect({
            title:
              Validation.required(values.title, 'Title') ||
              Validation.minLength(values.title, 3, 'Title') ||
              Validation.maxLength(values.title, 80, 'Title'),
            message:
              Validation.required(values.message, 'Message') ||
              Validation.minLength(values.message, 10, 'Message') ||
              Validation.maxLength(values.message, 500, 'Message'),
            targetRouteId:
              values.targetType === 'route' ? Validation.required(values.targetRouteId, 'Route') : null
          });

          if (Object.keys(errors).length) {
            Validation.showErrors(form, errors);
            return;
          }

          DB.createRecord('announcements', {
            title: values.title,
            message: values.message,
            targetType: values.targetType,
            targetRouteId: values.targetType === 'route' ? values.targetRouteId : null,
            createdBy: ctx.user.userId,
            createdAt: new Date().toISOString()
          });

          render();
          UI.toast('Announcement published to the selected students.', 'success');
        });
      }
    }

    render();
  }

  /* ---------- 10. Issue reports ---------- */

  function issues(ctx, root) {
    let statusFilter = 'all';

    function openReview(report, onSaved) {
      const student = DB.getRecordById('students', report.submitterId);
      const studentUser = student ? DB.getRecordById('users', student.userId) : null;
      const related = [];
      if (report.relatedBusId) related.push('Bus ' + Buses.label(report.relatedBusId));
      if (report.relatedRouteId) related.push(Routes.name(report.relatedRouteId));

      UI.openModal({
        title: 'Report ' + report.reportId,
        subtitle: report.category + ' · ' + Utils.formatDateTime(report.createdAt),
        size: 'modal--wide',
        body:
          '<div class="kv">' +
          '<div class="kv-item"><div class="kv-label">Submitted by</div><div class="kv-value">' +
          Utils.escapeHtml(studentUser ? studentUser.name : report.submitterId) + '</div>' +
          '<div class="small muted">' + Utils.escapeHtml(report.submitterId) + '</div></div>' +
          '<div class="kv-item"><div class="kv-label">Related</div><div class="kv-value">' +
          Utils.escapeHtml(related.join(' · ') || 'General transport issue') + '</div></div>' +
          '<div class="kv-item"><div class="kv-label">Current status</div><div class="kv-value">' +
          UI.issueBadge(report.status) + '</div></div>' +
          '<div class="kv-item"><div class="kv-label">Last updated</div><div class="kv-value">' +
          Utils.escapeHtml(Utils.relativeTime(report.updatedAt || report.createdAt)) + '</div></div>' +
          '</div>' +
          '<div class="report-response"><strong>Student description</strong>' + Utils.escapeHtml(report.description) + '</div>' +
          '<div class="form-grid">' +
          field('Status', 'status', '<select class="input" name="status">' + Issues.statusOptions(report.status) + '</select>', {}) +
          field('Response to student', 'response',
            '<textarea class="input" name="response" rows="4" maxlength="400" ' +
            'placeholder="Explain what was done or what happens next.">' + Utils.escapeHtml(report.response || '') + '</textarea>',
            { full: true, hint: 'The student sees this response on their issue reports page.' }) +
          '</div>',
        submitLabel: 'Save response',
        onSubmit: (form) => {
          const values = Validation.formData(form);
          const errors = Validation.collect({
            response: Validation.maxLength(values.response, 400, 'Response'),
            status: Issues.STATUSES.indexOf(values.status) === -1 ? 'Choose a valid status.' : null
          });
          if (Object.keys(errors).length) return { ok: false, errors: errors };

          Issues.update(report.reportId, { status: values.status, response: values.response });
          if (onSaved) onSaved();
          return { ok: true, message: 'Report updated. The student can see the new status and response.' };
        }
      });
    }

    function render() {
      const reports = Issues.all();
      const visible = reports.filter((report) => statusFilter === 'all' || report.status === statusFilter);

      const rows = visible.map((report) => {
        const student = DB.getRecordById('students', report.submitterId);
        const studentUser = student ? DB.getRecordById('users', student.userId) : null;
        const related = [];
        if (report.relatedBusId) related.push('Bus ' + Buses.label(report.relatedBusId));
        if (report.relatedRouteId) related.push(Routes.name(report.relatedRouteId));

        return [
          '<span class="cell-strong">' + Utils.escapeHtml(report.reportId) + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(report.category) + '</span>',
          '<span class="small">' + Utils.escapeHtml(studentUser ? studentUser.name : report.submitterId) + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(report.submitterId) + '</span>',
          '<span class="small">' + Utils.escapeHtml(related.join(' · ') || 'General') + '</span>',
          '<span class="small muted">' + Utils.escapeHtml(Utils.formatDateTime(report.createdAt)) + '</span>',
          UI.issueBadge(report.status),
          '<div class="cell-actions">' +
            '<button class="link-btn" type="button" data-review="' + Utils.escapeHtml(report.reportId) + '">Review</button>' +
            '</div>'
        ];
      });

      const openCount = reports.filter((report) => report.status === 'Open').length;
      const reviewCount = reports.filter((report) => report.status === 'In Review').length;

      root.innerHTML = pageCard(
        'Student reports',
        visible.length + ' shown',
        '<select class="input toolbar-select" id="issue-filter" aria-label="Filter reports by status">' +
          '<option value="all"' + (statusFilter === 'all' ? ' selected' : '') + '>All statuses</option>' +
          Issues.STATUSES.map((status) => '<option value="' + Utils.escapeHtml(status) + '"' +
            (status === statusFilter ? ' selected' : '') + '>' + Utils.escapeHtml(status) + '</option>').join('') +
          '</select>' +
          '<span class="count-pill">' + openCount + ' open</span>' +
          '<span class="count-pill">' + reviewCount + ' in review</span>' +
          '<span class="toolbar-spacer"></span>' +
          '<input class="input input--search" id="issue-search" type="search" placeholder="Search report, student or category" aria-label="Search reports">',
        UI.table({
          columns: ['Report', 'Student', 'Related', 'Submitted', 'Status', ''],
          rows: rows,
          empty: UI.empty({
            icon: 'flag',
            title: 'No reports in this view',
            message: 'Student submissions appear here for review and response.'
          })
        })
      );

      const filter = root.querySelector('#issue-filter');
      if (filter) {
        filter.addEventListener('change', () => {
          statusFilter = filter.value;
          render();
        });
      }

      root.querySelectorAll('[data-review]').forEach((button) => {
        button.addEventListener('click', () => {
          const report = Issues.get(button.getAttribute('data-review'));
          if (!report) return;
          openReview(report, () => {
            render();
            UI.toast('Report updated.', 'success');
          });
        });
      });

      UI.bindSearch(root.querySelector('#issue-search'), 'table tbody tr');
    }

    render();
  }

  return {
    dashboard: dashboard,
    students: students,
    drivers: drivers,
    buses: buses,
    routes: routes,
    stops: stops,
    schedules: schedules,
    monitoring: monitoring,
    announcements: announcements,
    issues: issues
  };
})();
