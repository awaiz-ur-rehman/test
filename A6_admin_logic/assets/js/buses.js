/* ==========================================================================
   UniTransit — buses.js
   Bus records, the four bus statuses, the four occupancy levels and the
   lookup helpers that connect a bus to its route, driver and live trip.
   ========================================================================== */

const Buses = (function () {
  'use strict';

  const STATUSES = ['On Time', 'Delayed', 'Breakdown', 'Not in Service'];

  const OCCUPANCY_LEVELS = ['Low', 'Medium', 'High', 'Full'];

  const OCCUPANCY_META = {
    Low: { band: 'Below 40% of capacity', bar: 'w-25', tone: 'ok' },
    Medium: { band: '40% to 74% of capacity', bar: 'w-55', tone: 'warn' },
    High: { band: '75% of capacity or more', bar: 'w-82', tone: 'danger' },
    Full: { band: 'No additional passengers can board', bar: 'w-100', tone: 'danger' }
  };

  const STATUS_META = {
    'On Time': { tone: 'ok', hint: 'Running to schedule' },
    Delayed: { tone: 'warn', hint: 'Behind the published timetable' },
    Breakdown: { tone: 'danger', hint: 'Vehicle has broken down' },
    'Not in Service': { tone: 'slate', hint: 'Not accepting passengers' }
  };

  function all() {
    return DB.getAllRecords('buses');
  }

  function get(busId) {
    return DB.getRecordById('buses', busId);
  }

  function label(busId) {
    const bus = get(busId);
    return bus ? bus.busNumber : '—';
  }

  function active() {
    return all().filter((bus) => bus.isActive);
  }

  function statusMeta(status) {
    return STATUS_META[status] || { tone: 'slate', hint: '' };
  }

  function occupancyMeta(level) {
    return OCCUPANCY_META[level] || null;
  }

  function routeFor(busId) {
    const trip = typeof Trips !== 'undefined' ? Trips.activeForBus(busId) : null;
    if (trip) return Routes.get(trip.routeId);

    const schedule = DB.query('schedules', (item) => item.busId === busId && !item.isCancelled)[0];
    return schedule ? Routes.get(schedule.routeId) : null;
  }

  function driverFor(busId) {
    return DB.query('drivers', (item) => item.assignedBusId === busId)[0] || null;
  }

  function activeTrip(busId) {
    return Trips.activeForBus(busId);
  }

  function lastStop(bus) {
    if (!bus || !bus.lastReportedStopId) return null;
    return DB.getRecordById('busStops', bus.lastReportedStopId);
  }

  function options(selectedId, options) {
    const settings = options || {};
    const list = all()
      .filter((bus) => settings.includeInactive || bus.isActive)
      .map((bus) => {
        const selected = bus.busId === selectedId ? ' selected' : '';
        return '<option value="' + Utils.escapeHtml(bus.busId) + '"' + selected + '>' +
          Utils.escapeHtml(bus.busNumber + ' · ' + bus.registrationNumber + ' · ' + bus.capacity + ' seats') +
          '</option>';
      })
      .join('');
    const placeholder = settings.placeholder
      ? '<option value="">' + Utils.escapeHtml(settings.placeholder) + '</option>'
      : '';
    return placeholder + list;
  }

  function statusOptions(selectedStatus) {
    return STATUSES.map((status) => {
      const selected = status === selectedStatus ? ' selected' : '';
      return '<option value="' + Utils.escapeHtml(status) + '"' + selected + '>' + Utils.escapeHtml(status) + '</option>';
    }).join('');
  }

  function occupancyOptions(selectedLevel) {
    const placeholder = selectedLevel
      ? ''
      : '<option value="">Not reported yet</option>';
    return (
      placeholder +
      OCCUPANCY_LEVELS.map((level) => {
        const selected = level === selectedLevel ? ' selected' : '';
        return '<option value="' + Utils.escapeHtml(level) + '"' + selected + '>' +
          Utils.escapeHtml(level + ' — ' + OCCUPANCY_META[level].band) +
          '</option>';
      }).join('')
    );
  }

  return {
    STATUSES: STATUSES,
    OCCUPANCY_LEVELS: OCCUPANCY_LEVELS,
    OCCUPANCY_META: OCCUPANCY_META,
    all: all,
    get: get,
    label: label,
    active: active,
    statusMeta: statusMeta,
    occupancyMeta: occupancyMeta,
    routeFor: routeFor,
    driverFor: driverFor,
    activeTrip: activeTrip,
    lastStop: lastStop,
    options: options,
    statusOptions: statusOptions,
    occupancyOptions: occupancyOptions
  };
})();
