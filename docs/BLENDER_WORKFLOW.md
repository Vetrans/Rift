# RIFT Blender Asset Pipeline Guide

You can create or customize **Maps**, **Characters**, **Guns & Gun Skins**, **Melees**, and **Frag Grenades** directly in Blender using standard **glTF 2.0 (`.glb`)** exports and PNG textures.

RIFT automatically checks `apps/web/public/assets/manifest.json`. Any exported `.glb` or `.png` activates automatically in-game with zero broken procedural fallbacks when an asset slot is left empty.

---

## 1. Quick Setup in Blender

1. Open [scripts/blender_rift_helper.py](file:///c:/Users/hrish/Hrishabh/_myprojects/Web/Game/scripts/blender_rift_helper.py) inside Blender's **Scripting** tab and run `setup_rift_scene(...)` to lock:
   - **Scale:** `1 Blender Unit = 1 Meter`
   - **Axes on Export:** `+Y Up`, `-Z Forward`
2. Starter 1:1 arena layout files ready to import via **File → Import → glTF 2.0**:
   - `apps/web/public/assets/blender_starters/factory_starter.glb`
   - `apps/web/public/assets/blender_starters/vineyard_starter.glb`

---

## 2. Folder Structure & Naming

Place exported files inside `apps/web/public/assets/`:

### Weapons (`models/weapons/`)
- `ar.glb` — Assault Rifle
- `smg.glb` — SMG
- `sniper.glb` — Sniper Rifle
- `shotgun.glb` — Shotgun
- **Full model skin variant:** `ar_<skinId>.glb` (for example `ar_neon_ar.glb`) overrides the entire weapon geometry for that skin.
- **Socket/Animation node names inside weapon `.glb`:**
  - `MAG` (animated vertical drop on reload)
  - `BOLT` (animated blowback kick on reload/cycle)
  - Grip should sit near `(0, 0, 0)`, barrel pointing along `-Z` in Three.js (`-Y` in Blender before `export_yup=True`).

### Gun Skins (`textures/skins/`)
- Drop PNG/WebP UV albedo textures named `<skinId>.png` (for example `neon_ar.png`, `vaporwave_ar.png`).
- Automatically mapped onto non-optic/non-glass materials of custom weapon `.glb`s (using `flipY = false` glTF UV convention).

### Melee & Frag (`models/melee/`)
- `knife.glb` — Default Tactical Knife (Slot `3`)
- `frag.glb` — M67 Frag Grenade (Slot `4/G` & thrown 3D grenade)
- Additional melee weapons (e.g. `katana.glb`, `karambit.glb`) can be dropped here as well.

### Characters (`models/characters/`)
- Linked automatically to each player's selected primary weapon:
  - `vanguard.glb` (or `ar.glb`) — Assault Rifle character
  - `ghost.glb` (or `smg.glb`) — SMG character
  - `assassin.glb` (or `sniper.glb`) — Sniper character
  - `breacher.glb` (or `shotgun.glb`) — Shotgun character
- Feet rest on floor (`Z = 0` in Blender / `Y = 0` after export), height `~1.75m`.
- Name embedded Blender Action/NLA animation clips **`Idle`**, **`Walk`**, **`Slide`**, **`Crouch`** and RIFT's `AnimationMixer` crossfades them live with movement & sliding.

### Maps (`models/maps/`)
- `factory.glb` — Replaces `Factory` visual geometry
- `vineyard.glb` — Replaces `Vineyard` visual geometry
- **Authoritative Server & Client Collision Sync:**
  - Prefix any solid collision box mesh in Blender with **`COL_<material>_<name>`** (e.g. `COL_brick_north_wall`, `COL_crate_center`) — supported materials: `brick`, `concrete`, `metal`, `crate`, `wood`, `limestone`, `hedge`, `tarp`, `terracotta`, `sandstone`.
  - Prefix ramp meshes with **`COL_ramp_+x_<name>`** (`+x`, `-x`, `+z`, or `-z`).
  - Place Empty markers named **`SPAWN_ALPHA_1`**, **`SPAWN_BRAVO_1`**, **`SPAWN_FFA_1`** to define exact spawn locations and facing yaw.
  - `COL_*` and `SPAWN_*` helper meshes are hidden visually in-game while driving authoritative server hitboxes & movement.

---

## 3. Sync & Test Your Blender Exports

After exporting `.glb` or `.png` files into `apps/web/public/assets/`, run:

```bash
npm run sync:assets
```

This command:
1. Scans `apps/web/public/assets/` and regenerates `apps/web/public/assets/manifest.json`.
2. Extracts any `COL_*` & `SPAWN_*` nodes from `.glb` maps into [packages/shared/src/catalog/blenderOverrides.ts](file:///c:/Users/hrish/Hrishabh/_myprojects/Web/Game/packages/shared/src/catalog/blenderOverrides.ts) so server and client physics match automatically.
3. Refreshes `blender_starters/`.

Then rebuild & deploy:

```bash
npm run build --workspace=@rift/shared && npm run build
```
