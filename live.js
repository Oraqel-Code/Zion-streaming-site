/* The live page: the opening screen over the player, the chat, reactions, team cards and thank-yous.

   Three things decide what a visitor sees:
     the clock     window.ZM_START, kept by /updates.js: the show the team saved on /live/desk/, or the date in that file
     the team      what they press on /live/desk/
     the stream    whether Rumble says we are on air, asked through the chat service
   If the chat service cannot be reached, the page shows OneStream's own chat instead and goes by the clock. */
(function () {
  'use strict';
  var room = document.getElementById('room');
  if (!room) return;

  var SAVED = 'zs-chat';
  var MINUTE = 60000, HOUR = 60 * MINUTE;
  var KEEP = 200; // messages kept on the page
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var address = local ? 'ws://127.0.0.1:8799' : room.getAttribute('data-room');

  function q(name) { return room.querySelector('[data-live="' + name + '"]'); }
  function put(name, text) { var el = q(name); if (el && el.textContent !== text) el.textContent = text; }
  function make(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function icon(id, size) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#i-' + id); svg.appendChild(use); return svg;
  }
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function write(key, value) { try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch (e) {} }

  // ------------------------------------------------------------- the player's size
  /* OneStream draws its video and its white chat inside one frame. We lay that frame out wider than the screen and
     cut the chat off, so only the video shows. These numbers are OneStream's own layout, measured 2026-12-26:
       up to 768 wide   the video fills the width less 8, the chat sits underneath
       from 1054        the chat takes 30% on the right and the video the rest, less 14; it stops growing at 1208 */
  var frame = document.getElementById('player');
  var crop = room.querySelector('.screen__crop');
  function fit() {
    var w = crop.clientWidth;
    if (!w) return;
    if (room.getAttribute('data-chat') === 'theirs') { frame.style.cssText = ''; return; }
    var wide = w > 760, inner = wide ? Math.min(w, 830) : w, k = w / inner;
    frame.style.cssText = 'width:' + (wide ? Math.ceil((inner + 15) / .7) : inner + 8) + 'px;height:' + (wide ? Math.ceil(inner * 9 / 16) + 24 : 960) +
      'px;transform:scale(' + k + ') translate(-4px,-4px)';
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(crop); else window.addEventListener('resize', fit);

  function useChat(whose) {
    if (room.getAttribute('data-chat') === whose) return;
    room.setAttribute('data-chat', whose);
    fit();
  }

  // ------------------------------------------------------------- soon, near, live, ended
  var set = { show: 'auto', liveAt: 0, open: true, slow: 3, backup: false, topic: '', card: null };
  var air = null;        // true, false, or null when nobody knows
  var offFor = 0;        // when the stream was first seen off air after the show began
  var opened = false;    // the visitor asked for the player
  var loadedAt = Date.now();
  var stage = '';
  var start = window.ZM_START || 0;
  var LINES = ['Be still. Move with purpose.', 'The chat is open. Tell us where you are watching from.', 'Have a question for the show? Write it in the chat.'];

  function decide(now) {
    var custom = document.documentElement.getAttribute('data-broadcast') === 'custom'; // the team posted another date
    if (set.show !== 'auto') return set.show;
    if (custom || !start || now < start) return 'soon';
    if (now > start + 6 * HOUR) return 'ended';
    if (now < start + 10 * MINUTE && air === false) return 'near';
    if (now > start + 45 * MINUTE && air === false && offFor && now - offFor > 90000) return 'ended';
    return 'live';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function draw() {
    var now = Date.now(), next = decide(now);
    if (next === 'soon') {
      var left = Math.max(0, Math.floor((start - now) / 1000));
      var known = start > now && document.documentElement.getAttribute('data-broadcast') !== 'custom';
      q('clock').hidden = !known;
      q('local').hidden = !known;
      put('d', String(Math.floor(left / 86400))); put('h', pad(Math.floor(left % 86400 / 3600)));
      put('m', pad(Math.floor(left % 3600 / 60))); put('s', pad(left % 60));
      q('d').parentNode.hidden = left < 86400;
      if (!calm && Math.floor(now / 1000) % 8 === 0) turnLine(Math.floor(now / 8000) % LINES.length);
    }
    if (next === 'live') {
      var since = Math.floor((now - (set.show === 'live' && set.liveAt ? set.liveAt : start)) / 1000);
      put('badge', 'Live now' + (since > 0 && since < 43200 ? '  ' + (since >= 3600 ? Math.floor(since / 3600) + ':' + pad(Math.floor(since % 3600 / 60)) : Math.floor(since / 60)) + ':' + pad(since % 60) : ''));
    }
    if (next !== stage) change(next);
  }

  function change(next) {
    var before = stage;
    stage = next;
    room.setAttribute('data-stage', next);
    document.documentElement.classList.toggle('is-live', next === 'live');
    var cover = q('opening'), skip = q('skip');
    var hide = next === 'live' || (opened && next !== 'ended');
    if (next !== 'live') put('badge', next === 'ended' ? 'The show has ended' : next === 'near' ? 'Starting any moment' : 'Next broadcast');
    q('clock').hidden = next !== 'soon'; q('local').hidden = next !== 'soon';
    put('skip', next === 'ended' ? 'Back to the player' : 'Open the player now');
    // The player is the gold button. After the show, the replay is: it comes first on the page and shows only then.
    skip.className = next === 'ended' ? 'opening__plain' : 'zh-btn';
    if (next === 'ended') {
      put('title', 'Thank you for watching.');
      put('line', 'The replay goes up on Rumble.');
    } else {
      title();
      if (next === 'near') put('line', 'We are about to begin. Stay right here.');
      else if (next === 'soon' && before) put('line', LINES[0]);
    }
    // A page that has been open for a while gets a fresh player when the show starts.
    if (next === 'live' && before && Date.now() - loadedAt > 3 * MINUTE && !opened) frame.src = frame.getAttribute('src');
    cover.hidden = hide;
    room.classList.toggle('is-covered', !hide);
    if (next === 'live') offFor = 0;
  }
  function title() {
    put('topic', set.topic); q('topic').hidden = !set.topic;
    if (stage === 'ended') return;
    var h = q('title');
    h.classList.toggle('is-long', set.topic.length > 32);
    h.classList.toggle('is-longest', set.topic.length > 60);
    if (set.topic) { put('title', set.topic); return; }
    if (!h.querySelector('em')) { h.textContent = 'Sunday night, '; h.appendChild(make('em', '', 'together')); }
  }
  function turnLine(i) {
    var el = q('line');
    if (el.textContent === LINES[i] || (i && !canWrite())) return;
    el.classList.add('is-turning');
    setTimeout(function () { if (stage === 'soon') el.textContent = LINES[i]; el.classList.remove('is-turning'); }, 450);
  }
  q('skip').addEventListener('click', function () {
    opened = true; q('opening').hidden = true; room.classList.remove('is-covered'); frame.focus();
  });

  function where() {
    if (!start) return;
    var there = new Date(start), here = '';
    try {
      var mountain = there.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Denver' });
      here = there.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      var day = there.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
      put('local', day + ', ' + here + (here === mountain ? ' Mountain' : ' where you are'));
    } catch (e) { /* the date above still says it */ }
  }
  where();
  // The team set another show: forget what we knew about the last one, and put the artwork back.
  document.addEventListener('zm-show', function () {
    if (start === window.ZM_START) return;
    start = window.ZM_START; air = null; offFor = 0; opened = false;
    where(); change(decide(Date.now())); draw();
  });

  // ------------------------------------------------------------- the view
  var view = q('view');
  function look(big) {
    room.setAttribute('data-view', big ? 'big' : 'side');
    view.setAttribute('aria-pressed', String(big));
    view.querySelector('span').textContent = big ? 'Chat beside video' : 'Bigger video';
  }
  look(read('zs-live-view') === 'big');
  view.addEventListener('click', function () {
    var big = room.getAttribute('data-view') !== 'big';
    look(big); write('zs-live-view', big ? 'big' : null);
  });

  // ------------------------------------------------------------- the chat: what it shows
  var list = q('list'), more = q('more'), note = q('note');
  var mine = {}, noteTimer = 0;

  var stick = true; // the reader is at the newest message, so keep them there
  function atEnd() { return list.scrollHeight - list.scrollTop - list.clientHeight < 60; }
  function toEnd() { stick = true; list.scrollTop = list.scrollHeight; more.hidden = true; }
  // Only the reader moving up lets go of the newest message. The box getting shorter does not.
  var lastTop = 0;
  list.addEventListener('scroll', function () {
    if (atEnd()) { stick = true; more.hidden = true; } else if (list.scrollTop < lastTop - 2) stick = false;
    lastTop = list.scrollTop;
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (stick) toEnd(); });
  if (window.ResizeObserver) new ResizeObserver(function () { if (stick) toEnd(); }).observe(list);
  more.addEventListener('click', toEnd);

  function tell(text, stay, good) {
    note.textContent = text || ''; note.hidden = !text; note.classList.toggle('is-good', !!good);
    clearTimeout(noteTimer);
    if (text && !stay) noteTimer = setTimeout(function () { note.hidden = true; }, 6000);
  }
  /* What a moderator just did, with a way back, right where the message was. It stays until the next thing they do, or 20 seconds. */
  var undone = 0, undoTimer = 0;
  function did(d) {
    clearTimeout(undoTimer);
    var old = document.getElementById('m' + undone);
    if (old && old.classList.contains('msg--undo')) drop([undone]);
    undone = 0;
    if (d.do === 'undo' || document.getElementById('m' + d.id)) return;
    var li = make('li', 'msg msg--undo'), b = make('button', '', 'Undo');
    li.id = 'm' + (undone = d.id);
    li.appendChild(make('span', '', d.do === 'block' ? d.name + ' is blocked.' : 'Message removed.'));
    b.type = 'button'; b.addEventListener('click', d.undo || function () { send({ t: 'mod', do: 'undo', id: d.id }); });
    li.appendChild(b);
    place(li, d.id); list.classList.remove('is-empty');
    if (stick) toEnd();
    undoTimer = setTimeout(did, 20000, { do: 'undo' });
  }
  function dollars(cents) { return '$' + (cents % 100 ? (cents / 100).toFixed(2) : cents / 100); }
  /* One round letter for each person, as on YouTube. The same name always gets the same color, here and on the team page. */
  function face(m) {
    var h = 0, name = String(m.name || ''), el = make('span', 'face');
    el.setAttribute('aria-hidden', 'true');
    if (m.kind === 'team') { el.className = 'face face--team'; var i = make('img'); i.src = '/images/favicon.svg'; i.alt = ''; el.appendChild(i); return el; }
    for (var n = 0; n < name.length; n++) h = (h * 31 + name.charCodeAt(n)) % 12;
    el.className = 'face face--' + h; el.textContent = (Array.from(name.replace(/[^\p{L}\p{N}]/gu, ''))[0] || '?').toUpperCase();
    return el;
  }

  /* Only the team may post links, and only safe ones become links. Everything else stays plain text. */
  function words(el, text, links) {
    if (!links) { el.appendChild(document.createTextNode(text)); return; }
    text.split(/(https:\/\/[^\s<>"']+)/g).forEach(function (part, i) {
      if (i % 2) { var a = make('a', '', part.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')); a.href = part; a.target = '_blank'; a.rel = 'noopener'; el.appendChild(a); }
      else if (part) el.appendChild(document.createTextNode(part));
    });
  }

  function row(m) {
    var li = make('li', 'msg msg--' + m.kind);
    li.id = 'm' + m.id;
    var p = make('p', 'msg__text');
    li.appendChild(face(m));
    p.appendChild(make('b', 'msg__name', m.name));
    if (m.q) p.appendChild(make('span', 'msg__q', 'Question'));
    if (m.kind === 'super') p.appendChild(make('span', 'msg__sum', dollars(m.amount || 0)));
    if (m.kind === 'team') p.appendChild(make('span', 'lv-hide', ' (team)'));
    p.appendChild(document.createTextNode(' '));
    words(p, m.text, m.kind === 'team');
    li.appendChild(p);
    dots(li, m);
    if (m.mod) badge(li, true);
    return li;
  }

  /* The badge everyone sees beside a moderator's name. A moderator's own messages have no dots: only an admin can touch those. */
  function badge(li, on) {
    var name = li.querySelector('.msg__name'), was = li.querySelector('.msg__mod');
    if (on && !was) name.insertAdjacentElement('afterend', make('span', 'msg__team msg__mod', 'Moderator'));
    if (!on && was) was.parentNode.removeChild(was);
    li.classList.toggle('is-moderator', !!on);
  }
  /* Moderators see these on viewers' messages, and the team on every message. The chat service checks every press, so showing them would give nobody anything. */
  function dots(li, m) {
    var b = make('button', 'msg__dots', '\u22ef'), acts = null, sure = 0;
    b.type = 'button'; b.setAttribute('aria-label', 'Moderate this message from ' + m.name); b.setAttribute('aria-expanded', 'false');
    function shut() { clearTimeout(sure); if (acts) li.removeChild(acts); acts = null; b.setAttribute('aria-expanded', 'false'); }
    b.addEventListener('click', function () {
      if (acts) { shut(); return; }
      acts = make('div', 'msg__acts');
      if (crew) { crew.menu(acts, m); reveal(); return; }
      var off = make('button', '', 'Remove'), block = make('button', '', 'Block');
      off.type = block.type = 'button';
      off.addEventListener('click', function () { send({ t: 'mod', do: 'remove', id: m.id }); });
      block.addEventListener('click', function () {
        if (block.className) { send({ t: 'mod', do: 'block', id: m.id }); return; }
        block.className = 'is-sure'; block.textContent = 'Block ' + m.name + '?';
        sure = setTimeout(function () { block.className = ''; block.textContent = 'Block'; }, 4000);
      });
      acts.appendChild(off); acts.appendChild(block); reveal();
    });
    function reveal() { li.appendChild(acts); b.setAttribute('aria-expanded', 'true'); acts.scrollIntoView({ block: 'nearest' }); }
    li.appendChild(b);
  }

  // One that was put back goes where it was.
  function place(li, id) {
    var after = list.lastElementChild;
    while (after && Number(after.id.slice(1)) > id) after = after.previousElementSibling;
    list.insertBefore(li, after ? after.nextElementSibling : list.firstChild);
  }
  function add(m, quiet) {
    var was = document.getElementById('m' + m.id);
    if (was) { if (!was.classList.contains('msg--undo')) return; list.removeChild(was); }
    var follow = quiet || stick || mine[m.id];
    var li = row(m);
    if (quiet) li.classList.add('is-old');
    // It slides in once. Without this, hiding and showing the list would play it again for every message.
    li.addEventListener('animationend', function () { li.classList.add('is-old'); });
    place(li, m.id);
    while (list.children.length > KEEP) list.removeChild(list.firstChild);
    list.classList.remove('is-empty');
    if (follow) toEnd(); else more.hidden = false;
  }
  function drop(ids, undoStays) {
    ids.forEach(function (id) { var el = document.getElementById('m' + id); if (el && !(undoStays && el.classList.contains('msg--undo'))) list.removeChild(el); });
    if (!list.children.length) list.classList.add('is-empty');
  }

  function card() {
    var box = q('card'), c = set.card;
    var key = c ? String(c.at) : '';
    if (box.getAttribute('data-at') === key) return;
    box.setAttribute('data-at', key);
    box.textContent = ''; box.hidden = !c;
    if (!c) return;
    var p = make('p', 'chat__card-text');
    p.appendChild(make('span', 'chat__card-who', 'Pinned by the team'));
    p.appendChild(document.createTextNode(' ' + c.text));
    box.appendChild(p);
    if (/^https:\/\//.test(c.url || '')) {
      var a = make('a', 'zh-link', c.label || 'Open'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; box.appendChild(a);
    }
  }

  // ------------------------------------------------------------- the chat: writing
  var join = q('join'), say = q('say'), open = q('open'), me = q('me'), myFace = q('face'), text = document.getElementById('lv-text');
  var who = read(SAVED), named = false, joinShown = 0, joining = false, isMod = false;
  var crew = null; // the team's tools, from crew.js, in a browser that holds a team link

  function canWrite() { return online && set.open && !set.backup; }
  function forms() {
    var team = !!crew && !named, ok = team ? online && !set.backup : canWrite();
    say.hidden = !((named || team) && ok);
    if (named || team || !ok) join.hidden = true;
    open.hidden = named || team || !join.hidden;
    room.classList.toggle('is-joining', !join.hidden);
    open.disabled = !ok;
    open.textContent = !online ? 'Connecting to the chat' : !set.open ? 'The chat is closed right now' : 'Join the chat';
    me.hidden = !named && !team; q('leave').hidden = team; q('desk').hidden = !crew;
    room.classList.toggle('is-mod', named && isMod); room.classList.toggle('is-crew', !!crew);
    q('asking').hidden = team || !can.ask;
    if (q('asking').hidden) asking = false;
    askLook();
    text.placeholder = team ? 'Write as the team' : asking ? 'Ask your question' : 'Say something';
    var shown = team ? crew.name : named ? who.name : '', faceKey = (team ? 'team ' : '') + shown;
    if (shown && myFace && myFace.getAttribute('data-name') !== faceKey) { myFace.textContent = ''; myFace.appendChild(face({ name: shown, kind: team ? 'team' : 'chat' })); myFace.setAttribute('data-name', faceKey); }
    if (shown) me.querySelector('span').textContent = team ? 'You write as ' + shown + '.' : 'You are ' + shown + (crew ? ', an admin.' : isMod ? ', a moderator.' : '.');
  }
  open.addEventListener('click', function () {
    join.hidden = false; joinShown = Date.now(); forms(); tell('');
    document.getElementById('lv-name').focus();
  });
  join.addEventListener('submit', function (e) {
    e.preventDefault();
    if (joining) return;
    tell('');
    var name = join.elements.name.value.trim(), email = join.elements.email.value.trim();
    if (!name) { tell('Please enter your name.', true); join.elements.name.focus(); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { tell('Please enter a valid email address.', true); join.elements.email.focus(); return; }
    joining = send({ t: 'join', name: name, email: email, website: join.elements.website.value, ms: Date.now() - joinShown });
    if (!joining) tell('The chat is reconnecting. Please try again in a moment.');
    setTimeout(function () { joining = false; }, 4000);
  });
  function grow() { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight + 4, 130) + 'px'; }
  text.addEventListener('input', grow);
  text.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); post(); }
  });
  say.addEventListener('submit', function (e) { e.preventDefault(); post(); });
  function post() {
    var value = text.value.trim();
    if (!value) return;
    if (crew && !named) { if (crew.say(value)) { text.value = ''; grow(); tell(''); toEnd(); } return; }
    if (!send(asking ? { t: 'say', text: value, q: true } : { t: 'say', text: value })) tell('The chat is reconnecting. Your message is still here.');
  }
  // "Ask the hosts": the next message goes to them as a question, and the switch turns itself off once it is sent.
  var asking = false;
  function askLook() { q('ask').setAttribute('aria-pressed', String(asking)); say.classList.toggle('is-asking', asking); }
  q('ask').addEventListener('click', function () { asking = !asking; forms(); });
  q('leave').addEventListener('click', function () {
    named = isMod = asking = false; did({ do: 'undo' }); who = null; write(SAVED, null); send({ t: 'leave' }); join.reset(); forms();
  });

  // ------------------------------------------------------------- reactions
  var layer = q('taps'), waiting = { amen: 0, heart: 0, flame: 0 }, own = { amen: 0, heart: 0, flame: 0 }, tapTimer = 0;
  function float(kind) {
    if (calm || document.hidden || layer.children.length > 30) return;
    var el = make('span', 'tap tap--' + kind);
    if (kind === 'amen') el.textContent = 'Amen'; else el.appendChild(icon(kind, 40));
    var secs = 12 + Math.random() * 3;
    el.style.setProperty('--x', Math.random().toFixed(2));
    el.style.animationDuration = secs.toFixed(2) + 's, ' + (2.4 + Math.random()).toFixed(2) + 's';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) layer.removeChild(el); }, secs * 1000 + 200);
  }
  function flood(kind, n) { for (var i = 0; i < Math.min(n, 12); i++) setTimeout(float, i * 420 + Math.random() * 200, kind); }
  q('react').addEventListener('click', function (e) {
    var b = e.target.closest('[data-react]');
    if (!b) return;
    var kind = b.getAttribute('data-react');
    float(kind);
    b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit');
    waiting[kind]++;
    if (tapTimer) return;
    tapTimer = setTimeout(function () {
      tapTimer = 0;
      Object.keys(waiting).forEach(function (k) {
        var n = Math.min(5, waiting[k]); waiting[k] = 0;
        if (n && send({ t: 'react', k: k, n: n })) own[k] += n;
      });
    }, 800);
  });

  // ------------------------------------------------------------- likes and polls
  /* The chat service names what it offers when a page connects. An older one names nothing, and these stay hidden. */
  var can = {};
  /* A random name for this browser, so that it likes once and votes once. It says nothing about the person. */
  var device = read('zs-device');
  if (typeof device !== 'string' || device.length < 16) {
    device = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('');
    write('zs-device', device);
  }

  var likeButton = q('like'), liked = false, likeCount = 0, likeWas = null;
  function paintLike() {
    likeButton.hidden = !can.like;
    likeButton.disabled = !online;
    likeButton.setAttribute('aria-pressed', String(liked));
    q('likes').hidden = !likeCount;
    put('likes', likeCount.toLocaleString('en-US'));
  }
  likeButton.addEventListener('click', function () {
    var was = { liked: liked, n: likeCount };
    if (!send({ t: 'like', on: !liked })) return;
    likeWas = was; liked = !liked; likeCount = Math.max(0, likeCount + (liked ? 1 : -1));
    likeButton.classList.remove('is-hit'); void likeButton.offsetWidth; if (liked) likeButton.classList.add('is-hit');
    paintLike();
  });

  var pollBox = q('poll'), poll = null, choice = null, folded = false;
  function setPoll(next) {
    if (!next || !poll || next.id !== poll.id) { choice = null; folded = false; pollBox.textContent = ''; }
    poll = next;
    drawPoll();
  }
  function buildPoll() {
    var head = make('div', 'poll__head'), fold = make('button', 'poll__fold'), ask = make('p', 'poll__q', poll.q), answers = make('div', 'poll__list');
    head.appendChild(make('p', 'poll__tag'));
    head.appendChild(make('p', 'poll__info'));
    fold.type = 'button'; fold.addEventListener('click', function () { folded = !folded; drawPoll(); });
    head.appendChild(fold);
    ask.id = 'lv-poll-q';
    answers.setAttribute('role', 'group'); answers.setAttribute('aria-labelledby', ask.id);
    poll.a.forEach(function (label, i) {
      var b = make('button', 'poll__a'), mark = icon('check', 20);
      b.type = 'button'; mark.setAttribute('class', 'poll__mark');
      b.appendChild(make('span', 'poll__fill'));
      b.appendChild(mark);
      b.appendChild(make('span', 'poll__label', label));
      b.appendChild(make('span', 'poll__pct'));
      b.addEventListener('click', function () {
        if (!poll || poll.ended || choice === i) return;
        if (!send({ t: 'vote', id: poll.id, choice: i })) tell('The chat is reconnecting. Please try again in a moment.');
      });
      answers.appendChild(b);
    });
    // Short answers sit two to a row, which leaves more room for the messages.
    pollBox.classList.toggle('is-short', poll.a.every(function (label) { return label.length <= 11; }));
    pollBox.appendChild(head); pollBox.appendChild(ask); pollBox.appendChild(answers);
  }
  /* Whole numbers that add up to 100. */
  function shares(counts, total) {
    var exact = counts.map(function (n) { return total ? n * 100 / total : 0; }), out = exact.map(Math.floor);
    var left = total ? 100 - out.reduce(function (a, b) { return a + b; }, 0) : 0;
    exact.map(function (x, i) { return [x - out[i], i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; })
      .slice(0, left).forEach(function (x) { out[x[1]]++; });
    return out;
  }
  function drawPoll() {
    pollBox.hidden = !poll;
    if (!poll) return;
    if (!pollBox.firstChild) buildPoll();
    var results = poll.ended || choice !== null, total = poll.n.reduce(function (a, b) { return a + b; }, 0), pct = shares(poll.n, total);
    pollBox.classList.toggle('is-results', results);
    pollBox.classList.toggle('is-ended', !!poll.ended);
    pollBox.classList.toggle('is-folded', folded);
    pollBox.querySelector('.poll__tag').textContent = poll.ended ? 'Final result' : 'Poll';
    pollBox.querySelector('.poll__info').textContent = results ? total.toLocaleString('en-US') + (total === 1 ? ' vote' : ' votes') : 'Tap to vote';
    var fold = pollBox.querySelector('.poll__fold');
    fold.textContent = folded ? 'Show' : 'Hide';
    fold.setAttribute('aria-expanded', String(!folded));
    [].forEach.call(pollBox.querySelectorAll('.poll__a'), function (b, i) {
      b.setAttribute('aria-pressed', String(choice === i));
      b.setAttribute('aria-disabled', String(!!poll.ended));
      b.querySelector('.poll__fill').style.width = results ? pct[i] + '%' : '0';
      b.querySelector('.poll__pct').textContent = results ? pct[i] + '%' : '';
    });
  }

  // ------------------------------------------------------------- live captions
  /* The team's computer sends the show's sound and the chat service writes it down. The words come here only when
     this browser has captions on. */
  var ccButton = q('cc'), caps = q('caps'), screen = room.querySelector('.screen');
  var ccOn = read('zs-cc') === true, running = false;
  var said = '', now = '', segment = '', quietTimer = 0, late = [];
  var QUIET_MS = 6000;

  function clearCaps() {
    late.forEach(clearTimeout); late = [];
    clearTimeout(quietTimer);
    said = now = segment = '';
    put('caps-text', '');
    caps.classList.add('is-quiet');
  }
  function paintCaps() {
    var offered = !!can.cc && running && online;
    var shown = offered && ccOn;
    ccButton.hidden = !offered;
    ccButton.setAttribute('aria-pressed', String(ccOn));
    if (caps.hidden === !shown) return;
    caps.hidden = !shown;
    screen.classList.toggle('has-caps', shown);
    if (!shown) clearCaps();
  }
  /* A line still being heard is replaced as it grows. A finished one stays, and the next follows it. */
  function hear(d) {
    if (!ccOn) return;
    clearTimeout(quietTimer);
    if (d.id !== segment && now) { said = (said + ' ' + now).slice(-240); }
    segment = d.id; now = d.text;
    if (d.final) { said = (said + ' ' + now).slice(-240); now = ''; }
    put('caps-text', (said + ' ' + now).trim());
    caps.classList.remove('is-quiet');
    quietTimer = setTimeout(function () { caps.classList.add('is-quiet'); said = now = ''; }, QUIET_MS);
  }
  function caption(d) {
    var wait = (Number(set.ccDelay) || 0) * 1000;
    if (!wait) { hear(d); return; }
    var timer = setTimeout(function () { late.splice(late.indexOf(timer), 1); hear(d); }, wait);
    late.push(timer);
  }
  ccButton.addEventListener('click', function () {
    ccOn = !ccOn; write('zs-cc', ccOn ? true : null);
    send({ t: 'cc', on: ccOn });
    paintCaps();
  });

  // ------------------------------------------------------------- share
  var SHARE = { title: 'Zion Media live', url: 'https://www.zionstreaming.com/live/' };
  var sharing = q('sharing'), shareButton = q('share'), menu = q('share-menu'), wordTimer = 0;
  function shareOpen() {
    menu.hidden = false; menu.classList.remove('is-up');
    shareButton.setAttribute('aria-expanded', 'true');
    var at = shareButton.getBoundingClientRect();
    if (window.innerHeight - at.bottom < menu.offsetHeight + 16 && at.top > menu.offsetHeight + 16) menu.classList.add('is-up');
    menu.querySelector('[data-share]').focus({ preventScroll: true });
  }
  function shareShut(back) {
    if (menu.hidden) return;
    menu.hidden = true; shareButton.setAttribute('aria-expanded', 'false');
    if (back) shareButton.focus({ preventScroll: true });
  }
  shareButton.addEventListener('click', function () {
    if (!menu.hidden) { shareShut(); return; }
    if (!navigator.share) { shareOpen(); return; }
    navigator.share(SHARE).catch(function (e) { if (!e || e.name !== 'AbortError') shareOpen(); });
  });
  menu.addEventListener('click', function (e) {
    var item = e.target.closest('[data-share]');
    if (!item) return;
    shareShut(true);
    if (item.getAttribute('data-share') !== 'copy') return;
    (navigator.clipboard ? navigator.clipboard.writeText(SHARE.url) : Promise.reject()).then(function () {
      put('share-word', 'Link copied');
      clearTimeout(wordTimer); wordTimer = setTimeout(function () { put('share-word', 'Share'); }, 2500);
    }).catch(function () { window.prompt('Copy this link:', SHARE.url); });
  });
  sharing.addEventListener('keydown', function (e) {
    if (menu.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); shareShut(true); return; }
    var step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    var items = [].slice.call(menu.querySelectorAll('[data-share]'));
    items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
  });
  sharing.addEventListener('focusout', function (e) { if (e.relatedTarget && !sharing.contains(e.relatedTarget)) shareShut(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shareShut(true); });
  document.addEventListener('pointerdown', function (e) { if (!sharing.contains(e.target)) shareShut(); });
  window.addEventListener('blur', function () { shareShut(); }); // a tap on the video: it is another site's frame

  // ------------------------------------------------------------- the connection
  var ws = null, online = false, everOnline = false, fails = 0, beat = 0, heard = 0;
  var watching = null; // a number, or null while the team has the counter off

  function crowd() {
    var shown = online && typeof watching === 'number';
    q('watching').hidden = !shown;
    if (shown) put('watching', watching.toLocaleString('en-US') + ' watching now');
  }

  function send(body) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(body)); return true;
  }
  function apply(next) {
    var closed = set.open;
    set = next;
    if (window.zmUseShow) window.zmUseShow(set.startAt, set.topic, set.show === 'ended' && set.startAt <= Date.now() ? true : set.show === 'live' ? false : undefined);
    useChat(set.backup ? 'theirs' : 'own');
    card(); title(); forms(); draw();
    if (closed && !set.open) tell('');
  }
  function connect() {
    if (!address || !window.WebSocket) { useChat('theirs'); return; }
    try { ws = new WebSocket(address + '/room'); } catch (e) { lost(); return; }
    var self = ws;
    ws.onopen = function () { heard = Date.now(); };
    ws.onclose = function () { if (ws === self) lost(); };
    ws.onmessage = function (e) {
      heard = Date.now();
      if (e.data === 'pong') return;
      var d; try { d = JSON.parse(e.data); } catch (err) { return; }
      if (d.t === 'hello') {
        online = everOnline = true; fails = 0;
        put('state', '');
        watching = d.watching; crowd();
        // Start from what the room has now, so a message removed while we were away is gone here too.
        list.textContent = ''; list.classList.toggle('is-empty', !d.list.length);
        d.list.forEach(function (m) { add(m, true); });
        can = {}; (d.can || []).forEach(function (k) { can[k] = 1; });
        likeCount = d.likes || 0; paintLike();
        running = !!d.captions; clearCaps(); paintCaps();
        if (can.cc && ccOn) send({ t: 'cc', on: true });
        setPoll(d.poll || null);
        apply(d.set);
        if (d.can) send({ t: 'hi', device: device });
        if (who && who.token) send({ t: 'back', token: who.token });
        ask();
      } else if (d.t === 'set') apply(d.set);
      else if (d.t === 'watching') { watching = d.n; crowd(); }
      else if (d.t === 'msg') add(d.m);
      else if (d.t === 'gone-msg') drop(d.ids, true);
      else if (d.t === 'did') did(d);
      else if (d.t === 'mods') d.ids.forEach(function (id) { var el = document.getElementById('m' + id); if (el) badge(el, d.on); });
      else if (d.t === 'taps') {
        Object.keys(own).forEach(function (k) { var n = d[k] - Math.min(d[k], own[k]); own[k] = Math.max(0, own[k] - d[k]); flood(k, n); });
      } else if (d.t === 'sent') { mine[d.id] = 1; text.value = ''; asking = false; forms(); grow(); tell(''); toEnd(); }
      else if (d.t === 'mine') {
        liked = d.liked; paintLike();
        if (poll && d.poll === poll.id) { choice = d.choice; drawPoll(); }
      } else if (d.t === 'liked') { liked = d.on; likeCount = d.n; likeWas = null; paintLike(); }
      else if (d.t === 'likes') { likeCount = d.n; if (d.fresh) liked = false; paintLike(); }
      else if (d.t === 'poll') setPoll(d.poll);
      else if (d.t === 'captions') { running = d.on; paintCaps(); }
      else if (d.t === 'cc') caption(d);
      else if (d.t === 'voted') { setPoll(d.poll); if (poll && poll.id === d.id) { choice = d.choice; drawPoll(); } }
      else if (d.t === 'me') {
        var picked = 'mod' in d && !d.token && named && !!d.mod !== isMod; // changed while they were here, not on arrival
        joining = false; named = true; isMod = !!d.mod; who = { name: d.name, token: d.token || (who && who.token) }; write(SAVED, who);
        forms(); tell(''); if (d.token) text.focus();
        if (picked) { tell(isMod ? 'You are now a moderator. Press the three dots beside a message to remove it or block the person.' : 'You are no longer a moderator.', isMod, true); if (!isMod) did({ do: 'undo' }); }
      } else if (d.t === 'gone') { named = isMod = false; who = null; write(SAVED, null); forms(); }
      else if (d.t === 'no') {
        joining = false; tell(d.why, d.to === 'join');
        if (d.to === 'like' && likeWas) { liked = likeWas.liked; likeCount = likeWas.n; likeWas = null; paintLike(); }
      }
      else if (d.t === 'air') { air = d.on; offFor = air === false ? offFor || Date.now() : 0; draw(); }
    };
  }
  function lost() {
    ws = null; online = false; fails++;
    put('state', everOnline ? 'Reconnecting' : '');
    crowd(); forms(); paintLike(); paintCaps();
    if (fails >= 3) useChat('theirs'); // our chat is down: OneStream's takes over until ours is back
    setTimeout(connect, Math.min(30000, 1000 * Math.pow(2, Math.min(fails, 5))) * (0.6 + Math.random() * 0.8));
  }
  // A phone that slept can hold a dead connection. The answer to "ping" costs nothing.
  beat = setInterval(function () {
    if (!ws || ws.readyState !== 1) return;
    if (heard && Date.now() - heard > 70000) { ws.close(); return; }
    ws.send('ping');
  }, 25000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ws && ws.readyState === 1) ws.send('ping'); });

  /* Are we on air? Asked only around the times it changes what the page shows. */
  function ask() {
    var now = Date.now();
    if (set.show !== 'auto' || !start) return;
    if ((now > start - MINUTE && now < start + 12 * MINUTE) || (now > start + 44 * MINUTE && now < start + 6 * HOUR)) send({ t: 'air' });
  }
  setInterval(ask, 30000);

  // What crew.js may use. use(null) puts the page back to what a visitor has.
  window.zionLive = { make: make, dollars: dollars, tell: tell, drop: drop, did: did, use: function (c) { crew = c; forms(); } };

  title(); forms(); fit(); draw();
  setInterval(draw, 1000);
  connect();
})();
