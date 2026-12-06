# RIFT — Open-Source 3D Browser FPS Design Specification

**Date:** 2026-12-06  
**Workspace:** `c:\Users\hrish\Hrishabh\_myprojects\Web\Game`  
**Status:** Ready for User Approval

---

## 1. Intent & Why

Build an open-source, community-contributable, \$0-hosted 3D multiplayer browser first-person shooter inspired by `classic browser arena FPS games`, delivering crisp WebGL2 gunplay, movement (slide, jump, crouch, ADS), lobbies, progression, and custom matches while keeping the codebase clean, modular, and easy for contributors to learn from and extend.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Mandatory Verified Google Email Authentication**: Only users with a verified Google email account (`email_verified === true`) can log in, enter the lobby, matchmake, or play. **No guest play** is allowed anywhere in the client or server.
- **RIFT-Grade 3D Feel (60–120 FPS)**: Stylized low-poly 3D arenas, first-person weapon viewmodels with ADS/scope zoom, bullet tracers, red enemy outlines, slide-momentum movement, hitmarkers, killfeed, and spatial Web Audio SFX.
- **Focused v1 Scope**:
  - **2 Maps**: 1 Big Map (`Ironworks`) + 1 Small Map (`Outpost`), each with **fixed, logical spawn/respawn points** aligned with map cover and lanes.
  - **4 Guns + Knife + 2 Frag Grenades**: On every spawn and respawn, the player selects 1 of 4 guns (`AR`, `SMG`, `Sniper`, `Shotgun`) and automatically spawns with a **Knife** and **2 Frag Nades** (refreshed on respawn). **No weapons or items drop when a player is killed.**
  - **2 Game Modes**: **`FFA`** (Free-For-All) and **`TDM`** (Team Deathmatch), playable via Public Matchmaking or Private/Custom Lobbies (with `Queue` veto preferences and all 14 `MATCH SETTINGS` modifiers).
- **Meta Systems**: 7-tab Settings (with live Crosshair preview & Gamepad support), Locker (skins, rarity, wear tiers, Trade Up), Coin Shop + Prize Wheel, Daily/Weekly Challenges, Friends + Party Drawer, Account Stats, and Leaderboards.
- **100% Free-to-Host & Open-Source Ready**: MIT-licensed monorepo designed for free-tier cloud deployment, with data-driven registries for adding maps, guns, and skins.

### Non-Goals
- No real-money payments, Gem purchasing, or pay-to-win mechanics (Shop & Prize Wheel run purely on earned in-game Coins).
- No proprietary/ripped copyrighted assets from `classic browser arena FPS games`; all 3D geometry, textures, sprays, and Web Audio SFX are original procedural/CC0/generated assets.
- No guest fallback or anonymous matchmaking.
- No Domination, Kill Confirmed, CTF, or round-based 2v2 elimination in v1 (`FFA` and `TDM` only).
- No dropped weapons, ammo packs, or grenade pickups on death.

### Anti-Goals
- **Monolithic obfuscated 2D-canvas UI**: Menus and HUD overlays stay clean React + Tailwind components over the WebGL canvas so contributors can inspect and modify UI easily.
- **Client-authoritative hit registration**: Movement bounds, grenade trajectories, damage, and kills are validated server-side with lag compensation.
- **Cross-site cookie fragility**: Auth must work seamlessly across separate free-tier hosts (e.g., `*.vercel.app` ↔ `*.onrender.com`) without relying on cross-site cookies.

---

## 3. Technical Constraints & Architectural Calls

*(Items marked **[Architect Call]** were settled for \$0 hosting, anti-cheat integrity, and cross-origin reliability; confirm or override before planning.)*

