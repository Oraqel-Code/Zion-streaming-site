/* Live Streams, on the home, shows and live pages. A tap plays the show right here, from our own site at watch.zionstreaming.com.
   Nothing loads from there until someone taps. Without this file each show opens there instead. */
(function () {
  'use strict';
  var box = document.querySelector('[data-past="box"]');
  if (!box) return;
  function q(name) { return box.querySelector('[data-past="' + name + '"]'); }
  var screen = q('screen'), list = q('list'), play = q('play'), all = q('all');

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

  // Phones and tablets start with four shows.
  if (list.children.length > 5) {
    box.classList.add('is-short');
    all.hidden = false;
    all.addEventListener('click', function () {
      box.classList.remove('is-short');
      all.hidden = true;
      list.children[4].querySelector('a').focus({ preventScroll: true });
    });
  }

  play.addEventListener('click', function (e) { if (plain(e)) { e.preventDefault(); show(list.querySelector('a')); } });
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && plain(e)) { e.preventDefault(); show(a); }
  });
})();
