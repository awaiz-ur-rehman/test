/* ==========================================================================
   UniTransit — eta.js
   Clock arithmetic for schedules, delays and estimated arrival times.

   The delay is the difference between the actual arrival time recorded at
   the driver's last stop check-in and the scheduled time at that stop.
   ETA at a stop = scheduled time at that stop + current recorded delay.
   Both calculations wrap correctly across midnight.
   ========================================================================== */

const ETA = (function () {
  'use strict';

  function toMinutes(hhmm) {
    const parsed = Utils.parseTimeToMinutes(hhmm);
    return parsed === null ? 0 : parsed;
  }

  function toClock(minutes) {
    const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return Utils.pad2(Math.floor(wrapped / 60)) + ':' + Utils.pad2(wrapped % 60);
  }

  function addMinutes(hhmm, delta) {
    return toClock(toMinutes(hhmm) + (Number(delta) || 0));
  }

  function formatClock(hhmm) {
    return Utils.to12Hour(hhmm);
  }

  /* Delay of an arrival compared with the scheduled clock time.
     The scheduled time is placed on the arrival's own calendar day and is
     shifted by a day when that keeps the result within ±12 hours, which
     handles services that cross midnight. */
  function delayFor(scheduledHHMM, arrivalValue) {
    const arrival = arrivalValue instanceof Date ? arrivalValue : new Date(arrivalValue);
    if (Number.isNaN(arrival.getTime())) return 0;

    const scheduled = new Date(arrival.getTime());
    scheduled.setHours(0, 0, 0, 0);
    scheduled.setMinutes(toMinutes(scheduledHHMM));

    let difference = (arrival.getTime() - scheduled.getTime()) / 60000;
    if (difference > 720) difference -= 1440;
    if (difference < -720) difference += 1440;
    return Math.round(difference);
  }

  function nowMinutes() {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }

  function minutesSince(value) {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return Math.round((Date.now() - date.getTime()) / 60000);
  }

  function isStale(value, thresholdMinutes) {
    const minutes = minutesSince(value);
    if (minutes === null) return true;
    return minutes > (thresholdMinutes || 5);
  }

  /* Scheduled clock time of a stop inside a schedule entry. */
  function scheduledAt(schedule, stopId) {
    if (!schedule || !schedule.stopTimes) return null;
    return schedule.stopTimes[stopId] || null;
  }

  /* Estimated arrival clock time at a stop, given a delay in minutes. */
  function estimate(schedule, stopId, delay) {
    const scheduled = scheduledAt(schedule, stopId);
    if (!scheduled) return null;
    return addMinutes(scheduled, delay || 0);
  }

  /* ETA plus the pieces the UI needs to explain the number. */
  function describeEstimate(schedule, stopId, delay) {
    const scheduled = scheduledAt(schedule, stopId);
    if (!scheduled) return { available: false, scheduled: null, time: null, text: 'Not scheduled' };
    const time = addMinutes(scheduled, delay || 0);
    return {
      available: true,
      scheduled: scheduled,
      time: time,
      text: formatClock(time)
    };
  }

  function isOperatingToday(schedule, dayKeyValue) {
    if (!schedule || !Array.isArray(schedule.operatingDays)) return false;
    return schedule.operatingDays.indexOf(dayKeyValue || Utils.dayKey()) !== -1;
  }

  /* Minutes from now until a clock time today (can be negative). */
  function minutesUntil(hhmm) {
    return toMinutes(hhmm) - nowMinutes();
  }

  return {
    toMinutes: toMinutes,
    toClock: toClock,
    addMinutes: addMinutes,
    formatClock: formatClock,
    delayFor: delayFor,
    nowMinutes: nowMinutes,
    minutesSince: minutesSince,
    isStale: isStale,
    scheduledAt: scheduledAt,
    estimate: estimate,
    describeEstimate: describeEstimate,
    isOperatingToday: isOperatingToday,
    minutesUntil: minutesUntil
  };
})();
