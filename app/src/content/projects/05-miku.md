---
order: 5
name: Miku
slug: miku
label: Discord bot · self-hosted
home: false
blurb: A self-hosted Discord music bot with gapless playback, a live now-playing panel and lyrics.
proof: next song pre-downloads for gapless playback
stack: [TypeScript, discord.js, Lavalink 4, yt-dlp, Docker Compose]
tags: typescript · discord.js · lavalink
accent: "#F472D0"
link: https://github.com/Aryboy240/miku-music-bot
palette: magenta
chapterLabel: Discord bot · self-hosted · 2026
lead: "A self-hosted Discord music bot: paste a link or type a song name and it plays in your voice channel."
problem: "I wanted a Rythm-style music bot that I fully control: running on my own server with Docker, and needing no API keys beyond the Discord bot token."
how: Slash commands go to a TypeScript bot built on discord.js. Lavalink handles search and track details from YouTube, Spotify and SoundCloud, while the bot fetches each song with yt-dlp into a short-lived cache and streams it back through Lavalink. A live Now playing panel with buttons controls the whole queue.
highlights:
  - The next song downloads while the current one plays, so tracks run back to back
  - Spotify playlists, albums and artists load without a Spotify developer app
  - Audio effects, synced lyrics, and a join chime synthesised from scratch with ffmpeg
screenshot:
  src: /projects/miku-now-playing.webp
  alt: Miku's Now playing panel in Discord with track, progress, queue length and playback buttons
---
