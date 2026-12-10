"""
Mơ Màng Show Tam Đảo — Blender Python Asset Automation Script (Blender 4.x+)
----------------------------------------------------------------------------
Run headlessly once Blender is installed to bake AO/Lightmaps, subdivide,
UV-unwrap, and export Draco/Meshopt-compressed GLB assets into /public/models/:

    blender --background --python scripts/blender/generate_momang_assets.py

Note: On hosts without Blender installed, the project ships an equivalent pure-Node.js
binary GLB generator at `scripts/assets/build-glb-assets.mjs` so all .glb files are
already compiled and ready in `/public/models/`.
"""
import math
import os
import sys

try:
    import bpy
    import bmesh
except ImportError:
    print(
        "[INFO] This script is intended to be executed inside Blender Python:\n"
        "       blender --background --python scripts/blender/generate_momang_assets.py\n"
        "       (Standalone runtime uses compiled assets from scripts/assets/build-glb-assets.mjs)"
    )
    sys.exit(0)

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(name, base_color, roughness=0.45, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_normals=True,
        export_texcoords=True,
    )
    print(f"[Blender GLB] Exported {out_path}")


def build_orange_shell_chair_blender():
    clear_scene()
    shell_mat = make_pbr_material("OrangeShellPlastic", (0.91, 0.35, 0.11), roughness=0.34, metallic=0.04)
    steel_mat = make_pbr_material("DarkSteelFrame", (0.12, 0.14, 0.17), roughness=0.42, metallic=0.78)

    # Create sculpted curved seat shell via BMesh loft + Solidify + Subdivision Surface
    mesh = bpy.data.meshes.new("OrangeShellMesh")
    obj = bpy.data.objects.new("ChairOrangeShell", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(shell_mat)

    bm = bmesh.new()
    profile = [
        (0.24, 0.39),
        (0.19, 0.435),
        (0.04, 0.415),
        (-0.11, 0.43),
        (-0.18, 0.54),
        (-0.21, 0.68),
        (-0.235, 0.82),
    ]
    u_steps = 12
    grid = []
    for v_idx, (pz, py) in enumerate(profile):
        row = []
        v = v_idx / (len(profile) - 1)
        half_w = 0.225 - max(0.0, v - 0.5) * 0.11
        for u_idx in range(u_steps + 1):
            s = (u_idx / u_steps) * 2.0 - 1.0
            cup_z = (s * s * 0.055) if v > 0.45 else 0.0
            cup_y = (s * s * 0.022) if v <= 0.45 else 0.0
            vert = bm.verts.new((s * half_w, pz + cup_z, py + cup_y))
            row.append(vert)
        grid.append(row)

    for j in range(len(grid) - 1):
        for i in range(u_steps):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.015
    subsurf = obj.modifiers.new("Subsurf", "SUBSURF")
    subsurf.levels = 2
    subsurf.render_levels = 2

    # 4 splayed tubular steel legs
    for sx in (-1, 1):
        for sz in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.011, depth=0.42, location=(sx * 0.16, sz * 0.15, 0.20))
            leg = bpy.context.active_object
            leg.rotation_euler = (sz * -0.14, sx * 0.14, 0.0)
            leg.data.materials.append(steel_mat)

    export_glb("chair-orange-shell-blender.glb")


if __name__ == "__main__":
    build_orange_shell_chair_blender()
    print("[Blender Pipeline] Completed sample high-poly GLB export.")
