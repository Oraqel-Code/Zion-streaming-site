/* The team's tools on the live page, so nobody needs a second page open to watch and moderate.
   They appear only in a browser that has opened a private team link (/live/desk/ keeps it). The chat service checks
   that link again here, and again decides every request, so this file gives a visitor nothing. */
(function () {
  'use strict';
  var live = window.zionLive;
  if (!live) return;
  var room = document.getElementById('room');
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var address = local ? 'ws://127.0.0.1:8799' : room.getAttribute('data-room');
  var OFF = 'zs-live-tools', key = '', off = false;
  try { key = localStorage.getItem('zs-desk') || ''; off = localStorage.getItem(OFF) === 'off'; } catch (e) {}
  if (!key || !address || !window.WebSocket) return;

  function q(name) { return room.querySelector('[data-live="' + name + '"]'); }
  var make = live.make, box = q('paid'), tools = q('tools');
  var ws = null, fails = 0, heard = 0, name = '', people = {}, mods = {}, doing = {}, picking = null, coming = {};

  function send(body) {
    if (ws && ws.readyState === 1 && name) { ws.send(JSON.stringify(body)); return true; }
    live.tell('Your team tools are reconnecting. Nothing was sent.'); return false;
  }
  function button(label, fn, cls) { var b = make('button', cls || '', label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  /* These reach further than one message, so they ask for a second press. */
  function sure(label, again, fn) {
    var timer = 0, b = button(label, function () {
      if (b.className) { clearTimeout(timer); fn(); return; }
      b.className = 'is-sure'; b.textContent = again;
      timer = setTimeout(function () { b.className = ''; b.textContent = label; }, 4000);
    });
    return b;
  }

  // ------------------------------------------------------------- one message
  function menu(acts, m) {
    var pid = people[m.id];
    acts.appendChild(button('Remove', function () { if (send({ t: 'remove', id: m.id })) doing[m.id] = { do: 'remove', name: m.name }; }));
    if (!pid) return;
    acts.appendChild(sure('Block', 'Block ' + m.name + '?', function () { if (send({ t: 'block', pid: pid })) doing[m.id] = { do: 'block', name: m.name, pid: pid }; }));
    if (!mods[pid]) acts.appendChild(sure('Make moderator', 'Yes, make moderator', function () { if (send({ t: 'mod-add', pid: pid })) picking = { pid: pid, name: m.name }; }));
  }
  /* What this person just did gets an Undo where the message was. What someone else did simply goes. */
  function gone(ids) {
    ids.forEach(settled);
    live.drop(ids);
    ids.forEach(function (id) {
      var was = doing[id];
      if (!was) return;
      delete doing[id];
      live.did({ do: was.do, id: id, name: was.name, undo: function () {
        if (was.do === 'remove') { send({ t: 'restore', id: id }); return; }
        if (send({ t: 'unblock', pid: was.pid })) ids.slice(-30).forEach(function (n) { send({ t: 'restore', id: n }); });
      } });
    });
  }

  // ------------------------------------------------------------- Super Chats on their way
  function paid(m) {
    var was = coming[m.id], li = make('li', 'paid');
    var text = make('p', 'paid__text'); text.appendChild(make('b', '', m.name)); text.appendChild(make('span', 'msg__sum', live.dollars(m.amount || 0)));
    text.appendChild(document.createTextNode(' ' + m.text)); li.appendChild(text);
    var counts = typeof m.left === 'number', when = make('p', 'paid__when'), acts = make('div', 'paid__acts');
    var both = make('div', 'paid__both'); acts.appendChild(when); acts.appendChild(both); li.appendChild(acts);
    both.appendChild(button(counts ? 'Show now' : 'Show it', function () { send({ t: 'approve', id: m.id, name: m.name, text: m.text }); }, 'is-yes'));
    both.appendChild(counts ? button('Stop', function () { send({ t: 'hold', id: m.id }); }) : button('Do not show', function () { send({ t: 'dismiss', id: m.id }); }));
    coming[m.id] = { li: li, when: when, ends: counts ? Date.now() + m.left : 0 };
    if (was) box.removeChild(was.li);
    line(); tick();
  }
  function settled(id) {
    if (!coming[id]) return;
    box.removeChild(coming[id].li); delete coming[id]; line(); tick();
  }
  /* The next to show is in view, and the held ones come after it. The rest are a count. */
  function line() {
    var ids = Object.keys(coming).sort(function (a, b) { return (coming[a].ends || Infinity) - (coming[b].ends || Infinity) || a - b; });
    ids.forEach(function (id, n) { if (box.children[n] !== coming[id].li) box.insertBefore(coming[id].li, box.children[n] || null); });
    box.hidden = !ids.length;
    more = ids.length > 1 ? ', then ' + (ids.length - 1) + ' more' : '';
  }
  var more = '';
  function tick() {
    Object.keys(coming).forEach(function (id) {
      var c = coming[id], s = Math.ceil((c.ends - Date.now()) / 1000);
      var words = !c.ends ? 'Held until you decide' : s > 0 ? 'Shows in ' + s + (s === 1 ? ' second' : ' seconds') : 'Showing now';
      words += more;
      if (c.when.textContent !== words) c.when.textContent = words;
    });
  }
  setInterval(tick, 250);

  // ------------------------------------------------------------- the connection
  function connect() {
    var self = ws = new WebSocket(address + '/desk');
    ws.onopen = function () { heard = Date.now(); self.send(JSON.stringify({ t: 'key', key: key })); };
    ws.onclose = function (e) {
      if (ws !== self) return;
      ws = null;
      if (e.code === 1008 && /switched off/.test(e.reason)) { leave(); tools.hidden = true; return; }
      fails++; setTimeout(function () { if (!ws && !off) connect(); }, Math.min(30000, 1000 * Math.pow(2, Math.min(fails, 5))) * (.6 + Math.random() * .8));
    };
    ws.onmessage = function (e) {
      heard = Date.now();
      if (e.data === 'pong') return;
      var d = JSON.parse(e.data);
      if (d.t === 'desk') {
        fails = 0; name = d.me.name; people = {}; coming = {}; box.textContent = ''; box.hidden = true;
        d.list.forEach(function (m) { people[m.id] = m.pid; }); known(d.mods || []); d.wait.forEach(paid);
        live.use({ name: name, menu: menu, say: function (text) { return send({ t: 'say', text: text }); } });
        label();
      } else if (d.t === 'msg') { people[d.m.id] = d.m.pid; settled(d.m.id); }
      else if (d.t === 'gone-msg') gone(d.ids);
      else if (d.t === 'wait') paid(d.m);
      else if (d.t === 'mods') known(d.list);
      else if (d.t === 'no') {
        if (d.to !== 'key') { live.tell(d.why); return; }
        ws = null; self.close(); leave(); tools.hidden = true; // the link no longer opens the desk: this is a visitor like any other
      }
    };
  }
  function known(items) {
    mods = {}; items.forEach(function (p) { mods[p.id] = 1; });
    if (picking && mods[picking.pid]) live.tell(picking.name + ' is now a moderator.', false, true);
    picking = null;
  }
  function leave() { name = ''; coming = {}; box.textContent = ''; box.hidden = true; live.use(null); }

  /* For when this screen is shared in the broadcast: one press puts every team tool away. */
  function label() { tools.hidden = false; tools.textContent = off ? 'Show team tools' : 'Hide tools'; }
  tools.addEventListener('click', function () {
    off = !off;
    try { if (off) localStorage.setItem(OFF, 'off'); else localStorage.removeItem(OFF); } catch (e) {}
    label();
    if (off) { var old = ws; ws = null; if (old) old.close(); leave(); } else connect();
  });
  setInterval(function () {
    if (!ws || ws.readyState !== 1) return;
    if (heard && Date.now() - heard > 70000) { ws.close(); return; }
    ws.send('ping');
  }, 25000);
  if (off) label(); else connect();
})();