- **Runtime & Tooling**: Node.js `v24+` LTS (`v24.20.0`), npm `11+` workspaces, TypeScript strict mode across all packages.
- **Database**: MongoDB (`9.0` locally via Mongoose + Zod validation; compatible with MongoDB Atlas M0 free tier).
- **Auth Transport [Architect Call]**: Google Identity Services (GIS) on client → `POST /api/auth/google` verifies the Google ID Token (`RS256`) via `jose` against Google's JWKS (`https://www.googleapis.com/oauth2/v3/certs`), enforcing `aud === GOOGLE_CLIENT_ID`, valid Google `iss`, and `email_verified === true`. Server returns a signed **Bearer JWT** (`Authorization: Bearer <token>`) plus a short-lived single-use **WebSocket ticket** (`POST /api/auth/ws-ticket`) rather than `SameSite=Lax` cookies, so separate free-tier hostnames (`vercel.app` + `onrender.com`) work out-of-the-box without third-party cookie issues.
- **Physics & Server Authority [Architect Call]**: Shared deterministic **60 Hz** capsule-vs-AABB/ramp physics engine in `packages/shared` (running identically in client prediction and server simulation, while server broadcasts binary snapshots at **30 Hz**), paired with **Rapier3D WASM (`@dimforge/rapier3d-compat`) / Three.js BVH** on the client for smooth visual effects, tracers, and surface spray/impact decals. Keeping movement simulation in pure TypeScript shared colliders avoids spinning up heavy per-room WASM instances on constrained free-tier VPS CPUs while guaranteeing identical collision geometry.
- **Hitreg & Grenades [Architect Call]**: On `C2S_FIRE`, the server rewinds target hitboxes (1-second ring buffer, max 250 ms rewind) to `clientTime` and traces from the **server's rewound authoritative eye position** along the validated aim vector (`yaw/pitch` consistency check). Frag grenades (`C2S_THROW_NADE`) are simulated server-side with deterministic bounce/gravity over a `2.5s` fuse and radial damage falloff.
- **Client 3D & UI**: React 19, Vite, Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, custom GLSL shaders (tracers, scope vignette, skybox, enemy rim outline), Tailwind CSS v4, Framer Motion, Web Audio API. DPR clamped to `[1, 1.5]`.
- **Multi-Region Topology [Architect Call]**: Config-driven `REGIONS` registry (supports `/rp` RTT pings + region selector in Settings), defaulting to 1 primary free-tier node (`global` / `default`) with zero-config support for adding community-hosted regional WebSocket URLs via environment config.

---

## 4. Approaches Considered

1. **Approach 1 (Selected): Modular TypeScript Monorepo (`R3F + Three.js + Shared Physics/Rapier` Client, `Fastify + Binary WebSocket` Authoritative Server, `MongoDB + Mongoose` Persistence)**
   - Clean separation of 3D rendering, shared physics/catalogs, React/Tailwind UI, binary WS netcode, and MongoDB schemas.
2. **Approach 2: Pure Vanilla Three.js + 2D `<canvas>` UI**
   - *Rejected*: Harder for open-source contributors to modify menus/HUD; skips React/Tailwind/Framer Motion.
3. **Approach 3: Serverless + WebRTC P2P Only**
   - *Rejected*: Vulnerable to host cheating and host-disconnect match drops.

---

## 5. Detailed System Design

### 5.1 Monorepo Structure
```text
/
├── apps/
│   ├── web/                  # Vite + React + R3F + Three.js + Rapier3D/BVH + Tailwind v4
│   └── server/               # Node 24 + Fastify REST + Binary WS game/party server + Mongoose
├── packages/
│   └── shared/               # Types, Zod schemas, weapon/map/skin catalogs, deterministic physics, binary protocol
├── docs/
│   └── superpowers/specs/    # Design specs & contributor docs
├── package.json              # npm workspaces root
├── .env.example              # GOOGLE_CLIENT_ID, JWT_SECRET, MONGODB_URI, CORS_ORIGIN, PORT
├── LICENSE                   # MIT
└── CONTRIBUTING.md           # Guide to adding maps, weapons, and skins
```

### 5.2 Mandatory Google Email Gate (`apps/server` + `apps/web`)
- **No Guest Access**: Unauthenticated clients only see the 3D blurred lobby backdrop and a **"Sign in with Google to Play"** modal. Every `/api/*` (except `/api/health`, `/api/auth/google`, `/api/public/playercount`) and every WebSocket upgrade rejects unauthenticated users with `401`.
- **Verification**: `POST /api/auth/google` validates Google ID token via `jose` (`createRemoteJWKSet`), enforces `email_verified === true`, upserts `UserModel` by `googleSub`, seeds starter skins (4 `Default` Flawless skins + 1 `Default` Spray + `500` Coins + 3 Daily + 3 Weekly challenges) on first login, and returns `{ token, user }`.
- **Username Setup**: First-time Google logins without a username complete a one-step handle modal (`3–20` chars, unique) before entering `PLAY GAME`.
- **Testing & Local Dev**: Automated tests generate real ephemeral RSA keys (`jose.generateKeyPair`) to test full cryptographic JWT verification. Production (`NODE_ENV=production`) fails closed if `GOOGLE_CLIENT_ID` is missing; local dev provides clear setup instructions for a free Google OAuth Client ID.

