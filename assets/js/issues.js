/* ==========================================================================
   UniTransit — issues.js
   Student transportation issue reports and administrator handling.
   ========================================================================== */

const Issues = (function () {
  'use strict';

  const CATEGORIES = [
    'Delay',
    'Crowding',
    'Bus condition',
    'Stop or shelter',
    'Driver conduct',
    'Safety',
    'Other'
  ];

  const STATUSES = ['Open', 'In Review', 'Resolved'];

  const STATUS_TONES = {
    Open: 'warn',
    'In Review': 'info',
    Resolved: 'ok'
  };

  function statusTone(status) {
    return STATUS_TONES[status] || 'slate';
  }

  function all() {
    return DB.getAllRecords('issueReports').slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function get(reportId) {
    return DB.getRecordById('issueReports', reportId);
  }

  function forStudent(studentId) {
    return all().filter((report) => report.submitterId === studentId);
  }

  function openCount() {
    return all().filter((report) => report.status !== 'Resolved').length;
  }

  function submit(values) {
    const submitterId = values.studentId || values.submitterId;
    if (!submitterId) throw new Error('A report needs a submitting student.');

    const createdAt = new Date().toISOString();
    return DB.createRecord('issueReports', {
      category: values.category,
      description: values.description,
      submitterId: submitterId,
      relatedBusId: values.relatedBusId || null,
      relatedRouteId: values.relatedRouteId || null,
      status: 'Open',
      response: '',
      createdAt: createdAt,
      updatedAt: createdAt
    });
  }

  function update(reportId, values) {
    const changes = { updatedAt: new Date().toISOString() };
    if (values.status) changes.status = values.status;
    if (typeof values.response === 'string') changes.response = values.response;
    return DB.updateRecord('issueReports', reportId, changes);
  }

  function submitterName(reportId) {
    const report = get(reportId);
    if (!report) return 'Unknown student';
    const user = DB.getRecordById('users', report.submitterId);
    return user ? user.name : report.submitterId;
  }

  function statusOptions(selectedStatus) {
    return STATUSES.map((status) => {
      const selected = status === selectedStatus ? ' selected' : '';
      return '<option value="' + Utils.escapeHtml(status) + '"' + selected + '>' + Utils.escapeHtml(status) + '</option>';
    }).join('');
  }

  return {
    CATEGORIES: CATEGORIES,
    STATUSES: STATUSES,
    statusTone: statusTone,
    all: all,
    get: get,
    forStudent: forStudent,
    openCount: openCount,
    submit: submit,
    update: update,
    submitterName: submitterName,
    statusOptions: statusOptions
  };
})();
