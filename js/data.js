/* ==========================================================================
   UniTransit — data.js
   Demo dataset and one-time initialisation.

   Seeded schedule times are anchored to the moment the data is created so
   that the demo always contains a bus that is currently on the road.
   Existing data is never overwritten: seeding only happens when the
   store is empty, or when an administrator explicitly resets the demo.
   ========================================================================== */

const Data = (function () {
  'use strict';

  const VERSION = 1;

  const DEMO_PASSWORDS = {
    student: 'student123',
    driver: 'driver123',
    admin: 'admin123'
  };

  function bootstrap() {
    if (!DB.hasData()) {
      DB.initData(build());
    } else {
      DB.loadData(true);
    }
    return DB.loadData();
  }

  function reset() {
    DB.clearSession();
    DB.resetData();
    DB.initData(build());
    return DB.loadData();
  }

  function build() {
    const now = new Date();
    const today = Utils.dateKey(now);
    const yesterday = Utils.dateKey(Utils.addDays(now, -1));
    const twoDaysAgo = Utils.dateKey(Utils.addDays(now, -2));
    const nowMin = Utils.nowMinutes();

    const createdAt = now.toISOString();
    const minutesAgo = (amount) => new Date(Date.now() - amount * 60000).toISOString();
    const clockOffset = (offset) => ETA.toClock(nowMin + offset);

    /* ---------- stops ---------- */

    const busStops = [
      { stopId: 'S-01', stopName: 'Main Gate', locationDescription: 'Main entrance, University Road' },
      { stopId: 'S-02', stopName: 'Library Chowk', locationDescription: 'Central library roundabout' },
      { stopId: 'S-03', stopName: 'Hostel Block A', locationDescription: 'Boys hostel, Block A gate' },
      { stopId: 'S-04', stopName: 'Engineering Block', locationDescription: 'SEECS building, east wing' },
      { stopId: 'S-05', stopName: 'City Centre', locationDescription: 'Blue Area, Jinnah Avenue' },
      { stopId: 'S-06', stopName: 'Railway Colony', locationDescription: 'Railway Colony main road' },
      { stopId: 'S-07', stopName: 'Girls Hostel', locationDescription: 'Girls hostel main gate' },
      { stopId: 'S-08', stopName: 'Sports Complex', locationDescription: 'Ground and gym entrance' },
      { stopId: 'S-09', stopName: 'Medical Centre', locationDescription: 'Campus health centre' },
      { stopId: 'S-10', stopName: 'North Campus Gate', locationDescription: 'North campus, Gate 2' }
    ];

    /* ---------- routes ---------- */

    const routes = [
      {
        routeId: 'R-01',
        routeName: 'Main Campus Loop',
        description: 'Morning and evening loop that links the main gate with the academic blocks.',
        stops: ['S-01', 'S-04', 'S-02', 'S-08', 'S-10'],
        createdAt: createdAt
      },
      {
        routeId: 'R-02',
        routeName: 'City Centre Express',
        description: 'Direct service between the city centre and the central campus.',
        stops: ['S-05', 'S-06', 'S-01', 'S-02', 'S-09'],
        createdAt: createdAt
      },
      {
        routeId: 'R-03',
        routeName: 'Hostel Shuttle',
        description: 'Shuttle connecting both hostels with the academic blocks.',
        stops: ['S-07', 'S-03', 'S-09', 'S-02', 'S-04'],
        createdAt: createdAt
      }
    ];

    /* ---------- users ---------- */

    function user(userId, name, role, password) {
      return {
        userId: userId,
        name: name,
        role: role,
        passwordHash: Utils.createPasswordHash(password),
        isActive: true,
        createdAt: createdAt
      };
    }

    const users = [
      user('A-001', 'Sana Iqbal', 'admin', DEMO_PASSWORDS.admin),
      user('25F-6503', 'Usman Habib', 'student', DEMO_PASSWORDS.student),
      user('25F-3037', 'Awaiz Ur Rehman', 'student', DEMO_PASSWORDS.student),
      user('25F-4112', 'Hira Nadeem', 'student', DEMO_PASSWORDS.student),
      user('25F-7788', 'Bilal Ahmed', 'student', DEMO_PASSWORDS.student),
      user('25F-9900', 'Zara Sheikh', 'student', DEMO_PASSWORDS.student),
      user('D-101', 'Rashid Mehmood', 'driver', DEMO_PASSWORDS.driver),
      user('D-102', 'Imran Qureshi', 'driver', DEMO_PASSWORDS.driver),
      user('D-103', 'Faisal Khan', 'driver', DEMO_PASSWORDS.driver)
    ];

    const deactivated = users.find((item) => item.userId === '25F-9900');
    deactivated.isActive = false;

    const students = [
      { studentId: '25F-6503', userId: '25F-6503', assignedRouteId: 'R-02', createdAt: createdAt },
      { studentId: '25F-3037', userId: '25F-3037', assignedRouteId: 'R-01', createdAt: createdAt },
      { studentId: '25F-4112', userId: '25F-4112', assignedRouteId: 'R-01', createdAt: createdAt },
      { studentId: '25F-7788', userId: '25F-7788', assignedRouteId: 'R-03', createdAt: createdAt },
      { studentId: '25F-9900', userId: '25F-9900', assignedRouteId: 'R-03', createdAt: createdAt }
    ];

    const drivers = [
      {
        staffId: 'D-101',
        userId: 'D-101',
        contactNumber: '0300 1234567',
        assignedBusId: 'B-01',
        createdAt: createdAt
      },
      {
        staffId: 'D-102',
        userId: 'D-102',
        contactNumber: '0301 7654321',
        assignedBusId: 'B-02',
        createdAt: createdAt
      },
      {
        staffId: 'D-103',
        userId: 'D-103',
        contactNumber: '0333 4455667',
        assignedBusId: 'B-03',
        createdAt: createdAt
      }
    ];

    const administrators = [{ adminId: 'A-001', userId: 'A-001', createdAt: createdAt }];

    /* ---------- schedules ---------- */

    const firstDeparture = clockOffset(-5);
    const liveDeparture = clockOffset(-18);
    const hostelDeparture = clockOffset(45);

    function stopTimesFor(routeId, departure, gaps) {
      const route = routes.find((item) => item.routeId === routeId);
      const times = {};
      route.stops.forEach((stopId, index) => {
        times[stopId] = ETA.addMinutes(departure, gaps[index] || 0);
      });
      return times;
    }

    const schedules = [
      {
        scheduleId: 'SCH-01',
        routeId: 'R-01',
        busId: 'B-01',
        driverId: 'D-101',
        operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        departureTime: firstDeparture,
        stopTimes: stopTimesFor('R-01', firstDeparture, [0, 8, 15, 23, 30]),
        isCancelled: false,
        createdAt: createdAt
      },
      {
        scheduleId: 'SCH-02',
        routeId: 'R-02',
        busId: 'B-02',
        driverId: 'D-102',
        operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        departureTime: liveDeparture,
        stopTimes: stopTimesFor('R-02', liveDeparture, [0, 9, 18, 27, 36]),
        isCancelled: false,
        createdAt: createdAt
      },
      {
        scheduleId: 'SCH-03',
        routeId: 'R-03',
        busId: 'B-03',
        driverId: 'D-103',
        operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        departureTime: hostelDeparture,
        stopTimes: stopTimesFor('R-03', hostelDeparture, [0, 7, 14, 22, 31]),
        isCancelled: false,
        createdAt: createdAt
      },
      {
        scheduleId: 'SCH-04',
        routeId: 'R-01',
        busId: 'B-01',
        driverId: 'D-101',
        operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        departureTime: '07:30',
        stopTimes: stopTimesFor('R-01', '07:30', [0, 8, 16, 24, 32]),
        isCancelled: false,
        createdAt: createdAt
      },
      {
        scheduleId: 'SCH-05',
        routeId: 'R-02',
        busId: 'B-02',
        driverId: 'D-102',
        operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        departureTime: '17:00',
        stopTimes: stopTimesFor('R-02', '17:00', [0, 9, 18, 27, 36]),
        isCancelled: false,
        createdAt: createdAt
      }
    ];

    /* ---------- buses ---------- */

    const arrivalOne = minutesAgo(13);
    const arrivalTwo = minutesAgo(3);
    const scheduleTwo = schedules.find((item) => item.scheduleId === 'SCH-02');
    const delayOne = ETA.delayFor(scheduleTwo.stopTimes['S-05'], arrivalOne);
    const delayTwo = ETA.delayFor(scheduleTwo.stopTimes['S-06'], arrivalTwo);

    const buses = [
      {
        busId: 'B-01',
        busNumber: 'UT-14',
        registrationNumber: 'LEB-4821',
        capacity: 52,
        isActive: true,
        busStatus: 'On Time',
        occupancyLevel: null,
        lastReportedStopId: null,
        lastUpdateTime: null,
        createdAt: createdAt
      },
      {
        busId: 'B-02',
        busNumber: 'UT-27',
        registrationNumber: 'LEB-5109',
        capacity: 40,
        isActive: true,
        busStatus: 'Delayed',
        occupancyLevel: 'High',
        lastReportedStopId: 'S-06',
        lastUpdateTime: arrivalTwo,
        createdAt: createdAt
      },
      {
        busId: 'B-03',
        busNumber: 'UT-33',
        registrationNumber: 'LEB-3374',
        capacity: 32,
        isActive: true,
        busStatus: 'On Time',
        occupancyLevel: null,
        lastReportedStopId: null,
        lastUpdateTime: null,
        createdAt: createdAt
      },
      {
        busId: 'B-04',
        busNumber: 'UT-08',
        registrationNumber: 'LEB-2210',
        capacity: 44,
        isActive: false,
        busStatus: 'Not in Service',
        occupancyLevel: null,
        lastReportedStopId: null,
        lastUpdateTime: null,
        createdAt: createdAt
      }
    ];

    /* ---------- trips & check-ins ---------- */

    const liveStart = new Date(Date.now() - 16 * 60000).toISOString();

    const trips = [
      {
        tripId: 'T-001',
        scheduleId: 'SCH-02',
        routeId: 'R-02',
        busId: 'B-02',
        driverId: 'D-102',
        tripDate: today,
        tripState: 'Delayed / Disrupted',
        startTime: liveStart,
        endTime: null,
        currentDelay: delayTwo,
        createdAt: createdAt
      },
      {
        tripId: 'T-002',
        scheduleId: 'SCH-01',
        routeId: 'R-01',
        busId: 'B-01',
        driverId: 'D-101',
        tripDate: yesterday,
        tripState: 'Completed',
        startTime: Utils.isoAt(yesterday, 7 * 60 + 32),
        endTime: Utils.isoAt(yesterday, 8 * 60 + 12),
        currentDelay: 4,
        createdAt: createdAt
      },
      {
        tripId: 'T-003',
        scheduleId: 'SCH-03',
        routeId: 'R-03',
        busId: 'B-03',
        driverId: 'D-103',
        tripDate: yesterday,
        tripState: 'Completed',
        startTime: Utils.isoAt(yesterday, 9 * 60 + 2),
        endTime: Utils.isoAt(yesterday, 9 * 60 + 48),
        currentDelay: 0,
        createdAt: createdAt
      },
      {
        tripId: 'T-004',
        scheduleId: 'SCH-01',
        routeId: 'R-01',
        busId: 'B-01',
        driverId: 'D-101',
        tripDate: twoDaysAgo,
        tripState: 'Completed',
        startTime: Utils.isoAt(twoDaysAgo, 7 * 60 + 30),
        endTime: Utils.isoAt(twoDaysAgo, 8 * 60 + 5),
        currentDelay: 2,
        createdAt: createdAt
      }
    ];

    const stopCheckIns = [
      {
        checkInId: 'C-001',
        tripId: 'T-001',
        stopId: 'S-05',
        arrivalTime: arrivalOne,
        currentDelay: delayOne,
        busStatus: 'Delayed',
        occupancyLevel: 'High',
        createdAt: arrivalOne
      },
      {
        checkInId: 'C-002',
        tripId: 'T-001',
        stopId: 'S-06',
        arrivalTime: arrivalTwo,
        currentDelay: delayTwo,
        busStatus: 'Delayed',
        occupancyLevel: 'High',
        createdAt: arrivalTwo
      }
    ];

    /* ---------- notifications ---------- */

    const notifications = [
      {
        notificationId: 'N-001',
        type: 'delay',
        title: 'Bus UT-27 is running late',
        message:
          'The City Centre Express is about 6 minutes behind schedule. The next stop is Main Gate.',
        targetType: 'route',
        targetRouteId: 'R-02',
        createdAt: minutesAgo(12)
      },
      {
        notificationId: 'N-002',
        type: 'schedule',
        title: 'Morning departure updated',
        message:
          'The 07:30 Main Campus Loop departure now leaves two minutes earlier from Main Gate.',
        targetType: 'route',
        targetRouteId: 'R-01',
        createdAt: minutesAgo(150)
      },
      {
        notificationId: 'N-003',
        type: 'service',
        title: 'Bus UT-08 withdrawn from service',
        message: 'UT-08 is not in service today. The spare bus is covering the Hostel Shuttle.',
        targetType: 'all',
        targetRouteId: null,
        createdAt: minutesAgo(60 * 20)
      }
    ];

    const announcements = [
      {
        announcementId: 'ANN-001',
        title: 'Extra evening service during mid-term week',
        message:
          'An additional City Centre Express departure will run at 18:30 from Monday to Thursday this week.',
        targetType: 'all',
        targetRouteId: null,
        createdBy: 'A-001',
        createdAt: minutesAgo(60 * 26)
      },
      {
        announcementId: 'ANN-002',
        title: 'Hostel Shuttle stop change',
        message:
          'The Hostel Shuttle now stops at the Medical Centre before Library Chowk. Please check the updated timetable.',
        targetType: 'route',
        targetRouteId: 'R-03',
        createdBy: 'A-001',
        createdAt: minutesAgo(60 * 72)
      }
    ];

    /* ---------- issue reports ---------- */

    const issueReports = [
      {
        reportId: 'IR-001',
        category: 'Delay',
        description:
          'The City Centre Express did not arrive at the Main Gate for almost twenty minutes and no announcement was made.',
        submitterId: '25F-6503',
        relatedBusId: 'B-02',
        relatedRouteId: 'R-02',
        status: 'Open',
        response: '',
        createdAt: minutesAgo(60 * 30),
        updatedAt: minutesAgo(60 * 30)
      },
      {
        reportId: 'IR-002',
        category: 'Crowding',
        description:
          'The Main Campus Loop bus is completely full by the time it reaches Library Chowk. Students are left behind at the stop.',
        submitterId: '25F-3037',
        relatedBusId: 'B-01',
        relatedRouteId: 'R-01',
        status: 'In Review',
        response: 'Thank you for reporting this. We are reviewing capacity on the morning express.',
        createdAt: minutesAgo(60 * 20),
        updatedAt: minutesAgo(60 * 6)
      },
      {
        reportId: 'IR-003',
        category: 'Stop or shelter',
        description:
          'The shelter at Library Chowk has broken seating and no lighting in the evening.',
        submitterId: '25F-4112',
        relatedBusId: null,
        relatedRouteId: 'R-01',
        status: 'Resolved',
        response: 'Maintenance repaired the seating and replaced the light on Tuesday.',
        createdAt: minutesAgo(60 * 96),
        updatedAt: minutesAgo(60 * 40)
      }
    ];

    return {
      meta: { version: VERSION, seededAt: createdAt },
      users: users,
      students: students,
      drivers: drivers,
      administrators: administrators,
      buses: buses,
      routes: routes,
      busStops: busStops,
      schedules: schedules,
      trips: trips,
      stopCheckIns: stopCheckIns,
      notifications: notifications,
      announcements: announcements,
      issueReports: issueReports
    };
  }

  return {
    VERSION: VERSION,
    DEMO_PASSWORDS: DEMO_PASSWORDS,
    bootstrap: bootstrap,
    build: build,
    reset: reset
  };
})();
