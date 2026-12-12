// /music runtime: fills now playing, month stats, top-track bars and the artist cluster from stats.json.
// Ported from Music.dc.html renderVals() (spots, palette, bar colours).
import { loadStats, renderSynced, type Stats } from '../lib/stats';

const PAL = [
  ['#FFD6F5', '#B0399A', '#F472D0'],
  ['#D4CCFF', '#5B4BC4', '#9A8CF5'],
  ['#A8F7FD', '#18A9C4', '#30D8F0'],
];
/** [x, y, size] in the 1248×560 cluster stage */
const SPOTS = [
  [600, 280, 230],
  [330, 190, 170],
  [880, 175, 175],
  [150, 380, 130],
  [400, 440, 140],
  [790, 440, 150],
  [1060, 330, 135],
  [1150, 120, 105],
];

function el(tag: string, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const fmt = (n: number, dp = 0) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: dp }) : '—');

function fillNow(s: Stats | null, fresh: boolean) {
  const l = s?.now?.listening;
  const table = document.querySelector<HTMLElement>('[data-turntable]');
  const label = document.querySelector('[data-now-label]')!;
  const track = document.querySelector('[data-now-track]')!;
  const artist = document.querySelector('[data-now-artist]')!;
  const playing = !!(fresh && l?.track && l.playing !== false);
  table?.classList.toggle('playing', playing);
  if (l?.track) {
    label.textContent = playing ? '● NOW PLAYING' : 'LAST PLAYED';
    track.textContent = l.track;
    artist.textContent = [l.artist, l.album].filter(Boolean).join(' · ');
  } else {
    label.textContent = 'NOW PLAYING';
    track.textContent = 'Nothing right now';
    artist.textContent = '';
  }
}

function fillStats(s: Stats | null) {
  const m = s?.music?.month;
  const set = (k: string, v: string) => {
    const e = document.querySelector(`[data-mstat="${k}"]`);
    if (e) e.textContent = v;
  };
  set('plays', m ? fmt(m.plays) : '—');
  set('hours', m ? `${fmt(m.hours, 1)}h` : '—');
  set('artists', m ? fmt(m.artists) : '—');
  set('albums', m ? fmt(m.newAlbums) : '—');
}

function fillTracks(s: Stats | null) {
  const list = document.querySelector<HTMLElement>('[data-tracks]');
  if (!list) return;
  list.replaceChildren();
  const tracks = [...(s?.music?.topTracks ?? [])].sort((a, b) => b.plays - a.plays).slice(0, 10);
  if (!tracks.length) {
    list.append(el('li', 'empty', 'No plays yet this month.'));
    return;
  }
  const max = tracks[0].plays || 1;
  tracks.forEach((t, i) => {
    const li = el('li');
    li.dataset.reveal = 'left';
    li.style.setProperty('--d', `${(0.05 + i * 0.06).toFixed(2)}s`);
    const rank = el('span', 'rank', String(i + 1));
    rank.style.color = i === 0 ? '#F472D0' : i < 3 ? '#FFD6F5' : '#8E86B0';
    const bar = el('div', 'bar');
    const fill = el('div', 'fill');
    fill.style.width = `${Math.max(12, Math.round((t.plays / max) * 100))}%`;
    fill.style.background = `linear-gradient(90deg, rgba(176,57,154,.55), ${i < 3 ? '#F472D0' : '#9A4FC9'})`;
    const text = el('div', 'bar-text');
    const title = el('span', 'bar-title', `${t.track} `);
    title.append(el('span', undefined, `· ${t.artist}`));
    text.append(title, el('span', 'bar-plays', `${t.plays} plays`));
    bar.append(fill, text);
    li.append(rank, bar);
    list.append(li);
  });
}

function fillArtists(s: Stats | null) {
  const list = document.querySelector<HTMLElement>('[data-artists]');
  if (!list) return;
  list.replaceChildren();
  const artists = [...(s?.music?.topArtists ?? [])].sort((a, b) => b.plays - a.plays).slice(0, SPOTS.length);
  if (!artists.length) {
    list.append(el('li', 'empty', 'No plays yet this month.'));
    return;
  }
  artists.forEach((a, i) => {
    const [x, y, size] = SPOTS[i];
    const c = PAL[i === 0 ? 0 : i % 3];
    const li = el('li');
    li.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    li.dataset.reveal = 'pop';
    li.style.setProperty('--d', `${(0.1 + i * 0.08).toFixed(2)}s`);
    // focusable so keyboard users can reveal the play count too
    const wrap = el('span', 'artist');
    wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', `${a.artist}, ${a.plays} plays this month`);
    const bob = el('span', 'bob');
    bob.style.cssText = `animation-duration:${6 + (i % 3)}s;animation-delay:${-i * 0.8}s`;
    const core = el('span', 'acore');
    core.style.cssText = `background:radial-gradient(circle at 35% 28%, ${c[0]}, ${c[1]} 72%);box-shadow:0 0 ${i === 0 ? 50 : 26}px ${c[2]}, inset 0 1px 0 rgba(252,252,252,.45)`;
    const name = el('span', 'aname', a.artist);
    name.style.fontSize = `${Math.round(Math.max(13, size / 9))}px`;
    name.setAttribute('aria-hidden', 'true');
    const plays = el('span', 'plays', `${a.plays} plays`);
    plays.setAttribute('aria-hidden', 'true');
    core.append(name, plays);
    bob.append(core);
    wrap.append(bob);
    li.append(wrap);
    list.append(li);
  });
  scaleCluster();
}

function scaleCluster() {
  const stage = document.querySelector<HTMLElement>('[data-cluster-stage]');
  const list = document.querySelector<HTMLElement>('[data-artists]');
  if (!stage || !list || matchMedia('(max-width: 767px)').matches) {
    if (stage) stage.style.height = '';
    return;
  }
  const k = Math.min(1, stage.clientWidth / 1248);
  list.style.transform = `scale(${k})`;
  stage.style.height = `${Math.round(560 * k)}px`;
}

let bound = false;
async function init() {
  if (!document.querySelector('[data-music]')) return;
  if (!bound) {
    bound = true;
    addEventListener('resize', scaleCluster, { passive: true });
  }
  const res = await loadStats();
  renderSynced(res);
  fillNow(res.stats, res.fresh);
  fillStats(res.stats);
  fillTracks(res.stats);
  fillArtists(res.stats);
  document.dispatchEvent(new CustomEvent('koralabs:reveal-refresh'));
}
document.addEventListener('astro:page-load', init);
