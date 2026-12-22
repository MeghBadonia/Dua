# Duo: private peer-to-peer app for two

Vite + React + Tailwind with shadcn-style components. No backend of your own.

## Run
    npm install
    npm run dev

## Put it on GitHub Pages
1. Make a new repository and push this folder to the `main` branch.
2. Repository Settings → Pages → Source: **GitHub Actions**.
3. The included workflow builds and publishes it. Open the link it shows.

## Use
1. Each of you opens the link and creates an account (name + password).
2. Swap peer codes and paste each other's code.
3. Keep the app open on both sides. It connects by itself.

## Privacy
- Chats, files and your private key are encrypted on the device (AES-GCM, key derived from your password).
- Calls, messages and files go directly between you, encrypted by WebRTC.
- The handshake is signed. Someone who does not hold your partner's key cannot connect as them.
- The public PeerJS service sees your peer IDs, IP addresses and connection details, not your content.
  Use **Copy/paste** to skip it.
- STUN servers (Google, Cloudflare) see your IP address. Your partner can see it too.
- Whoever controls the website's code controls the app. Host it from your own repository.
- No password reset exists. Download an encrypted backup now and then.
