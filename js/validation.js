/* ==========================================================================
   UniTransit — validation.js
   Shared form reading, field-level error rendering and input rules.
   ========================================================================== */

const Validation = (function () {
  'use strict';

  const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

  function formData(form) {
    const data = {};
    Array.from(form.elements).forEach((element) => {
      const name = element.name;
      if (!name) return;

      if (element.type === 'checkbox') {
        if (element.dataset.multi === 'true') {
          if (!Array.isArray(data[name])) data[name] = [];
          if (element.checked) data[name].push(element.value);
          return;
        }
        data[name] = element.checked;
        return;
      }

      if (element.type === 'radio') {
        if (element.checked) data[name] = element.value;
        return;
      }

      data[name] = typeof element.value === 'string' ? element.value.trim() : element.value;
    });
    return data;
  }

  function clearErrors(form) {
    form.querySelectorAll('.field.has-error').forEach((field) => field.classList.remove('has-error'));
    form.querySelectorAll('[data-error-for]').forEach((slot) => {
      slot.textContent = '';
    });
    form.querySelectorAll('.stop-time-row.has-error').forEach((row) => row.classList.remove('has-error'));
    const alertBox = form.querySelector('.form-alert');
    if (alertBox) alertBox.remove();
  }

  function showErrors(form, errors) {
    clearErrors(form);
    let firstField = null;

    Object.keys(errors || {}).forEach((name) => {
      const message = errors[name];
      const slot = form.querySelector('[data-error-for="' + name + '"]');
      if (slot) {
        slot.textContent = message;
        const field = slot.closest('.field') || slot.closest('.stop-time-row');
        if (field) field.classList.add('has-error');
      }
      const input = form.elements[name];
      if (input && input.focus && !firstField) firstField = input;
    });

    if (firstField) firstField.focus();
  }

  function showAlert(form, message, tone, title) {
    const previous = form.querySelector('.form-alert');
    if (previous) previous.remove();

    const box = document.createElement('div');
    box.className = 'alert alert--' + (tone || 'danger') + ' form-alert';
    box.innerHTML = UI.icon('alert') + '<div><div class="alert-title">' +
      Utils.escapeHtml(title || 'Please check the form') + '</div>' + Utils.escapeHtml(message) + '</div>';
    form.insertBefore(box, form.firstChild);
  }

  function required(value, label) {
    return String(value == null ? '' : value).trim() ? null : label + ' is required.';
  }

  function maxLength(value, length, label) {
    return String(value || '').length <= length ? null : label + ' must be ' + length + ' characters or fewer.';
  }

  function minLength(value, length, label) {
    return String(value || '').length >= length ? null : label + ' must be at least ' + length + ' characters.';
  }

  function isTime(value) {
    return TIME_PATTERN.test(String(value || ''));
  }

  function isPhone(value) {
    return /^[0-9+\-\s()]{7,18}$/.test(String(value || ''));
  }

  function isPositiveInteger(value) {
    return /^\d+$/.test(String(value || '')) && Number(value) > 0;
  }

  function collect(errors) {
    return Object.keys(errors).reduce((map, key) => {
      if (errors[key]) map[key] = errors[key];
      return map;
    }, {});
  }

  return {
    TIME_PATTERN: TIME_PATTERN,
    formData: formData,
    clearErrors: clearErrors,
    showErrors: showErrors,
    showAlert: showAlert,
    required: required,
    maxLength: maxLength,
    minLength: minLength,
    isTime: isTime,
    isPhone: isPhone,
    isPositiveInteger: isPositiveInteger,
    collect: collect
  };
})();
