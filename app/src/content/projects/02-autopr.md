---
order: 2
name: AutoPR
slug: autopr
label: AI · in use by a dev team
blurb: A command-line AI assistant that checks code changes against the ticket and drafts the reviews, test notes and docs developers usually skip. It runs on self-hosted models, so code never leaves the network.
proof: every command allowed, confirmed or blocked · undo checkpoints
stack: [Bash, jq, Git, n8n, JavaScript, Open WebUI, Self-hosted LLMs]
tags: bash · n8n · self-hosted llms
accent: "#9A8CF5"
note: Private · work tool
palette: violet
chapterLabel: AI · in use by a dev team · 2026
lead: An AI assistant that reviews code changes and writes the paperwork developers usually skip.
problem: "Every code change came with repetitive admin: checking it against the ticket, writing review comments and test notes, documenting the work. I wanted that groundwork done automatically, on AI models hosted in-house so code never leaves the network."
how: A command-line tool gathers the ticket, the code changes and local build results, then queues a job where specialised AI “bots” check each requirement and draft the comments, test notes and docs. A chat mode can debug and edit code alongside the developer, with every step needing approval.
highlights:
  - Every command is allowed, needs typed confirmation, or is blocked; secrets never reach the AI
  - Checkpoints let you undo any change the AI makes
  - Survives dropped connections and model swaps; handles 2,000+ file repos
privateNote: Private · work tool, so no code or screenshots
---
