// ===== SETTINGS: edit these =====
// Writes /koralabs-data/stats.json for koralabs.uk (mount the repo's data/ folder there, see deploy/DEPLOY.md).
// Shape: data/SCHEMA.md + data/stats.schema.json in the site repo. PUBLIC FILE: no URLs, IPs, tokens or money.
const now = DateTime.now().setZone('Europe/London');
return [{ json: {
  OUT_DIR: '/koralabs-data',
  PLEX: 'http://host.docker.internal:32400',
  ANIME_SECTION: 3,
  MUSIC_SECTION: 5,
  ACCOUNT_ID: 1, // Plex server owner
  PLEX_USERNAME: 'aryboy240', // whose reviews to publish from the Plex community feed
  DOCKER: 'http://docker-socket-proxy:2375',
  OLLAMA: 'http://host.docker.internal:11434',
  // Docker container name or network alias -> service id on the /homelab map (unlisted containers are ignored)
  CONTAINERS: {
    'nginx-proxy-manager': 'nginx', 'npm': 'nginx',
    'koralabs-site': 'site',
    'pihole': 'pihole', 'pi-hole': 'pihole',
    'immich_server': 'immich', 'immich-server': 'immich', 'immich': 'immich',
    'n8n': 'n8n',
    'flaresolverr': 'flaresolverr',
    'prowlarr': 'prowlarr', 'sonarr': 'sonarr', 'radarr': 'radarr', 'lidarr': 'lidarr',
    'beets': 'beets', 'slskd': 'slskd', 'spotify-to-plex': 'spotify-to-plex',
    'plex': 'plex',
    'seerr': 'seerr', 'byparr': 'byparr', 'waha': 'waha', 'miku-bot': 'miku', 'deunhealth': 'deunhealth',
    'docker-socket-proxy': 'docker-proxy', 'cloudflare-ddns-root': 'ddns'
  },
  // Hall of fame: how many are shown, and rank -> exact Plex show title. Pinned shows take that rank; any rank
  // left unpinned is filled in rating order (a show bumped off a pinned rank drops below the ones shown).
  HALL_SIZE: 10,
  HALL_PINS: {
    1: 'Re: Zero - Starting Life in Another World',
    2: 'Love Unseen Beneath the Clear Night Sky',
    3: 'Attack on Titan',
    4: 'Witch Hat Atelier',
    5: 'Rascal Does Not Dream of Bunny Girl Senpai',
    6: 'My Teen Romantic Comedy SNAFU',
    7: 'Your Lie in April',
    8: 'Kaguya-sama: Love Is War',
    9: 'Code Geass: Lelouch of the Rebellion',
    10: 'Cyberpunk: Edgerunners'
  },
  monthStart: Math.floor(now.startOf('month').toSeconds()),
  yearStart: Math.floor(now.startOf('year').toSeconds()),
  nowIso: now.toUTC().toISO({ suppressMilliseconds: true })
} }];
