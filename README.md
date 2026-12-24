# Dua: a decentralised everything app

Chat and calls, plus 15 tools you can use alone or share with a server. It is a static site: people connect directly to each other.

Vite + React + strict TypeScript + Tailwind + official shadcn/ui components. No backend of your own.

## Run
    npm install
    npm run dev
    npm run lint    # no warnings allowed
    npm test        # permissions, formulas, money and game rules
    npm run build   # type checks, then builds

## Publish on GitHub Pages
Push to `main`, then set Settings → Pages → Source to **GitHub Actions**.
The workflow is in `.github/workflows/deploy.yml`.

## Features
Servers with invite links, text and voice/video channels, screen share, direct messages, replies,
reactions, mentions, pins, search (Ctrl/Cmd+K), files up to 25 MB, voice messages, presence,
roles (owner, admin, moderator), bans, encrypted local storage and encrypted backups.

## Tools
Every tool has a space picker. "Just me" stays on your device; a server shares it live with the people there.

| Tool | What it does |
| --- | --- |
| Tasks | A board with due dates, owners and drag and drop |
| Docs | Markdown with checkboxes. Several people can type at once, or offline, and the text merges (Yjs) |
| Sheets | Spreadsheets with formulas, CSV import and export |
| Calendar | Plans, due tasks and server events together, with .ics export |
| Draw | A shared drawing board |
| Split | Shared costs and the fewest payments to settle them |
| Feed | Posts, photos, likes and replies |
| Games | Chess, four in a row, reversi and three in a row against people or the computer, plus Merge, Mines and Snake |
| Beats | A shared 16-step drum machine |
| Code | HTML, CSS and JavaScript in a locked frame with no network access |
| Study | Shared decks with private spaced repetition |
| Habits | Daily streaks |
| Focus | A timer with rain, waves or a low hum |
| Files | Every file that was shared |
| Toolbox | QR codes, passwords, units, picture shrinking, text, dice and teams, world clock |

Also: a home page that gathers what needs you, Ctrl/Cmd+K to open, find or calculate anything, chat commands (type `/`),
playing a video file to everyone in a voice channel, and installing Dua as an app that opens offline.

## How it works
- Each server is a mesh: members connect directly to each other (WebRTC). Peers find each other
  through public Nostr relays using Trystero.
- Every message, channel, role and ban is signed by its author. Each peer checks permissions itself.
- History is shared between members, so you can catch up from anyone who is online.

## Limits
- At least one other member must be online for you to join or catch up.
- A mesh suits small groups: about 6 people on video, or a few dozen in text.
- A ban stops honest members talking to that account. The banned person keeps old history, and with
  the same invite could return under a new account. For a hard reset, make a new server.
- Public relays and STUN servers see IP addresses and connection timing, not message content.
  Server members can see each other's IP addresses.
- Some networks block direct connections; add a TURN relay in Settings.
- Record times are set by their author. A device that has known about a ban or a posting rule for 10 minutes refuses anything new
  that breaks it, but someone who has just joined can still be sent backdated messages.
- Everyone in a server needs this version of Dua to see each other's tools. Older versions ignore them.
- If an admin is demoted, members joining later may not see channels that admin created.
- Direct messages reach someone only while you share a server and are both online.
- No password reset exists.

## Friends, settings and safety
- Friends page with requests, for people who share a server with you
- Profiles with custom status, pronouns and banner colour; Online, Idle, Do not disturb and Invisible
- Safety codes to verify who you are talking to, and local blocking
- Themes, accent colours, compact mode, spoilers (`||text||`), streamer mode
- Mic test, camera test, input and output device selection, password change


You stay signed in on a browser until you log out. The browser keeps a non-exportable unlock key, not your password, so log out on shared computers.

## Server customisation
- Soundboard with built-in and uploaded sounds, plus an entrance sound
- Server icon, banner, wallpaper, accent colour, tag, nickname and join messages
- Custom emoji, stickers and coloured roles
- Channel categories, emoji icons, topics, announcement channels, slow mode and voice limits
- Permissions, rules, AutoMod, move or disconnect from voice, audit log, unban
- Polls, events, saved messages, reminders, forwarding and private notes

