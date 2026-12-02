/* ==========================================================================
   UniTransit — student.js
   Student dashboard, route browser, bus tracking, notifications and
   issue report pages.
   ========================================================================== */

const StudentPages = (function () {
  'use strict';

  /* ---------- shared helpers ---------- */

  function availableBuses() {
    const seen = {};
    const list = [];

    Trips.activeTrips().forEach((trip) => {
      if (seen[trip.busId]) return;
      seen[trip.busId] = true;
      const bus = Buses.get(trip.busId);
      if (bus && bus.isActive) list.push({ bus: bus, trip: trip });
    });

    Schedules.today().forEach((schedule) => {
      if (seen[schedule.busId]) return;
      seen[schedule.busId] = true;
      const bus = Buses.get(schedule.busId);
      if (bus && bus.isActive) list.push({ bus: bus, trip: null, schedule: schedule });
    });

    return list;
  }

  function busContext(busId) {
    const bus = Buses.get(busId);
    const trip = Trips.activeForBus(busId);
    let schedule = null;

    if (trip) {
      schedule = Schedules.get(trip.scheduleId);
    } else {
      const todayList = Schedules.today()
        .filter((item) => item.busId === busId)
        .sort((a, b) => ETA.toMinutes(a.departureTime) - ETA.toMinutes(b.departureTime));
      schedule =
        todayList.filter((item) => ETA.toMinutes(item.departureTime) >= ETA.nowMinutes())[0] ||
        todayList[0] ||
        null;
      if (!schedule) {
        const anySchedule = Schedules.active().filter((item) => item.busId === busId)[0];
        schedule = anySchedule || null;
      }
    }

    const routeId = trip ? trip.routeId : schedule ? schedule.routeId : null;
    const route = routeId ? Routes.get(routeId) : Buses.routeFor(busId);

    return {
      bus: bus,
      trip: trip,
      schedule: schedule,
      route: route,
      delay: trip ? Trips.delay(trip) : 0
    };
  }

  function firstStopName(route) {
    if (!route || !route.stops.length) return '—';
    return Routes.stopName(route.stops[0]);
  }

  function usersName(userId) {
    const user = DB.getRecordById('users', userId);
    return user ? user.name : userId || 'Unassigned';
  }

  function feedItemMarkup(item) {
    return (
      '<article class="feed-item">' +
      '<span class="feed-icon feed-icon--' + Utils.escapeHtml(item.tone) + '">' + UI.icon(item.icon) + '</span>' +
      '<div class="feed-body">' +
      '<div class="feed-title">' + Utils.escapeHtml(item.title) +
      (item.kind === 'announcement' ? ' ' + UI.badge('Announcement', 'teal') : '') +
      '</div>' +
      '<p class="feed-message">' + Utils.escapeHtml(item.message) + '</p>' +
      '<div class="feed-meta">' +
      '<span>' + Utils.escapeHtml(item.label) + '</span>' +
      '<span>·</span><span title="' + Utils.escapeHtml(Utils.formatDateTime(item.createdAt)) + '">' +
      Utils.escapeHtml(Utils.relativeTime(item.createdAt)) + '</span>' +
      '</div></div></article>'
    );
  }

  /* ---------- 1. Dashboard ---------- */

  function dashboard(ctx, root) {
    const student = ctx.profile;
    const route = student && student.assignedRouteId ? Routes.get(student.assignedRouteId) : null;
    const activeTrip = route ? Trips.activeForRoute(route.routeId) : null;
    const liveBus = activeTrip ? Buses.get(activeTrip.busId) : null;
    const delay = activeTrip ? Trips.delay(activeTrip) : 0;
    const next = activeTrip ? Trips.nextStop(activeTrip) : null;
    const nextSchedule = route
      ? Schedules.nextForRoute(route.routeId) || Schedules.firstTodayForRoute(route.routeId)
      : null;

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const firstName = ctx.name.split(' ')[0];

    if (!route) {
      root.innerHTML =
        UI.card({
          title: 'Your route is not assigned yet',
          body:
            UI.empty({
              icon: 'route',
              title: 'No transportation assigned',
              message:
                'The transport office has not assigned a route to ' + ctx.user.userId +
                '. You can still browse every route and timetable while you wait.'
            }) +
            '<div class="row-between"><span class="small muted">Questions about your assignment?</span>' +
            '<a class="btn btn--primary btn--sm" href="routes.html">Browse routes</a></div>'
        });
      return;
    }

    const livePanel = liveBus
      ? '<div class="hero-live">' +
        '<div class="hero-live-head"><span>On the road</span>' + UI.statusBadge(liveBus.busStatus) + '</div>' +
        '<div class="hero-live-grid">' +
        '<div><div class="hero-live-label">Last reported stop</div><div class="hero-live-value">' +
        Utils.escapeHtml(liveBus.lastReportedStopId ? Routes.stopName(liveBus.lastReportedStopId) : 'Not reported yet') +
        '</div></div>' +
        '<div><div class="hero-live-label">Updated</div><div class="hero-live-value">' +
        Utils.escapeHtml(liveBus.lastUpdateTime ? Utils.relativeTime(liveBus.lastUpdateTime) : '—') + '</div></div>' +
        '<div><div class="hero-live-label">Occupancy</div><div class="hero-live-value">' +
        Utils.escapeHtml(liveBus.occupancyLevel || 'Not available') + '</div></div>' +
        '<div><div class="hero-live-label">Next stop ETA</div><div class="hero-live-value hero-live-value--big">' +
        Utils.escapeHtml(
          next && next.scheduledTime ? ETA.formatClock(ETA.addMinutes(next.scheduledTime, delay)) : '—'
        ) +
        '</div></div></div>' +
        '<div class="hero-live-foot">' + UI.icon('info') +
        '<span>Location is the last stop reported by the driver, not GPS tracking.</span></div></div>'
      : '<div class="hero-live">' +
        '<div class="hero-live-head"><span>On the road</span>' + UI.badge('No active trip', 'slate') + '</div>' +
        '<div class="hero-live-value">' +
        (nextSchedule
          ? 'Next departure at ' + Utils.to12Hour(nextSchedule.departureTime)
          : 'No departure is scheduled for today') +
        '</div>' +
        '<div class="hero-live-foot">' + UI.icon('info') +
        '<span>Tracking becomes live when the driver starts the trip.</span></div></div>';

    const departures = Schedules.forRouteDay(route.routeId).slice(0, 4);
    const departureRows = departures.map((schedule) => {
      const trip = Trips.todayForSchedule(schedule.scheduleId);
      const stateBadge = trip ? UI.tripBadge(trip.tripState) : UI.badge('Scheduled', 'info');
      return (
        '<div class="schedule-row">' +
        '<div class="schedule-time">' + Utils.to12Hour(schedule.departureTime) + '<small>Departure</small></div>' +
        '<div class="schedule-body"><div class="schedule-title">' +
        Utils.escapeHtml(Buses.label(schedule.busId) + ' · ' + firstStopName(route)) +
        '</div><div class="schedule-meta">Driver ' + Utils.escapeHtml(usersName(schedule.driverId)) +
        ' · ' + Utils.escapeHtml(Utils.formatDays(schedule.operatingDays)) + '</div></div>' +
        stateBadge + '</div>'
      );
    });

    const feed = Notifications.feedForStudent(student).slice(0, 4);
    const feedMarkup = feed.length
      ? feed.map(feedItemMarkup).join('')
      : UI.empty({ icon: 'bell', title: 'No notifications yet', message: 'Service updates for your route will appear here.' });

    const busRows = availableBuses()
      .slice(0, 6)
      .map((item) => {
        const busRoute = item.trip ? Routes.get(item.trip.routeId) : Routes.get(item.schedule.routeId);
        return [
          '<span class="cell-strong">' + Utils.escapeHtml(item.bus.busNumber) + '</span>' +
            '<span class="cell-sub">' + Utils.escapeHtml(item.bus.registrationNumber) + '</span>',
          Utils.escapeHtml(busRoute ? busRoute.routeName : '—'),
          UI.statusBadge(item.bus.busStatus),
          UI.occupancyBadge(item.bus.occupancyLevel),
          Utils.escapeHtml(item.bus.lastReportedStopId ? Routes.stopName(item.bus.lastReportedStopId) : '—'),
          '<span class="small muted">' + Utils.escapeHtml(Utils.relativeTime(item.bus.lastUpdateTime)) + '</span>'
        ];
      });

    root.innerHTML =
      '<div class="section-head"><div>' +
      '<span class="eyebrow">' + Utils.escapeHtml(greeting) + '</span>' +
      '<h2>' + Utils.escapeHtml(firstName) + ', here is your journey today</h2>' +
      '<p>Student ' + Utils.escapeHtml(ctx.user.userId) + ' · ' + Utils.escapeHtml(Utils.dayLabel(Utils.dayKey())) + '</p>' +
      '</div>' +
      '<a class="btn btn--soft btn--sm" href="routes.html">All routes' + UI.icon('arrow-right') + '</a>' +
      '</div>' +
      '<section class="route-hero">' +
      '<div>' +
      '<span class="eyebrow">Your assigned route</span>' +
      '<h2>' + Utils.escapeHtml(route.routeName) +
      '<span class="route-code">' + Utils.escapeHtml(route.routeId) + '</span></h2>' +
      '<p>' + Utils.escapeHtml(route.description || '') + '</p>' +
      '<div class="chip-row">' +
      '<span class="chip chip--dark">' + UI.icon('pin') + Utils.escapeHtml(route.stops.length + ' stops') + '</span>' +
      '<span class="chip chip--dark">' + UI.icon('calendar') + Utils.escapeHtml(Utils.formatDays(
        departures.length ? departures[0].operatingDays : []
      )) + '</span>' +
      (nextSchedule
        ? '<span class="chip chip--dark">' + UI.icon('clock') + 'Next at ' + Utils.escapeHtml(Utils.to12Hour(nextSchedule.departureTime)) + '</span>'
        : '') +
      '</div>' +
      '<a class="btn btn--primary" href="tracking.html">Track my bus' + UI.icon('arrow-right') + '</a>' +
      '</div>' + livePanel +
      '</section>' +
      '<div class="stat-grid">' +
      UI.stat({
        label: 'Bus status',
        value: liveBus ? Utils.escapeHtml(liveBus.busStatus) : 'No trip',
        hint: liveBus
          ? liveBus.busNumber + ' · ' + route.routeName
          : 'No bus on the road right now',
        icon: 'bus',
        tone: liveBus && liveBus.busStatus === 'On Time' ? 'green' : liveBus ? 'amber' : 'slate'
      }) +
      UI.stat({
        label: 'Occupancy',
        value: liveBus ? Utils.escapeHtml(liveBus.occupancyLevel || 'Not available') : '—',
        hint: liveBus && liveBus.lastUpdateTime
          ? 'Updated ' + Utils.relativeTime(liveBus.lastUpdateTime)
          : 'Reported by the driver',
        icon: 'users',
        tone: 'teal'
      }) +
      UI.stat({
        label: 'Current delay',
        value: Utils.escapeHtml(Utils.formatDuration(delay)),
        hint: 'From the latest stop check-in',
        icon: 'clock',
        tone: delay > 0 ? 'amber' : 'green'
      }) +
      UI.stat({
        label: 'Next departure',
        value: nextSchedule ? Utils.escapeHtml(Utils.to12Hour(nextSchedule.departureTime)) : '—',
        hint: nextSchedule
          ? Buses.label(nextSchedule.busId) + ' from ' + firstStopName(route)
          : 'No service scheduled today',
        icon: 'calendar',
        tone: 'blue'
      }) +
      '</div>' +
      '<div class="grid-2">' +
      UI.card({
        title: 'Today\u2019s departures',
        subtitle: 'Assigned buses and drivers for ' + Utils.dayLabel(Utils.dayKey()),
        flush: true,
        actions: '<a class="link-btn" href="routes.html">Timetable</a>',
        body: departureRows.length
          ? departureRows.join('')
          : UI.empty({ icon: 'calendar', title: 'No scheduled trips', message: 'No departure operates on this route today.' })
      }) +
      UI.card({
        title: 'Recent notifications',
        subtitle: 'Delays, changes and announcements for your route',
        flush: true,
        actions: '<a class="link-btn" href="notifications.html">View all</a>',
        body: feedMarkup
      }) +
      '</div>' +
      UI.card({
        title: 'Available buses',
        subtitle: 'Buses with a trip in progress or a departure scheduled today',
        flush: true,
        actions: '<a class="link-btn" href="tracking.html">Open tracking</a>',
        body: UI.table({
          columns: ['Bus', 'Route', 'Status', 'Occupancy', 'Last reported stop', 'Updated'],
          rows: busRows,
          compact: true,
          empty: UI.empty({ icon: 'bus', title: 'No buses in service', message: 'No bus is currently on the road.' })
        })
      });
  }

  /* ---------- 2. Routes & schedules ---------- */

  function routes(ctx, root) {
    const student = ctx.profile || {};
    const allRoutes = Routes.all();
    const state = {
      routeId:
        (allRoutes.filter((item) => item.routeId === student.assignedRouteId)[0] || allRoutes[0] || {}).routeId ||
        null,
      day: Utils.dayKey()
    };

    function render() {
      const route = state.routeId ? Routes.get(state.routeId) : null;
      const stops = route ? Routes.stopsOf(route.routeId) : [];
      const schedules = route ? Schedules.forRouteDay(route.routeId, state.day) : [];
      const isAssigned = route && route.routeId === student.assignedRouteId;

      const routeList = allRoutes
        .map((item) => {
          const assigned = item.routeId === student.assignedRouteId;
          return (
            '<button type="button" class="bus-card' + (item.routeId === state.routeId ? ' is-selected' : '') +
            '" data-route="' + Utils.escapeHtml(item.routeId) + '">' +
            '<span class="bus-card-top"><span class="bus-no">' + Utils.escapeHtml(item.routeName) + '</span>' +
            (assigned ? UI.badge('Your route', 'teal') : '') + '</span>' +
            '<span class="bus-card-route">' + Utils.escapeHtml(item.routeId + ' · ' + item.stops.length + ' stops') + '</span>' +
            '<span class="bus-card-meta">' +
            Utils.escapeHtml(Utils.formatDays(
              (Schedules.active().filter((s) => s.routeId === item.routeId)[0] || {}).operatingDays || []
            )) + '</span></button>'
          );
        })
        .join('');

      const stopTimeline = stops.length
        ? '<ol class="timeline">' +
          stops
            .map((stop, index) => {
              return (
                '<li class="tl-item">' +
                '<span class="tl-dot">' + (index + 1) + '</span>' +
                '<div class="tl-body"><div class="tl-title">' + Utils.escapeHtml(stop.stopName) + '</div>' +
                '<div class="tl-meta">' + Utils.escapeHtml(stop.locationDescription || '') + '</div></div>' +
                '<div class="tl-time">' + (index === 0 ? 'Start' : index === stops.length - 1 ? 'Last stop' : '') + '</div>' +
                '</li>'
              );
            })
            .join('') +
          '</ol>'
        : UI.empty({ icon: 'pin', title: 'No stops on this route', message: 'An administrator has not added stops yet.' });

      const scheduleBlocks = schedules.length
        ? schedules
          .map((schedule) => {
            const rows = stops.map((stop, index) => [
              '<span class="cell-strong">' + (index + 1) + '. ' + Utils.escapeHtml(stop.stopName) + '</span>',
              '<span class="mono">' + Utils.escapeHtml(Utils.to12Hour(schedule.stopTimes[stop.stopId] || '—')) + '</span>'
            ]);
            return (
              '<div class="schedule-block">' +
              '<div class="row-between">' +
              '<div><span class="eyebrow">Departure</span>' +
              '<div class="schedule-time">' + Utils.to12Hour(schedule.departureTime) + '</div></div>' +
              '<div class="schedule-body"><div class="schedule-title">' +
              Utils.escapeHtml(Buses.label(schedule.busId)) + ' · ' +
              Utils.escapeHtml((Buses.get(schedule.busId) || {}).registrationNumber || '') +
              '</div><div class="schedule-meta">Driver ' + Utils.escapeHtml(usersName(schedule.driverId)) +
              ' · ' + Utils.escapeHtml(Utils.formatDays(schedule.operatingDays)) + '</div></div>' +
              UI.badge('Active', 'ok') +
              '</div>' +
              '<div class="table-wrap"><table class="table table--compact"><thead><tr>' +
              '<th>Stop</th><th>Scheduled arrival</th></tr></thead><tbody>' +
              rows.map((cells) => '<tr>' + cells.map((cell) => '<td>' + cell + '</td>').join('') + '</tr>').join('') +
              '</tbody></table></div></div>'
            );
          })
          .join('')
        : UI.empty({
            icon: 'calendar',
            title: 'No scheduled trips',
            message: 'No departure operates on ' + Utils.dayLabel(state.day) + ' for this route. Try another day.'
          });

      const dayOptions = Utils.DAY_KEYS.map((day) => {
        const selected = day === state.day ? ' selected' : '';
        return '<option value="' + day + '"' + selected + '>' + Utils.dayLabel(day) + '</option>';
      }).join('');

      root.innerHTML =
        '<div class="grid-sidebar">' +
        UI.card({
          title: 'All routes',
          subtitle: allRoutes.length + ' routes available',
          flush: true,
          body: '<div class="card-body">' +
            '<div class="bus-list">' + routeList + '</div></div>'
        }) +
        '<div class="stack">' +
        (route
          ? UI.card({
              title: route.routeName,
              subtitle: route.routeId + ' · ' + stops.length + ' stops in travelling order',
              actions: (isAssigned ? UI.badge('Your route', 'teal') : '') +
                '<a class="btn btn--soft btn--sm" href="tracking.html?route=' + Utils.escapeHtml(route.routeId) + '">Track</a>',
              body:
                '<p class="small muted">' + Utils.escapeHtml(route.description || '') + '</p>' +
                stopTimeline
            })
          : UI.card({ title: 'Routes', body: UI.empty({ icon: 'route', title: 'No routes yet' }) })) +
        UI.card({
          title: 'Timetable',
          subtitle: 'Scheduled arrival time at every stop',
          padded: true,
          actions:
            '<label class="sr-only" for="day-select">Day of the week</label>' +
            '<select class="input toolbar-select" id="day-select">' + dayOptions + '</select>',
          body: scheduleBlocks,
          flush: true
        }) +
        '</div></div>';

      root.querySelectorAll('[data-route]').forEach((button) => {
        button.addEventListener('click', () => {
          state.routeId = button.getAttribute('data-route');
          render();
        });
      });

      const daySelect = root.querySelector('#day-select');
      if (daySelect) {
        daySelect.addEventListener('change', () => {
          state.day = daySelect.value;
          render();
        });
      }
    }

    render();
  }

  /* ---------- 3. Bus tracking ---------- */

  function tracking(ctx, root) {
    const student = ctx.profile || {};
    const list = availableBuses();
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('bus');
    const preferredRoute = student.assignedRouteId;
    const initial =
      list.filter((item) => item.bus.busId === requested)[0] ||
      (preferredRoute
        ? list.filter((item) => {
            const trip = item.trip;
            const routeId = trip ? trip.routeId : item.schedule.routeId;
            return routeId === preferredRoute;
          })[0]
        : null) ||
      list[0] ||
      null;

    const state = {
      busId: initial ? initial.bus.busId : null,
      stopId: null
    };

    function seedStop(route) {
      if (!route) return null;
      const trip = state.busId ? Trips.activeForBus(state.busId) : null;
      const nextStop = trip ? Trips.nextStop(trip) : null;
      if (nextStop) return nextStop.stopId;
      return route.stops[0] || null;
    }

    function render() {
      const listNow = availableBuses();
      if (!state.busId && listNow.length) state.busId = listNow[0].bus.busId;

      const bus = state.busId ? Buses.get(state.busId) : null;
      const detail = state.busId ? busContext(state.busId) : null;
      const route = detail ? detail.route : null;

      if (route && (!state.stopId || route.stops.indexOf(state.stopId) === -1)) {
        state.stopId = seedStop(route);
      }

      const busCards = listNow.length
        ? listNow
          .map((item) => {
            const itemRoute = item.trip ? Routes.get(item.trip.routeId) : Routes.get(item.schedule.routeId);
            return (
              '<button type="button" class="bus-card' + (item.bus.busId === state.busId ? ' is-selected' : '') +
              '" data-bus="' + Utils.escapeHtml(item.bus.busId) + '">' +
              '<span class="bus-card-top"><span class="bus-no">' + Utils.escapeHtml(item.bus.busNumber) + '</span>' +
              UI.statusBadge(item.bus.busStatus) + '</span>' +
              '<span class="bus-card-route">' + Utils.escapeHtml(itemRoute ? itemRoute.routeName : 'No route') + '</span>' +
              '<span class="bus-card-meta">' +
              Utils.escapeHtml(item.trip ? 'On the road · ' : 'Scheduled · ') +
              Utils.escapeHtml(item.bus.lastReportedStopId ? Routes.stopName(item.bus.lastReportedStopId) : 'No stop reported') +
              '</span></button>'
            );
          })
          .join('')
        : UI.empty({ icon: 'bus', title: 'No buses in service', message: 'No bus has a trip in progress or a departure today.' });

      let detailMarkup = UI.empty({
        icon: 'bus',
        title: 'Select a bus',
        message: 'Choose a bus from the list to see its last reported stop and estimated arrival times.'
      });

      if (bus) {
        const trip = detail.trip;
        const schedule = detail.schedule;
        const delay = detail.delay;
        const checkIns = trip ? Trips.checkIns(trip.tripId) : [];
        const doneIds = checkIns.map((item) => item.stopId);
        const stale = trip && ETA.isStale(bus.lastUpdateTime);
        const selectedStop = state.stopId;
        const estimate = schedule && selectedStop ? ETA.describeEstimate(schedule, selectedStop, delay) : null;
        const nextStop = trip ? Trips.nextStop(trip) : null;

        const stopSelect = route
          ? '<select class="input eta-select" id="stop-select" aria-label="Estimate arrival at stop">' +
            route.stops
              .map((stopId) => {
                const selected = stopId === selectedStop ? ' selected' : '';
                return '<option value="' + Utils.escapeHtml(stopId) + '"' + selected + '>' +
                  Utils.escapeHtml(Routes.stopName(stopId)) + '</option>';
              })
              .join('') +
            '</select>'
          : '';

        const timeline = route
          ? '<ol class="timeline">' +
            route.stops
              .map((stopId, index) => {
                const done = doneIds.indexOf(stopId) !== -1;
                const isNext = Boolean(trip) && !done && index === doneIds.length;
                const scheduled = schedule ? schedule.stopTimes[stopId] : null;
                const checkIn = checkIns.filter((item) => item.stopId === stopId)[0];
                const etaTime = scheduled ? ETA.addMinutes(scheduled, delay) : null;
                const metaBits = [];
                if (checkIn) {
                  metaBits.push('Arrived ' + Utils.formatTime(checkIn.arrivalTime));
                  metaBits.push(Utils.formatDuration(checkIn.currentDelay));
                } else if (isNext) {
                  metaBits.push('Next stop');
                }
                return (
                  '<li class="tl-item' + (done ? ' is-done' : '') + (isNext ? ' is-current' : '') + '">' +
                  '<span class="tl-dot">' + (done ? UI.icon('check') : index + 1) + '</span>' +
                  '<div class="tl-body"><div class="tl-title">' + Utils.escapeHtml(Routes.stopName(stopId)) +
                  (isNext ? ' ' + UI.badge('Next', 'info') : '') + '</div>' +
                  '<div class="tl-meta">' + Utils.escapeHtml(metaBits.join(' · ') || 'Scheduled') + '</div></div>' +
                  '<div class="tl-time">' +
                  (etaTime ? Utils.escapeHtml(Utils.to12Hour(etaTime)) : '—') +
                  (scheduled && etaTime && etaTime !== scheduled
                    ? '<span class="cell-sub">was ' + Utils.escapeHtml(Utils.to12Hour(scheduled)) + '</span>'
                    : '') +
                  '</div></li>'
                );
              })
              .join('') +
            '</ol>'
          : UI.empty({ icon: 'pin', title: 'No stops available' });

        const occupancyMeta = bus.occupancyLevel ? Buses.occupancyMeta(bus.occupancyLevel) : null;

        detailMarkup =
          (stale
            ? UI.alert({
                tone: 'warn',
                title: 'Not recently updated',
                message: 'The driver has not reported an update for more than five minutes. The values below are the last confirmed ones.'
              })
            : '') +
          '<div class="row-between">' +
          '<div><span class="eyebrow">Bus</span>' +
          '<h2 class="strong">' + Utils.escapeHtml(bus.busNumber) + ' · ' + Utils.escapeHtml(bus.registrationNumber) + '</h2>' +
          '<p class="small muted">' + Utils.escapeHtml(route ? route.routeName + ' (' + route.routeId + ')' : 'No route assigned') +
          ' · ' + Utils.escapeHtml(bus.capacity + ' seats') + '</p></div>' +
          '<div class="inline">' + UI.statusBadge(bus.busStatus) +
          (trip ? UI.tripBadge(trip.tripState) : UI.badge('Not started', 'slate')) + '</div>' +
          '</div>' +
          '<div class="track-summary">' +
          '<div class="track-metric"><div class="track-metric-label">Last reported stop</div>' +
          '<div class="track-metric-value">' +
          Utils.escapeHtml(bus.lastReportedStopId ? Routes.stopName(bus.lastReportedStopId) : 'Not reported yet') +
          '</div><div class="track-metric-note">' +
          (bus.lastUpdateTime ? Utils.escapeHtml(Utils.relativeTime(bus.lastUpdateTime)) : 'No update received') +
          '</div></div>' +
          '<div class="track-metric"><div class="track-metric-label">Current delay</div>' +
          '<div class="track-metric-value">' + Utils.escapeHtml(Utils.formatDuration(delay)) + '</div>' +
          '<div class="track-metric-note">' +
          (trip ? 'From the last stop check-in' : 'No active trip') + '</div></div>' +
          '<div class="track-metric"><div class="track-metric-label">Occupancy</div>' +
          '<div class="track-metric-value">' + UI.occupancyBadge(bus.occupancyLevel) + '</div>' +
          '<div class="track-metric-note">' +
          Utils.escapeHtml(occupancyMeta ? occupancyMeta.band : 'Not reported by the driver') +
          '</div></div>' +
          '<div class="track-metric"><div class="track-metric-label">Trip state</div>' +
          '<div class="track-metric-value">' + (trip ? UI.tripBadge(trip.tripState) : 'Not started') + '</div>' +
          '<div class="track-metric-note">' +
          (trip && trip.startTime ? 'Started ' + Utils.formatTime(trip.startTime) : 'Waiting for the driver') +
          '</div></div>' +
          '</div>' +
          (trip
            ? ''
            : UI.alert({
                tone: 'info',
                title: 'No active trip',
                message: schedule
                  ? 'This bus is not on the road. The next departure is at ' + Utils.to12Hour(schedule.departureTime) + '.'
                  : 'This bus has no departure scheduled for today.'
              })) +
          '<div class="eta-panel">' +
          '<div class="eta-clock">' + (estimate && estimate.available ? Utils.escapeHtml(estimate.text) : '—') + '</div>' +
          '<div class="eta-copy"><strong>Estimated arrival' +
          (selectedStop ? ' at ' + Utils.escapeHtml(Routes.stopName(selectedStop)) : '') + '</strong>' +
          '<span>' +
          (estimate && estimate.available
            ? 'Scheduled ' + Utils.to12Hour(estimate.scheduled) + ' ' + Utils.escapeHtml(Utils.formatDuration(delay)) + ' delay'
            : 'No scheduled time for this stop') +
          '</span></div>' + stopSelect + '</div>' +
          UI.occupancyBar(bus.occupancyLevel) +
          '<div class="section-head"><div><h2>Stops in travelling order</h2>' +
          '<p>Estimated times include the current recorded delay.</p></div></div>' +
          timeline +
          '<p class="footnote">' + UI.icon('info') +
          '<span>UniTransit does not use GPS. The bus location is the last stop reported by the driver, ' +
          'and every value shows the time of its last update.</span></p>';
      }

      root.innerHTML =
        '<div class="grid-sidebar">' +
        UI.card({
          title: 'Buses in service',
          subtitle: listNow.length + ' available today',
          body: '<div class="bus-list">' + busCards + '</div>'
        }) +
        UI.card({ title: 'Live tracking', body: detailMarkup }) +
        '</div>';

      root.querySelectorAll('[data-bus]').forEach((button) => {
        button.addEventListener('click', () => {
          state.busId = button.getAttribute('data-bus');
          state.stopId = null;
          render();
        });
      });

      const stopSelect = root.querySelector('#stop-select');
      if (stopSelect) {
        stopSelect.addEventListener('change', () => {
          state.stopId = stopSelect.value;
          render();
        });
      }
    }

    render();
    UI.startAutoRefresh(render, 15);
  }

  /* ---------- 4. Notifications ---------- */

  function notifications(ctx, root) {
    const student = ctx.profile || {};
    const state = { filter: 'all' };

    function render() {
      const feed = Notifications.feedForStudent(student);
      const filtered = feed.filter((item) => {
        if (state.filter === 'notices') return item.kind === 'notification';
        if (state.filter === 'announcements') return item.kind === 'announcement';
        return true;
      });

      const route = student.assignedRouteId ? Routes.get(student.assignedRouteId) : null;

      root.innerHTML =
        '<div class="row-between">' +
        '<div class="section-head"><div><h2>' + feed.length + ' updates for you</h2>' +
        '<p>Notifications are limited to your assigned route and notices sent to every student.</p></div></div>' +
        '<div class="segment" role="tablist">' +
        '<button type="button" data-filter="all" class="' + (state.filter === 'all' ? 'is-active' : '') + '">All</button>' +
        '<button type="button" data-filter="notices" class="' + (state.filter === 'notices' ? 'is-active' : '') + '">Service notices</button>' +
        '<button type="button" data-filter="announcements" class="' + (state.filter === 'announcements' ? 'is-active' : '') + '">Announcements</button>' +
        '</div></div>' +
        UI.card({
          title: 'Notification history',
          subtitle: route ? 'Route ' + route.routeName : 'No route assigned',
          flush: true,
          body: filtered.length
            ? filtered.map(feedItemMarkup).join('')
            : UI.empty({
                icon: 'bell',
                title: 'Nothing to show',
                message: 'No notification matches this filter yet.'
              })
        });

      root.querySelectorAll('[data-filter]').forEach((button) => {
        button.addEventListener('click', () => {
          state.filter = button.getAttribute('data-filter');
          render();
        });
      });
    }

    render();
  }

  /* ---------- 5. Issue reports ---------- */

  function issues(ctx, root) {
    const student = ctx.profile || {};
    const reports = Issues.forStudent(ctx.user.userId);

    const reportMarkup = reports.length
      ? reports
        .map((report) => {
          const related = [];
          if (report.relatedBusId) related.push('Bus ' + Buses.label(report.relatedBusId));
          if (report.relatedRouteId) related.push(Routes.name(report.relatedRouteId));
          return (
            '<article class="report-item">' +
            '<div class="report-head">' +
            '<div class="list-body">' +
            '<div class="inline"><span class="report-id">' + Utils.escapeHtml(report.reportId) + '</span>' +
            UI.badge(report.category, 'outline') + '</div>' +
            '<div class="report-desc">' + Utils.escapeHtml(report.description) + '</div>' +
            '</div>' +
            '<span class="list-aside">' + UI.issueBadge(report.status) + '</span>' +
            '</div>' +
            (report.response
              ? '<div class="report-response"><strong>Transport office response</strong>' +
                Utils.escapeHtml(report.response) + '</div>'
              : '') +
            '<div class="report-foot">' +
            '<span>Submitted ' + Utils.escapeHtml(Utils.formatDateTime(report.createdAt)) + '</span>' +
            (related.length ? '<span>· ' + Utils.escapeHtml(related.join(' · ')) + '</span>' : '') +
            (report.updatedAt && report.updatedAt !== report.createdAt
              ? '<span>· Updated ' + Utils.escapeHtml(Utils.relativeTime(report.updatedAt)) + '</span>'
              : '') +
            '</div></article>'
          );
        })
        .join('')
      : UI.empty({
          icon: 'flag',
          title: 'No reports yet',
          message: 'Reports you submit will appear here with their current status and any response.'
        });

    const categoryOptions = Issues.CATEGORIES.map(
      (category) => '<option value="' + Utils.escapeHtml(category) + '">' + Utils.escapeHtml(category) + '</option>'
    ).join('');

    const openReports = reports.filter((report) => report.status !== 'Resolved').length;

    root.innerHTML =
      '<div class="stat-grid">' +
      UI.stat({ label: 'Your reports', value: reports.length, hint: 'All submissions', icon: 'flag', tone: 'blue' }) +
      UI.stat({ label: 'In progress', value: openReports, hint: 'Open or in review', icon: 'clock', tone: 'amber' }) +
      UI.stat({
        label: 'Resolved',
        value: reports.filter((report) => report.status === 'Resolved').length,
        hint: 'Closed by the transport office',
        icon: 'check',
        tone: 'green'
      }) +
      UI.stat({
        label: 'Assigned route',
        value: Utils.escapeHtml(student.assignedRouteId || '—'),
        hint: student.assignedRouteId ? Routes.name(student.assignedRouteId) : 'Not assigned',
        icon: 'route',
        tone: 'teal'
      }) +
      '</div>' +
      '<div class="grid-2">' +
      UI.card({
        title: 'Report a transportation issue',
        subtitle: 'The transport office reviews every report',
        body:
          '<form id="issue-form" class="stack" novalidate>' +
          '<div class="form-grid">' +
          '<label class="field field--full"><span class="field-label">Category <em class="req">*</em></span>' +
          '<select class="input" name="category" required><option value="">Choose a category</option>' +
          categoryOptions + '</select><span class="field-error" data-error-for="category"></span></label>' +
          '<label class="field field--full"><span class="field-label">What happened? <em class="req">*</em></span>' +
          '<textarea class="input" name="description" rows="5" maxlength="500" ' +
          'placeholder="Describe the problem, the time it happened and which stop or bus was involved."></textarea>' +
          '<span class="field-hint">At least 15 characters. Up to 500.</span>' +
          '<span class="field-error" data-error-for="description"></span></label>' +
          '<label class="field"><span class="field-label">Related bus (optional)</span>' +
          '<select class="input" name="relatedBusId"><option value="">No specific bus</option>' +
          Buses.all().map((bus) => '<option value="' + Utils.escapeHtml(bus.busId) + '">' +
            Utils.escapeHtml(bus.busNumber + ' · ' + bus.registrationNumber) + '</option>').join('') +
          '</select></label>' +
          '<label class="field"><span class="field-label">Related route (optional)</span>' +
          '<select class="input" name="relatedRouteId"><option value="">No specific route</option>' +
          Routes.all().map((route) => '<option value="' + Utils.escapeHtml(route.routeId) + '"' +
            (route.routeId === student.assignedRouteId ? ' selected' : '') + '>' +
            Utils.escapeHtml(route.routeName) + '</option>').join('') +
          '</select></label>' +
          '</div>' +
          '<div class="row-between"><span class="small muted">Your report is saved with the status Open.</span>' +
          '<button class="btn btn--primary" type="submit">' + UI.icon('flag') + 'Submit report</button></div>' +
          '</form>'
      }) +
      UI.card({
        title: 'Your submitted reports',
        subtitle: 'Newest first',
        flush: true,
        body: reportMarkup
      }) +
      '</div>';

    const form = root.querySelector('#issue-form');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Validation.formData(form);
      const errors = Validation.collect({
        category: Validation.required(values.category, 'Category'),
        description:
          Validation.required(values.description, 'Description') ||
          Validation.minLength(values.description, 15, 'Description') ||
          Validation.maxLength(values.description, 500, 'Description')
      });

      if (Object.keys(errors).length) {
        Validation.showErrors(form, errors);
        return;
      }

      Issues.submit({
        studentId: ctx.user.userId,
        category: values.category,
        description: values.description,
        relatedBusId: values.relatedBusId,
        relatedRouteId: values.relatedRouteId
      });

      UI.toast('Report submitted. The transport office can now review it.', 'success');
      issues(ctx, root);
    });
  }

  return {
    dashboard: dashboard,
    routes: routes,
    tracking: tracking,
    notifications: notifications,
    issues: issues
  };
})();
