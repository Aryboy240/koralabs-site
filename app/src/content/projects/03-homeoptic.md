---
order: 3
name: HomeOptic
slug: homeoptic
label: Web · full-stack app
blurb: "Practice management for opticians who visit patients at home: online booking requests, eye-exam records, PDF reports generated in the background, and NHS forms worked out and pre-filled automatically."
proof: six queued jobs · booking requests expire on their own
stack: [Laravel, PHP 8.3, SQLite, Alpine.js, Tailwind, DomPDF]
tags: laravel · alpine.js · tailwind
accent: "#78F0FC"
link: https://github.com/Aryboy240/HomeOptic
palette: cyan
chapterLabel: Web · full-stack app · 2026
lead: Practice management for opticians who visit patients at home.
problem: Most optician software is built for high-street practices and handles home visits badly, so I built one around the home-visit workflow, from online booking to NHS forms.
how: Staff manage patients, a diary and four-tab eye-exam records; signing off an exam generates a PDF report in the background. Customers request a slot on a public booking page, and approving it creates the patient, the appointment and a confirmation email in one go. Reminders pick email, then SMS, then letter, and NHS form eligibility is worked out and pre-filled automatically.
highlights:
  - Six queued background jobs, verified from database event to delivered email
  - Booking requests nudge the admin at 24 hours and auto-decline at 48
  - Repository, Factory, Observer and Strategy patterns agreed before any code
screenshot:
  src: /projects/homeoptic-home.webp
  alt: HomeOptic landing page with the home-visit booking hero
---
