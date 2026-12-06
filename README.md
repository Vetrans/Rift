# DEADSHOT-OSS

An open-source, \$0-hostable 3D multiplayer browser FPS inspired by `deadshot.io`, built with **React Three Fiber, Three.js, custom GLSL shaders, TypeScript, Fastify, binary WebSockets, and MongoDB**.

## Features
- **Mandatory Verified Google Email Login**: Only verified Google accounts (`email_verified === true` verified cryptographically via `jose` + Google JWKS) can enter lobbies or play. No guest mode.
- **2 Maps with Fixed Logical Spawns**:
  - **Ironworks** (`96m × 72m` big industrial warehouse, max 10 players)
  - **Outpost** (`44m × 36m` small symmetric courtyard, max 6 players)
- **4 Guns + Knife + 2 Frag Grenades**:
  - Choose `AR`, `SMG`, `Sniper`, or `Shotgun` on every spawn/respawn.
  - Every player automatically spawns with a **Combat Knife** (`[3]`) and **2 Frag Grenades** (`[4]` / `[G]`).
  - **Zero item drops on death**.
- **Modes & Custom Lobbies**: Public & Private **FFA** and **TDM** with Queue map/mode vetoes and all 14 Match Modifiers.
- **Meta Systems**: 7-tab Settings (including live Crosshair preview & Gamepad API), Locker with Rarity/Wear tiers & 6-skin Trade Up, 100% free Coin Shop + Prize Wheel, Daily/Weekly Challenges, Friends + Party Drawer, Account Stats, and Leaderboards.

---

## Local Development Setup

### 1. Prerequisites
- **Node.js 24+** (`node -v`)
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a free **MongoDB Atlas M0** URI.
- A free **Google OAuth 2.0 Web Client ID**:
  1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
  2. Create **OAuth client ID → Web application**.
  3. Add `http://localhost:5173` (and your production URL later) under **Authorized JavaScript origins**.
  4. Copy the Client ID into `.env`.

### 2. Install & Run
```bash
cp .env.example .env
# Edit .env with your GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID
npm install
npm run build --workspace=@deadshot-oss/shared
npm run dev
```
- Client: `http://localhost:5173`
- Server + WebSocket: `http://localhost:3001`

### 3. Tests & Typecheck
```bash
npm run typecheck
npm test
npm run build
```

---

## Free (\$0) Open-Source Hosting Guide

1. **Database — MongoDB Atlas M0 (Free Forever)**:
   - Create an M0 cluster, grab the `mongodb+srv://...` URI, and set `MONGODB_URI`.
2. **Frontend — Vercel or Netlify (Free Tier)**:
   - Import the repo; `vercel.json` and `netlify.toml` are preconfigured.
   - Set `VITE_API_URL`, `VITE_WS_URL`, and `VITE_GOOGLE_CLIENT_ID`.
3. **Authoritative Game Server — Oracle Cloud Always Free / Render / Fly.io**:
   - Deploy `apps/server/Dockerfile` with `PORT=3001`, `NODE_ENV=production`, `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `JWT_SECRET`, and `CORS_ORIGIN=https://your-frontend.vercel.app`.

---

## License
MIT — see [LICENSE](LICENSE). Contributions welcome in [CONTRIBUTING.md](CONTRIBUTING.md)!
