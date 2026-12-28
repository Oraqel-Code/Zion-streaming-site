/* Past live shows on the live page. Choosing a show puts it on the big screen, played by our Rumble channel.
   Rumble's player starts only from its own play button. Without this file each show opens on Rumble instead. */
(function () {
  'use strict';
  var box = document.getElementById('past');
  if (!box) return;
  function q(name) { return box.querySelector('[data-past="' + name + '"]'); }
  var screen = q('screen'), list = q('list');

  list.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (!a.hasAttribute('aria-current')) {
      var words = a.querySelectorAll('span > *');
      var frame = screen.querySelector('iframe').cloneNode(false);
      frame.removeAttribute('loading');
      frame.src = 'https://rumble.com/embed/' + a.getAttribute('data-play') + '/';
      frame.title = words[0].textContent;
      screen.textContent = '';
      screen.appendChild(frame);
      q('name').textContent = words[0].textContent;
      q('when').textContent = words[1].textContent + ', ' + words[2].textContent;
      list.querySelector('[aria-current]').removeAttribute('aria-current');
      a.setAttribute('aria-current', 'true');
    }
    var top = screen.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) screen.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
})();
