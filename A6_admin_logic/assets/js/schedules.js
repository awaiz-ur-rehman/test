/* ==========================================================================
   UniTransit — schedules.js
   Schedule entries: route, bus, driver, operating days, departure time and
   the scheduled arrival time of every stop.
   ========================================================================== */

const Schedules = (function () {
  'use strict';

  function all() {
    return DB.getAllRecords('schedules');
  }

  function get(scheduleId) {
    return DB.getRecordById('schedules', scheduleId);
  }

  function active() {
    return all().filter((schedule) => !schedule.isCancelled);
  }

  function operatesOn(schedule, dayKeyValue) {
    if (!schedule || schedule.isCancelled) return false;
    return Array.isArray(schedule.operatingDays) && schedule.operatingDays.indexOf(dayKeyValue) !== -1;
  }

  function operatesToday(schedule) {
    return operatesOn(schedule, Utils.dayKey());
  }

  function today() {
    return active().filter((schedule) => operatesToday(schedule));
  }

  function byDeparture(a, b) {
    return ETA.toMinutes(a.departureTime) - ETA.toMinutes(b.departureTime);
  }

  function forRouteDay(routeId, dayKeyValue) {
    const day = dayKeyValue || Utils.dayKey();
    return active()
      .filter((schedule) => schedule.routeId === routeId && operatesOn(schedule, day))
      .sort(byDeparture);
  }

  function forDriverDay(driverId, dayKeyValue) {
    const day = dayKeyValue || Utils.dayKey();
    return active()
      .filter((schedule) => schedule.driverId === driverId && operatesOn(schedule, day))
      .sort(byDeparture);
  }

  function stopTime(schedule, stopId) {
    if (!schedule || !schedule.stopTimes) return null;
    return schedule.stopTimes[stopId] || null;
  }

  function nextForRoute(routeId) {
    const nowMinutes = ETA.nowMinutes();
    const list = forRouteDay(routeId, Utils.dayKey());
    const upcoming = list.filter((schedule) => ETA.toMinutes(schedule.departureTime) >= nowMinutes);
    return upcoming.length ? upcoming[0] : null;
  }

  function firstTodayForRoute(routeId) {
    const list = forRouteDay(routeId, Utils.dayKey());
    return list.length ? list[0] : null;
  }

  function minutesGap(a, b) {
    const difference = Math.abs(ETA.toMinutes(a) - ETA.toMinutes(b));
    return Math.min(difference, 1440 - difference);
  }

  /* Detects another entry that would double-book the bus or the driver on
     a shared operating day with a departure inside 30 minutes. */
  function conflicts(values) {
    const days = Array.isArray(values.operatingDays) ? values.operatingDays : [];
    const result = { bus: null, driver: null };

    active().forEach((schedule) => {
      if (values.ignoreId && schedule.scheduleId === values.ignoreId) return;
      const sharesDay = days.some((day) => schedule.operatingDays.indexOf(day) !== -1);
      if (!sharesDay) return;
      if (minutesGap(schedule.departureTime, values.departureTime) >= 30) return;

      if (schedule.busId === values.busId && !result.bus) result.bus = schedule;
      if (schedule.driverId === values.driverId && !result.driver) result.driver = schedule;
    });

    return result;
  }

  function create(values) {
    return DB.createRecord('schedules', {
      routeId: values.routeId,
      busId: values.busId,
      driverId: values.driverId,
      operatingDays: values.operatingDays.slice(),
      departureTime: values.departureTime,
      stopTimes: Object.assign({}, values.stopTimes),
      isCancelled: false,
      createdAt: new Date().toISOString()
    });
  }

  function update(scheduleId, changes) {
    return DB.updateRecord('schedules', scheduleId, changes);
  }

  function cancel(scheduleId, reason) {
    const schedule = get(scheduleId);
    if (!schedule) return { ok: false, error: 'Schedule not found.' };
    if (schedule.isCancelled) return { ok: false, error: 'This schedule entry is already cancelled.' };

    DB.updateRecord('schedules', scheduleId, {
      isCancelled: true,
      cancelledAt: new Date().toISOString(),
      cancelReason: reason || 'Cancelled by the transport office'
    });

    Trips.cancelForSchedule(scheduleId, reason);
    Notifications.scheduleChanged(schedule, 'cancelled');

    return { ok: true, schedule: schedule };
  }

  function driverOptions(selectedId) {
    return DB.getAllRecords('drivers')
      .map((driver) => {
        const user = DB.getRecordById('users', driver.userId);
        const selected = driver.staffId === selectedId ? ' selected' : '';
        const name = user ? user.name : driver.staffId;
        return '<option value="' + Utils.escapeHtml(driver.staffId) + '"' + selected + '>' +
          Utils.escapeHtml(driver.staffId + ' · ' + name) +
          '</option>';
      })
      .join('');
  }

  function busOptions(selectedId) {
    return DB.getAllRecords('buses')
      .filter((bus) => bus.isActive)
      .map((bus) => {
        const selected = bus.busId === selectedId ? ' selected' : '';
        return '<option value="' + Utils.escapeHtml(bus.busId) + '"' + selected + '>' +
          Utils.escapeHtml(bus.busNumber + ' · ' + bus.registrationNumber) +
          '</option>';
      })
      .join('');
  }

  return {
    all: all,
    get: get,
    active: active,
    operatesOn: operatesOn,
    operatesToday: operatesToday,
    today: today,
    forRouteDay: forRouteDay,
    forDriverDay: forDriverDay,
    stopTime: stopTime,
    nextForRoute: nextForRoute,
    firstTodayForRoute: firstTodayForRoute,
    conflicts: conflicts,
    create: create,
    update: update,
    cancel: cancel,
    driverOptions: driverOptions,
    busOptions: busOptions
  };
})();
