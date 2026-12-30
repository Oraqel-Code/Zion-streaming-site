/* The team's desk for the live chat. It only sends requests; the chat service checks the key and decides. */
(function () {
  'use strict';
  var desk = document.getElementById('desk');
  var SAVED = 'zs-desk';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var address = local ? 'ws://127.0.0.1:8799' : desk.getAttribute('data-room');

  function q(name) { return desk.querySelector('[data-desk="' + name + '"]'); }
  function id(name) { return document.getElementById(name); }
  function make(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function dollars(cents) { return '$' + (cents % 100 ? (cents / 100).toFixed(2) : cents / 100); }
  function keyIn(text) { var m = /[#&]k=([\w-]+)/.exec(text); return m ? m[1] : /^[\w-]{12,}$/.test(text.trim()) ? text.trim() : ''; }

  // ------------------------------------------------------------- the private link
  var key = keyIn(location.hash);
  try {
    if (key) localStorage.setItem(SAVED, key); else key = localStorage.getItem(SAVED) || '';
  } catch (e) {}
  if (location.hash) history.replaceState(null, '', location.pathname);

  var ws = null, fails = 0, heard = 0, set = {}, owner = false, toastTimer = 0, stop = false;

  function send(body) {
    if (ws && ws.readyState === 1) { ws.send(JSON.stringify(body)); return true; }
    toast('Not connected. Nothing was sent.'); return false;
  }
  function toast(text) {
    var t = q('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 5000);
  }
  function locked(note) {
    q('lock').hidden = false; q('work').hidden = true;
    q('lock-note').textContent = note; q('key-form').hidden = false;
  }
  q('key-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var k = keyIn(id('dk-key').value);
    if (!k) { q('lock-note').textContent = 'That does not look like a desk link. Copy the whole link and try again.'; return; }
    key = k; stop = false;
    try { localStorage.setItem(SAVED, k); } catch (err) {}
    if (ws) { ws.onclose = null; ws.close(); }
    q('lock-note').textContent = 'Opening the desk.';
    connect();
  });

  // ------------------------------------------------------------- messages
  var list = q('list'), more = q('more'), stick = true, lastTop = 0;
  function atEnd() { return list.scrollHeight - list.scrollTop - list.clientHeight < 60; }
  function toEnd() { stick = true; list.scrollTop = list.scrollHeight; more.hidden = true; }
  list.addEventListener('scroll', function () {
    if (atEnd()) { stick = true; more.hidden = true; } else if (list.scrollTop < lastTop - 2) stick = false;
    lastTop = list.scrollTop;
  });
  more.addEventListener('click', toEnd);

  function act(label, fn) { var b = make('button', '', label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  /* Blocking takes everything a person said off the page, so it asks for a second press. */
  function sure(label, again, fn, look) {
    var timer = 0, b = act(label, function () {
      if (b.className) { clearTimeout(timer); fn(); return; }
      b.className = look || 'is-sure'; b.textContent = again;
      timer = setTimeout(function () { b.className = ''; b.textContent = label; }, 4000);
    });
    return b;
  }
  /* One round letter for each person, as on YouTube. The same name always gets the same color, here and on the live page. */
  function face(m) {
    var h = 0, name = String(m.name || ''), el = make('span', 'face');
    el.setAttribute('aria-hidden', 'true');
    if (m.kind === 'team') { el.className = 'face face--team'; var i = make('img'); i.src = '/images/favicon.svg'; i.alt = ''; el.appendChild(i); return el; }
    for (var n = 0; n < name.length; n++) h = (h * 31 + name.charCodeAt(n)) % 12;
    el.className = 'face face--' + h; el.textContent = (Array.from(name.replace(/[^\p{L}\p{N}]/gu, ''))[0] || '?').toUpperCase();
    return el;
  }
  function icon(name) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
    svg.setAttribute('width', 26); svg.setAttribute('height', 26); svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#i-' + name); svg.appendChild(use); return svg;
  }
  function row(m) {
    var li = make('li', 'say say--' + m.kind + (m.state === 'gone' ? ' is-gone' : '') + (m.pid && mods[m.pid] ? ' is-mod' : ''));
    li.id = 'm' + m.id;
    li.appendChild(face(m));
    var p = make('p', 'say__text');
    p.appendChild(make('b', '', m.name));
    if (m.kind === 'team') p.appendChild(make('span', 'dk-hide', ' (team) '));
    if (m.pid && mods[m.pid]) p.appendChild(make('i', 'is-mod', 'Moderator'));
    if (m.kind === 'super') p.appendChild(make('i', '', dollars(m.amount)));
    if (m.ask) p.appendChild(make('i', '', 'Question'));
    // Super Chats and questions always go to him, so only the picked ones say so.
    if (m.host === 2 || (m.host === 1 && !m.ask && m.kind === 'chat')) p.appendChild(make('i', 'is-host', m.host === 2 ? 'Shane is done' : 'Sent to Shane'));
    p.appendChild(document.createTextNode(' ' + m.text));
    li.appendChild(p);
    var acts = make('div', 'say__acts');
    li.appendChild(acts);
    if (m.state === 'gone') { var back = act('Put back', function () { send({ t: 'restore', id: m.id }); }); back.className = 'say__back'; acts.appendChild(back); }
    else {
      // Remove also shows by itself under the mouse. The three dots hold everything, for phones and the keyboard.
      var remove = function () { send({ t: 'remove', id: m.id }); }, quick = act('Remove', remove);
      quick.className = 'say__quick'; quick.tabIndex = -1; quick.setAttribute('aria-hidden', 'true');
      var menu = make('div', 'say__menu'), dots = act('', function () { unfold(li.classList.contains('is-open') ? null : li); });
      dots.className = 'say__dots'; dots.appendChild(icon('dots'));
      dots.setAttribute('aria-label', 'Choices for this message from ' + m.name); dots.setAttribute('aria-expanded', 'false');
      acts.appendChild(quick); acts.appendChild(dots); li.appendChild(menu);
      // An older chat service does not know about Shane's page.
      if (m.host !== undefined && m.kind !== 'team') menu.appendChild(act(m.host === 1 ? 'Take off Shane\'s page' : 'Send to Shane', function () { send({ t: 'to-host', id: m.id, on: m.host !== 1 }); }));
      menu.appendChild(act('Remove', remove));
      if (m.pid) menu.appendChild(sure('Block', 'Block ' + m.name + '?', function () { send({ t: 'block', pid: m.pid }); }));
      if (m.pid && !mods[m.pid]) menu.appendChild(sure('Make moderator', 'Yes, make moderator', function () { send({ t: 'mod-add', pid: m.pid }); }, 'is-yes'));
    }
    return li;
  }
  /* One message's choices are open at a time. */
  function unfold(li) {
    var was = list.querySelector('.is-open');
    if (was) { was.classList.remove('is-open'); was.querySelector('.say__dots').setAttribute('aria-expanded', 'false'); }
    if (li) { li.classList.add('is-open'); li.querySelector('.say__dots').setAttribute('aria-expanded', 'true'); li.scrollIntoView({ block: 'nearest' }); }
  }
  var all = {}, mods = {};
  function add(m, quiet) {
    all[m.id] = m;
    var li = row(m), was = id('m' + m.id), follow = quiet || stick;
    if (was) { list.replaceChild(li, was); return; }
    var after = list.lastElementChild;
    while (after && Number(after.id.slice(1)) > m.id) after = after.previousElementSibling;
    list.insertBefore(li, after ? after.nextElementSibling : list.firstChild);
    while (list.children.length > 400) list.removeChild(list.firstChild);
    if (follow) toEnd(); else more.hidden = false;
  }

  // ------------------------------------------------------------- the Super Chat alert: a sound, a flash and a count in the tab
  var QUIET = 'zs-desk-quiet', TITLE = document.title, quiet = false, audio = null, seen = null, inView = false, flashTimer = 0;
  try { quiet = localStorage.getItem(QUIET) === '1'; } catch (e) {}
  function playing() { return !!audio && audio.state === 'running'; }
  function soundLabel() { q('sound').textContent = quiet ? 'Super Chat sound is off' : playing() ? 'Super Chat sound is on' : 'Turn on Super Chat sound'; q('sound').classList.toggle('is-on', !quiet && playing()); }
  /* A browser plays no sound on a page until someone presses something on it. Any press will do. */
  function wake() {
    var Kind = window.AudioContext || window.webkitAudioContext;
    if (quiet || !Kind) return Promise.resolve();
    try { if (!audio) { audio = new Kind(); audio.onstatechange = soundLabel; } } catch (e) { return Promise.resolve(); }
    return (playing() ? Promise.resolve() : audio.resume()).then(soundLabel, soundLabel);
  }
  function ding() {
    if (quiet || !playing()) return;
    [[784, 0], [1175, .16]].forEach(function (note) {
      var at = audio.currentTime + note[1], tone = audio.createOscillator(), level = audio.createGain();
      tone.type = 'triangle'; tone.frequency.value = note[0];
      level.gain.setValueAtTime(.0001, at); level.gain.exponentialRampToValueAtTime(.4, at + .02); level.gain.exponentialRampToValueAtTime(.0001, at + .7);
      tone.connect(level); level.connect(audio.destination); tone.start(at); tone.stop(at + .75);
    });
  }
  document.addEventListener('click', function (e) { if (!q('sound').contains(e.target)) wake(); });
  document.addEventListener('keydown', wake);
  q('sound').addEventListener('click', function () {
    quiet = !quiet && playing();
    try { localStorage.setItem(QUIET, quiet ? '1' : '0'); } catch (e) {}
    soundLabel(); wake().then(ding);
  });
  soundLabel();
  function tally() {
    var n = q('wait').children.length, words = n + (n === 1 ? ' Super Chat' : ' Super Chats') + ' waiting';
    q('wait-box').hidden = !n;
    document.title = n ? '(' + n + ') ' + words.replace(/^\d+ /, '') : TITLE;
    q('paid').textContent = words + '. See ' + (n === 1 ? 'it' : 'them'); q('paid').hidden = !n || inView;
    if (!n) q('paid-say').textContent = '';
  }
  /* One the desk has not seen before. Not called for what was already waiting when the page was opened. */
  function arrived(m) {
    ding();
    q('paid-say').textContent = 'New Super Chat, ' + dollars(m.amount) + ', from ' + m.name + '.';
    var box = q('wait-box'); box.classList.remove('is-new'); void box.offsetWidth; box.classList.add('is-new');
    clearTimeout(flashTimer); flashTimer = setTimeout(function () { box.classList.remove('is-new'); }, 8000);
  }
  // The floating button is only for when the box itself is out of sight.
  // By height, not by share: several waiting at once make the box taller than the screen.
  if (window.IntersectionObserver) new IntersectionObserver(function (es) { var e = es[es.length - 1]; inView = e.intersectionRatio >= .3 || e.intersectionRect.height >= 200; tally(); }, { threshold: [0, .05, .1, .15, .2, .25, .3, .4, .5, .75, 1] }).observe(q('wait-box'));
  q('paid').addEventListener('click', function () { q('wait-box').scrollIntoView({ block: 'start' }); });

  // ------------------------------------------------------------- Super Chats waiting
  /* The chat service shows each one by itself when its time is up. This only counts along. */
  var ends = {};
  function clock(m) {
    var li = id('w' + m.id), counts = typeof m.left === 'number';
    if (counts) ends[m.id] = Date.now() + m.left; else delete ends[m.id];
    li.querySelector('.zh-btn').textContent = counts ? 'Show it now' : 'Show it';
    li.querySelector('.wait__stop').hidden = !counts;
    tick();
  }
  function tick() {
    [].forEach.call(q('wait').children, function (li) {
      var end = ends[li.id.slice(1)], s = Math.ceil((end - Date.now()) / 1000), at = li.querySelector('.wait__when');
      var words = !end ? 'Waiting for you. It will not show by itself.' : s > 0 ? 'Shows in ' + s + (s === 1 ? ' second' : ' seconds') : 'Showing now';
      if (at.textContent !== words) at.textContent = words;
    });
  }
  setInterval(tick, 250);
  function waiting(m) {
    if (id('w' + m.id)) { clock(m); return; }
    var li = make('li'); li.id = 'w' + m.id;
    li.appendChild(make('strong', '', dollars(m.amount)));
    li.appendChild(make('p', 'wait__when'));
    function hold() { send({ t: 'hold', id: m.id }); }
    function field(label, value, max) {
      var l = make('label', '', label), i = make('input'); i.type = 'text'; i.maxLength = max; i.value = value;
      l.htmlFor = i.id = 'w' + m.id + label.replace(/\W/g, ''); li.appendChild(l); li.appendChild(i);
      i.addEventListener('input', function () { if (ends[m.id]) { delete ends[m.id]; hold(); } }); // it must not go up half corrected
      return i;
    }
    var name = field('Name to show', m.name, 40), text = field('Message to show', m.text, 300);
    var acts = make('div', 'acts');
    var yes = act('Show it', function () { send({ t: 'approve', id: m.id, name: name.value, text: text.value }); }); yes.className = 'zh-btn';
    var no = act('Do not show it', function () { send({ t: 'dismiss', id: m.id }); }); no.className = 'zh-btn zh-btn--line';
    var wait = act('Stop the countdown', hold); wait.className = 'zh-btn zh-btn--line wait__stop';
    acts.appendChild(yes); acts.appendChild(wait); acts.appendChild(no); li.appendChild(acts);
    q('wait').appendChild(li); clock(m); tally();
    if (seen && !seen[m.id]) arrived(m);
    if (seen) seen[m.id] = 1;
  }
  function settled(mid) { var el = id('w' + mid); if (el) el.parentNode.removeChild(el); delete ends[mid]; tally(); }

  // ------------------------------------------------------------- settings
  function paint(next) {
    set = next;
    [].forEach.call(q('show').children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === set.show)); });
    if (document.activeElement !== id('dk-cc-delay')) id('dk-cc-delay').value = set.ccDelay || 0;
    q('open').setAttribute('aria-checked', String(set.open));
    q('backup').setAttribute('aria-checked', String(set.backup));
    id('dk-slow').value = String([0, 3, 10, 30].filter(function (n) { return n >= set.slow; }).concat(60)[0]);
    q('card-off').hidden = !set.card;
    q('counter').setAttribute('aria-checked', String(!!set.counter));
    fill('dk-person', String(set.inPerson || 0)); // as text, so that 0 shows as 0
    turnout();
    // A box someone is typing in is left alone.
    fill('dk-topic', set.topic); fill('dk-words', set.words.join(', '));
    if (set.card) { fill('dk-card', set.card.text); fill('dk-url', set.card.url); fill('dk-label', set.card.url ? set.card.label : ''); }
    nextShow();
  }
  function fill(name, value) { var el = id(name); if (document.activeElement !== el) el.value = value || ''; }
  var onPage = 0;
  function turnout() {
    var here = set.inPerson || 0;
    function n(x) { return x.toLocaleString('en-US'); }
    q('sum-now').textContent = n(onPage + here); // so the folded box still tells
    q('sum').textContent = n(onPage) + ' on the page + ' + n(here) + ' in person = ' + n(onPage + here) + ' watching. ' + (set.counter ? 'Viewers can see this number.' : 'Viewers do not see this number.');
  }

  q('show').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) send({ t: 'set', show: b.getAttribute('data-value') }); });
  q('open').addEventListener('click', function () { send({ t: 'set', open: !set.open }); });
  q('backup').addEventListener('click', function () { send({ t: 'set', backup: !set.backup }); });
  id('dk-slow').addEventListener('change', function () { send({ t: 'set', slow: Number(this.value) }); });

  function form(name, fn) { q(name).addEventListener('submit', function (e) { e.preventDefault(); fn(); }); }
  form('topic-form', function () { if (send({ t: 'set', topic: id('dk-topic').value })) toast('Saved.'); });
  q('counter').addEventListener('click', function () { send({ t: 'set', counter: !set.counter }); });
  form('person-form', function () {
    var typed = id('dk-person').value.trim();
    if (!/^\d+$/.test(typed) || Number(typed) > 500) { toast('Type a whole number from 0 to 500.'); return; }
    if (send({ t: 'set', inPerson: Number(typed) })) toast('Saved.');
  });
  form('words-form', function () { if (send({ t: 'set', words: id('dk-words').value })) toast('Saved.'); });
  form('card-form', function () {
    if (!id('dk-card').value.trim()) { toast('Write what the card should say.'); return; }
    send({ t: 'card', text: id('dk-card').value, url: id('dk-url').value.trim(), label: id('dk-label').value });
  });
  q('card-off').addEventListener('click', function () {
    if (send({ t: 'card', text: '' })) q('card-form').reset();
  });
  form('gift-form', function () {
    var sum = Number(id('dk-gift-sum').value.replace(/[$,\s]/g, ''));
    if (!id('dk-gift-name').value.trim() || !(sum >= 1)) { toast('Enter a name and an amount of $1 or more.'); return; }
    if (send({ t: 'gift', name: id('dk-gift-name').value, amount: sum, text: id('dk-gift-text').value })) q('gift-form').reset();
  });
  form('say', function () { var i = id('dk-say'); if (i.value.trim() && send({ t: 'say', text: i.value })) i.value = ''; });

  // ------------------------------------------------------------- the next show
  /* Everything here is in Mountain Time, wherever the helper is. The chat service checks the date and turns it into a moment. */
  var day = id('dk-next-date'), time = id('dk-next-time'), name = id('dk-next-title');
  var typing = false, over = false, last = '';
  function mountain(at) { return new Date(at).toLocaleString('sv-SE', { timeZone: 'America/Denver', dateStyle: 'short', timeStyle: 'short' }); } // 2027-01-03 19:00
  function plain(stamp) {
    var at = new Date(stamp.replace(' ', 'T') + ':00Z');
    if (isNaN(at)) return '';
    function part(o) { o.timeZone = 'UTC'; return at.toLocaleString('en-US', o); }
    return part({ weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + (part({ hour: 'numeric', minute: '2-digit' }) + ' Mountain').replace(/\s/g, '\u00a0'); // the time stays on one line
  }
  function weekLater(date) { return new Date(Date.parse(date + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10); }

  function nextShow() {
    var now = mountain(Date.now()), at = set.startAt ? mountain(set.startAt) : '', ahead = at > now;
    var box = q('next-now').firstElementChild, key = at + ahead + set.topic;
    if (key !== last) {
      last = key; box.textContent = at ? 'Saved now' : 'Nothing is saved here yet. The pages use the date built into the site.';
      if (at) box.appendChild(make('strong', '', plain(at)));
      if (at && set.topic) box.appendChild(make('span', '', set.topic));
      if (at && !ahead) box.appendChild(document.createTextNode('That time has passed. When the show is over, set the next one.'));
    }
    day.min = now.slice(0, 10);
    if (typing) return;
    // Once a show has passed, the box offers the same hour a week later. Until one is saved, that is Sunday at 7:00 PM.
    var parts = (at || '2026-12-27 19:00').split(' ');
    if (!ahead) while (parts.join(' ') <= now) parts[0] = weekLater(parts[0]);
    day.value = parts[0]; time.value = parts[1]; name.value = ahead ? set.topic : '';
    preview();
  }
  function preview() {
    var words = day.value && time.value ? plain(day.value + ' ' + time.value.slice(0, 5)) : '';
    var same = set.startAt && mountain(set.startAt) === day.value + ' ' + time.value.slice(0, 5);
    q('next-will').textContent = 'The pages will say: ' + words;
    q('next-will').hidden = !words || !!same;
  }
  function answer(why, ask) {
    over = !!ask;
    q('next-wrong').textContent = why; q('next-wrong').hidden = !why;
    q('next-save').textContent = ask ? 'Yes, it is over. Save' : 'Save the next show';
    q('next-wait').hidden = !ask;
  }
  q('next-form').addEventListener('input', function () { typing = true; answer(''); preview(); });
  q('next-wait').addEventListener('click', function () { answer(''); });
  form('next-form', function () { send({ t: 'next', date: day.value, time: time.value, title: name.value, over: over }); });
  function savedShow(at) { typing = false; answer(''); nextShow(); toast('Saved. The pages now say ' + plain(mountain(at)) + '.'); }

  // ------------------------------------------------------------- people
  function people(box, items, note, label, again, fn) {
    q(box).textContent = '';
    items.forEach(function (p) {
      var li = make('li'), who = make('span', '', p.name), small = note(p);
      if (small) who.appendChild(make('small', '', small));
      li.appendChild(face(p)); li.appendChild(who); li.appendChild(again ? sure(label, again, function () { fn(p); }) : act(label, function () { fn(p); }));
      q(box).appendChild(li);
    });
  }
  function blocked(items) {
    q('blocked-box').hidden = !items.length;
    people('blocked', items, function (p) { return p.email; }, 'Unblock', '', function (p) { send({ t: 'unblock', pid: p.id }); });
  }
  function moderators(items) {
    var was = mods; mods = {};
    items.forEach(function (p) { mods[p.id] = 1; });
    people('mods', items, function (p) { return 'Added by ' + p.by; }, 'Take away', 'Yes, take it away', function (p) { send({ t: 'mod-drop', pid: p.id }); });
    q('mods-none').hidden = !!items.length;
    // Only the messages of the person who changed are drawn again.
    Object.keys(all).forEach(function (n) { var m = all[n]; if (m.pid && !was[m.pid] !== !mods[m.pid] && id('m' + n)) add(m); });
  }
  function helpers(items) {
    people('helpers', items, function (p) { return p.host ? 'Shane\'s page only' : ''; }, 'Switch off', 'Switch off this link?', function (p) { send({ t: 'helper-drop', pid: p.id }); });
  }
  form('helper-form', function () { var i = id('dk-helper'); if (i.value.trim() && send({ t: 'helper-add', name: i.value })) i.value = ''; });
  q('host-link').addEventListener('click', function () { send({ t: 'helper-add', name: 'Shane Baldwin', host: true }); });
  var freshLink = '';
  q('copy').addEventListener('click', function () {
    (navigator.clipboard ? navigator.clipboard.writeText(freshLink) : Promise.reject()).then(function () { toast('Copied. Send it only to that person.'); })
      .catch(function () { window.prompt('Copy this link:', freshLink); });
  });

  // ------------------------------------------------------------- folding boxes that stay as they were left
  ['ask', 'poll', 'cc'].forEach(function (name) {
    var box = q(name + '-box'), saved = 'zs-desk-open-' + name;
    try { box.open = localStorage.getItem(saved) === '1'; } catch (e) {}
    box.addEventListener('toggle', function () { try { localStorage.setItem(saved, box.open ? '1' : '0'); } catch (e) {} });
  });

  // ------------------------------------------------------------- questions for the hosts
  /* The open ones come from the chat service. One just marked answered stays for 20 seconds with an Undo. */
  var asked = [], done = {}, askRows = {};
  function questions(items) { asked = items; drawAsks(); }
  function drawAsks() {
    var box = q('asks'), rows = {};
    asked.forEach(function (m) { rows[m.id] = m; });
    q('ask-n').textContent = asked.filter(function (m) { return !done[m.id]; }).length || '';
    Object.keys(done).forEach(function (n) { rows[n] = done[n].m; });
    var ids = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; });
    Object.keys(askRows).forEach(function (n) { if (!rows[n]) { box.removeChild(askRows[n]); delete askRows[n]; } });
    ids.forEach(function (n, at) {
      var m = rows[n], li = askRows[n] || (askRows[n] = make('li')), state = done[n] ? 'done' : 'open';
      if (li.getAttribute('data-state') !== state) {
        li.setAttribute('data-state', state);
        li.textContent = '';
        var p = make('p', 'asks__text');
        if (state === 'done') {
          p.textContent = 'Answered: ' + m.name;
          li.appendChild(p);
          li.appendChild(act('Undo', function () { if (send({ t: 'answered', id: m.id, on: false })) { forgetDone(m.id); drawAsks(); } }));
        } else {
          p.appendChild(make('b', '', m.name));
          p.appendChild(document.createTextNode(m.text));
          li.appendChild(face(m)); li.appendChild(p);
          li.appendChild(act('Answered', function () {
            if (!send({ t: 'answered', id: m.id })) return;
            done[m.id] = { m: m, timer: setTimeout(function () { delete done[m.id]; drawAsks(); }, 20000) };
            asked = asked.filter(function (x) { return x.id !== m.id; });
            drawAsks();
          }));
        }
      }
      if (box.children[at] !== li) box.insertBefore(li, box.children[at] || null);
    });
    q('ask-none').hidden = !!ids.length;
  }
  function forgetDone(n) { if (done[n]) { clearTimeout(done[n].timer); delete done[n]; } }

  // ------------------------------------------------------------- the watcher, its alerts, and past shows
  var PLACES = [['youtube', 'YouTube'], ['rumble', 'Rumble'], ['kick', 'Kick'], ['twitch', 'Twitch'], ['site', 'Our live page']];
  function when(at, day) { return new Date(at).toLocaleString('en-US', day ? { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric' } : { timeZone: 'America/Denver', hour: 'numeric', minute: '2-digit' }).replace(/\s(?=[AP]M)/, '\u00a0'); }
  function drawWatch(w) {
    q('watch').hidden = !w;
    if (!w) return;
    q('eyes').textContent = '';
    PLACES.slice(0, 4).forEach(function (p) {
      var it = p[0] === 'rumble' ? { on: w.rumble.n === null ? null : true, n: w.rumble.n } : w.places[p[0]];
      var li = make('li', it.on ? 'is-on' : it.on === false ? 'is-off' : '');
      li.appendChild(make('span', '', p[1]));
      li.appendChild(make('b', '', it.on ? (it.n === null ? 'Live' : it.n.toLocaleString('en-US') + ' watching') : it.on === false ? 'Off' : p[0] === 'rumble' ? 'Not counted' : 'Cannot tell'));
      q('eyes').appendChild(li);
    });
    q('watch-note').textContent = w.closedAt ? 'The show ended at ' + when(w.closedAt) + '.' : w.at ? 'Checked at ' + when(w.at) + ', Mountain Time.' : '';
  }
  var alerts = [];
  function drawAlerts() {
    var today = alerts.filter(function (a) { return Date.now() - a.at < 12 * 3600000; }).length;
    q('alert-n').textContent = today || '';
    q('alert-none').hidden = !!alerts.length;
    q('alerts').textContent = '';
    alerts.forEach(function (a) {
      var li = make('li');
      li.appendChild(make('b', '', a.subject));
      a.lines.forEach(function (line) {
        var p = make('p');
        if (/^https:\/\/\S+$/.test(line)) { var link = make('a', 'zh-link', 'Open ' + line.split('/')[2].replace(/^www\./, '')); link.href = line; link.target = '_blank'; link.rel = 'noopener'; p.appendChild(link); } else p.textContent = line;
        li.appendChild(p);
      });
      li.appendChild(make('small', '', when(a.at, true) + ', ' + when(a.at) + '. ' + (a.of && a.sent === a.of ? 'Emailed.' : a.sent ? 'Emailed to ' + a.sent + ' of ' + a.of + ' people.' : 'The email did not go out.')));
      q('alerts').appendChild(li);
    });
  }
  function newAlert(a) {
    alerts = [a].concat(alerts).slice(0, 20); drawAlerts();
    q('alert-box').open = true; ding(); toast(a.subject + '. See Show alerts.');
  }
  function drawPast(items) {
    q('past-box').hidden = !items.length;
    q('past').textContent = '';
    items.forEach(function (s) {
      var li = make('li'), minutes = Math.max(1, Math.round((s.to - s.from) / 60000)), counts = make('dl');
      li.appendChild(make('b', '', s.title || 'A live show'));
      li.appendChild(make('small', '', when(s.from, true) + ', ' + when(s.from) + '. ' + (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + minutes % 60 + ' min.'));
      PLACES.forEach(function (p) {
        var box = make('div'), n = s.peaks[p[0]];
        box.appendChild(make('dt', '', p[1])); box.appendChild(make('dd', '', n === undefined ? '\u2013' : n.toLocaleString('en-US')));
        counts.appendChild(box);
      });
      li.appendChild(counts);
      [['youtube', 'YouTube replay'], ['rumble', 'Rumble replay']].forEach(function (r) {
        if (!/^https:\/\//.test(s.replays[r[0]] || '')) return;
        var a = make('a', 'zh-link', r[1]); a.href = s.replays[r[0]]; a.target = '_blank'; a.rel = 'noopener'; li.appendChild(a);
      });
      q('past').appendChild(li);
    });
  }

  // ------------------------------------------------------------- the poll
  var poll = null, downTimer = 0;
  function drawPoll(next) {
    var was = poll; poll = next;
    var total = poll ? poll.n.reduce(function (a, b) { return a + b; }, 0) : 0;
    var votes = total.toLocaleString('en-US') + (total === 1 ? ' vote' : ' votes');
    q('poll-form').hidden = !!poll;
    q('poll-up').hidden = !poll;
    q('poll-n').textContent = poll ? votes : '';
    if (!poll || !was || was.id !== poll.id) downLabel();
    if (!poll) return;
    if (!was) q('poll-form').reset();
    q('poll-state').textContent = poll.ended ? 'Ended. Everyone sees the final result until you take it down.' : 'Running now.';
    q('poll-q').textContent = poll.q;
    q('poll-rows').textContent = '';
    poll.a.forEach(function (label, i) {
      var li = make('li'), fill = make('span', 'tally__fill'), share = total ? Math.round(poll.n[i] * 100 / total) : 0;
      fill.style.width = share + '%';
      li.appendChild(fill);
      li.appendChild(make('span', 'tally__label', label));
      li.appendChild(make('b', '', poll.n[i].toLocaleString('en-US') + ' (' + share + '%)'));
      q('poll-rows').appendChild(li);
    });
    q('poll-total').textContent = votes + ' in all.';
    q('poll-end').hidden = !!poll.ended;
  }
  form('poll-form', function () {
    var question = id('dk-poll-q').value.trim(), answers = [1, 2, 3, 4].map(function (n) { return id('dk-poll-' + n).value.trim(); });
    if (!question) { toast('Write the question first.'); return; }
    if (answers.filter(Boolean).length < 2) { toast('Write at least two answers.'); return; }
    send({ t: 'poll-start', q: question, a: answers });
  });
  q('poll-end').addEventListener('click', function () { if (poll) send({ t: 'poll-end', id: poll.id }); });
  /* Taking down a poll that is still running asks for a second press. */
  function downLabel() { clearTimeout(downTimer); q('poll-down').classList.remove('is-sure'); q('poll-down').textContent = 'Take it down'; }
  q('poll-down').addEventListener('click', function () {
    var b = q('poll-down');
    if (!poll) return;
    if (poll.ended || b.classList.contains('is-sure')) { downLabel(); send({ t: 'poll-down', id: poll.id }); return; }
    b.classList.add('is-sure'); b.textContent = 'Yes, take it down';
    downTimer = setTimeout(downLabel, 4000);
  });

  // ------------------------------------------------------------- live captions
  /* This computer shares the tab that plays our live page, keeps only its sound, and sends it to the chat service
     to be written down. The page must stay open while captions run. */
  var UA = navigator.userAgent;
  var canCaption = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.AudioWorkletNode) && /Chrome\//.test(UA) && !/Mobi|Android|iPhone|iPad/.test(UA);
  var cap = null; // this page's own session: { stream, audio, ws, id, ready, fails, quietSince, timer }
  var others = { on: false };

  function capWrong(why) { q('cc-wrong').textContent = why || ''; q('cc-wrong').hidden = !why; }
  function drawCaps() {
    var mine = !!cap, running = mine || others.on;
    q('cc-n').textContent = running ? 'On' : '';
    q('cc-state').textContent = mine ? (cap.ready ? 'Captions are running from this computer.' : 'Starting captions.') : others.on ? others.by + ' is running captions.' : 'Captions are off.';
    q('cc-nope').hidden = canCaption;
    q('cc-how').hidden = !canCaption || running;
    q('cc-start').hidden = !canCaption || running;
    q('cc-stop').hidden = !mine;
    q('cc-live').hidden = !mine;
  }
  function captionsOff(why) {
    var was = cap; cap = null;
    if (!was) return;
    clearTimeout(was.timer);
    if (was.ws) { was.ws.onclose = null; was.ws.onmessage = null; was.ws.close(1000); }
    if (was.stream) was.stream.getTracks().forEach(function (t) { t.onended = null; t.stop(); });
    if (was.audio) was.audio.close();
    capWrong(why); drawCaps();
  }
  function level(peak) {
    var shown = Math.min(100, Math.round(Math.sqrt(peak / 32768) * 100));
    q('cc-level').setAttribute('aria-valuenow', shown);
    q('cc-level').firstElementChild.style.width = shown + '%';
  }
  function chunk(mine, data) {
    if (cap !== mine) return;
    level(data.peak);
    var now = Date.now();
    if (data.peak > 100) {
      if (mine.silent) { mine.silent = false; capWrong(''); }
      mine.quietSince = now;
    } else if (!mine.silent && now - mine.quietSince > 10000) {
      mine.silent = true;
      capWrong('The sound has gone silent. Check that the live page is still playing. Captions stop after a minute of silence.');
    }
    if (mine.ready && mine.ws.readyState === 1 && mine.ws.bufferedAmount < 320000) mine.ws.send(data.pcm);
  }
  function capConnect(mine) {
    var socket = mine.ws = new WebSocket(address + '/captions');
    socket.onopen = function () { socket.send(JSON.stringify(mine.id ? { t: 'key', key: key, again: mine.id } : { t: 'key', key: key })); };
    socket.onclose = function () {
      if (cap !== mine) return;
      mine.ready = false; mine.fails++; drawCaps();
      capWrong('Connection lost. Trying again.');
      mine.timer = setTimeout(capConnect, Math.min(15000, 800 * Math.pow(2, Math.min(mine.fails, 5))), mine);
    };
    socket.onmessage = function (e) {
      if (cap !== mine) return;
      var d = JSON.parse(e.data);
      if (d.t === 'ready') { mine.id = d.id; mine.ready = true; mine.fails = 0; mine.quietSince = Date.now(); mine.silent = false; capWrong(''); drawCaps(); }
      else if (d.t === 'line') { q('cc-line').textContent = d.text; if (mine.dropped) { mine.dropped = false; capWrong(''); } }
      else if (d.t === 'retry') { mine.dropped = true; capWrong('The caption service dropped. Trying again.'); }
      else if (d.t === 'no' || d.t === 'stopped') captionsOff(d.why);
    };
  }
  function captionsOn() {
    if (cap || !canCaption) return;
    capWrong('');
    // Made while the press is still fresh, or the browser holds the sound back.
    var mine = cap = { audio: new AudioContext(), stream: null, ws: null, id: '', ready: false, fails: 0, quietSince: Date.now(), silent: false, dropped: false, timer: 0 };
    q('cc-line').textContent = 'Waiting for the first words.';
    level(0); drawCaps();
    // The browser's voice filters are off: they turned the show's sound down to a tenth.
    navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      if (cap !== mine) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      mine.stream = stream;
      var sound = stream.getAudioTracks()[0];
      if (!sound) { captionsOff('No sound was shared. Press Start captions again, pick the live page tab, and turn on "Also share tab audio".'); return; }
      // Only the sound is wanted. It carries on without the picture.
      stream.getVideoTracks().forEach(function (t) { t.stop(); });
      sound.onended = function () { captionsOff('Sharing was stopped, so captions stopped.'); };
      return mine.audio.audioWorklet.addModule('/captions-worklet.js').then(function () {
        if (cap !== mine) return;
        var node = new AudioWorkletNode(mine.audio, 'captions');
        node.port.onmessage = function (e) { chunk(mine, e.data); };
        mine.audio.createMediaStreamSource(new MediaStream([sound])).connect(node);
        // It writes nothing out; being joined to the speakers is what keeps it running.
        node.connect(mine.audio.destination);
        mine.audio.resume();
        capConnect(mine);
      });
    }).catch(function (e) {
      if (cap !== mine) return;
      captionsOff(e && e.name === 'NotAllowedError' ? 'Permission was refused, so captions did not start. Press Start captions to try again.' : 'Captions did not start. Please try again.');
    });
  }
  q('cc-start').addEventListener('click', captionsOn);
  q('cc-stop').addEventListener('click', function () { captionsOff(''); others = { on: false }; drawCaps(); });
  window.addEventListener('beforeunload', function (e) { if (cap) { e.preventDefault(); e.returnValue = ''; } });
  var delay = id('dk-cc-delay');
  form('cc-delay-form', function () {
    var typed = delay.value.trim();
    if (!/^\d+(\.\d)?$/.test(typed) || Number(typed) > 15) { toast('Type a number from 0 to 15.'); return; }
    if (send({ t: 'set', ccDelay: Number(typed) })) toast('Saved.');
  });

  // ------------------------------------------------------------- the connection
  function connect() {
    if (!key) { locked('Open this page with the private link you were given, or paste it here.'); return; }
    var self = ws = new WebSocket(address + '/desk');
    ws.onopen = function () { heard = Date.now(); ws.send(JSON.stringify({ t: 'key', key: key })); };
    ws.onclose = function (e) {
      if (ws !== self) return;
      ws = null;
      if (stop) return;
      if (e.code === 1008 && /switched off/.test(e.reason)) { captionsOff(''); try { localStorage.removeItem(SAVED); } catch (err) {} locked('This link was switched off. Ask Jordan for a new one.'); return; }
      fails++; q('off').hidden = false;
      if (!q('lock').hidden) q('lock-note').textContent = 'The chat service did not answer. Trying again.';
      setTimeout(connect, Math.min(15000, 800 * Math.pow(2, Math.min(fails, 5))));
    };
    ws.onmessage = function (e) {
      heard = Date.now();
      if (e.data === 'pong') return;
      var d = JSON.parse(e.data);
      if (d.t === 'desk') {
        fails = 0; owner = d.me.owner;
        q('lock').hidden = true; q('work').hidden = false; q('off').hidden = true;
        q('me').textContent = 'Signed in as ' + d.me.name + '.';
        moderators(d.mods || []);
        list.textContent = ''; d.list.forEach(function (m) { add(m, true); });
        q('wait').textContent = ''; d.wait.forEach(waiting); tally();
        if (!seen) { seen = {}; d.wait.forEach(function (m) { seen[m.id] = 1; }); }
        blocked(d.blocked); q('helpers-box').hidden = !owner; helpers(d.helpers);
        // An older chat service sends neither of these, and then their boxes stay away.
        q('ask-box').hidden = !d.questions; q('poll-box').hidden = d.poll === undefined;
        Object.keys(done).forEach(forgetDone); questions(d.questions || []); drawPoll(d.poll || null);
        q('alert-box').hidden = !d.alerts; q('host-box').hidden = !d.alerts;
        alerts = d.alerts || []; drawAlerts(); drawWatch(d.watch); drawPast(d.past || []);
        q('cc-box').hidden = !d.captions; others = d.captions || { on: false }; drawCaps();
        paint(d.set); count(d.n);
      } else if (d.t === 'msg') { add(d.m); settled(d.m.id); }
      else if (d.t === 'gone-msg') d.ids.forEach(function (n) { settled(n); if (done[n]) { forgetDone(n); drawAsks(); } if (all[n] && id('m' + n)) { all[n].state = 'gone'; add(all[n]); } });
      else if (d.t === 'questions') questions(d.list);
      else if (d.t === 'poll') drawPoll(d.poll);
      else if (d.t === 'watch') drawWatch(d.watch);
      else if (d.t === 'alert') newAlert(d.alert);
      else if (d.t === 'past') drawPast(d.list);
      else if (d.t === 'host-only') { stop = true; ws.close(); location.replace('/live/host/'); }
      else if (d.t === 'captions') { others = d; drawCaps(); }
      else if (d.t === 'wait') waiting(d.m);
      else if (d.t === 'set') paint(d.set);
      else if (d.t === 'next') savedShow(d.at);
      else if (d.t === 'count') count(d.n);
      else if (d.t === 'blocked') blocked(d.list);
      else if (d.t === 'mods') moderators(d.list);
      else if (d.t === 'helpers') {
        helpers(d.list);
        q('fresh').hidden = !d.fresh;
        if (d.fresh) {
          freshLink = location.origin + (d.fresh.host ? '/live/host/#k=' : '/live/desk/#k=') + d.fresh.key;
          q('fresh-note').textContent = 'The private link for ' + d.fresh.name + ' is ready. It is shown only now, so copy it before you leave this page.';
        }
      } else if (d.t === 'no') {
        if (d.to === 'key') { stop = true; try { localStorage.removeItem(SAVED); } catch (err) {} locked(d.why); ws.close(); }
        else if (d.to === 'next') answer(d.why, d.ask);
        else toast(d.why);
      }
    };
  }
  function count(n) { q('count').textContent = n; q('count-word').textContent = n === 1 ? 'person on the page' : 'people on the page'; onPage = n; turnout(); }
  setInterval(function () {
    if (!q('work').hidden) nextShow();
    if (!ws || ws.readyState !== 1) return;
    if (heard && Date.now() - heard > 70000) { ws.close(); return; }
    ws.send('ping');
  }, 25000);
  connect();
})();
