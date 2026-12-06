# Deadshot-OSS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an open-source, free-to-host 3D multiplayer browser FPS inspired by `deadshot.io` with mandatory verified Google Email login, 2 maps (`Ironworks` big, `Outpost` small), 4 guns (`AR`, `SMG`, `Sniper`, `Shotgun`) + Knife + 2 Frag Grenades, `FFA` and `TDM` modes, and full lobby/progression/settings parity.

**Architecture:** npm-workspaces TypeScript monorepo with `packages/shared` (catalogs, Zod schemas, deterministic `60 Hz` capsule-vs-AABB/ramp physics, fixed spawn selector, grenade physics, binary `DataView` protocol), `apps/server` (Node 24 + Fastify REST + `ws` authoritative `30 Hz` snapshot / `60 Hz` tick rooms + Mongoose/MongoDB persistence + `jose` Google JWKS auth), and `apps/web` (Vite + React 19 + React Three Fiber + Three.js + custom GLSL shaders + Tailwind v4 + Framer Motion + Web Audio API). Auth uses Bearer JWT + single-use WS tickets so separate free-tier hosts (`*.vercel.app` + `*.onrender.com`/Oracle) work without cross-site cookie blocks.

**Tech Stack:** Node.js `v24.20+`, TypeScript 5, npm workspaces, Vitest, Supertest/Fastify inject, `ws`, Fastify, Mongoose 8, Zod, `jose`, Vite, React 19, Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `@dimforge/rapier3d-compat`, `three-mesh-bvh`, Tailwind CSS v4, Framer Motion, Web Audio API.

