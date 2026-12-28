/* Past live shows on the live page. A tap plays the show right here, from our own site at watch.zionstreaming.com.
   Nothing loads from there until someone taps. Without this file each show opens on Rumble instead. */
(function () {
  'use strict';
  var box = document.getElementById('past');
  if (!box) return;
  function q(name) { return box.querySelector('[data-past="' + name + '"]'); }
  var screen = q('screen'), list = q('list'), play = q('play');

  function show(a) {
    var words = a.querySelectorAll('span > *');
    var frame = document.createElement('iframe');
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.src = 'https://watch.zionstreaming.com/videos/embed/' + a.getAttribute('data-play') + '?autoplay=1&title=0&warningTitle=0&peertubeLink=0&p2p=0';
    frame.title = words[0].textContent;
    screen.textContent = '';
    screen.appendChild(frame);
    q('name').textContent = words[0].textContent;
    q('when').textContent = words[1].textContent + ', ' + words[2].textContent;
    list.querySelector('[aria-current]').removeAttribute('aria-current');
    a.setAttribute('aria-current', 'true');
    var top = screen.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) screen.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    frame.focus({ preventScroll: true });
  }
  function plain(e) { return !(e.ctrlKey || e.metaKey || e.shiftKey || e.button); }
  // A Rumble id (v7...) means our own copy is not up yet, so the link opens the show on Rumble.
  function ours(a) { return !/^v7[a-z0-9]{4,6}$/.test(a.getAttribute('data-play')); }

  play.addEventListener('click', function (e) { var a = list.querySelector('a'); if (plain(e) && ours(a)) { e.preventDefault(); show(a); } });
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && plain(e) && ours(a)) { e.preventDefault(); show(a); }
  });
})();
