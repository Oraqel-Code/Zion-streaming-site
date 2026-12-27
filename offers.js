/* The small offer cards on the home page and the live page. This list feeds both.
   To add one: copy an entry, change the words, and put its picture in /images/ (square, 400px).
   `from` and `until` are optional. A card shows itself and takes itself down by those times,
   even on a page someone has left open. At most two show, in the order listed here. */
(function () {
  'use strict';
  var OFFERS = [
    {
      id: 'dedication-2026',
      from: '2026-12-26T00:00:00-07:00',
      until: '2027-01-01T23:59:59-07:00',
      art: '/images/offer-seer-dedication.webp',
      who: 'SEER · Partner offer',
      title: 'Lifetime for $119.99',
      text: 'Regularly $144.99. The whole library and ABEL, paid once. Ends Friday, January 1.',
      go: 'See the offer',
      url: 'https://seerscriptures.com/founding/?code=DEDICATE27'
    },
    {
      id: 'oraqel-code',
      art: '/images/oraqel-code-logo.webp',
      who: 'Oraqel Code · Partner',
      title: 'Your birthdate is a code',
      text: 'Find your four numbers and what they say about your path.',
      go: 'Get your code',
      url: 'https://www.oraqelapp.com/'
    }
  ];

  var box = document.querySelector('[data-offers]');
  if (!box) return;
  var shown = null;

  function on(o, now) {
    return (!o.from || now >= Date.parse(o.from)) && (!o.until || now <= Date.parse(o.until));
  }
  function add(parent, tag, cls, text) {
    var el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  function card(o) {
    var a = add(box, 'a', 'zh-offer');
    var url = new URL(o.url);
    url.searchParams.set('utm_source', 'zionstreaming');
    url.searchParams.set('utm_medium', box.getAttribute('data-offers'));
    url.searchParams.set('utm_campaign', o.id);
    a.href = url.href;
    a.target = '_blank';
    a.rel = 'noopener';
    var img = add(a, 'img', 'zh-offer__art');
    img.src = o.art; img.alt = ''; img.width = 400; img.height = 400;
    var words = add(a, 'span', 'zh-offer__words');
    add(words, 'span', 'zh-offer__who', o.who);
    add(words, 'strong', 'zh-offer__title', o.title);
    add(words, 'span', 'zh-offer__text', o.text);
    add(a, 'span', 'zh-offer__go', o.go);
  }
  function draw() {
    var now = Date.now();
    var list = OFFERS.filter(function (o) { return on(o, now); }).slice(0, 2);
    var key = list.map(function (o) { return o.id; }).join();
    if (key === shown) return;
    shown = key;
    box.textContent = '';
    list.forEach(card);
    box.hidden = !list.length;
  }
  draw();
  setInterval(draw, 30000);
})();