### 5.3 Weapons, Knife & Frag Grenades (`packages/shared/src/catalog/weapons.ts`)
Every spawning/respawning player picks 1 of the **4 primary guns** and automatically receives:
- **Slot 1**: Chosen Primary Gun (unlimited reserve ammo, magazine reload; infinite mag when `Infinite Ammo` modifier is active).
- **Slot 2 / `[3]`**: **Knife** (fast melee slash: `55` front / `100` backstab damage, `1.8m` range, `+15%` move speed while held).
- **Utility / `[4]` or `[G]`**: **2 Frag Grenades** per life (throw arc, wall/floor bounce, `2.5s` fuse, `110` max center damage falling off to `0` at `6.5m` radius; self-damage capped at `50%`).
- **Death Rule**: **Zero items drop on death.**

| ID | Name | Role | Mag | Fire Rate (RPM) | Base Dmg | Headshot Mult | Reload (s) | ADS FOV | Spread / Mechanics |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `ar` | **Assault Rifle** | Medium all-rounder | 30 | 600 | 24 | 1.6x (38) | 1.70s | 65° (Red-dot) | Automatic, low recoil kick |
| `smg` | **SMG** | Close-range rush | 40 | 850 | 17 | 1.5x (25) | 1.50s | 72° (Holo) | Automatic, fast move/ADS |
| `sniper` | **Sniper Rifle** | Long-range precision | 4 | 48 | 85 | 2.0x (170) | 2.03s | 28° (Scope overlay) | Bolt-action, pinpoint ADS, high hip spread |
| `shotgun` | **Shotgun** | Close-quarters burst | 4 | 85 | 14/pellet | 1.4x | 1.60s | 75° | 8 pellets per shell, cone spread |

### 5.4 Two Maps & Logical Fixed Spawn Architecture (`packages/shared/src/catalog/maps.ts`)
Both maps define **static AABB + ramp colliders** in `packages/shared` (consumed identically by client renderer, client predictor, and server physics) and **fixed, hand-authored spawn nodes**:

1. **`ironworks` (Big Map — `96m × 72m`, max `10` players: `5v5 TDM` / `10-player FFA`)**:
   - **Layout**: Multi-lane industrial warehouse & refinery — Team Alpha loading bay (West), Team Bravo shipping yard (East), central two-story reactor core with ramp-accessible catwalks (`y = 4.2m`), stacked shipping containers/crates for mid-lane cover, wide outer sniper catwalk, and sheltered flank corridor.
   - **Fixed Spawns**:
     - `TDM`: `6` fixed Alpha spawn pads behind West cover + `6` fixed Bravo spawn pads behind East cover (angled inward toward cover/lanes, never exposed to long spawn-to-spawn sightlines).
     - `FFA`: `12` fixed sheltered perimeter & mid-outer spawn pads distributed logically around the arena.
2. **`outpost` (Small Map — `44m × 36m`, max `6` players: `3v3`/`2v2 TDM` / `6-player FFA`)**:
   - **Layout**: Compact symmetric courtyard — two opposite arched stone spawn alcoves, central raised monolith (`y = 2.4m`) with side ramps, waist-high sandstone cover blocks, and tight flanking alleys for fast engagements.
   - **Fixed Spawns**:
     - `TDM`: `4` fixed Alpha alcove spawns + `4` fixed Bravo alcove spawns behind archway cover.
     - `FFA`: `8` fixed corner/alcove spawn pads around the courtyard perimeter.
- **Logical Spawn Selection Algorithm**:
  - Evaluates only the map's **fixed** spawn points (never random coordinates).
  - For each candidate fixed spawn (filtered by team in `TDM`, all map spawns in `FFA`):
    1. Rejects any spawn within `3m` of another player (anti-telefrag).
    2. Checks **line-of-sight (LOS) raycasts** from every alive enemy's eye position to the candidate spawn head/chest; heavily penalizes any spawn directly visible to an enemy.
    3. Scores remaining spawns by **minimum distance to nearest alive enemy** (maximizing safe distance, while avoiding stale repeated spawns) and selects the safest logical fixed point.

### 5.5 Modes, Room Capacity & Match Rules
- **`FFA` (Free-For-All)**: Default `5 min` (configurable `5 / 10 / 20 min` in Private) or `25` kills score target; everyone vs everyone; instant/normal respawn timer.
- **`TDM` (Team Deathmatch)**: Team Alpha (Blue) vs Team Bravo (Red), default `5 min` or `50` team kills; party members queuing together in Public `TDM` are placed on the same team (max party size `4`; mid-match backfill enabled in Public rooms).
- **Private / Custom Lobbies**:
  - Shareable link (`/lobby/:code`), `Switch Teams`, `Spectate`, `Public`/`Private` room toggle, Map selector (`Ironworks` / `Outpost`), Mode selector (`FFA` / `TDM`), optional **Practice Bots** toggle (unranked), and all **14 Match Settings Modifiers** (`Damage`, `Fire Rate`, `Headshots Only`, `Jump Accuracy`, `Max Health`, `Health Regen`, `Heal On Kill`, `Respawn Time`, `Jump Height`, `Gravity`, `Move Speed`, `Slide Delay`, `Infinite Ammo`, `Reload Speed`).

