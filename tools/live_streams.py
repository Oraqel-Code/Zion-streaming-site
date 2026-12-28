#!/usr/bin/env python3
"""Write the Live Streams playlist into the home, shows and live pages from tools/live-streams.json.

After each live show:
  1. Upload it to watch.zionstreaming.com, make it public and copy its id (the end of its /w/ address).
  2. Put its picture in images/past/ twice: <art>.webp (1280 x 720) and <art>-480.webp (480 x 270).
  3. Add it at the top of tools/live-streams.json, then run:

    python tools/live_streams.py
    python tools/stamp.py

The top show fills the big screen. The videos play on the page, without ads (/past.js).
Without scripts, each show opens at watch.zionstreaming.com.
"""
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ('index.html', 'shows/index.html', 'live/index.html')
BLOCK = re.compile(r'(<!-- PLAYLIST[^>]*-->\n).*?([ ]*<!-- /PLAYLIST -->)', re.S)
PLAY = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false"><path fill="currentColor" d="M24 17.5v29a2 2 0 0 0 3 1.7l24-14.5a2 2 0 0 0 0-3.4L27 15.800a2 2 0 0 0-3 1.700z"/></svg>'


def link(show):
    return f'href="https://watch.zionstreaming.com/w/{show["id"]}" target="_blank" rel="noopener"'


def row(show, first):
    now = ' aria-current="true"' if first else ''
    return f'''          <li><a {link(show)} data-play="{show["id"]}"{now}>
            <img src="/images/past/{show["art"]}-480.webp" width="480" height="270" loading="lazy" alt="">
            <span><b>{html.escape(show["name"], quote=False)}</b> <span>{show["day"]}</span> <span>{show["long"]}</span></span>
          </a></li>
'''


def playlist(shows):
    top = shows[0]
    name = html.escape(top['name'], quote=False)
    rows = ''.join(row(show, n == 0) for n, show in enumerate(shows))
    return f'''    <div class="past__box" data-past="box">
      <div class="past__main">
        <div class="past__screen" data-past="screen">
          <a class="past__play" data-past="play" {link(top)} aria-label="Play {name}">
            <img src="/images/past/{top["art"]}.webp" width="1280" height="720" loading="lazy" alt="">
            <span class="past__disc">{PLAY}</span>
          </a>
        </div>
        <h3 data-past="name">{name}</h3>
        <p data-past="when">{top["day"]}, {top["long"]}</p>
      </div>
      <div class="past__side"><div class="past__in">
        <p class="past__count"><b>Playlist</b> <span>{len(shows)} shows</span></p>
        <ol class="past__list" data-past="list" aria-label="Choose a show">
{rows}        </ol>
        <button class="zh-btn zh-btn--line past__all" type="button" data-past="all" hidden>Show all {len(shows)}</button></div>
      </div>
    </div>
'''


def main():
    shows = json.loads((ROOT / 'tools/live-streams.json').read_text(encoding='utf-8'))
    for show in shows:
        assert show['id'], f'{show["name"]}: no video id yet'
        assert (ROOT / f'images/past/{show["art"]}-480.webp').exists(), f'{show["art"]}: no small picture'
    assert (ROOT / f'images/past/{shows[0]["art"]}.webp').exists(), 'the top show needs its large picture'
    for name in PAGES:
        page = ROOT / name
        raw = page.read_bytes().decode('utf-8')
        nl = '\r\n' if '\r\n' in raw else '\n'
        text, n = BLOCK.subn(lambda m: m[1] + playlist(shows) + m[2], raw.replace('\r\n', '\n'))
        assert n == 1, f'{name}: found {n} playlists'
        page.write_bytes(text.replace('\n', nl).encode('utf-8'))
        print(f'{name}: {len(shows)} shows')


if __name__ == '__main__':
    main()
