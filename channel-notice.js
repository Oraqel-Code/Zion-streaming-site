/* The notice across the top of every page while the Zion Media YouTube channel is offline
   (YouTube removed it on 2026-12-24). It also sends the old "watch on YouTube" links to the
   updates page, so nobody lands on a dead channel.

   When the channel is back: delete this file's script tag from each page (or empty this file). */
(function () {
  'use strict';
  var HUB = '/updates/';
  var onHub = /^\/updates\/?$/.test(location.pathname);
  var onLive = /^\/live\/?$/.test(location.pathname);

  // The Zion Media channel only. The music channel (@zionmediamusic) is a different account.
  var dead = document.querySelectorAll('a[href*="youtube.com/@ZionMedia_"]');
  for (var i = 0; i < dead.length; i++) {
    dead[i].setAttribute('href', HUB);
    dead[i].removeAttribute('target');
  }

  if (document.querySelector('.zm-notice')) return;
  var band = document.createElement('div');
  band.className = 'zm-notice';
  band.setAttribute('role', 'region');
  band.setAttribute('aria-label', 'Channel notice');
  // Same words as the banner in the home page's own code: change both together.
  // A page does not get a button that leads to itself.
  band.innerHTML = '<div class="zm-notice__inner"><p><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="2"/><path d="M8 16a5.700 5.700 0 0 1 0-8M16 8a5.700 5.700 0 0 1 0 8M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/></svg>' +
    '<span>Our YouTube channel is offline. Watch us live here.</span></p><div class="zm-notice__go">' +
    (onHub ? '' : '<a class="zm-notice__more" href="' + HUB + '">Channel updates</a> ') +
    (onLive ? '' : '<a class="zm-notice__btn" href="/live/">Watch live <span aria-hidden="true">\u2192</span></a>') +
    '</div></div>';
  var head = document.querySelector('.masthead');
  if (head && head.parentNode) head.parentNode.insertBefore(band, head);
  else document.body.insertBefore(band, document.body.firstChild);
})();
