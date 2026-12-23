# Dua: a decentralised Discord-style app

Vite + React + strict TypeScript + Tailwind + official shadcn/ui components. No backend of your own.

## Run
    npm install
    npm run dev
    npm run lint    # no warnings allowed
    npm run build   # type checks, then builds

## Publish on GitHub Pages
Push to `main`, then set Settings → Pages → Source to **GitHub Actions**.
The workflow is in `.github/workflows/deploy.yml`.

## Features
Servers with invite links, text and voice/video channels, screen share, direct messages, replies,
reactions, mentions, pins, search (Ctrl/Cmd+K), files up to 25 MB, voice messages, presence,
roles (owner, admin, moderator), bans, encrypted local storage and encrypted backups.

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

