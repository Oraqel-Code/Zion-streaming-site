/* Channel updates: the status line, where to watch, the timeline and the sign-up form.
   Used by /updates/ and by the status card on the home page.

   The team posts updates on theziongathering.com/updates-admin. This file reads them from the
   same database next-gathering.js already reads, with the same public key. Every page ships
   with hand-written words in the HTML, so if the request fails the page still says something true. */
(function () {
  'use strict';

  var BASE = 'https://hnxkdtuisagmzhgjpxol.supabase.co/rest/v1/rpc/';
  // The gathering site's publishable key: public by design, the same one its own pages ship.
  var KEY = 'sb_publishable_7PPF5DhTU-K2x-y8xy5IaA_sK9mesxI';
  var SAVED = 'zm-updates';
  var REFRESH_MS = 3 * 60 * 1000;

  function q(name) { return document.querySelector('[data-zm="' + name + '"]'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function paras(text) {
    return String(text || '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
      .map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    return esc(day) + ' &middot; ' + esc(time);
  }

  function rpc(name, body) {
    return fetch(BASE + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, data: j }; });
    });
  }

  // ------------------------------------------------------------- where to find us
  var RUMBLE = 'https://rumble.com/user/zionmedia';

  // One line per place. Add the address and remove the slashes to switch a place on.
  var PLACES = [
    { name: 'Our live page', url: '/live/', line: 'Watch live here Sunday, December 27, with live chat.', featured: true },
    { logo: 'rumble.svg', name: 'Rumble', url: RUMBLE, line: 'Live shows. Our video library is moving here.' },
    { logo: 'youtube.svg', name: 'YouTube', url: 'https://www.youtube.com/@ShaneBaldwin911', line: 'Shane Baldwin\'s channel. Live shows' },
    { logo: 'twitch.svg', name: 'Twitch', url: 'https://www.twitch.tv/zionstreamingtv', line: 'Live shows' },
    { logo: 'kick.svg', name: 'Kick', url: 'https://kick.com/zionstreamingtv', line: 'Live shows' },
    { logo: 'x.svg', name: 'X', url: 'https://x.com/zionstreaming', line: 'Live shows, announcements and clips' },
    { logo: 'instagram.svg', name: 'Instagram', url: 'https://www.instagram.com/zionstreaming/', line: 'Live shows, clips and photos' },
    { logo: 'tiktok.svg', name: 'TikTok', url: 'https://www.tiktok.com/@zionstreaming', line: 'Short clips' },
    { logo: 'spotify.svg', name: 'Spotify', url: 'https://open.spotify.com/show/1yGg83HdSmHNABPeVVvT4j', line: 'Listen to the podcast' },
    { logo: 'applepodcasts.svg', name: 'Apple Podcasts', url: 'https://podcasts.apple.com/us/podcast/zion-media/id1817265894', line: 'Listen to the podcast' },
    { logo: 'substack.svg', name: 'Substack', url: 'https://zionstreaming.substack.com/', line: 'Just opened' },
    { logo: 'odysee.svg', name: 'Odysee', url: 'https://odysee.com/@ZionMedia:d', line: 'Just opened' },
    { logo: 'bitchute.png', name: 'BitChute', url: 'https://www.bitchute.com/channel/VCfR4bfALdpU', line: 'Just opened' },
    // { logo: 'facebook.svg', name: 'Facebook', url: '', line: '' },
    // { logo: 'discord.svg', name: 'Discord', url: '', line: '' },
  ];

  // Each platform's own logo, from /images/brands/. A place without one gets the play mark.
  function glyph(p) {
    if (p.logo) return '<span class="zm-tile__glyph zm-tile__glyph--brand" aria-hidden="true"><img src="/images/brands/' + p.logo + '" width="54" height="54" alt=""></span>';
    return '<span class="zm-tile__glyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false"><circle cx="12" cy="12" r="9.5"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/></svg></span>';
  }

  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

  // Links the team posts win over the ones above for the same site; new sites are added.
  function drawPlaces(watch) {
    var box = q('tiles');
    if (!box) return;
    var list = PLACES.map(function (p) {
      var own = host(p.url) && watch.filter(function (w) { return host(w.url) === host(p.url); })[0];
      return { logo: p.logo, name: p.name, line: p.line, featured: p.featured, url: own ? own.url : p.url };
    });
    var extra = watch.filter(function (w) {
      return !PLACES.some(function (p) { return host(p.url) === host(w.url); });
    }).map(function (w) { return { name: w.label, line: 'Watch here', url: w.url }; });
    list.splice.apply(list, [1, 0].concat(extra));
    box.innerHTML = list.map(function (p) {
      // Our own pages open in the same tab; other sites open in a new one.
      return '<a class="zm-tile' + (p.featured ? ' zm-tile--featured' : '') + '" href="' + esc(p.url) + '"' + (host(p.url) ? ' target="_blank" rel="noopener"' : '') + '>' +
        glyph(p) +
        '<span class="zm-tile__text"><span class="zm-tile__name">' + esc(p.name) + '</span><span class="zm-tile__line">' + esc(p.line) + '</span></span>' +
        '<span class="zm-tile__arrow" aria-hidden="true">&rarr;</span></a>';
    }).join('');
  }

  // ------------------------------------------------------------- next broadcast
  /* The team sets the next show on /live/desk/, in the box "Next show". The chat service gives it to every page.
     The date on the next line is only used when the service does not answer. */
  var START = Date.parse('2026-12-28T02:00:00Z'); // Sunday December 27, 7:00 PM Mountain
  var TITLE = '';
  var SERVICE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8799' : 'https://chat.zionstreaming.com';
  var REMEMBER = 'zm-show';
  var fromTeam = false; // this show came from the team, not from the line above
  var answered = false; // the service has told us so on this visit
  try {
    var last = JSON.parse(localStorage.getItem(REMEMBER) || 'null');
    if (last && last.at > START) { START = last.at; TITLE = String(last.title || ''); fromTeam = true; }
  } catch (e) {}
  window.ZM_START = START; // the live page's opening screen counts down to it
  var LIVE_MS = 2 * 60 * 60 * 1000;
  var over = null; // the service's word on whether the show has ended; without it, two hours after the start
  function running(left) { return over === null ? left > -LIVE_MS : !over; }
  var customNext = '';
  var ON_LIVE = location.pathname.indexOf('/live') === 0;
  var rumbleUrl = RUMBLE;

  function show(name, on) { var el = q(name); if (el) el.hidden = !on; }
  function set(name, text) { var el = q(name); if (el && el.textContent !== String(text)) el.textContent = text; }

  /** The start in Mountain Time, whatever clock the visitor has. */
  function mountain(parts) { parts.timeZone = 'America/Denver'; return new Date(START).toLocaleString('en-US', parts).replace(/\u202f/g, ' '); }

  /** Takes a show from the service. The live page also calls this, because it hears about a change first. */
  function useShow(at, title, ended) {
    at = Number(at) || 0; title = String(title || '');
    if (!at) return;
    var same = fromTeam && at === START && title === TITLE;
    var was = over;
    if (typeof ended === 'boolean') over = ended; else if (at !== START) over = null;
    if (same && answered && over === was) return;
    START = at; TITLE = title; fromTeam = answered = true;
    try { localStorage.setItem(REMEMBER, JSON.stringify({ at: at, title: title })); } catch (e) {}
    window.ZM_START = START;
    tick();
    if (!same) document.dispatchEvent(new Event('zm-show'));
  }
  window.zmUseShow = useShow;

  function askShow() {
    return fetch(SERVICE + '/next').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) useShow(d.at, d.title, d.over); }).catch(function () { /* the date we have stays */ });
  }

  /** Do the words the team posted name the same day and hour as the show we already count down to? */
  function sameTime(text) {
    var day = mountain({ month: 'short', day: 'numeric' }).split(' ');
    var time = /^(\d+):(\d\d) (.)/.exec(mountain({ hour: 'numeric', minute: '2-digit' }));
    return new RegExp('\\b' + day[0] + '[a-z]*\\.?\\s*' + day[1] + '\\b', 'i').test(text) &&
      new RegExp('\\b' + time[1] + (time[2] === '00' ? '(:00)?' : ':' + time[2]) + '\\s*' + time[3], 'i').test(text);
  }

  /** Every place on the page that says when the show is: data-zm-when="full", "day", "time" or "answer". */
  function sayWhen(ahead) {
    var day = mountain({ weekday: 'long', month: 'long', day: 'numeric' });
    var time = mountain({ hour: 'numeric', minute: '2-digit' }) + ' Mountain';
    var words = {
      full: day + ', ' + time, day: day, time: time,
      answer: ahead ? ', ' + day + ' at ' + time : ''
    };
    [].forEach.call(document.querySelectorAll('[data-zm-when]'), function (el) {
      var text = words[el.getAttribute('data-zm-when')];
      if (el.textContent !== text) el.textContent = text;
    });
    var line = 'Watch live here' + (ahead ? ' ' + day : '') + ', with live chat.';
    if (PLACES[0].line !== line) { PLACES[0].line = line; drawPlaces(watching); }
  }

  // Until the show is over, the button on the home and updates pages opens our own live page.
  // After it, the button offers the replay on Rumble.
  function aimState() {
    var el = q('state');
    if (!el) return;
    var here = !ON_LIVE && running(START - Date.now());
    var url = here ? '/live/' : rumbleUrl;
    if (el.getAttribute('href') === url) return;
    el.setAttribute('href', url);
    if (here) { el.removeAttribute('target'); el.removeAttribute('rel'); }
    else { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener'); }
  }

  function tick() {
    if (!q('count')) return;
    var left = START - Date.now();
    var started = left <= 0;
    // Words posted at theziongathering.com/updates-admin replace the date and countdown, unless they name the
    // same time, or the team has set a show that is still ahead.
    var custom = !!customNext && !(fromTeam && !started) && !sameTime(customNext);
    var cal = q('ics');
    if (cal && answered) cal.setAttribute('href', SERVICE + '/next.ics');
    sayWhen(!custom && running(left));
    set('next-title', TITLE);
    show('next-title', !custom && !!TITLE);
    // The live page reads this to light its "On air" sign.
    document.documentElement.setAttribute('data-broadcast', custom ? 'custom' : !started ? 'soon' : running(left) ? 'live' : 'over');
    set('next', customNext);
    show('next', custom);
    show('next-default', !custom);
    show('count', !custom && !started);
    show('live-line', !custom && !started);
    show('ics', !custom && !started && (answered || !fromTeam)); // never a calendar file for another date
    show('state', !custom && started);
    set('next-label', !custom && started ? 'Broadcast' : 'Next broadcast');
    set('state', running(left) ? (ON_LIVE ? 'Live now on Rumble' : 'Watch live now') : 'Watch the replay on Rumble');
    aimState();
    if (started) return;
    var mins = Math.ceil(left / 60000);
    set('days', Math.floor(mins / 1440));
    set('hours', Math.floor(mins % 1440 / 60));
    set('minutes', mins % 60);
  }

  var lastWatch = '', watching = [];
  function useWatch(watch) {
    var key = JSON.stringify(watch);
    if (key === lastWatch) return;
    lastWatch = key;
    watching = watch;
    drawPlaces(watch);
    var rumble = watch.filter(function (w) { return host(w.url) === 'rumble.com'; })[0];
    // The main watch buttons always open our own live page. The smaller Rumble links follow the address the team posted.
    rumbleUrl = rumble ? rumble.url : RUMBLE;
    Array.prototype.forEach.call(document.querySelectorAll('[data-zm="rumble"]'), function (a) { a.setAttribute('href', rumbleUrl); });
    aimState();
  }

  useWatch([]);
  if (q('count')) {
    tick();
    setInterval(tick, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    if (window.fetch) {
      askShow();
      // The live page is told by its chat the moment the team saves, so it asks only once.
      if (!ON_LIVE) {
        setInterval(function () { if (!document.hidden) askShow(); }, 60000);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) askShow(); });
      }
    }
  }

  // ------------------------------------------------------------- the feed
  function render(d) {
    var s = d.status || {};
    var el;
    if (s.headline) {
      (el = q('headline')) && (el.textContent = s.headline);
      (el = q('summary')) && (el.textContent = s.summary || '', el.hidden = !s.summary);
    }

    useWatch((s.watch || []).filter(function (w) { return w && w.label && safeUrl(w.url); }));
    customNext = String(s.next_broadcast || '').trim();
    tick();

    if ((el = q('timeline')) && d.updates && d.updates.length) {
      el.innerHTML = d.updates.map(function (u) {
        var link = u.link_label && safeUrl(u.link_url)
          ? '<a class="btn btn--ghost" href="' + esc(safeUrl(u.link_url)) + '" target="_blank" rel="noopener">' + esc(u.link_label) + ' <span class="arrow"></span></a>' : '';
        return '<li class="zm-entry">' +
          '<div class="zm-entry__when">' + when(u.at) + (u.pinned ? '<span class="zm-entry__pin">Pinned</span>' : '') + '</div>' +
          '<h3 class="zm-entry__title">' + esc(u.title) + '</h3><div class="zm-entry__body">' + paras(u.body) + '</div>' + link +
          '</li>';
      }).join('');
    }
    if ((el = q('checked'))) {
      el.textContent = 'Checked for news at ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '. This page checks again by itself every few minutes.';
    }
  }

  function load() {
    return rpc('media_updates_public').then(function (r) {
      if (r.ok && r.data && r.data.ok) render(r.data);
    }).catch(function () { /* the hand-written words stay */ });
  }

  if (window.fetch) {
    load();
    if (q('timeline')) {
      setInterval(function () { if (!document.hidden) load(); }, REFRESH_MS);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
    }
  }

  // ------------------------------------------------------------- copy link
  var share = q('share');
  if (share) {
    share.hidden = false;
    share.addEventListener('click', function () {
      var url = 'https://www.zionstreaming.com/updates/';
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () {
        set('share-status', 'Link copied. You can paste it into a message.');
        setTimeout(function () { set('share-status', ''); }, 4000);
      }).catch(function () { window.prompt('Copy this link:', url); });
    });
  }

  // ------------------------------------------------------------- sign up
  var form = document.getElementById('zm-form');
  if (!form) return;
  var shown = Date.now();
  var btn = document.getElementById('zm-submit');
  var msg = document.getElementById('zm-msg');
  var card = document.getElementById('zm-form-card');
  var done = document.getElementById('zm-done-card');
  var LABEL = btn.textContent;

  function saved() { try { return JSON.parse(localStorage.getItem(SAVED) || 'null'); } catch (e) { return null; } }
  function say(text, focus) { msg.textContent = text; msg.hidden = false; if (focus) focus.focus(); }
  function showDone(s) {
    card.hidden = true; done.hidden = false;
    document.getElementById('zm-done-who').textContent = 'Signed up as ' + s.email + '.';
    var note = document.getElementById('zm-done-texts');
    if (note) note.hidden = !s.texts;
  }

  // The home page asks for an email only; /updates/ also has a name, a number and the texts box.
  var phone = document.getElementById('zm-phone'), texts = document.getElementById('zm-texts'), first = document.getElementById('zm-name');
  // Ticking "text me" with no number, or typing a number, should never surprise anyone.
  if (phone && texts) phone.addEventListener('input', function () { if (!phone.value.trim()) texts.checked = false; });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.hidden = true;
    var name = first ? first.value.trim() : '';
    var email = document.getElementById('zm-email').value.trim();
    var tel = phone ? phone.value.trim() : '';
    var wantsTexts = !!(texts && texts.checked);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('Please enter a valid email address.', document.getElementById('zm-email')); return; }
    var digits = tel.replace(/\D/g, '');
    if (tel && (digits.length < 10 || digits.length > 15)) { say('That mobile number does not look complete. Include the area code, or leave it blank.', phone); return; }
    if (wantsTexts && !tel) { say('Add your mobile number to get texts, or untick the box.', phone); return; }

    btn.disabled = true; btn.textContent = 'Adding you\u2026';
    var from = new URLSearchParams(location.search).get('from') || 'zionstreaming';
    rpc('media_updates_join', {
      p_name: name, p_email: email, p_phone: tel || null, p_texts: wantsTexts, p_source: from,
      p_guard: { website: document.getElementById('zm-website').value, ms: Date.now() - shown }
    }).then(function (r) {
      btn.disabled = false; btn.textContent = LABEL;
      if (!r.ok || !r.data || !r.data.ok) {
        say((r.data && r.data.error) || 'The sign-up is not open yet. Please try again in a little while, or write to Info@zionstreaming.com and we will add you by hand.');
        return;
      }
      var s = { email: email.toLowerCase(), texts: !!(wantsTexts && tel) };
      try { localStorage.setItem(SAVED, JSON.stringify(s)); } catch (err) {}
      showDone(s);
      var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      done.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    }).catch(function () {
      btn.disabled = false; btn.textContent = LABEL;
      say('We could not reach the list just now. Check your connection and try again.');
    });
  });

  document.getElementById('zm-not-me').addEventListener('click', function () {
    try { localStorage.removeItem(SAVED); } catch (e) {}
    done.hidden = true; card.hidden = false;
    form.reset(); shown = Date.now();
    document.getElementById('zm-email').focus();
  });

  var s = saved();
  if (s && s.email) showDone(s);
})();
