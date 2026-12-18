// Client-side loader for /data/stats.json (written by n8n every 15 min).
// Missing or stale (> 2h) data: callers show "Last synced …" and hide live-only bits.

// Mirrors data/stats.schema.json (the source of truth; field sources in data/SCHEMA.md).
export interface Stats {
  updatedAt: string;
  /** dev sample only */
  sample?: boolean;
  now?: {
    watching?: { title: string; season: number; episode: number; watched?: number; total?: number; at: string; cover?: string };
    /** playing = a live Plex session right now (otherwise the latest history item) */
    listening?: { track: string; artist: string; album?: string; at: string; playing?: boolean; cover?: string };
  };
  anime?: {
    month: { episodes: number; hours: number };
    finishedThisYear: number;
    avgRating: number;
    /** monthEpisodes = episodes of that show watched this month; showWatched/showTotal = all-time progress through the show */
    recent: { title: string; season: number; episode: number; watchedAt: string; cover?: string; monthEpisodes?: number; showWatched?: number; showTotal?: number }[];
    /** genres / episodes / finishedAt are optional extras for the Hall of fame panel */
    top: { title: string; rating: number; genres?: string[]; episodes?: number; finishedAt?: string; cover?: string; review?: string }[];
    /** my reviews from the Plex community feed, newest first; rating is Plex stars ×2 */
    reviews?: { title: string; text: string; date: string; rating?: number; spoilers?: boolean; cover?: string }[];
  };
  music?: {
    /** newAlbums comes from Lidarr */
    month?: { plays: number; hours: number; artists: number; newAlbums: number };
    /** cover = album art saved by n8n */
    topTracks: { track: string; artist: string; plays: number; album?: string; cover?: string }[];
    /** cover = artist photo; about = short bio from Plex's music agent */
    topArtists: { artist: string; plays: number; cover?: string; about?: string; genres?: string[]; country?: string }[];
  };
  /** percentages only, end-of-day prices (Trading212 + a price source, via n8n) */
  markets?: {
    /** YYYY-MM-DD trading day of the closes */
    pricesAsOf: string;
    portfolioPct: number;
    holdings: {
      ticker: string;
      name: string;
      type: 'index' | 'stock' | 'other';
      weightPct: number;
      sinceBoughtPct: number;
      todayPct: number;
      /** indexed to 100 at the first point, oldest first */
      spark?: number[];
    }[];
    /** volatility 0..1 (intraday range, normalised by n8n) */
    indices: { name: string; todayPct: number; volatility: number }[];
    /** optional extra ticker-tape entries, e.g. GBP/USD */
    tape?: { sym: string; pct: number }[];
    summary?: string;
    news?: { source: string; url: string; headline: string; publishedAt: string; take: string; tickers: string[]; inPortfolio: boolean }[];
  };
  homelab?: {
    uptimeDays: number;
    containersUp: number;
    containersTotal: number;
    /** host CPU from Plex's resource stats; optional */
    cpuPct?: number;
    /** host memory in use, from the same Plex resource stats; optional */
    ramPct?: number;
    /** no source wired up yet; optional */
    storagePct?: number;
    services: { id: string; status: 'running' | 'stopped' | 'unhealthy'; upSince?: string }[];
  };
}

export interface StatsResult {
  stats: Stats | null;
  /** true when live-only bits should be shown */
  fresh: boolean;
  updatedAt: Date | null;
}

const STALE_MS = 2 * 60 * 60 * 1000;
let pending: Promise<StatsResult> | null = null;

export function loadStats(): Promise<StatsResult> {
  if (pending) return pending;
  pending = fetch('/data/stats.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<Stats>) : null))
    .catch(() => null)
    .then((stats) => {
      const updatedAt = stats?.updatedAt ? new Date(stats.updatedAt) : null;
      const valid = updatedAt && !Number.isNaN(updatedAt.getTime());
      // ?stale in the URL forces the stale state, for testing
      const forced = new URLSearchParams(location.search).has('stale');
      const fresh = !!valid && !forced && Date.now() - updatedAt.getTime() < STALE_MS;
      return { stats, fresh, updatedAt: valid ? updatedAt : null };
    });
  // allow a refetch on the next page view
  setTimeout(() => (pending = null), 60_000);
  return pending;
}

export function timeAgo(d: Date): string {
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 90) return 'just now';
  const m = s / 60;
  if (m < 60) return `${Math.round(m)} min ago`;
  const h = m / 60;
  if (h < 36) return `${Math.round(h)}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** Fill every [data-synced] element on the page. */
export function renderSynced(res: StatsResult) {
  document.querySelectorAll<HTMLElement>('[data-synced]').forEach((el) => {
    el.textContent = res.updatedAt ? `Last synced ${timeAgo(res.updatedAt)}` : 'Live stats unavailable right now';
  });
}
