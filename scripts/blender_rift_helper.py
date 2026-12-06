"""
RIFT Blender Setup & GLB Export Helper (Run inside Blender -> Scripting Tab)

1. Run setup_rift_scene('weapon') | ('character') | ('map') | ('melee')
   to add 1-meter RIFT scale reference guides (+Y up, -Z forward, eye height 1.62m).
2. Model or edit your mesh/rig/skin in Blender.
   - Maps: Prefix solid collision boxes with `COL_<material>_<name>` (e.g. COL_brick_wall1, COL_crate_box)
           Prefix ramps with `COL_ramp_+x_west` (`+x`, `-x`, `+z`, `-z`)
           Place Empty arrows named `SPAWN_ALPHA_1`, `SPAWN_BRAVO_1`, `SPAWN_FFA_1` pointing -Z.
   - Weapons: Keep grip near (0, 0, 0), barrel pointing along -Y in Blender (becomes -Z in glTF),
              optionally place Empty `MUZZLE` at barrel tip and object `MAG` for reload drop.
   - Characters: Feet resting on Z=0 (becomes Y=0 in glTF), 1.75m tall, facing -Y in Blender (-Z in glTF).
                 Name Action/NLA clips `Idle`, `Walk`, `Slide`, `Crouch`.
3. Call export_rift_glb(kind, asset_id, project_root) and then run `npm run sync:assets` in RIFT!
"""

import os
import bpy


def setup_rift_scene(kind: str = "character"):
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = 60

    if "RIFT_Forward_-Z_Ref" not in bpy.data.objects:
        bpy.ops.object.empty_add(type="SINGLE_ARROW", location=(0, -1.0, 0.8))
        arrow = bpy.context.active_object
        arrow.name = "RIFT_Forward_-Z_Ref"
        arrow.rotation_euler = (1.5707963, 0, 0)
        arrow.hide_render = True

    if kind == "character" and "RIFT_EyeHeight_1.62m" not in bpy.data.objects:
        bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 1.62))
        eye = bpy.context.active_object
        eye.name = "RIFT_EyeHeight_1.62m"
        eye.hide_render = True

    print(f"[RIFT] Configured Blender scene for {kind} (1 Blender Unit = 1 Meter).")


def export_rift_glb(kind: str, asset_id: str, project_root: str):
    """
    kind: 'weapons' | 'melee' | 'characters' | 'maps'
    asset_id: e.g. 'ar', 'ar_neon_ar', 'knife', 'vanguard', 'factory', 'vineyard'
    """
    out_dir = os.path.join(project_root, "apps", "web", "public", "assets", "models", kind)
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"{asset_id}.glb")

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_animations=True,
        export_skins=True,
        export_materials="EXPORT",
    )
    print(f"[RIFT] Exported {out_path} -> run `npm run sync:assets` to activate!")
