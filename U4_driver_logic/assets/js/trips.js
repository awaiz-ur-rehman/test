/* ==========================================================================
   UniTransit — trips.js
   Trip lifecycle and stop check-ins.

   A stop check-in is the single event that moves a bus: it records the
   arrival time, calculates the delay against the scheduled time, updates
   the bus's last reported stop and last update time, recalculates the
   delay used by every ETA, and raises notifications when required.
   ========================================================================== */

const Trips = (function () {
  'use strict';

  const ACTIVE_STATES = ['In Progress', 'Delayed / Disrupted'];
  const STATES = ['Scheduled', 'In Progress', 'Delayed / Disrupted', 'Completed', 'Cancelled'];

  const STATE_TONES = {
    Scheduled: 'info',
    'In Progress': 'teal',
    'Delayed / Disrupted': 'warn',
    Completed: 'ok',
    Cancelled: 'danger'
  };

  function all() {
    return DB.getAllRecords('trips');
  }

  function get(tripId) {
    return DB.getRecordById('trips', tripId);
  }

  function isActive(trip) {
    return Boolean(trip) && ACTIVE_STATES.indexOf(trip.tripState) !== -1;
  }

  function stateTone(state) {
    return STATE_TONES[state] || 'slate';
  }

  function checkIns(tripId) {
    return DB.query('stopCheckIns', (item) => item.tripId === tripId).sort(
      (a, b) => new Date(a.arrivalTime) - new Date(b.arrivalTime)
    );
  }

  function lastCheckIn(tripId) {
    const list = checkIns(tripId);
    return list.length ? list[list.length - 1] : null;
  }

  function scheduleOf(trip) {
    return trip ? Schedules.get(trip.scheduleId) : null;
  }

  function activeForBus(busId) {
    return DB.query('trips', (item) => item.busId === busId && isActive(item))[0] || null;
  }

  function activeForDriver(driverId) {
    return DB.query('trips', (item) => item.driverId === driverId && isActive(item))[0] || null;
  }

  function activeForRoute(routeId) {
    return DB.query('trips', (item) => item.routeId === routeId && isActive(item))[0] || null;
  }

  function activeTrips() {
    return all().filter(isActive);
  }

  function todayForSchedule(scheduleId) {
    const today = Utils.dateKey();
    return DB.query('trips', (item) => item.scheduleId === scheduleId && item.tripDate === today)[0] || null;
  }

  function forDriverDate(driverId, dateKeyValue) {
    return DB.query('trips', (item) => item.driverId === driverId && item.tripDate === dateKeyValue);
  }

  function delay(trip) {
    if (!trip) return 0;
    return Number(trip.currentDelay || 0);
  }

  /* The next stop is the stop after the last confirmed check-in. Because
     check-ins are strictly ordered this is simply the count of check-ins. */
  function nextStop(trip) {
    if (!trip) return null;
    const route = Routes.get(trip.routeId);
    if (!route) return null;

    const done = checkIns(trip.tripId);
    const index = done.length;
    if (index >= route.stops.length) return null;

    const stopId = route.stops[index];
    const schedule = scheduleOf(trip);
    return {
      stopId: stopId,
      stop: DB.getRecordById('busStops', stopId),
      index: index,
      position: index + 1,
      total: route.stops.length,
      scheduledTime: schedule ? schedule.stopTimes[stopId] || null : null
    };
  }

  function progress(trip) {
    const route = Routes.get(trip.routeId);
    const total = route ? route.stops.length : 0;
    const done = trip ? checkIns(trip.tripId).length : 0;
    const percent = total ? Math.round((done / total) * 100) : 0;
    return {
      done: done,
      total: total,
      percent: percent,
      width: 'w-' + Math.round(percent / 5) * 5
    };
  }

  /* ---------- start / end ---------- */

  function start(scheduleId, driverId) {
    const schedule = Schedules.get(scheduleId);
    if (!schedule) return { ok: false, error: 'That schedule entry no longer exists.' };
    if (schedule.isCancelled) return { ok: false, error: 'This departure has been cancelled and cannot be started.' };
    if (schedule.driverId !== driverId) return { ok: false, error: 'This departure is not assigned to you.' };
    if (!Schedules.operatesToday(schedule)) return { ok: false, error: 'This departure does not operate today.' };

    const existing = todayForSchedule(scheduleId);
    if (existing) {
      if (isActive(existing)) return { ok: false, error: 'You have already started this departure.' };
      if (existing.tripState === 'Completed') {
        return { ok: false, error: 'Today\'s trip for this departure has already been completed.' };
      }
      if (existing.tripState === 'Cancelled') {
        return { ok: false, error: 'Today\'s trip for this departure was cancelled.' };
      }
    }

    if (activeForDriver(driverId)) {
      return { ok: false, error: 'You already have a trip in progress. End it before starting another.' };
    }
    if (activeForBus(schedule.busId)) {
      return { ok: false, error: 'The assigned bus is already on another active trip.' };
    }

    const bus = Buses.get(schedule.busId);
    if (!bus) return { ok: false, error: 'The assigned bus could not be found.' };
    if (!bus.isActive) return { ok: false, error: 'The assigned bus is deactivated. Contact the transport office.' };

    const startedAt = new Date().toISOString();
    const trip = DB.createRecord('trips', {
      scheduleId: scheduleId,
      routeId: schedule.routeId,
      busId: schedule.busId,
      driverId: driverId,
      tripDate: Utils.dateKey(),
      tripState: 'In Progress',
      startTime: startedAt,
      endTime: null,
      currentDelay: 0,
      createdAt: startedAt
    });

    /* A new journey starts without a reported stop or occupancy. The bus's
       fleet status (isActive) belongs to the administrator and is not changed
       here; being "on the road" is derived from the active trip. */
    DB.updateRecord('buses', bus.busId, {
      busStatus: 'On Time',
      occupancyLevel: null,
      lastReportedStopId: null,
      lastUpdateTime: startedAt
    });

    return { ok: true, trip: trip, schedule: schedule };
  }

  function end(tripId) {
    const trip = get(tripId);
    if (!trip) return { ok: false, error: 'Trip not found.' };
    if (!isActive(trip)) return { ok: false, error: 'This trip has already been ended.' };

    const endedAt = new Date().toISOString();
    DB.updateRecord('trips', tripId, {
      tripState: 'Completed',
      endTime: endedAt,
      updatedAt: endedAt
    });

    /* The bus leaves the active tracking list because no trip is in progress.
       Its fleet record, last reported stop and last update time stay intact. */

    return { ok: true, trip: get(tripId) };
  }

  /* ---------- update from the driver ---------- */

  function checkIn(values) {
    const trip = get(values.tripId);
    if (!trip) return { ok: false, error: 'That trip no longer exists.' };
    if (!isActive(trip)) return { ok: false, error: 'This trip is not active. Start the trip first.' };

    const next = nextStop(trip);
    if (!next) {
      return { ok: false, error: 'Every stop on this route has been recorded. End the trip when you are finished.' };
    }

    const requestedStop = values.stopId || next.stopId;
    const route = Routes.get(trip.routeId);
    const requestedIndex = route.stops.indexOf(requestedStop);

    if (requestedStop !== next.stopId) {
      if (requestedIndex === -1) {
        return { ok: false, error: 'That stop is not part of this route.' };
      }
      if (requestedIndex < next.index) {
        return {
          ok: false,
          error: 'Arrival at ' + Routes.stopName(requestedStop) + ' has already been recorded for this trip.'
        };
      }
      return {
        ok: false,
        error: 'Stops must be recorded in travelling order. The next stop is ' + next.stop.stopName + '.'
      };
    }

    const arrival = new Date();
    const arrivalIso = arrival.toISOString();
    const calculatedDelay = next.scheduledTime ? ETA.delayFor(next.scheduledTime, arrival) : 0;

    const checkInRecord = DB.createRecord('stopCheckIns', {
      tripId: trip.tripId,
      stopId: requestedStop,
      arrivalTime: arrivalIso,
      currentDelay: calculatedDelay,
      busStatus: values.busStatus || null,
      occupancyLevel: values.occupancy || null,
      createdAt: arrivalIso
    });

    const busBefore = Buses.get(trip.busId);
    const previousStatus = busBefore ? busBefore.busStatus : null;

    const busChanges = {
      lastReportedStopId: requestedStop,
      lastUpdateTime: arrivalIso,
      busStatus: values.busStatus || (busBefore ? busBefore.busStatus : 'On Time')
    };
    if (values.occupancy) busChanges.occupancyLevel = values.occupancy;

    const bus = DB.updateRecord('buses', trip.busId, busChanges);

    const disrupted = ['Delayed', 'Breakdown', 'Not in Service'].indexOf(busChanges.busStatus) !== -1;
    const tripState = disrupted ? 'Delayed / Disrupted' : 'In Progress';

    DB.updateRecord('trips', trip.tripId, {
      currentDelay: calculatedDelay,
      tripState: tripState,
      updatedAt: arrivalIso
    });

    Notifications.busStatusChanged(bus, previousStatus);

    return {
      ok: true,
      checkIn: checkInRecord,
      delay: calculatedDelay,
      stop: next.stop,
      bus: bus,
      trip: get(trip.tripId)
    };
  }

  /* Status or occupancy change between stops, without recording an arrival. */
  function updateBus(values) {
    const trip = get(values.tripId);
    if (!trip) return { ok: false, error: 'That trip no longer exists.' };
    if (!isActive(trip)) return { ok: false, error: 'This trip is not active.' };

    const busBefore = Buses.get(trip.busId);
    if (!busBefore) return { ok: false, error: 'The bus could not be found.' };

    const changes = { lastUpdateTime: new Date().toISOString() };
    if (values.busStatus) changes.busStatus = values.busStatus;
    if (values.occupancy) changes.occupancyLevel = values.occupancy;

    const bus = DB.updateRecord('buses', trip.busId, changes);

    if (values.busStatus) {
      const disrupted = ['Delayed', 'Breakdown', 'Not in Service'].indexOf(values.busStatus) !== -1;
      DB.updateRecord('trips', trip.tripId, {
        tripState: disrupted ? 'Delayed / Disrupted' : 'In Progress',
        updatedAt: changes.lastUpdateTime
      });
      Notifications.busStatusChanged(bus, busBefore.busStatus);
    }

    return { ok: true, bus: bus };
  }

  function cancelForSchedule(scheduleId, reason) {
    const trip = todayForSchedule(scheduleId);
    if (!trip || !isActive(trip)) return null;

    DB.updateRecord('trips', trip.tripId, {
      tripState: 'Cancelled',
      endTime: new Date().toISOString(),
      cancelReason: reason || 'Cancelled by the transport office'
    });
    Notifications.tripCancelled(Schedules.get(scheduleId));
    return get(trip.tripId);
  }

  return {
    ACTIVE_STATES: ACTIVE_STATES,
    STATES: STATES,
    all: all,
    get: get,
    isActive: isActive,
    stateTone: stateTone,
    checkIns: checkIns,
    lastCheckIn: lastCheckIn,
    scheduleOf: scheduleOf,
    activeForBus: activeForBus,
    activeForDriver: activeForDriver,
    activeForRoute: activeForRoute,
    activeTrips: activeTrips,
    todayForSchedule: todayForSchedule,
    forDriverDate: forDriverDate,
    delay: delay,
    nextStop: nextStop,
    progress: progress,
    start: start,
    end: end,
    checkIn: checkIn,
    updateBus: updateBus,
    cancelForSchedule: cancelForSchedule
  };
})();
