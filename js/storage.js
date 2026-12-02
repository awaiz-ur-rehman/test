/* ==========================================================================
   UniTransit — storage.js
   Data access layer built on browser Local Storage.

   Every collection is stored inside one JSON document so that related
   records are always written together. The public functions mirror the
   data access API required by the project brief:
     loadData / saveData / createRecord / getRecordById
     getAllRecords / updateRecord / deleteRecord
   ========================================================================== */

const DB = (function () {
  'use strict';

  const DB_KEY = 'unitransit.db.v1';
  const SESSION_KEY = 'unitransit.session.v1';

  const PRIMARY_KEYS = {
    users: 'userId',
    students: 'studentId',
    drivers: 'staffId',
    administrators: 'adminId',
    buses: 'busId',
    routes: 'routeId',
    busStops: 'stopId',
    schedules: 'scheduleId',
    trips: 'tripId',
    stopCheckIns: 'checkInId',
    notifications: 'notificationId',
    announcements: 'announcementId',
    issueReports: 'reportId'
  };

  const ID_PREFIX = {
    buses: 'B-',
    routes: 'R-',
    busStops: 'S-',
    schedules: 'SCH-',
    trips: 'T-',
    stopCheckIns: 'C-',
    notifications: 'N-',
    announcements: 'ANN-',
    issueReports: 'IR-'
  };

  let cache = null;

  /* ---------- raw document ---------- */

  function readDocument() {
    try {
      const raw = window.localStorage.getItem(DB_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (error) {
      console.error('[UniTransit] The stored data could not be read.', error);
      return null;
    }
  }

  function loadData(force) {
    if (!cache || force) cache = readDocument();
    return cache;
  }

  function saveData(nextDocument) {
    cache = nextDocument;
    try {
      window.localStorage.setItem(DB_KEY, JSON.stringify(nextDocument));
    } catch (error) {
      console.error('[UniTransit] Saving to Local Storage failed.', error);
      throw error;
    }
    return cache;
  }

  function hasData() {
    return Boolean(loadData(true));
  }

  function initData(seedDocument) {
    const document = seedDocument;
    document.meta = document.meta || {};
    document.meta.seededAt = new Date().toISOString();
    return saveData(document);
  }

  function resetData() {
    window.localStorage.removeItem(DB_KEY);
    cache = null;
  }

  function reload() {
    return loadData(true);
  }

  /* ---------- record helpers ---------- */

  function collection(documentSource, name) {
    const document = documentSource || loadData();
    if (!document) return [];
    if (!Array.isArray(document[name])) document[name] = [];
    return document[name];
  }

  function idKey(name) {
    return PRIMARY_KEYS[name] || 'id';
  }

  function getAllRecords(name) {
    return collection(loadData(), name).slice();
  }

  function getRecordById(name, id) {
    if (!id) return null;
    const key = idKey(name);
    return collection(loadData(), name).find((record) => record[key] === id) || null;
  }

  function query(name, predicate) {
    return collection(loadData(), name).filter(predicate);
  }

  function nextId(name) {
    const prefix = ID_PREFIX[name] || 'ID-';
    const key = idKey(name);
    const records = collection(loadData(), name);
    let highest = 0;

    records.forEach((record) => {
      const value = String(record[key] || '');
      if (!value.startsWith(prefix)) return;
      const numeric = parseInt(value.slice(prefix.length), 10);
      if (!Number.isNaN(numeric) && numeric > highest) highest = numeric;
    });

    return prefix + String(highest + 1).padStart(3, '0');
  }

  function createRecord(name, record) {
    const document = loadData();
    if (!document) throw new Error('The UniTransit data store has not been initialised.');

    const key = idKey(name);
    const next = record;
    if (!next[key]) next[key] = nextId(name);

    const records = collection(document, name);
    if (records.some((item) => item[key] === next[key])) {
      throw new Error('A record with the ID ' + next[key] + ' already exists.');
    }

    records.push(next);
    saveData(document);
    return next;
  }

  function updateRecord(name, id, changes) {
    const document = loadData();
    const key = idKey(name);
    const records = collection(document, name);
    const index = records.findIndex((item) => item[key] === id);
    if (index === -1) return null;

    records[index] = Object.assign({}, records[index], changes);
    saveData(document);
    return records[index];
  }

  function deleteRecord(name, id) {
    const document = loadData();
    const key = idKey(name);
    const records = collection(document, name);
    const index = records.findIndex((item) => item[key] === id);
    if (index === -1) return false;
    records.splice(index, 1);
    saveData(document);
    return true;
  }

  /* ---------- session ---------- */

  function getSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function setSession(session) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    window.localStorage.removeItem(SESSION_KEY);
  }

  return {
    DB_KEY: DB_KEY,
    SESSION_KEY: SESSION_KEY,
    PRIMARY_KEYS: PRIMARY_KEYS,
    loadData: loadData,
    saveData: saveData,
    hasData: hasData,
    initData: initData,
    resetData: resetData,
    reload: reload,
    getAllRecords: getAllRecords,
    getRecordById: getRecordById,
    query: query,
    createRecord: createRecord,
    updateRecord: updateRecord,
    deleteRecord: deleteRecord,
    nextId: nextId,
    getSession: getSession,
    setSession: setSession,
    clearSession: clearSession
  };
})();

/* Names required by the project brief, available to every page. */
function loadData(force) {
  return DB.loadData(force);
}

function saveData(document) {
  return DB.saveData(document);
}

function getAllRecords(collection) {
  return DB.getAllRecords(collection);
}

function getRecordById(collection, id) {
  return DB.getRecordById(collection, id);
}

function createRecord(collection, record) {
  return DB.createRecord(collection, record);
}

function updateRecord(collection, id, changes) {
  return DB.updateRecord(collection, id, changes);
}

function deleteRecord(collection, id) {
  return DB.deleteRecord(collection, id);
}
