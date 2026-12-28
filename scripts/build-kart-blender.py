"""
Smash Kartz — Blender Kart Generator (Blender 3.6+ / 4.x)

Usage:
  blender --background --python scripts/build-kart-blender.py -- --out public/models/kart.glb

Creates a sleek, beveled, low-poly arcade battle kart facing +X (Three.js forward)
with named PBR material slots that Smash Kartz's renderer automatically binds to
live procedural PBR textures (automotive clearcoat Paint, twill Carbon, treaded
Rubber, Chrome, tinted Glass, emissive Headlight & Taillight):
  - Paint
  - Carbon
  - Rubber
  - Chrome
  - Glass
  - Headlight
  - Taillight
"""

import math
import os
import sys
import bpy


def parse_out_path():
    out = os.path.join("public", "models", "kart.glb")
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1 :]
        if "--out" in args:
            idx = args.index("--out")
            if idx + 1 < len(args):
                out = args[idx + 1]
    return out


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.4, clearcoat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
    elif "Clearcoat" in bsdf.inputs:
        bsdf.inputs["Clearcoat"].default_value = clearcoat
    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj, width=0.06, segments=2):
    mod = obj.modifiers.new("Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()


def box(name, size, loc, mat, bevel=0.05, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, bevel, 2)
    obj.data.materials.append(mat)
    return obj


def cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=18):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def build_kart():
    m_paint = make_mat("Paint", (1.0, 0.18, 0.30), metallic=0.72, roughness=0.22, clearcoat=1.0)
    m_carbon = make_mat("Carbon", (0.09, 0.10, 0.12), metallic=0.35, roughness=0.32, clearcoat=0.7)
    m_rubber = make_mat("Rubber", (0.04, 0.045, 0.055), metallic=0.05, roughness=0.9)
    m_chrome = make_mat("Chrome", (0.85, 0.88, 0.92), metallic=0.95, roughness=0.14)
    m_glass = make_mat("Glass", (0.04, 0.07, 0.12), metallic=0.88, roughness=0.06, clearcoat=1.0)
    m_head = make_mat("Headlight", (0.95, 0.98, 1.0), emission=(0.82, 0.94, 1.0), emission_strength=3.2)
    m_tail = make_mat("Taillight", (1.0, 0.1, 0.16), emission=(1.0, 0.08, 0.14), emission_strength=2.8)

    # Note: Blender uses Z-up; glTF exporter maps Blender (X, Y, Z) -> Three.js (X, Z, -Y)
    # So kart faces +X, left/right along Y, up along Z.

    # Carbon floor pan & splitter
    box("ChassisFloor", (3.25, 1.95, 0.24), (0.0, 0.0, 0.38), m_carbon, bevel=0.04)
    box("FrontSplitter", (0.72, 2.15, 0.10), (1.72, 0.0, 0.30), m_carbon, bevel=0.03)
    box("RearDiffuser", (0.58, 1.90, 0.24), (-1.58, 0.0, 0.36), m_carbon, bevel=0.03)

    # Painted sculpted body & sidepods
    box("BodyCenter", (2.45, 1.18, 0.44), (0.05, 0.0, 0.68), m_paint, bevel=0.10)
    box("NoseCone", (1.15, 1.02, 0.32), (1.35, 0.0, 0.62), m_paint, bevel=0.10, rot=(0.0, 0.14, 0.0))
    for s in (-1, 1):
        box(f"SidePod_{s}", (2.05, 0.56, 0.46), (-0.08, s * 0.86, 0.64), m_paint, bevel=0.11)
        box(f"SideSkirt_{s}", (2.15, 0.18, 0.12), (-0.08, s * 1.08, 0.36), m_carbon, bevel=0.03)
        # Headlights
        box(f"Headlight_{s}", (0.14, 0.28, 0.14), (1.84, s * 0.36, 0.62), m_head, bevel=0.03)
        # Rear wing struts
        box(f"WingStrut_{s}", (0.28, 0.09, 0.72), (-1.34, s * 0.62, 1.14), m_carbon, bevel=0.02, rot=(0, -0.22, 0))
        # Wing endplates
        box(f"WingEndplate_{s}", (0.68, 0.07, 0.42), (-1.48, s * 1.08, 1.54), m_paint, bevel=0.02)
        # Dual titanium exhaust pipes
        cyl(f"Exhaust_{s}", 0.13, 0.72, (-1.62, s * 0.46, 0.78), m_chrome, rot=(0, math.pi / 2 - 0.15, 0))

    # Rear wing airfoil & tail light bar
    box("RearWingMain", (0.58, 2.18, 0.10), (-1.48, 0.0, 1.58), m_carbon, bevel=0.03, rot=(0, -0.18, 0))
    box("RearLightBar", (0.12, 1.48, 0.14), (-1.60, 0.0, 0.78), m_tail, bevel=0.02)

    # Front chrome bumper bar
    cyl("FrontBumper", 0.09, 2.15, (2.02, 0.0, 0.44), m_chrome, rot=(math.pi / 2, 0, 0))

    # Bucket seat & steering wheel
    box("SeatBack", (0.24, 0.78, 0.85), (-0.72, 0.0, 1.06), m_carbon, bevel=0.06, rot=(0, -0.26, 0))
    box("SeatCushion", (0.72, 0.76, 0.18), (-0.34, 0.0, 0.84), m_carbon, bevel=0.05)
    cyl("SteeringColumn", 0.05, 0.65, (0.36, 0.0, 1.10), m_carbon, rot=(0, 0.85, 0))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.04, location=(0.14, 0.0, 1.32), rotation=(0, 0.85, 0))
    sw = bpy.context.active_object
    sw.name = "SteeringWheel"
    sw.data.materials.append(m_rubber)

    # Wheels (front slightly smaller, rear wider racing slicks)
    wheel_specs = [
        ("WheelFL", 1.12, 1.14, 0.46, 0.44),
        ("WheelFR", 1.12, -1.14, 0.46, 0.44),
        ("WheelRL", -1.08, 1.18, 0.56, 0.56),
        ("WheelRR", -1.08, -1.18, 0.56, 0.56),
    ]
    for name, wx, wy, r, w in wheel_specs:
        cyl(name, r, w, (wx, wy, r), m_rubber, rot=(math.pi / 2, 0, 0), verts=24)
        cyl(f"{name}_Rim", r * 0.58, w + 0.03, (wx, wy, r), m_chrome, rot=(math.pi / 2, 0, 0), verts=16)

    # Driver helmet & visor (optional static reference)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.42, location=(-0.24, 0.0, 1.88))
    helmet = bpy.context.active_object
    helmet.name = "DriverHelmet"
    bpy.ops.object.shade_smooth()
    helmet.data.materials.append(m_paint)
    box("DriverVisor", (0.34, 0.62, 0.22), (0.04, 0.0, 1.92), m_glass, bevel=0.05)


def main():
    out_path = parse_out_path()
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    clear_scene()
    build_kart()
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"Exported Smash Kartz GLB -> {out_path}")


if __name__ == "__main__":
    main()