**Spec:** [2026-12-06-deadshot-oss-design.md](file:///c:/Users/hrish/Hrishabh/_myprojects/Web/Game/docs/superpowers/specs/2026-12-06-deadshot-oss-design.md)

## Global Constraints

- **Mandatory Google Email Auth**: `email_verified === true` verified cryptographically via `jose` against Google JWKS; **zero guest play** on REST or WebSocket endpoints.
- **Scoped Content**: Exactly 2 maps (`ironworks` 96m×72m max 10 players; `outpost` 44m×36m max 6 players), 4 guns (`ar`, `smg`, `sniper`, `shotgun`), automatic `knife` + `2` frag grenades per life, zero drops on death, `FFA` and `TDM` modes only.
- **Fixed Logical Spawns**: Respawns always select from map-authored fixed spawn pads scored by enemy distance and line-of-sight safety.
- **Ranked vs Unranked Boundary**: Only Public human matches award Coins, advance Challenges, and update Stats/Leaderboards; Private/Bot lobbies are unranked (`isRanked = false`).
- **Performance & Assets**: DPR clamped `[1, 1.5]`; 100% original procedural/CC0/generated assets; MIT-licensed and ready for \$0 free-tier hosting.

## Review Focus

1. **Auth Bypass / Unverified Email**: Attempting `/api/auth/google` with `email_verified: false`, wrong `aud`, expired signature, or WS upgrade without a valid single-use ticket must fail closed with `401`/`400`.
2. **Spawn-Trap & Telefrag Guard**: `selectLogicalSpawn` must never return an occupied fixed spawn (`< 3.0m` from alive player) and must avoid spawns visible to alive enemies when a sheltered fixed spawn exists.
3. **Frag Grenade Bounce, Occlusion & Self-Damage Cap**: Grenades bounce off AABB walls, detonate at `2.5s`, scale radial splash across `6.5m`, and cap self-damage at `50%` of raw radial damage.
4. **Economy & Trade-Up Atomicity**: Trade-Up must reject `< 6` items, duplicate IDs, mixed rarities, or `Legendary` inputs; Prize Wheel (`500` Coins) must never drive Coins negative under concurrent requests.
5. **Binary Protocol & Shared Physics Determinism**: `DataView` encode/decode round-trips preserve exact bitfields and floats, and `stepPlayerPhysics` outputs identical states for identical fixed-dt inputs on client and server.

---

## File Structure

- Root: `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`, `LICENSE`, `README.md`, `CONTRIBUTING.md`, `vercel.json`, `netlify.toml`
- `packages/shared/`:
  - `package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`
  - `src/types.ts`, `src/schemas.ts`
  - `src/catalog/weapons.ts`, `src/catalog/maps.ts`, `src/catalog/skins.ts`
  - `src/physics/movement.ts`, `src/physics/raycast.ts`, `src/physics/grenade.ts`
  - `src/protocol/binary.ts`
- `apps/server/`:
  - `package.json`, `tsconfig.json`, `vitest.config.ts`, `Dockerfile`
  - `src/config/env.ts`, `src/db/connection.ts`
  - `src/models/User.ts`, `src/models/InventoryItem.ts`, `src/models/ChallengeProgress.ts`, `src/models/Leaderboard.ts`
  - `src/services/authService.ts`, `src/services/economyService.ts`
  - `src/routes/auth.ts`, `src/routes/profile.ts`, `src/routes/shopLocker.ts`, `src/routes/friends.ts`, `src/routes/leaderboard.ts`, `src/routes/matchmaking.ts`
  - `src/game/Room.ts`, `src/game/RoomManager.ts`, `src/ws/wsServer.ts`
  - `src/app.ts`, `src/index.ts`
- `apps/web/`:
  - `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/index.css`
  - `src/lib/api.ts`, `src/lib/audio.ts`, `src/lib/settingsStore.ts`
  - `src/game/netClient.ts`, `src/game/shaders/fxShaders.ts`, `src/game/weapons/WeaponModels.ts`, `src/game/maps/MapRenderer.tsx`, `src/game/PlayerRig.tsx`, `src/game/FirstPersonScene.tsx`
  - `src/ui/AuthGate.tsx`, `src/ui/LobbyLayout.tsx`, `src/ui/SettingsModal.tsx`, `src/ui/ShopScreen.tsx`, `src/ui/LockerScreen.tsx`, `src/ui/LeaderboardScreen.tsx`, `src/ui/AccountModal.tsx`, `src/ui/FriendsDrawer.tsx`, `src/ui/MatchHud.tsx`
  - `src/App.tsx`, `src/main.tsx`

---

### Task 1: Workspace Bootstrap, Shared Types, Zod Schemas & Catalogs

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`, `LICENSE`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/vitest.config.ts`
- Create: `packages/shared/src/types.ts`, `packages/shared/src/schemas.ts`
- Create: `packages/shared/src/catalog/weapons.ts`, `packages/shared/src/catalog/maps.ts`, `packages/shared/src/catalog/skins.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/test/catalogs.test.ts`

**Interfaces:**
- Produces: `WeaponId` (`'ar' | 'smg' | 'sniper' | 'shotgun'`), `ActiveSlot` (`0 | 1 | 2`), `MapId` (`'ironworks' | 'outpost'`), `GameMode` (`'ffa' | 'tdm'`), `WEAPONS`, `MAPS`, `SKINS`, `SPRAYS`, `PRIZE_WHEEL_ODDS`, `MatchModifiersSchema`, `SettingsSchema`, `TradeUpSchema`.

- [ ] **Step 1: Initialize root npm workspace, TypeScript base config, `.gitignore`, `.env.example`, and `packages/shared` test runner**
  Set up `"workspaces": ["packages/*", "apps/*"]` with `vitest` and `typescript`, plus MIT `LICENSE`.
- [ ] **Step 2: Write the failing catalog & schema validation test**
  In `packages/shared/test/catalogs.test.ts`: assert `Object.keys(WEAPONS)` equals `['ar', 'smg', 'sniper', 'shotgun']`, `MAPS` contains `'ironworks'` (`maxPlayers: 10`, `>= 6` Alpha/Bravo spawns, `>= 12` FFA spawns) and `'outpost'` (`maxPlayers: 6`, `>= 4` Alpha/Bravo spawns, `>= 8` FFA spawns), `PRIZE_WHEEL_ODDS` sums to `100`, and `TradeUpSchema` rejects arrays of length `!= 6`.
- [ ] **Step 3: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/shared`
  Expected: FAIL with missing module errors.
- [ ] **Step 4: Implement `types.ts`, `schemas.ts`, `weapons.ts`, `maps.ts`, `skins.ts`, and `index.ts`**
  Author full `Ironworks` (`96×72m` multi-lane refinery with central two-story reactor + ramps + outer sniper catwalk + crates + sheltered team yards) and `Outpost` (`44×36m` symmetric courtyard with central raised monolith + ramps + side arches + cover blocks) AABB/ramp geometry and fixed spawn nodes; populate exact gun specs (`ar` 30/600RPM/24dmg/1.7s, `smg` 40/850RPM/17dmg/1.5s, `sniper` 4/48RPM/85dmg/2.03s, `shotgun` 4/85RPM/14×8/1.6s) plus `KNIFE_SPEC` (`55`/`100` backstab) and `FRAG_SPEC` (`2` per life, `2.5s` fuse, `6.5m` radius, `110` dmg).
- [ ] **Step 5: Run tests to verify they pass & commit**
  Run: `npm test --workspace=@deadshot-oss/shared`
  Expected: PASS. Commit `feat: initialize monorepo and shared game catalogs`.

---

### Task 2: Deterministic Physics, Fixed Spawn Selector, Grenades & Binary Protocol

**Files:**
- Create: `packages/shared/src/physics/movement.ts`, `packages/shared/src/physics/raycast.ts`, `packages/shared/src/physics/grenade.ts`, `packages/shared/src/protocol/binary.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/test/physics.test.ts`, `packages/shared/test/protocol.test.ts`

**Interfaces:**
- Consumes: `MapDef`, `MatchModifiers`, `WeaponId` from Task 1.
- Produces: `stepPlayerPhysics(state, input, map, modifiers, dt)`, `raycastMapAndPlayers(origin, dir, maxDist, map, targets, ignoreId)`, `selectLogicalSpawn(map, mode, team, players, lastSpawnIdx)`, `stepGrenade(nade, map, dt)`, `computeGrenadeDamage(dist, isSelf)`, `encodeInput/decodeInput`, `encodeSnapshot/decodeSnapshot`, `encodeFire/decodeFire`, `encodeKillEvent/decodeKillEvent`.

- [ ] **Step 1: Write failing tests for movement, spawns, grenades, and binary protocol**
  Cover: (1) gravity + jump + crouch height + slide momentum burst & `Slide Delay` cooldown; (2) `selectLogicalSpawn` never picks an occupied spawn (`< 3.0m`) and prefers spawns without enemy LOS over closer exposed spawns; (3) `stepGrenade` bounces off an AABB wall, detonates at `2.5s`, and `computeGrenadeDamage` caps self-damage at `50%`; (4) `encodeInput`/`decodeInput` and `encodeSnapshot`/`decodeSnapshot` round-trip floats and bitfields within `Float32` precision.
- [ ] **Step 2: Run tests to verify they fail**
  Run: `npm test --workspace=@deadshot-oss/shared`
  Expected: FAIL with module not found.
- [ ] **Step 3: Implement `movement.ts`, `raycast.ts`, `grenade.ts`, and `binary.ts`**
  Implement pure `60 Hz` capsule-vs-AABB & ramp stepping (`stepPlayerPhysics`), slab ray-AABB + ray-capsule + head-sphere intersection + LOS spawn scoring (`selectLogicalSpawn`), bouncing projectile integration (`stepGrenade`), and zero-allocation `DataView` binary codecs (`binary.ts`).
- [ ] **Step 4: Run tests to verify they pass & commit**
  Run: `npm test --workspace=@deadshot-oss/shared`
  Expected: PASS. Commit `feat(shared): add deterministic physics, spawn logic, grenades, and binary netcode`.

---

### Task 3: Backend Foundation, MongoDB Models & Mandatory Google Auth Service

**Files:**
- Create: `apps/server/package.json`, `apps/server/tsconfig.json`, `apps/server/vitest.config.ts`
- Create: `apps/server/src/config/env.ts`, `apps/server/src/db/connection.ts`
- Create: `apps/server/src/models/User.ts`, `apps/server/src/models/InventoryItem.ts`, `apps/server/src/models/ChallengeProgress.ts`, `apps/server/src/models/Leaderboard.ts`
- Create: `apps/server/src/services/authService.ts`, `apps/server/src/routes/auth.ts`, `apps/server/src/app.ts`
- Test: `apps/server/test/auth.test.ts`

**Interfaces:**
- Consumes: `@deadshot-oss/shared` (`SKINS`, `GoogleAuthSchema`, `UsernameSchema`).
- Produces: `buildApp(deps)`, `verifyGoogleIdToken(idToken, verifier?)`, `signSessionToken(user)`, `verifySessionToken(jwt)`, `issueWsTicket(userId)`, `consumeWsTicket(ticket)`, `UserModel`, `InventoryItemModel`, `ChallengeProgressModel`, `LeaderboardModel`.

- [ ] **Step 1: Write failing auth integration tests (using real ephemeral `jose` RSA keys + Fastify `inject`)**
  In `apps/server/test/auth.test.ts`: test (1) valid `RS256` Google-format JWT with `email_verified: true` succeeds, upserts user + starter inventory (`4` Default skins + `1` spray + `500` Coins), and returns Bearer JWT; (2) `email_verified: false`, wrong `aud`, or expired token returns `401`; (3) protected route `/api/profile` and `POST /api/auth/ws-ticket` reject missing/invalid Bearer tokens with `401` (no guest access).
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: FAIL.
- [ ] **Step 3: Implement Mongoose models (with ESR compound indexes), `authService.ts`, `routes/auth.ts`, and `app.ts`**
  Configure Fastify with `@fastify/cors`, `@fastify/helmet`, Zod env validation, `jose` Google JWKS verifier (`createRemoteJWKSet` injectable for RSA unit tests), single-use `60s` TTL WS ticket store, and username onboarding route `POST /api/auth/username`.
- [ ] **Step 4: Run tests against local MongoDB test DB (`deadshot_oss_test`) to verify pass & commit**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: PASS. Commit `feat(server): add MongoDB models and mandatory Google OAuth verification`.

---

### Task 4: Economy, Locker Trade-Up, Challenges, Friends & Leaderboard APIs

**Files:**
- Create: `apps/server/src/services/economyService.ts`
- Create: `apps/server/src/routes/profile.ts`, `apps/server/src/routes/shopLocker.ts`, `apps/server/src/routes/friends.ts`, `apps/server/src/routes/leaderboard.ts`, `apps/server/src/routes/matchmaking.ts`
- Modify: `apps/server/src/app.ts`
- Test: `apps/server/test/economy.test.ts`

**Interfaces:**
- Consumes: `UserModel`, `InventoryItemModel`, `ChallengeProgressModel`, `LeaderboardModel`, `SKINS`, `PRIZE_WHEEL_ODDS`, `TradeUpSchema`, `SettingsSchema`.
- Produces: `spinPrizeWheel(userId)`, `tradeUpSkins(userId, itemIds)`, `recordRankedMatchOutcome(results)`, REST endpoints (`/api/profile/*`, `/api/locker/*`, `/api/shop/*`, `/api/friends/*`, `/api/leaderboard`, `/api/matchmaking/pingtargets`, `/rp`).

- [ ] **Step 1: Write failing tests for Prize Wheel, Trade-Up ACID rules, Challenges & Leaderboard**
  In `apps/server/test/economy.test.ts`: assert (1) Prize Wheel deducts `500` Coins atomically (`$gte: 500` conditional update) and fails with `400` when balance `< 500`; (2) Trade-Up deletes 6 matching-rarity skins and mints 1 next-tier skin, while rejecting `< 6`, mixed rarities, duplicate IDs, or `Legendary` skins; (3) `recordRankedMatchOutcome({ isRanked: false })` leaves user stats, coins, challenges, and leaderboard untouched, while `isRanked: true` increments kills/wins/coins/challenges.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: FAIL.
- [ ] **Step 3: Implement `economyService.ts` and REST route modules, register in `app.ts`**
  Include `/rp` (`POST "hi"` → `"pong"`), `/api/public/playercount`, `/api/matchmaking/pingtargets`, `/api/friends/*` (add/accept/decline/remove), `/api/leaderboard` (`Daily`/`Weekly`/`All` × `Kills`/`Wins`), and `/api/profile/account` (`DELETE` account + clan tag/username updates).
- [ ] **Step 4: Run tests to verify pass & commit**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: PASS. Commit `feat(server): add economy, ACID trade-up, challenges, friends, and leaderboard APIs`.

---

### Task 5: Authoritative Match Room, Lag Compensation, Party & WebSocket Hub

**Files:**
- Create: `apps/server/src/game/Room.ts`, `apps/server/src/game/RoomManager.ts`, `apps/server/src/ws/wsServer.ts`, `apps/server/src/index.ts`, `apps/server/Dockerfile`
- Modify: `apps/server/src/app.ts`
- Test: `apps/server/test/room.test.ts`

**Interfaces:**
- Consumes: `stepPlayerPhysics`, `raycastMapAndPlayers`, `selectLogicalSpawn`, `stepGrenade`, `binary` codecs from `@deadshot-oss/shared`, `consumeWsTicket`, `recordRankedMatchOutcome`.
- Produces: `MatchRoom`, `RoomManager`, `attachWebSocketServer(fastify)` on `/ws?ticket=...`.

- [ ] **Step 1: Write failing tests for Room combat, lag-compensated hitreg, fixed spawns, grenades, and auth WS gate**
  In `apps/server/test/room.test.ts`: test (1) WS connection without valid ticket closes with `4401`; (2) player selects `sniper`, spawns with `knife` + `2` frag nades at a valid fixed map spawn, gets killed → **zero items dropped**, and respawns at a safe fixed spawn away from killer LOS; (3) firing rewound shot hits moving target at historical position and decrements mag; (4) `2` frag grenades expire on throw and refresh on respawn; (5) `TDM` ends at target score/time and invokes ranked payout only when `isRanked: true`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: FAIL.
- [ ] **Step 3: Implement `Room.ts`, `RoomManager.ts`, `wsServer.ts`, `src/index.ts`, and `Dockerfile`**
  Run `60 Hz` internal physics tick (`dt = 1/60`), `30 Hz` binary `S2C_SNAPSHOT` broadcast, 30-frame lag-compensation ring buffer, knife melee + frag grenade simulation, all 14 Match Modifiers, Public Matchmaking (`Queue` map/mode veto + party team locking + backfill), Private lobby invites (`/lobby/:code`, `Switch Teams`, `Spectate`, `Public`/`Private` toggle, optional practice bots), and Party chat / Match chat / Quick chat.
- [ ] **Step 4: Run all server tests to verify pass & commit**
  Run: `npm test --workspace=@deadshot-oss/server`
  Expected: PASS. Commit `feat(server): implement authoritative match rooms, lag compensation, and WS hub`.

---

### Task 6: Frontend App Shell, Google Auth Gate, Settings, Audio & NetClient

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/index.css`
- Create: `apps/web/src/lib/api.ts`, `apps/web/src/lib/audio.ts`, `apps/web/src/lib/settingsStore.ts`, `apps/web/src/game/netClient.ts`
- Create: `apps/web/src/ui/AuthGate.tsx`, `apps/web/src/ui/SettingsModal.tsx`
- Test: `apps/web/test/settingsAndNet.test.ts`

**Interfaces:**
- Consumes: `@deadshot-oss/shared` (`SettingsSchema`, `WEAPONS`, `MAPS`, `encodeInput`, `decodeSnapshot`).
- Produces: `api` client, `soundEngine`, `useSettingsStore`, `NetClient` (with client prediction & reconciliation buffer), `<AuthGate />`, `<SettingsModal />` (7 tabs including sticky live Crosshair `<canvas>` preview & Gamepad API binding).

- [ ] **Step 1: Initialize `apps/web` Vite + React 19 + Tailwind v4 + R3F + Drei + Postprocessing + Rapier3D + Framer Motion**
- [ ] **Step 2: Write failing tests for settings persistence, crosshair/keybind defaults, and prediction reconciliation**
  In `apps/web/test/settingsAndNet.test.ts`: verify settings defaults/validation (`fov: 90`, `sensitivity: 1.5`, keybinds including Knife `Digit3` & Frag Nade `Digit4`/`KeyG`) and `NetClient` prediction replay removes acknowledged sequence numbers cleanly.
- [ ] **Step 3: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/web`
  Expected: FAIL.
- [ ] **Step 4: Implement `api.ts`, `audio.ts` (Web Audio procedural gun/foley/hitmarker/explosion synth), `settingsStore.ts`, `netClient.ts`, `AuthGate.tsx` (GIS Google login + username onboarding, zero guest play), and `SettingsModal.tsx` (7 tabs)**
- [ ] **Step 5: Run tests to verify pass & commit**
  Run: `npm test --workspace=@deadshot-oss/web`
  Expected: PASS. Commit `feat(web): add Google auth gate, 7-tab settings, Web Audio SFX, and binary net client`.

---

### Task 7: 3D Engine — GLSL Shaders, Procedural Weapons, Character Rig & 2 Arenas

**Files:**
- Create: `apps/web/src/game/shaders/fxShaders.ts`
- Create: `apps/web/src/game/weapons/WeaponModels.ts`
- Create: `apps/web/src/game/maps/MapRenderer.tsx`
- Create: `apps/web/src/game/PlayerRig.tsx`
- Create: `apps/web/src/game/FirstPersonScene.tsx`
- Test: `apps/web/test/sceneBuilders.test.ts`

**Interfaces:**
- Consumes: `WEAPONS`, `MAPS`, `SKINS`, `stepPlayerPhysics`, `NetClient`, `soundEngine`, `useSettingsStore`.
- Produces: `WeaponViewmodel`, `MapRenderer` (`ironworks` + `outpost` rendered from `MAPS[id].colliders`), `PlayerRig` (with enemy Fresnel rim outline + equipped weapon skin), `FirstPersonScene` (`Canvas dpr={[1, 1.5]}`, PointerLock, 60 Hz predicted movement, ADS FOV zoom, Sniper scope GLSL overlay, bullet tracers, frag grenade arcs/explosions, surface sprays `[T]`).

- [ ] **Step 1: Write failing tests for map collider-to-mesh builder & skin wear material config**
  In `apps/web/test/sceneBuilders.test.ts`: verify `buildWeaponAppearance(skinId, wear)` returns distinct material roughness/color palettes across all 5 wear tiers and `getMapRenderBoxes('ironworks')` / `getMapRenderBoxes('outpost')` match `MAPS` colliders count and bounds.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/web`
  Expected: FAIL.
- [ ] **Step 3: Implement `fxShaders.ts`, `WeaponModels.ts` (AR, SMG, Sniper, Shotgun, Knife, Frag Grenade), `MapRenderer.tsx`, `PlayerRig.tsx`, and `FirstPersonScene.tsx`**
- [ ] **Step 4: Run tests + TypeScript typecheck to verify pass & commit**
  Run: `npm test --workspace=@deadshot-oss/web`
  Expected: PASS. Commit `feat(web): build 3D arenas, procedural weapons, GLSL shaders, and FPS controller`.

---

### Task 8: Lobby, Shop, Locker, Friends, Account, Leaderboards & Match HUD

**Files:**
- Create: `apps/web/src/ui/LobbyLayout.tsx`, `apps/web/src/ui/ShopScreen.tsx`, `apps/web/src/ui/LockerScreen.tsx`, `apps/web/src/ui/LeaderboardScreen.tsx`, `apps/web/src/ui/AccountModal.tsx`, `apps/web/src/ui/FriendsDrawer.tsx`, `apps/web/src/ui/MatchHud.tsx`
- Create: `apps/web/src/App.tsx`, `apps/web/src/main.tsx`
- Test: `apps/web/test/uiFlows.test.tsx`

**Interfaces:**
- Consumes: `AuthGate`, `SettingsModal`, `FirstPersonScene`, `PlayerRig`, `api`, `NetClient`.
- Produces: Complete playable client matching all Deadshot-OSS screens (no guest path, Google-only).

- [ ] **Step 1: Write failing UI flow tests (React Testing Library / Vitest)**
  Verify: (1) Unauthenticated renders `AuthGate` with no `PLAY` or Guest button; (2) Spawn/Respawn Class Selector displays all 4 guns (`AR`, `SMG`, `Sniper`, `Shotgun`) plus automatic `Knife` + `2 Frag Nades` badges; (3) Private Lobby renders `Ironworks` & `Outpost`, `FFA` & `TDM`, and all 14 Match Modifiers.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@deadshot-oss/web`
  Expected: FAIL.
- [ ] **Step 3: Implement all Lobby/Meta screens (`LobbyLayout`, `ShopScreen` with Prize Wheel, `LockerScreen` with 6-skin Trade Up, `LeaderboardScreen`, `AccountModal`, `FriendsDrawer`) and `MatchHud` (Score/Timer, Killfeed, HP, Weapon/Ammo/Nades, `[Tab]` Scoreboard, `[Z]` Quick Chat, `[Esc]` Pause, Respawn Class Picker), wired in `App.tsx`**
- [ ] **Step 4: Run tests + `npm run build` across all workspaces & commit**
  Run: `npm test --workspaces` and `npm run build --workspaces`
  Expected: PASS with zero TypeScript or bundle errors. Commit `feat(web): complete lobby, meta progression, and in-match HUD`.

---

### Task 9: Open-Source Docs, Free-Tier Deployment Configs & Full End-to-End Verification

**Files:**
- Create: `README.md`, `CONTRIBUTING.md`, `vercel.json`, `netlify.toml`
- Modify: `package.json` (root `dev`, `build`, `test`, `typecheck` scripts)

- [ ] **Step 1: Add `README.md` (local setup + Google OAuth 2-min setup + \$0 deployment guide for Vercel/Netlify + MongoDB Atlas + Oracle Cloud/Render), `CONTRIBUTING.md` (how to add a map/gun/skin), `vercel.json`, and `netlify.toml`**
- [ ] **Step 2: Run full workspace test suite, typecheck, and production build**
  Run: `npm run typecheck && npm test --workspaces && npm run build --workspaces`
  Expected: All unit & integration tests pass, production bundles build cleanly.
- [ ] **Step 3: Start local server + Vite dev server and verify live UI & multiplayer flow in headless browser / Chrome DevTools**
  Verify `/api/health`, `/rp`, Google Auth Gate rendering (zero console errors, 0 guest access), and lobby/3D canvas rendering cleanly.
- [ ] **Step 4: Final commit**
  Commit `docs: add open-source contributor guide and free-tier deployment configs`.

---

## Self-Review Check (Completed)
- **Spec coverage**: Mandatory Google Auth (`Task 3`, `Task 6`), 2 maps (`Task 1`, `Task 7`), 4 guns + Knife + 2 Frag Nades + no death drops (`Task 1`, `Task 2`, `Task 5`, `Task 7`, `Task 8`), logical fixed spawns (`Task 1`, `Task 2`, `Task 5`), `FFA` & `TDM` + 14 modifiers (`Task 1`, `Task 5`, `Task 8`), 7-tab Settings (`Task 6`), Shop/Prize Wheel/Locker/Trade-Up/Challenges/Friends/Leaderboard/Account (`Task 4`, `Task 8`), Free hosting & OSS docs (`Task 9`).
- **Type consistency**: `WeaponId` (`'ar' | 'smg' | 'sniper' | 'shotgun'`), `MapId` (`'ironworks' | 'outpost'`), `GameMode` (`'ffa' | 'tdm'`), `ActiveSlot` (`0 | 1 | 2`) aligned across all tasks.
- **Review focus**: Every item in Review Focus has an explicit test pinned in Tasks 2, 3, 4, and 5.
