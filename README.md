# RIFT

A 3D multiplayer tactical arena FPS built with **React Three Fiber, Three.js, custom GLSL shaders, TypeScript, Fastify, binary WebSockets, and MongoDB**.

## Features
- **Mandatory Verified Google Email Login**: Only verified Google accounts (`email_verified === true` verified cryptographically via `jose` + Google JWKS) can enter lobbies or play.
- **2 Maps with Fixed Logical Spawns**:
  - **Ironworks** (`96m × 72m` industrial warehouse, max 10 players)
  - **Outpost** (`44m × 36m` symmetric courtyard, max 6 players)
- **4 Guns + Knife + 2 Frag Grenades**:
  - Choose `AR`, `SMG`, `Sniper`, or `Shotgun` on every spawn/respawn.
  - Every operator spawns with a **Combat Knife** (`[3]`) and **2 Frag Grenades** (`[4]` / `[G]`).
  - Automatic magazine reload on empty + 3D reload/slide animations and zero item drops on death.
- **Custom Match Briefings**: Private **FFA** and **TDM** lobbies with shareable Room Codes and all 14 Match Modifiers.

---

## Local Development Setup

### 1. Prerequisites
- **Node.js 24+** (`node -v`)
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a **MongoDB Atlas M0** URI.
- A **Google OAuth 2.0 Web Client ID**:
  1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
  2. Create **OAuth client ID → Web application**.
  3. Add `http://localhost:5173` (and your production URL) under **Authorized JavaScript origins**.
  4. Copy the Client ID into `.env`.

### 2. Install & Run
```bash
cp .env.example .env
# Edit .env with your GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID
npm install
npm run build --workspace=@rift/shared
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

## Deployment Architecture

1. **Database — MongoDB Atlas / Railway MongoDB**: Set `MONGODB_URI`.
2. **Frontend — Vercel / Netlify**: Preconfigured in `vercel.json` and `netlify.toml`. Set `VITE_API_URL`, `VITE_WS_URL`, and `VITE_GOOGLE_CLIENT_ID`.
3. **Authoritative Game Server — Railway / Docker**: Deploy `apps/server/Dockerfile` with `PORT=3001`, `NODE_ENV=production`, `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `JWT_SECRET`, and `CORS_ORIGIN`.

---

## License
MIT — see [LICENSE](LICENSE). Contributions welcome in [CONTRIBUTING.md](CONTRIBUTING.md)!
