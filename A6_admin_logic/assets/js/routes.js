/* ==========================================================================
   UniTransit — routes.js
   Route and stop relationships. Stop order inside a route is the single
   source of truth used by schedules, driver check-ins and student tracking.
   ========================================================================== */

const Routes = (function () {
  'use strict';

  function all() {
    return DB.getAllRecords('routes');
  }

  function get(routeId) {
    return DB.getRecordById('routes', routeId);
  }

  function name(routeId) {
    const route = get(routeId);
    return route ? route.routeName : 'Unassigned route';
  }

  function stopName(stopId) {
    const stop = DB.getRecordById('busStops', stopId);
    return stop ? stop.stopName : 'Unknown stop';
  }

  function stop(stopId) {
    return DB.getRecordById('busStops', stopId);
  }

  function stopsOf(routeId) {
    const route = get(routeId);
    if (!route || !Array.isArray(route.stops)) return [];
    return route.stops
      .map((stopId) => DB.getRecordById('busStops', stopId))
      .filter(Boolean);
  }

  function usage(routeId) {
    return {
      students: DB.query('students', (item) => item.assignedRouteId === routeId).length,
      schedules: DB.query('schedules', (item) => item.routeId === routeId).length,
      trips: DB.query('trips', (item) => item.routeId === routeId).length
    };
  }

  function create(values) {
    return DB.createRecord('routes', {
      routeName: values.routeName,
      description: values.description || '',
      stops: Array.isArray(values.stops) ? values.stops.slice() : [],
      createdAt: new Date().toISOString()
    });
  }

  function update(routeId, changes) {
    return DB.updateRecord('routes', routeId, changes);
  }

  function remove(routeId) {
    const used = usage(routeId);
    if (used.schedules > 0) {
      return { ok: false, error: 'This route is used by ' + used.schedules + ' schedule entries. Cancel or remove them first.' };
    }
    if (used.students > 0) {
      return { ok: false, error: 'This route is assigned to ' + used.students + ' students. Reassign them first.' };
    }
    DB.deleteRecord('routes', routeId);
    return { ok: true };
  }

  function addStop(routeId, stopId) {
    const route = get(routeId);
    if (!route) return { ok: false, error: 'Route not found.' };
    if (!DB.getRecordById('busStops', stopId)) return { ok: false, error: 'Stop not found.' };
    if (route.stops.indexOf(stopId) !== -1) {
      return { ok: false, error: 'That stop is already part of this route.' };
    }
    const stops = route.stops.concat([stopId]);
    DB.updateRecord('routes', routeId, { stops: stops });
    return { ok: true, stops: stops };
  }

  function moveStop(routeId, stopId, direction) {
    const route = get(routeId);
    if (!route) return { ok: false, error: 'Route not found.' };
    const stops = route.stops.slice();
    const index = stops.indexOf(stopId);
    if (index === -1) return { ok: false, error: 'Stop is not part of this route.' };
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= stops.length) return { ok: false, error: 'The stop is already at the end of the route.' };
    stops[index] = stops[target];
    stops[target] = stopId;
    DB.updateRecord('routes', routeId, { stops: stops });
    return { ok: true, stops: stops };
  }

  function removeStop(routeId, stopId) {
    const route = get(routeId);
    if (!route) return { ok: false, error: 'Route not found.' };
    const stops = route.stops.filter((id) => id !== stopId);
    DB.updateRecord('routes', routeId, { stops: stops });

    /* Keep the timetable consistent with the new stop list. */
    DB.query('schedules', (schedule) => schedule.routeId === routeId).forEach((schedule) => {
      const times = Object.assign({}, schedule.stopTimes);
      delete times[stopId];
      DB.updateRecord('schedules', schedule.scheduleId, { stopTimes: times });
    });

    return { ok: true, stops: stops };
  }

  function options(selectedId, includeEmpty) {
    const list = all()
      .map((route) => {
        const selected = route.routeId === selectedId ? ' selected' : '';
        return '<option value="' + Utils.escapeHtml(route.routeId) + '"' + selected + '>' +
          Utils.escapeHtml(route.routeId + ' · ' + route.routeName) +
          '</option>';
      })
      .join('');
    const placeholder = includeEmpty ? '<option value="">' + Utils.escapeHtml(includeEmpty) + '</option>' : '';
    return placeholder + list;
  }

  return {
    all: all,
    get: get,
    name: name,
    stop: stop,
    stopName: stopName,
    stopsOf: stopsOf,
    usage: usage,
    create: create,
    update: update,
    remove: remove,
    addStop: addStop,
    moveStop: moveStop,
    removeStop: removeStop,
    options: options
  };
})();
