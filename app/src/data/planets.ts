// Every page is a planet. Colours from the mockups' `pal` / `sys` tables.
export type PlanetId = 'home' | 'projects' | 'homelab' | 'anime' | 'markets' | 'music' | 'about';

export interface Planet {
  id: PlanetId;
  name: string;
  abbr: string;
  href: string;
  /** highlight (gradient start) */
  hi: string;
  /** body colour (gradient end) */
  fill: string;
  glow: string;
}

export const planets: Record<PlanetId, Planet> = {
  home: { id: 'home', name: 'Home', abbr: 'KL', href: '/', hi: '#1A2A4A', fill: '#0B0A1E', glow: '#30D8F0' },
  projects: { id: 'projects', name: 'Projects', abbr: 'DEV', href: '/projects', hi: '#DDEBFF', fill: '#3B6FD8', glow: '#7FA8FF' },
  homelab: { id: 'homelab', name: 'Homelab', abbr: 'LAB', href: '/homelab', hi: '#A8F7FD', fill: '#18A9C4', glow: '#30D8F0' },
  anime: { id: 'anime', name: 'Anime', abbr: 'ANI', href: '/anime', hi: '#D4CCFF', fill: '#5B4BC4', glow: '#9A8CF5' },
  markets: { id: 'markets', name: 'Markets', abbr: 'MKT', href: '/markets', hi: '#CCFFF6', fill: '#0F8F84', glow: '#5EEAD4' },
  music: { id: 'music', name: 'Music', abbr: 'MUS', href: '/music', hi: '#FFD6F5', fill: '#B0399A', glow: '#F472D0' },
  about: { id: 'about', name: 'About', abbr: 'ABT', href: '/about', hi: '#FFFFFF', fill: '#8FB8C4', glow: '#E6FBFF' },
};

/** Order the planets orbit in (home constellation + corner systems). */
export const orbitOrder: PlanetId[] = ['projects', 'homelab', 'anime', 'markets', 'music', 'about'];

/** Colours the fling overlay uses when flying home (mockup: arriveAt(core, '#30D8F0', '#0B0A1E')). */
export const homeWarp = { hi: '#30D8F0', fill: '#0B0A1E' };
