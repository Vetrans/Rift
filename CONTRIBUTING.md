# Contributing to DEADSHOT-OSS

Thank you for contributing! The codebase is structured as a data-driven npm workspaces monorepo so you can add maps, guns, skins, or UI features cleanly.

## Project Layout
- `packages/shared/`: Single source of truth for types, Zod schemas, weapons, maps, skins, deterministic physics, and binary `DataView` protocol.
- `apps/server/`: Fastify REST API, Google JWKS auth, Mongoose models, and authoritative 60 Hz / 30 Hz `MatchRoom` WebSocket server.
- `apps/web/`: Vite + React 19 + R3F + Three.js + custom GLSL shaders + Tailwind v4 client.

## How to Add a New Weapon
1. Add the weapon ID to `WeaponId` in `packages/shared/src/types.ts`.
2. Add stats in `packages/shared/src/catalog/weapons.ts`.
3. Add a procedural 3D model branch in `apps/web/src/game/weapons/WeaponModels.tsx` and audio profile in `apps/web/src/lib/audio.ts`.

## How to Add a New Map
1. Add the map ID to `MapId` in `packages/shared/src/types.ts`.
2. Define AABB/ramp colliders and fixed logical `alpha` / `bravo` / `ffa` spawn pads in `packages/shared/src/catalog/maps.ts`.
3. Both the server physics/spawn selector and the client `MapRenderer` will consume it automatically!

## Pull Request Checklist
- Write a failing test first (TDD) in the relevant workspace (`packages/shared/test`, `apps/server/test`, or `apps/web/test`).
- Run `npm run typecheck && npm test && npm run build`.
