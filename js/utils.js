/* ==========================================================================
   UniTransit — utils.js
   Small, dependency-free helpers shared by every module.
   ========================================================================== */

const Utils = (function () {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DAY_LABELS = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
    Sun: 'Sunday'
  };
  const JS_DAY_TO_KEY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    return String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  /* ---------- demo-grade password hashing ----------
     This is a Local Storage academic simulation: the hash below protects
     passwords from being stored in plain text, but it is not a substitute
     for server-side hashing with a slow KDF. */

  function hashPassword(password, salt) {
    const input = String(salt) + '::' + String(password);
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    for (let i = 0; i < input.length; i += 1) {
      const code = input.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 16777619);
      h2 = Math.imul(h2 ^ code, 2246822519);
      h2 ^= h2 >>> 13;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  function createPasswordHash(password) {
    const salt = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    return salt + '$' + hashPassword(password, salt);
  }

  function verifyPassword(password, stored) {
    const parts = String(stored || '').split('$');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
    return hashPassword(password, parts[0]) === parts[1];
  }

  /* ---------- dates ---------- */

  function dayKey(date) {
    return JS_DAY_TO_KEY[(date || new Date()).getDay()];
  }

  function dayLabel(key) {
    return DAY_LABELS[key] || key;
  }

  function dateKey(date) {
    const value = date || new Date();
    return value.getFullYear() + '-' + pad2(value.getMonth() + 1) + '-' + pad2(value.getDate());
  }

  function addDays(date, amount) {
    const next = new Date(date.getTime());
    next.setDate(next.getDate() + amount);
    return next;
  }

  function nowMinutes() {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }

  function isoAt(dateKeyString, minutes) {
    const parts = String(dateKeyString).split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
    date.setMinutes(minutes);
    return date.toISOString();
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear();
  }

  function to12Hour(hhmm) {
    if (!hhmm || typeof hhmm !== 'string' || hhmm.indexOf(':') === -1) return '—';
    const parts = hhmm.split(':').map(Number);
    const hours = parts[0];
    const minutes = parts[1];
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return '—';
    const suffix = hours >= 12 ? 'PM' : 'AM';
    const display = hours % 12 === 0 ? 12 : hours % 12;
    return display + ':' + pad2(minutes) + ' ' + suffix;
  }

  function formatDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return (
      date.getDate() +
      ' ' +
      MONTHS[date.getMonth()] +
      ', ' +
      to12Hour(pad2(date.getHours()) + ':' + pad2(date.getMinutes()))
    );
  }

  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return to12Hour(pad2(date.getHours()) + ':' + pad2(date.getMinutes()));
  }

  function relativeTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const diff = Date.now() - date.getTime();
    if (diff < 0) {
      const ahead = Math.round(-diff / 60000);
      if (ahead <= 1) return 'in a moment';
      if (ahead < 60) return 'in ' + ahead + ' min';
      return 'in ' + Math.round(ahead / 60) + ' h';
    }
    if (diff < 45000) return 'just now';
    const minutes = Math.round(diff / 60000);
    if (minutes < 60) return minutes + ' min ago';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + ' h ago';
    const days = Math.round(hours / 24);
    if (days < 7) return days + ' d ago';
    return formatDate(value);
  }

  function formatDuration(minutes) {
    const value = Math.round(Number(minutes) || 0);
    if (value === 0) return 'On schedule';
    const sign = value > 0 ? '+' : '−';
    const absolute = Math.abs(value);
    if (absolute < 60) return sign + absolute + ' min';
    const hours = Math.floor(absolute / 60);
    const rest = absolute % 60;
    return sign + hours + ' h' + (rest ? ' ' + rest + ' min' : '');
  }

  function formatDays(days) {
    const list = Array.isArray(days) ? days.filter((day) => DAY_KEYS.indexOf(day) !== -1) : [];
    if (!list.length) return 'No days selected';
    if (list.length === 7) return 'Every day';
    const ordered = DAY_KEYS.filter((day) => list.indexOf(day) !== -1);
    if (ordered.join(',') === 'Mon,Tue,Wed,Thu,Fri') return 'Weekdays';
    if (ordered.join(',') === 'Mon,Tue,Wed,Thu,Fri,Sat') return 'Mon – Sat';
    if (ordered.join(',') === 'Sat,Sun') return 'Weekends';
    return ordered.map((day) => DAY_LABELS[day].slice(0, 3)).join(', ');
  }

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function roundTo(value, step) {
    const size = step || 1;
    return Math.round(value / size) * size;
  }

  function debounce(fn, wait) {
    let timer = null;
    return function debounced() {
      const args = arguments;
      const context = this;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fn.apply(context, args), wait || 200);
    };
  }

  function parseTimeToMinutes(value) {
    if (!value || String(value).indexOf(':') === -1) return null;
    const parts = String(value).split(':').map(Number);
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
    if (parts[0] < 0 || parts[0] > 23 || parts[1] < 0 || parts[1] > 59) return null;
    return parts[0] * 60 + parts[1];
  }

  function pluralize(count, singular, plural) {
    return count === 1 ? singular : plural || singular + 's';
  }

  return {
    MONTHS: MONTHS,
    DAY_KEYS: DAY_KEYS,
    DAY_LABELS: DAY_LABELS,
    escapeHtml: escapeHtml,
    initials: initials,
    pad2: pad2,
    hashPassword: hashPassword,
    createPasswordHash: createPasswordHash,
    verifyPassword: verifyPassword,
    dayKey: dayKey,
    dayLabel: dayLabel,
    dateKey: dateKey,
    addDays: addDays,
    nowMinutes: nowMinutes,
    isoAt: isoAt,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    formatTime: formatTime,
    to12Hour: to12Hour,
    relativeTime: relativeTime,
    formatDuration: formatDuration,
    formatDays: formatDays,
    clamp: clamp,
    roundTo: roundTo,
    debounce: debounce,
    parseTimeToMinutes: parseTimeToMinutes,
    pluralize: pluralize
  };
})();
