<p align="center">
  <img src="./apps/web/public/rift-banner.jpg" alt="RIFT — 3D Tactical Arena FPS" width="100%" />
</p>

<h1 align="center">RIFT</h1>

<p align="center">
  <strong>Playable 3D Multiplayer Tactical Arena FPS</strong> — built in TypeScript with React Three Fiber, Three.js, custom GLSL shaders, Web Audio synthesis, an authoritative 60 Hz Fastify + Binary WebSocket server, and MongoDB.
</p>

<p align="center">
  <a href="https://rift-fps.vercel.app">
    <img src="https://img.shields.io/badge/PLAY_RIFT_LIVE-rift--fps.vercel.app-22d3ee?style=for-the-badge&labelColor=05070e" alt="Play RIFT Live" />
  </a>
</p>

---

## Overview

**RIFT** is a fast-paced browser-native 3D arena shooter designed around crisp gunplay, slide-momentum movement, sculpted 3D weapons & tactical operators, and server-authoritative combat. Players authenticate with a verified Google account, inspect their 3D loadout on an illuminated hangar stage, host or join custom match rooms by code, and drop straight into **Free-For-All (FFA)** or **Team Deathmatch (TDM)** arenas.

### Key Highlights
- **Real-Time 3D Graphics & Shaders**: Custom extruded 3D weapon silhouettes (detachable magazines, reciprocating bolts, animated support hands), contoured tactical operators with dual-tube NVG helmets, Sobel-generated normal maps, custom GLSL sky/rim shaders, post-processing bloom, dynamic tracers, and ejecting brass shell casings.
- **Authoritative 60 Hz Physics & 30 Hz Binary Netcode**: Identical deterministic `60 Hz` capsule-vs-AABB/ramp physics shared between client prediction and server simulation, paired with compact binary `DataView` frames, lag-compensated hit registration (rewind ring buffer), and projectile frag grenade physics.
- **Tactical Movement & Gunplay**: Momentum sliding (`Shift`) with camera roll & FOV rush, crouching, ADS optic zoom / Sniper scope overlay, automatic reload on empty magazine + 3D reload animations, and zero item drops on death.
- **Verified Identity & Custom Lobbies**: Google Identity Services + cryptographic `RS256` JWKS verification (`jose`), Bearer JWTs + single-use WebSocket tickets, Squad/Friends drawer, customizable 7-tab Settings (including live Crosshair preview & Gamepad support), and 15 Match Modifiers.

---

## Arsenal

Select your primary firearm before every deploy. Every operator spawns automatically with a **Combat Knife** and **2 Frag Grenades**.

| Weapon | Role | Magazine | Fire Rate | Base Damage | Headshot | Reload |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Assault Rifle** (`ar`) | Medium all-rounder | 30 | 600 RPM | 24 | 1.6× | 1.70s |
| **SMG** (`smg`) | Close-range rush | 40 | 850 RPM | 17 | 1.5× | 1.50s |
| **Sniper Rifle** (`sniper`) | Long-range precision | 4 | 48 RPM | 85 | 2.0× | 2.03s |
| **Shotgun** (`shotgun`) | Close-quarters burst | 4 | 85 RPM | 14 × 8 pellets | 1.4× | 1.60s |
| **Combat Knife** (`[3]`) | Melee (+15% move speed) | — | 0.45s cd | 55 front / 100 back | — | — |
| **Frag Grenade** (`[4]` / `[G]`) | Bouncing explosive (2/life) | 2 | 2.5s fuse | 110 splash (6.5m) | — | — |

---

## Arenas & Modes

| Arena | Dimensions | Max Players | Layout |
| :--- | :---: | :---: | :--- |
| **Ironworks** | `96m × 72m` | 10 (`5v5 TDM` / `10 FFA`) | Multi-lane industrial warehouse with central two-story reactor catwalks, shipping yard cover, silos, and flank alleys |
| **Outpost** | `44m × 36m` | 6 (`3v3 TDM` / `6 FFA`) | Tight symmetric courtyard with wooden ramparts, lanterns, container cover, and central raised monolith |

- **Game Modes**: **FFA** and **TDM** with logical line-of-sight-checked fixed spawn selection.
- **Custom Briefing Room**: Map & mode switches, `Switch Teams`, `Spectate`, shareable invite links/Room Codes, and **15 Match Rules & Modifiers** (`Time Limit`, `Damage`, `Fire Rate`, `Headshots Only`, `Jump Accuracy`, `Max Health`, `Health Regen`, `Heal On Kill`, `Respawn Time`, `Jump Height`, `Gravity`, `Move Speed`, `Slide Delay`, `Infinite Ammo`, `Reload Speed`).

---

## Controls

| Action | Default Key |
| :--- | :--- |
| Move / Strafe | `W` `A` `S` `D` |
| Jump / Crouch / Slide | `Space` / `Left Ctrl` / `Left Shift` |
| Fire / Aim Down Sights | `Left Click` / `Right Click` |
| Primary / Knife / Frag | `1` / `3` / `4` or `G` |
| Reload | `R` (also auto-reloads when magazine hits `0`) |
| Scoreboard / Pause | `Tab` / `Esc` |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **3D Rendering & VFX** | React Three Fiber (`@react-three/fiber`), Three.js, `@react-three/drei`, `@react-three/postprocessing`, `three-mesh-bvh`, `@dimforge/rapier3d-compat`, custom GLSL shaders, procedural Sobel normal maps |
| **Frontend UI & Audio** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Zustand, Framer Motion, Lucide Icons, Web Audio API procedural SFX |
| **Game Server & Netcode** | Node.js 24, Fastify 5 (`@fastify/cors`, `@fastify/helmet`, `@fastify/rate-limit`), `ws` Binary WebSockets (`60 Hz` sim / `30 Hz` snapshots), Zod |
| **Auth & Persistence** | Google Identity Services + `jose` JWKS (`RS256`), signed Bearer JWT + single-use WS tickets, MongoDB + Mongoose 8 |
| **Testing & Tooling** | Vitest, React Testing Library, jsdom, npm workspaces |

---

## Architecture

```text
├── packages/shared/    # @rift/shared — weapon/map catalogs, Zod schemas, 60 Hz physics, binary DataView protocol
├── apps/web/           # @rift/web    — Vite + React 19 + R3F 3D client, prediction buffer, HUD & Web Audio engine
├── apps/server/        # @rift/server — Fastify REST API, Google JWKS auth, Mongoose models & authoritative MatchRoom server
├── docs/               # Design specifications and implementation notes
└── scripts/            # Monorepo dev runner
```

---

## Local Development

### Prerequisites
- **Node.js 24+**
- **MongoDB** (`mongodb://127.0.0.1:27017` or MongoDB Atlas)
- A **Google OAuth 2.0 Web Client ID** (add `http://localhost:5173` under Authorized JavaScript origins)

### Run Locally
```bash
cp .env.example .env
# Add GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID to .env
npm install
npm run build --workspace=@rift/shared
npm run dev
```

### Verify Build & Tests
```bash
npm run typecheck
npm test
npm run build
```

---

## License
MIT — see [LICENSE](LICENSE). Contributions are welcome in [CONTRIBUTING.md](CONTRIBUTING.md).
