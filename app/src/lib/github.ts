// Build-time fetch of public, non-fork repos for the "More on my GitHub" grid.
// If GitHub is unreachable the build still succeeds and the grid shows only the button.
import repos from '../data/repos.json';

const cfg = repos as { pin: string[]; hide: string[]; descriptions: Record<string, string> };

// Site rule: the word 'CV' never appears on the site.
const BANNED = /\bCVs?\b/i;
const describe = (name: string, text: string | null) => {
  const override = cfg.descriptions[name];
  if (override) return override;
  return text && !BANNED.test(text) ? text : null;
};

export interface Repo {
  name: string;
  description: string | null;
  language: string | null;
  stars: number;
  updated: string;
  url: string;
}

const USER = 'Aryboy240';
// headline projects already have chapters on /projects
const HEADLINE = ['video-share-project', 'ecommerce-project', 'miku-music-bot', 'homeoptic', 'autopr'];

export const LANG_COLOURS: Record<string, string> = {
  TypeScript: '#7FA8FF',
  JavaScript: '#F5E27A',
  Python: '#5EEAD4',
  Java: '#F472D0',
  Blade: '#9A8CF5',
  PHP: '#9A8CF5',
  HTML: '#F49A6B',
  CSS: '#78F0FC',
  Batchfile: '#A8F7FD',
  Shell: '#A8F7FD',
};

interface ApiRepo {
  name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  pushed_at: string;
  html_url: string;
  fork: boolean;
  private: boolean;
}

export async function getRepos(): Promise<Repo[]> {
  const hide = new Set([...HEADLINE, ...cfg.hide.map((n) => n.toLowerCase())]);
  const pin = cfg.pin.map((n) => n.toLowerCase());
  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'koralabs-site-build' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const all = (await res.json()) as ApiRepo[];
    return all
      .filter((r) => !r.fork && !r.private && !hide.has(r.name.toLowerCase()))
      .sort((a, b) => {
        const pa = pin.indexOf(a.name.toLowerCase());
        const pb = pin.indexOf(b.name.toLowerCase());
        if (pa !== -1 || pb !== -1) return (pa === -1 ? 1e3 : pa) - (pb === -1 ? 1e3 : pb);
        return +new Date(b.pushed_at) - +new Date(a.pushed_at);
      })
      .slice(0, 12)
      .map((r) => ({
        name: r.name,
        description: describe(r.name, r.description),
        language: r.language,
        stars: r.stargazers_count,
        updated: r.pushed_at,
        url: r.html_url,
      }));
  } catch (err) {
    console.warn('[github] could not load repos:', (err as Error).message);
    return [];
  }
}
