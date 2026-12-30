/* Shane's page: Super Chats and questions while he is live. It only shows what the chat service sends to it. */
(function () {
  'use strict';
  var page = document.getElementById('host');
  var SAVED = 'zs-desk'; // shared with the team page, so an admin's own link opens both
  var address = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'ws://127.0.0.1:8799' : page.getAttribute('data-room');
  function q(name) { return page.querySelector('[data-host="' + name + '"]'); }
  function make(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function dollars(cents) { return '$' + (cents % 100 ? (cents / 100).toFixed(2) : cents / 100); }
  function keyIn(text) { var m = /[#&]k=([\w-]+)/.exec(text); return m ? m[1] : /^[\w-]{12,}$/.test(text.trim()) ? text.trim() : ''; }

  var key = keyIn(location.hash);
  try { if (key) localStorage.setItem(SAVED, key); else key = localStorage.getItem(SAVED) || ''; } catch (e) {}
  if (location.hash) history.replaceState(null, '', location.pathname);

  var ws = null, fails = 0, heard = 0, stop = false, cards = {}, first = true, undoing = 0, undoTimer = 0, TITLE = document.title;
  function send(body) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(body)); return true; } return false; }
  function locked(note) { stop = true; q('lock').hidden = false; q('work').hidden = true; q('undo').hidden = true; q('note').textContent = note; q('form').hidden = false; }
  function forget() { try { localStorage.removeItem(SAVED); } catch (e) {} }

  q('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var k = keyIn(document.getElementById('ho-key').value);
    if (!k) { q('note').textContent = 'That does not look like the private link. Copy the whole link and try again.'; return; }
    key = k; stop = false;
    try { localStorage.setItem(SAVED, k); } catch (err) {}
    if (ws) { ws.onclose = null; ws.close(); }
    q('note').textContent = 'Opening the page.';
    connect();
  });

  function card(m) {
    var li = make('li', m.kind === 'super' ? 'is-super' : ''), words = make('div'), done = make('button', '', 'Done');
    words.appendChild(make('strong', '', m.kind === 'super' ? dollars(m.amount) + ' from ' + m.name : m.name));
    if (m.text) words.appendChild(make('p', '', m.text));
    done.type = 'button'; done.setAttribute('aria-label', 'Done with ' + m.name);
    done.addEventListener('click', function () {
      if (!send({ t: 'done', id: m.id })) return;
      undoing = m.id; q('undo').firstElementChild.textContent = 'Done: ' + m.name; q('undo').hidden = false;
      clearTimeout(undoTimer); undoTimer = setTimeout(function () { q('undo').hidden = true; }, 20000);
    });
    li.appendChild(words); li.appendChild(done);
    return li;
  }
  q('undo').lastElementChild.addEventListener('click', function () { if (send({ t: 'done', id: undoing, on: false })) q('undo').hidden = true; });

  /* Cards that stay are left where they are, so nothing moves under his finger. */
  function draw(list) {
    var here = {};
    list.forEach(function (m) { here[m.id] = m; });
    Object.keys(cards).forEach(function (n) { if (!here[n]) { cards[n].remove(); delete cards[n]; } });
    list.forEach(function (m) {
      if (cards[m.id]) return;
      var li = cards[m.id] = card(m), box = q(m.kind === 'super' ? 'super' : 'ask');
      li.setAttribute('data-id', m.id);
      if (!first) li.classList.add('is-new');
      var next = [].filter.call(box.children, function (el) { return Number(el.getAttribute('data-id')) > m.id; })[0];
      box.insertBefore(li, next || null);
    });
    first = false;
    ['super', 'ask'].forEach(function (name) { var n = q(name).children.length; q(name + '-box').hidden = !n; q(name + '-n').textContent = n || ''; });
    q('empty').hidden = !!list.length;
    document.title = (list.length ? '(' + list.length + ') ' : '') + TITLE;
  }

  function connect() {
    if (!key) { locked('Open this page with the private link you were given, or paste it here.'); return; }
    var self = ws = new WebSocket(address + '/desk');
    ws.onopen = function () { heard = Date.now(); ws.send(JSON.stringify({ t: 'key', key: key, host: true })); };
    ws.onclose = function (e) {
      if (ws !== self) return;
      ws = null;
      if (stop) return;
      if (e.code === 1008 && /switched off/.test(e.reason)) { forget(); locked('This link was switched off. Ask Jordan for a new one.'); return; }
      fails++; q('off').hidden = false;
      if (!q('lock').hidden) q('note').textContent = 'The chat service did not answer. Trying again.';
      setTimeout(connect, Math.min(15000, 800 * Math.pow(2, Math.min(fails, 5))));
    };
    ws.onmessage = function (e) {
      heard = Date.now();
      if (e.data === 'pong') return;
      var d = JSON.parse(e.data);
      if (d.t === 'host') { fails = 0; q('lock').hidden = true; q('work').hidden = false; q('off').hidden = true; draw(d.list); }
      else if (d.t === 'no' && d.to === 'key') { forget(); locked(d.why); ws.close(); }
    };
  }
  setInterval(function () {
    if (!ws || ws.readyState !== 1) return;
    if (heard && Date.now() - heard > 70000) { ws.close(); return; }
    ws.send('ping');
  }, 25000);

  /* Keeps the screen on while the page is in front. */
  function awake() { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').catch(function () {}); }
  document.addEventListener('visibilitychange', awake); awake();
  connect();
})();
