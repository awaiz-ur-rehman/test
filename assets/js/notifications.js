/* ==========================================================================
   UniTransit — notifications.js
   Automatic notifications for service changes, plus the merged feed of
   notifications and administrator announcements a student can see.
   ========================================================================== */

const Notifications = (function () {
  'use strict';

  const TYPE_META = {
    delay: { icon: 'clock', tone: 'delay', label: 'Delay' },
    breakdown: { icon: 'alert', tone: 'breakdown', label: 'Breakdown' },
    service: { icon: 'ban', tone: 'service', label: 'Service' },
    schedule: { icon: 'calendar', tone: 'schedule', label: 'Schedule' },
    route: { icon: 'route', tone: 'route', label: 'Route' },
    trip: { icon: 'bus', tone: 'trip', label: 'Trip' },
    announcement: { icon: 'speaker', tone: 'announcement', label: 'Announcement' }
  };

  function meta(type) {
    return TYPE_META[type] || { icon: 'bell', tone: 'service', label: 'Notice' };
  }

  function raise(values) {
    return DB.createRecord('notifications', {
      type: values.type,
      title: values.title,
      message: values.message,
      targetType: values.targetType || 'route',
      targetRouteId: values.targetRouteId || null,
      createdAt: new Date().toISOString()
    });
  }

  function visibleToRoute(record, routeId) {
    if (record.targetType === 'all') return true;
    return Boolean(routeId) && record.targetRouteId === routeId;
  }

  function feedForStudent(student) {
    const routeId = student ? student.assignedRouteId : null;

    const notices = DB.getAllRecords('notifications')
      .filter((item) => visibleToRoute(item, routeId))
      .map((item) => {
        const typeMeta = meta(item.type);
        return {
          id: item.notificationId,
          kind: 'notification',
          type: item.type,
          icon: typeMeta.icon,
          tone: typeMeta.tone,
          label: typeMeta.label,
          title: item.title,
          message: item.message,
          createdAt: item.createdAt
        };
      });

    const announcements = DB.getAllRecords('announcements')
      .filter((item) => visibleToRoute(item, routeId))
      .map((item) => {
        const typeMeta = meta('announcement');
        return {
          id: item.announcementId,
          kind: 'announcement',
          type: 'announcement',
          icon: typeMeta.icon,
          tone: typeMeta.tone,
          label: typeMeta.label,
          title: item.title,
          message: item.message,
          createdAt: item.createdAt
        };
      });

    return notices.concat(announcements).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function recent(limit) {
    return DB.getAllRecords('notifications')
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit || 5);
  }

  /* Triggered whenever a bus status moves to Delayed, Breakdown or
     Not in Service. */
  function busStatusChanged(bus, previousStatus) {
    if (!bus) return null;
    const typeByStatus = {
      Delayed: 'delay',
      Breakdown: 'breakdown',
      'Not in Service': 'service'
    };
    const type = typeByStatus[bus.busStatus];
    if (!type || bus.busStatus === previousStatus) return null;

    const route = Buses.routeFor(bus.busId);
    const routeName = route ? route.routeName : 'its route';
    const messages = {
      delay: 'Bus ' + bus.busNumber + ' on ' + routeName + ' is now running late.',
      breakdown:
        'Bus ' + bus.busNumber + ' has reported a breakdown on ' + routeName +
        '. Expect delays while a replacement is arranged.',
      'Not in Service':
        'Bus ' + bus.busNumber + ' is no longer accepting passengers on ' + routeName + '.'
    };

    return raise({
      type: type,
      title: 'Bus ' + bus.busNumber + ' · ' + bus.busStatus,
      message: messages[bus.busStatus],
      targetType: route ? 'route' : 'all',
      targetRouteId: route ? route.routeId : null
    });
  }

  function routeUpdated(route, summary) {
    if (!route) return null;
    return raise({
      type: 'route',
      title: 'Route updated · ' + route.routeName,
      message: summary || 'The stops or details of ' + route.routeName + ' have been updated.',
      targetType: 'route',
      targetRouteId: route.routeId
    });
  }

  function scheduleChanged(schedule, kind, detail) {
    if (!schedule) return null;
    const route = Routes.get(schedule.routeId);
    const routeName = route ? route.routeName : 'the route';
    const isCancelled = kind === 'cancelled';

    return raise({
      type: 'schedule',
      title: (isCancelled ? 'Trip cancelled · ' : 'Schedule changed · ') + routeName,
      message: isCancelled
        ? 'The ' + Utils.to12Hour(schedule.departureTime) + ' departure on ' + routeName +
          ' has been cancelled. ' + (detail || '')
        : 'The ' + Utils.to12Hour(schedule.departureTime) + ' departure on ' + routeName +
          ' has been updated. ' + (detail || ''),
      targetType: 'route',
      targetRouteId: schedule.routeId
    });
  }

  function tripCancelled(schedule) {
    if (!schedule) return null;
    const route = Routes.get(schedule.routeId);
    return raise({
      type: 'trip',
      title: 'Trip cancelled · ' + (route ? route.routeName : 'route'),
      message: 'Today\'s ' + Utils.to12Hour(schedule.departureTime) +
        ' trip will not run. Please use the next scheduled departure.',
      targetType: 'route',
      targetRouteId: schedule.routeId
    });
  }

  return {
    TYPE_META: TYPE_META,
    meta: meta,
    raise: raise,
    feedForStudent: feedForStudent,
    recent: recent,
    visibleToRoute: visibleToRoute,
    busStatusChanged: busStatusChanged,
    routeUpdated: routeUpdated,
    scheduleChanged: scheduleChanged,
    tripCancelled: tripCancelled
  };
})();
