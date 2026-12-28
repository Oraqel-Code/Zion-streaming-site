/* Shows a one-night notice until its own end time, then hides it. */
(function () {
  'use strict';
  var box = document.querySelector('[data-until]');
  if (!box) return;
  function set() { box.hidden = !(Date.now() < Date.parse(box.getAttribute('data-until'))); }
  set();
  setInterval(set, 30000);
}());
