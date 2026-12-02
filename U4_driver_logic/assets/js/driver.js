/* ==========================================================================
   UniTransit — driver.js
   Driver dashboard, assigned route board and the active trip console with
   stop check-in, status updates and occupancy reporting.
   ========================================================================== */

const DriverPages = (function () {
  'use strict';

  let flash = null;

  function driverRoute(driver, activeTrip) {
    if (activeTrip) {
      const tripSchedule = Schedules.get(activeTrip.scheduleId);
      if (tripSchedule) return Routes.get(tripSchedule.routeId);
    }
    const todaySchedules = Schedules.forDriverDay(driver.staffId);
    if (todaySchedules.length) return Routes.get(todaySchedules[0].routeId);
    if (driver.assignedBusId) return Buses.routeFor(driver.assignedBusId);
    return null;
  }

  function scheduleForDriverToday(driverId) {
    const list = Schedules.forDriverDay(driverId);
    if (!list.length) return null;
    const nowMinutes = ETA.nowMinutes();
    return list.filter((item) => ETA.toMinutes(item.departureTime) >= nowMinutes)[0] || list[list.length - 1];
  }

  function stopTimeline(route, schedule, checkIns) {
    if (!route) return UI.empty({ icon: 'route', title: 'No route assigned' });
    const done = (checkIns || []).map((item) => item.stopId);
    return (
      '<ol class="timeline">' +
      route.stops
        .map((stopId, index) => {
          const checkIn = (checkIns || []).filter((item) => item.stopId === stopId)[0];
          const scheduled = schedule ? schedule.stopTimes[stopId] : null;
          return (
            '<li class="tl-item' + (checkIn ? ' is-done' : '') + '">' +
            '<span class="tl-dot">' + (checkIn ? UI.icon('check') : index + 1) + '</span>' +
            '<div class="tl-body"><div class="tl-title">' + Utils.escapeHtml(Routes.stopName(stopId)) + '</div>' +
            '<div class="tl-meta">' +
            Utils.escapeHtml(
              checkIn
                ? 'Arrived ' + Utils.formatTime(checkIn.arrivalTime) + ' · ' + Utils.formatDuration(checkIn.currentDelay)
                : Routes.stop(stopId)
                  ? Routes.stop(stopId).locationDescription
                  : ''
            ) +
            '</div></div>' +
            '<div class="tl-time">' + (scheduled ? Utils.escapeHtml(Utils.to12Hour(scheduled)) : '—') + '</div></li>'
          );
        })
        .join('') +
      '</ol>'
    );
  }

  /* ---------- 1. Dashboard ---------- */

  function dashboard(ctx, root) {
    const driver = ctx.profile;
    if (!driver) {
      root.innerHTML = UI.card({
        title: 'Driver profile missing',
        body: UI.empty({ icon: 'alert', title: 'Profile unavailable', message: 'Contact the transport office to restore your driver record.' })
      });
      return;
    }

    const bus = driver.assignedBusId ? Buses.get(driver.assignedBusId) : null;
    const activeTrip = Trips.activeForDriver(driver.staffId);
    const route = driverRoute(driver, activeTrip);
    const schedule = activeTrip ? Schedules.get(activeTrip.scheduleId) : scheduleForDriverToday(driver.staffId);
    const next = activeTrip ? Trips.nextStop(activeTrip) : null;
    const progress = activeTrip ? Trips.progress(activeTrip) : null;
    const todaySchedules = Schedules.forDriverDay(driver.staffId);

    const tripCard = activeTrip
      ? '<div class="next-stop">' +
        '<span class="eyebrow">Next stop</span>' +
        '<h3>' + Utils.escapeHtml(next ? next.stop.stopName : 'All stops recorded') + '</h3>' +
        '<p>' + (next
          ? 'Scheduled ' + Utils.to12Hour(next.scheduledTime || '') + ' · stop ' + next.position + ' of ' + next.total
          : 'End the trip to complete it.') + '</p>' +
        '<div class="next-stop-meta">' + UI.tripBadge(activeTrip.tripState) +
        UI.statusBadge(bus ? bus.busStatus : 'On Time') +
        UI.occupancyBadge(bus ? bus.occupancyLevel : null) + '</div>' +
        '</div>' +
        '<div class="console-actions">' +
        '<a class="btn btn--primary" href="active-trip.html">Open trip console' + UI.icon('arrow-right') + '</a>' +
        '<a class="btn btn--ghost" href="my-route.html">Route & timings</a>' +
        '</div>'
      : '<div class="next-stop">' +
        '<span class="eyebrow">No active trip</span>' +
        '<h3>' + (schedule ? Utils.to12Hour(schedule.departureTime) : 'No departure today') + '</h3>' +
        '<p>' + (schedule
          ? 'The next assigned departure leaves from ' + Utils.escapeHtml(Routes.stopName(route ? route.stops[0] : ''))
          : 'The transport office has not scheduled a departure for you today.') + '</p>' +
        '<div class="next-stop-meta">' + UI.badge('Scheduled', 'info') + '</div>' +
        '</div>' +
        '<div class="console-actions">' +
        (schedule
          ? '<a class="btn btn--primary" href="my-route.html">Start a trip' + UI.icon('arrow-right') + '</a>'
          : '<a class="btn btn--ghost" href="my-route.html">View my route</a>') +
        '</div>';

    const scheduleRows = todaySchedules.map((entry) => {
      const trip = Trips.todayForSchedule(entry.scheduleId);
      return (
        '<div class="schedule-row">' +
        '<div class="schedule-time">' + Utils.to12Hour(entry.departureTime) + '<small>Departure</small></div>' +
        '<div class="schedule-body"><div class="schedule-title">' +
        Utils.escapeHtml(Buses.label(entry.busId) + ' · ' + Routes.name(entry.routeId)) + '</div>' +
        '<div class="schedule-meta">' + Utils.escapeHtml(Utils.formatDays(entry.operatingDays)) + '</div></div>' +
        (trip ? UI.tripBadge(trip.tripState) : UI.badge('Scheduled', 'info')) +
        '</div>'
      );
    });

    root.innerHTML =
      '<section class="driver-hero">' +
      '<div><span class="eyebrow">' + Utils.escapeHtml(Utils.dayLabel(Utils.dayKey())) + ' · Driver</span>' +
      '<h2>' + Utils.escapeHtml(ctx.name) + '</h2>' +
      '<p>Staff ID ' + Utils.escapeHtml(driver.staffId) + ' · ' + Utils.escapeHtml(driver.contactNumber || 'No contact number') +
      (route ? ' · Route ' + Utils.escapeHtml(route.routeName) : '') + '</p></div>' +
      '<div class="driver-hero-side">' +
      '<div class="driver-hero-stat"><span>Bus</span><strong>' + Utils.escapeHtml(bus ? bus.busNumber : '—') + '</strong></div>' +
      '<div class="driver-hero-stat"><span>Occupancy</span><strong>' + Utils.escapeHtml(bus && bus.occupancyLevel ? bus.occupancyLevel : '—') + '</strong></div>' +
      '<div class="driver-hero-stat"><span>Delay</span><strong>' + Utils.escapeHtml(activeTrip ? Utils.formatDuration(Trips.delay(activeTrip)) : '—') + '</strong></div>' +
      '</div></section>' +
      '<div class="stat-grid">' +
      UI.stat({
        label: 'Bus status',
        value: bus ? Utils.escapeHtml(bus.busStatus) : 'No bus',
        hint: bus ? bus.busNumber + ' · ' + bus.capacity + ' seats' : 'Not assigned',
        icon: 'bus',
        tone: bus && bus.busStatus === 'On Time' ? 'green' : bus ? 'amber' : 'slate'
      }) +
      UI.stat({
        label: 'Today\u2019s departures',
        value: todaySchedules.length,
        hint: activeTrip ? 'One trip in progress' : 'Assigned to you',
        icon: 'calendar',
        tone: 'blue'
      }) +
      UI.stat({
        label: 'Stops completed',
        value: progress ? progress.done + ' / ' + progress.total : '0 / ' + (route ? route.stops.length : 0),
        hint: activeTrip ? 'This trip' : 'No trip started',
        icon: 'pin',
        tone: 'teal'
      }) +
      UI.stat({
        label: 'Current delay',
        value: activeTrip ? Utils.escapeHtml(Utils.formatDuration(Trips.delay(activeTrip))) : '—',
        hint: activeTrip ? 'Recalculated at each stop' : 'Starts at zero',
        icon: 'clock',
        tone: activeTrip && Trips.delay(activeTrip) > 0 ? 'amber' : 'green'
      }) +
      '</div>' +
      '<div class="grid-2">' +
      UI.card({
        title: activeTrip ? 'Trip in progress' : 'Next assigned departure',
        subtitle: route ? route.routeName + ' (' + route.routeId + ')' : 'No route',
        body: tripCard
      }) +
      UI.card({
        title: 'Today\u2019s schedule',
        subtitle: Utils.dayLabel(Utils.dayKey()) + ' · ' + todaySchedules.length + ' departures',
        flush: true,
        body: scheduleRows.length
          ? scheduleRows.join('')
          : UI.empty({ icon: 'calendar', title: 'No trip assigned', message: 'You have no departure scheduled for today.' })
      }) +
      '</div>' +
      UI.card({
        title: 'Assigned route stops',
        subtitle: schedule ? 'Scheduled times for the ' + Utils.to12Hour(schedule.departureTime) + ' departure' : 'Travelling order',
        actions: '<a class="link-btn" href="my-route.html">Open my route</a>',
        body: stopTimeline(route, schedule, activeTrip ? Trips.checkIns(activeTrip.tripId) : [])
      });
  }

  /* ---------- 2. My route ---------- */

  function myRoute(ctx, root) {
    const driver = ctx.profile;
    const bus = driver && driver.assignedBusId ? Buses.get(driver.assignedBusId) : null;
    const activeTrip = Trips.activeForDriver(ctx.user.userId);
    const route = driverRoute(driver || {}, activeTrip);
    const nowMinutes = ETA.nowMinutes();

    /* Upcoming departures first, then the most recent ones that have already
       left, so the next useful trip is always at the top of the list. */
    const todaySchedules = Schedules.forDriverDay(ctx.user.userId)
      .slice()
      .sort((a, b) => {
        const aTime = ETA.toMinutes(a.departureTime);
        const bTime = ETA.toMinutes(b.departureTime);
        const aScore = aTime >= nowMinutes ? aTime - nowMinutes : nowMinutes - aTime + 1000;
        const bScore = bTime >= nowMinutes ? bTime - nowMinutes : nowMinutes - bTime + 1000;
        return aScore - bScore;
      });

    const assignment = route
      ? '<div class="assignment">' +
        '<span class="assignment-icon">' + UI.icon('route') + '</span>' +
        '<div><div class="assignment-title">' + Utils.escapeHtml(route.routeName) + '</div>' +
        '<div class="assignment-sub">' + Utils.escapeHtml(route.routeId + ' · ' + route.stops.length + ' stops · ' +
          Utils.escapeHtml(route.description || '')) + '</div></div>' +
        '<div class="assignment-bus"><strong>' + Utils.escapeHtml(bus ? bus.busNumber : '—') + '</strong>' +
        '<span>' + Utils.escapeHtml(bus ? bus.registrationNumber + ' · ' + bus.capacity + ' seats' : 'No bus assigned') + '</span></div>' +
        '</div>'
      : UI.empty({ icon: 'route', title: 'No route assigned', message: 'The transport office has not assigned a route to your account.' });

    const entries = todaySchedules.length
      ? todaySchedules
        .map((schedule) => {
          const trip = Trips.todayForSchedule(schedule.scheduleId);
          const isActive = trip && Trips.isActive(trip);
          const canStart = !trip && !activeTrip;

          let statusBadge = UI.badge('Scheduled', 'info');
          if (trip) statusBadge = UI.tripBadge(trip.tripState);

          return (
            '<div class="entry-card">' +
            '<div class="entry-head"><div>' +
            '<div class="entry-time">' + Utils.to12Hour(schedule.departureTime) + '</div>' +
            '<div class="entry-meta">' + Utils.escapeHtml(Utils.formatDays(schedule.operatingDays)) +
            ' · ' + Utils.escapeHtml(Routes.stopName(schedule.routeId ? (Routes.get(schedule.routeId).stops[0]) : '')) + ' first stop</div>' +
            '</div>' + statusBadge + '</div>' +
            '<div class="entry-bus">' + UI.icon('bus') +
            Utils.escapeHtml(Buses.label(schedule.busId)) + ' · ' +
            Utils.escapeHtml((Buses.get(schedule.busId) || {}).registrationNumber || '') +
            '</div>' +
            '<div class="entry-actions">' +
            (isActive
              ? '<a class="btn btn--primary btn--sm" href="active-trip.html">Open active trip</a>'
              : canStart
                ? '<button class="btn btn--primary btn--sm" type="button" data-start="' +
                  Utils.escapeHtml(schedule.scheduleId) + '">Start trip</button>'
                : '') +
            '<a class="btn btn--ghost btn--sm" href="dashboard.html">Trip details</a>' +
            '</div></div>'
          );
        })
        .join('')
      : UI.empty({
          icon: 'calendar',
          title: 'No trip assigned',
          message: 'There is no departure scheduled for you today. Contact the transport office if this looks wrong.'
        });

    const scheduleForTimes = activeTrip
      ? Schedules.get(activeTrip.scheduleId)
      : todaySchedules[0] || null;

    root.innerHTML =
      '<div class="route-board">' +
      '<div class="stack">' +
      UI.card({
        title: 'Your assignment',
        body: assignment
      }) +
      UI.card({
        title: 'Today\u2019s departures',
        subtitle: Utils.dayLabel(Utils.dayKey()),
        body: entries
      }) +
      '</div>' +
      UI.card({
        title: 'Stops in travelling order',
        subtitle: scheduleForTimes
          ? 'Scheduled arrival times for the ' + Utils.to12Hour(scheduleForTimes.departureTime) + ' departure'
          : 'Travelling order',
        body: route
          ? stopTimeline(route, scheduleForTimes, activeTrip ? Trips.checkIns(activeTrip.tripId) : [])
          : UI.empty({ icon: 'pin', title: 'No stops' })
      }) +
      '</div>';

    root.querySelectorAll('[data-start]').forEach((button) => {
      button.addEventListener('click', () => {
        const scheduleId = button.getAttribute('data-start');
        const schedule = Schedules.get(scheduleId);
        UI.confirm({
          title: 'Start trip?',
          message: schedule
            ? 'Start the ' + Utils.to12Hour(schedule.departureTime) + ' departure on ' + Routes.name(schedule.routeId) + '?'
            : 'Start this trip?',
          confirmLabel: 'Start trip',
          successMessage: 'Trip started. Record the first stop when you arrive.',
          onConfirm: () => {
            const result = Trips.start(scheduleId, ctx.user.userId);
            if (!result.ok) return { ok: false, message: result.error };
            window.setTimeout(() => window.location.assign('active-trip.html'), 400);
            return { ok: true };
          }
        });
      });
    });
  }

  /* ---------- 3. Active trip ---------- */

  function activeTrip(ctx, root) {
    const driver = ctx.profile;
    const trip = Trips.activeForDriver(ctx.user.userId);

    if (!trip) {
      root.innerHTML = UI.card({
        title: 'No trip in progress',
        body: UI.empty({
          icon: 'bus',
          title: 'Nothing to record right now',
          message: 'Start an assigned departure from “My route” and the stop check-in console will appear here.',
          action: '<a class="btn btn--primary" href="my-route.html">Go to my route' + UI.icon('arrow-right') + '</a>'
        })
      });
      return;
    }

    const bus = Buses.get(trip.busId);
    const route = Routes.get(trip.routeId);
    const schedule = Schedules.get(trip.scheduleId);
    const next = Trips.nextStop(trip);
    const progress = Trips.progress(trip);
    const checkIns = Trips.checkIns(trip.tripId);

    function render() {
      const currentBus = Buses.get(trip.busId);
      const currentNext = Trips.nextStop(trip);
      const currentCheckIns = Trips.checkIns(trip.tripId);
      const currentProgress = Trips.progress(trip);

      const stopOptions = route.stops
        .map((stopId) => {
          const selected = currentNext && stopId === currentNext.stopId ? ' selected' : '';
          const done = currentCheckIns.some((item) => item.stopId === stopId);
          return '<option value="' + Utils.escapeHtml(stopId) + '"' + selected + (done ? ' disabled' : '') + '>' +
            Utils.escapeHtml(Routes.stopName(stopId) + (done ? ' · recorded' : '')) + '</option>';
        })
        .join('');

      const consoleMarkup = currentNext
        ? '<div class="next-stop">' +
          '<span class="eyebrow">Next stop · ' + currentNext.position + ' of ' + currentNext.total + '</span>' +
          '<h3>' + Utils.escapeHtml(currentNext.stop.stopName) + '</h3>' +
          '<p>Scheduled arrival ' + Utils.to12Hour(currentNext.scheduledTime || '') + ' · ' +
          Utils.escapeHtml(currentNext.stop.locationDescription || '') + '</p>' +
          '<div class="next-stop-meta">' + UI.tripBadge(trip.tripState) +
          UI.statusBadge(currentBus ? currentBus.busStatus : 'On Time') +
          UI.occupancyBadge(currentBus ? currentBus.occupancyLevel : null) + '</div></div>' +
          '<form id="checkin-form" class="console" novalidate>' +
          '<div class="console-controls">' +
          '<label class="field"><span class="field-label">Stop</span>' +
          '<select class="input" name="stopId">' + stopOptions + '</select>' +
          '<span class="field-hint">Stops must be recorded in order.</span>' +
          '<span class="field-error" data-error-for="stopId"></span></label>' +
          '<label class="field"><span class="field-label">Bus status</span>' +
          '<select class="input" name="busStatus">' + Buses.statusOptions(currentBus ? currentBus.busStatus : 'On Time') +
          '</select></label>' +
          '<label class="field"><span class="field-label">Occupancy</span>' +
          '<select class="input" name="occupancy">' + Buses.occupancyOptions(currentBus ? currentBus.occupancyLevel : null) +
          '</select><span class="field-hint">Low &lt;40% · Medium 40–74% · High 75%+ · Full</span></label>' +
          '</div>' +
          '<div class="console-actions">' +
          '<button class="btn btn--primary btn--lg" type="submit">' + UI.icon('check') + 'Arrived at stop</button>' +
          '<button class="btn btn--ghost" type="button" id="status-only">Update status only</button>' +
          '</div></form>'
        : '<div class="next-stop">' +
          '<span class="eyebrow">Route complete</span>' +
          '<h3>Every stop has been recorded</h3>' +
          '<p>Finish the journey to mark the trip completed and take the bus off the tracking list.</p>' +
          '<div class="next-stop-meta">' + UI.tripBadge(trip.tripState) + '</div></div>' +
          '<form id="checkin-form" class="console" novalidate>' +
          '<div class="console-controls">' +
          '<label class="field"><span class="field-label">Bus status</span>' +
          '<select class="input" name="busStatus">' + Buses.statusOptions(currentBus ? currentBus.busStatus : 'On Time') +
          '</select></label>' +
          '<label class="field"><span class="field-label">Occupancy</span>' +
          '<select class="input" name="occupancy">' + Buses.occupancyOptions(currentBus ? currentBus.occupancyLevel : null) +
          '</select></label>' +
          '<div class="field"><span class="field-label">&nbsp;</span>' +
          '<button class="btn btn--primary" type="submit">Update bus</button></div>' +
          '</div></form>';

      root.innerHTML =
        (flash
          ? '<div class="checkin-done">' + UI.icon('check') +
            '<div><strong>Checked in at ' + Utils.escapeHtml(flash.stopName) + '</strong>' +
            'Recorded at ' + Utils.escapeHtml(flash.time) + ' · ' + Utils.escapeHtml(Utils.formatDuration(flash.delay)) +
            ' against the timetable.</div></div>'
          : '') +
        '<div class="trip-strip">' +
        '<div class="trip-strip-item"><div class="trip-strip-label">Route</div>' +
        '<div class="trip-strip-value">' + Utils.escapeHtml(route ? route.routeName : '—') + '</div></div>' +
        '<div class="trip-strip-item"><div class="trip-strip-label">Bus</div>' +
        '<div class="trip-strip-value">' + Utils.escapeHtml(bus ? bus.busNumber : '—') + '</div></div>' +
        '<div class="trip-strip-item"><div class="trip-strip-label">Started</div>' +
        '<div class="trip-strip-value">' + Utils.escapeHtml(Utils.formatTime(trip.startTime)) + '</div></div>' +
        '<div class="trip-strip-item"><div class="trip-strip-label">Delay</div>' +
        '<div class="trip-strip-value">' + Utils.escapeHtml(Utils.formatDuration(Trips.delay(trip))) + '</div></div>' +
        '<div class="trip-strip-item"><div class="trip-strip-label">Progress</div>' +
        '<div class="trip-strip-value">' + currentProgress.done + ' / ' + currentProgress.total + ' stops</div></div>' +
        (currentBus && ETA.isStale(currentBus.lastUpdateTime)
          ? '<span class="tag-notice trip-strip-spacer">Not recently updated</span>'
          : '<span class="refresh-note trip-strip-spacer">' + UI.icon('clock') + 'Live</span>') +
        '</div>' +
        '<div class="grid-2">' +
        UI.card({ title: 'Stop check-in', subtitle: 'One tap records the arrival', body: consoleMarkup }) +
        UI.card({
          title: 'Trip progress',
          subtitle: currentProgress.done + ' of ' + currentProgress.total + ' stops recorded',
          actions: '<button class="btn btn--ghost btn--sm" type="button" id="end-trip">' + UI.icon('ban') + 'End trip</button>',
          body:
            '<div class="bar"><span class="bar-fill ' + currentProgress.width + '"></span></div>' +
            stopTimeline(route, schedule, currentCheckIns)
        }) +
        '</div>';

      bindConsole(currentNext);
    }

    function bindConsole(currentNext) {
      const form = root.querySelector('#checkin-form');
      const endButton = root.querySelector('#end-trip');

      if (form) {
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const values = Validation.formData(form);

          const result = currentNext
            ? Trips.checkIn({
                tripId: trip.tripId,
                stopId: values.stopId,
                busStatus: values.busStatus,
                occupancy: values.occupancy
              })
            : Trips.updateBus({
                tripId: trip.tripId,
                busStatus: values.busStatus,
                occupancy: values.occupancy
              });

          if (!result.ok) {
            Validation.showAlert(form, result.error);
            UI.toast(result.error, 'error');
            return;
          }

          if (result.checkIn) {
            flash = {
              stopName: result.stop.stopName,
              time: Utils.formatTime(result.checkIn.arrivalTime),
              delay: result.delay
            };
            UI.toast('Arrival recorded at ' + result.stop.stopName, 'success');
          } else {
            flash = null;
            UI.toast('Bus status updated.', 'success');
          }

          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        const statusButton = root.querySelector('#status-only');
        if (statusButton) {
          statusButton.addEventListener('click', () => {
            const values = Validation.formData(form);
            const result = Trips.updateBus({
              tripId: trip.tripId,
              busStatus: values.busStatus,
              occupancy: values.occupancy
            });
            if (!result.ok) {
              Validation.showAlert(form, result.error);
              return;
            }
            flash = null;
            UI.toast('Bus status and occupancy updated without moving the stop.', 'success');
            render();
          });
        }
      }

      if (endButton) {
        endButton.addEventListener('click', () => {
          UI.confirm({
            title: 'End this trip?',
            message: 'The trip will be marked Completed and the bus will leave the active tracking list.',
            confirmLabel: 'End trip',
            tone: 'danger',
            onConfirm: () => {
              const result = Trips.end(trip.tripId);
              if (!result.ok) return { ok: false, message: result.error };
              window.setTimeout(() => window.location.assign('dashboard.html'), 350);
              return { ok: true };
            }
          });
        });
      }
    }

    render();
  }

  return {
    dashboard: dashboard,
    'my-route': myRoute,
    'active-trip': activeTrip
  };
})();