### 5.6 Authoritative Binary WebSocket Protocol
- **High-Frequency Binary Frames (`DataView`)**:
  - `C2S_INPUT` (`0x01`): `seq(u32)`, `tick(u32)`, `yaw(f32)`, `pitch(f32)`, `buttons(u16: WASD/Jump/Crouch/Slide/ADS)`, `activeSlot(u8: 0=Gun, 1=Knife, 2=Nade)`.
  - `C2S_FIRE` (`0x02`): `seq(u32)`, `clientTime(f64)`, `aimYaw(f32)`, `aimPitch(f32)`, `isAds(u8)`.
  - `C2S_RELOAD` (`0x03`), `C2S_THROW_NADE` (`0x04`), `C2S_SELECT_CLASS` (`0x05`: `weaponId(u8)`), `C2S_RESPAWN` (`0x06`).
  - `S2C_SNAPSHOT` (`0x10` @ 30 Hz): `serverTick(u32)`, `ackSeq(u32)`, `playerCount(u8)`, per-player state (`idHash`, `pos`, `vel`, `yaw`, `pitch`, `hp`, `flags`, `weaponId`, `activeSlot`, `ammo`), plus active `nadeCount(u8)` & `[nadeId, pos, vel]`.
  - `S2C_HIT_EVENT` (`0x11`), `S2C_KILL_EVENT` (`0x12`), `S2C_EXPLOSION` (`0x13`).
- **JSON Control Messages**: Lobby state, Match settings, Chat (`[P]` Party / `[Enter]` Match), Quick Chat (`1 Good shot!`, `2 Thanks!`, `3 Let's go!`, `4 Sorry!`), Scoreboard (`[Tab]`), Ping/Pong RTT.

### 5.7 Progression, Economy & MongoDB Models (`apps/server`)
- **Ranked vs Unranked [Architect Call]**: Only **Public human matches** grant Coins (`+10`/kill, `+50`/win, `+25`/completion), advance Daily/Weekly Challenges, and update `UserModel.stats` & `LeaderboardEntryModel`. Private/Custom/Bot matches are marked `isRanked = false` so leaderboards and Coins cannot be farmed solo.
- **Locker & Trade-Up [Architect Call]**:
  - Skins have **Rarity** (`Common`, `Uncommon`, `Rare`, `Epic`, `Legendary`) and **Wear** (`Scuffed`, `Rugged`, `Worn`, `Clean`, `Flawless`) — applied procedurally/via shader tint & roughness on the 3D weapon mesh!
  - **Trade Up**: Select `6` owned skins of the **exact same rarity** (excluding `Legendary`); executes inside a MongoDB ACID transaction (`mongoose.startSession()`) deleting the 6 items and minting 1 skin of the next rarity tier with randomized wear.
- **Shop & Prize Wheel**: Featured skin bundle purchasable with Coins + **Prize Wheel** (`500` Coins/spin, odds: `Uncommon 50%`, `Rare 37%`, `Epic 10%`, `Legendary 3%`).
- **MongoDB Collections**: `users`, `inventory_items`, `challenges`, `leaderboard_snapshots` with ESR compound indexes (`{ period: 1, kills: -1 }`, `{ period: 1, wins: -1 }`).

---

## 6. Deployment & Contributor Guide

- **Local Dev**: `npm run dev` launches Vite (`:5173`) + Fastify/WS (`:3001`) connected to local MongoDB (`mongodb://localhost:27017/rift`).
- **Free Production Hosting**:
  - `apps/web` → **Vercel** or **Netlify** (free tier).
  - `apps/server` → **Oracle Cloud Always Free** / **Render** / **Fly.io** (`Dockerfile` included).
  - Database → **MongoDB Atlas M0 Free Tier**.
- **Open-Source Readiness**: MIT License, `CONTRIBUTING.md`, `packages/shared` schemas as single source of truth for adding guns, maps, and skins.

---

## 7. What Is Left to the Builder

- Exact low-poly 3D mesh compositions & vertex geometry for the 4 guns (`ar`, `smg`, `sniper`, `shotgun`), knife, frag grenade, character rig, and 2 maps (`ironworks`, `outpost`).
- Tailwind CSS v4 styling, Framer Motion transitions, and Web Audio procedural SFX synthesis parameters.
- Practice bot steering logic (optional for solo testing in Private lobbies) and exact binary `DataView` byte offsets.
