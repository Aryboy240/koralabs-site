---
order: 1
name: KoraLabs Video
slug: koralabs-video
label: Cloud · final-year project
blurb: A video-sharing platform on Google Cloud. Uploads go straight to storage, an FFmpeg pipeline turns them into adaptive streams, and a custom player sharpens the picture as your connection allows.
proof: watch page 38s → 3s · thumbnails 97% lighter
stack: [Next.js 15, React 19, TypeScript, Firebase Functions, Firestore, Cloud Run, Pub/Sub, FFmpeg, hls.js]
tags: next.js · firebase · cloud run · ffmpeg
accent: "#78F0FC"
link: https://github.com/Aryboy240/video-share-project
palette: cyan
chapterLabel: Cloud · final-year project · 2025–26
lead: A video-sharing platform that turns any upload into smooth, adaptive streaming.
problem: "I wanted to understand how platforms like YouTube really move video around: uploads, transcoding, and playback that adapts to your connection. So I built one end to end on real cloud infrastructure."
how: Videos upload straight from the browser to cloud storage through short-lived signed links. That triggers a containerised FFmpeg service that cuts each video into 360p to 1080p streams. A custom player starts low and sharpens as it learns your connection, while 30+ cloud functions run comments, likes, subscriptions, playlists and watch history.
highlights:
  - Watch page load cut from about 38s to 2–3s
  - Thumbnails shrunk from ~1.8 MB to ~45 KB (97% lighter)
  - Live processing stages in the creator studio, from upload to ready
screenshot:
  src: /projects/koralabs-video-watch.webp
  alt: KoraLabs Video watch page with the adaptive player, title, likes and an Up Next list
---
