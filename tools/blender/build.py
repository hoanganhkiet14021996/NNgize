"""Dựng mô hình 3D bài tập cho NNgize bằng Blender (chạy không giao diện).

  blender -b -P tools/blender/build.py -- goblet_squat [--render out.png]

Nhân vật kiểu ma-nơ-canh: mỗi đoạn cơ thể là 1 mesh riêng gắn vào 1 "khớp" (empty).
Chuyển động = xoay các khớp (không skinning) → file nhẹ, tô màu từng vùng cơ dễ.
Tên mesh bắt đầu bằng "m_" (vd. m_thigh_L) — app dùng tên này để tô nhóm cơ.

Trục Blender: Z lên, nhân vật nhìn về -Y, bên TRÁI nhân vật là +X.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / 'public' / 'models'
FPS = 30

# ---------- kích thước (mét) ----------
HIP_X = 0.10
THIGH = 0.44
SHIN = 0.44
ANKLE_Z = 0.085
SPINE_LEN = 0.24
SHOULDER = Vector((0.19, 0.0, 0.22))  # so với khớp ngực
UPPER_ARM = 0.29
FOREARM = 0.26

SKIN = (0.80, 0.77, 0.73, 1)
JOINT = (0.62, 0.60, 0.58, 1)
IRON = (0.13, 0.13, 0.14, 1)


# ---------- tiện ích dựng ----------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = FPS


_mats = {}


def mat(name, rgba, rough=0.65, metal=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    _mats[name] = m
    return m


def node(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.empty_display_size = 0.03
    o.parent = parent
    o.location = loc
    o.rotation_mode = 'QUATERNION'
    return o


def ellipsoid(name, parent, center, radii, material, segs=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=segs // 2, radius=1)
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    o.scale = radii
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(material)
    o.parent = parent
    o.location = center
    return o


def cylinder(name, parent, center, radius, depth, material, verts=24, axis='Z', smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth)
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    if axis == 'X':
        o.rotation_euler = (0, math.pi / 2, 0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    if smooth:
        bpy.ops.object.shade_auto_smooth() if hasattr(bpy.ops.object, 'shade_auto_smooth') else bpy.ops.object.shade_smooth()
    o.data.materials.append(material)
    o.parent = parent
    o.location = center
    return o


# ---------- nhân vật ----------
def build_mannequin():
    skin = mat('skin', SKIN)
    joint = mat('joint', JOINT)
    J = {}
    J['pelvis'] = pelvis = node('pelvis', None, (0, 0, ANKLE_Z + THIGH + SHIN))
    ellipsoid('m_pelvis', pelvis, (0, 0.005, 0.03), (0.165, 0.11, 0.10), skin)

    J['spine'] = spine = node('spine', pelvis)
    ellipsoid('m_abs', spine, (0, 0, 0.14), (0.135, 0.095, 0.12), skin)
    J['chest'] = chest = node('chest', spine, (0, 0, SPINE_LEN))
    ellipsoid('m_chest', chest, (0, -0.005, 0.12), (0.185, 0.115, 0.15), skin)
    ellipsoid('m_neck', chest, (0, 0, 0.29), (0.05, 0.05, 0.06), joint)
    J['head'] = head = node('head', chest, (0, 0, 0.31))
    ellipsoid('m_head', head, (0, -0.01, 0.11), (0.088, 0.103, 0.118), skin)

    for side, sx in (('L', 1), ('R', -1)):
        sh = Vector((SHOULDER.x * sx, SHOULDER.y, SHOULDER.z))
        J[f'upperarm_{side}'] = ua = node(f'upperarm_{side}', chest, sh)
        ellipsoid(f'm_shoulder_{side}', ua, (0, 0, 0), (0.07, 0.07, 0.07), skin)
        ellipsoid(f'm_upperarm_{side}', ua, (0, 0, -0.15), (0.052, 0.052, 0.14), skin)
        J[f'forearm_{side}'] = fa = node(f'forearm_{side}', ua, (0, 0, -UPPER_ARM))
        ellipsoid(f'j_elbow_{side}', fa, (0, 0, 0), (0.042, 0.042, 0.042), joint)
        ellipsoid(f'm_forearm_{side}', fa, (0, 0, -0.13), (0.044, 0.044, 0.125), skin)
        J[f'hand_{side}'] = hd = node(f'hand_{side}', fa, (0, 0, -FOREARM))
        ellipsoid(f'm_hand_{side}', hd, (0, 0, -0.065), (0.038, 0.024, 0.07), skin)

        hx = HIP_X * sx
        J[f'thigh_{side}'] = th = node(f'thigh_{side}', pelvis, (hx, 0, 0))
        ellipsoid(f'm_thigh_{side}', th, (0, 0, -0.21), (0.085, 0.085, 0.235), skin)
        J[f'shin_{side}'] = sn = node(f'shin_{side}', th, (0, 0, -THIGH))
        ellipsoid(f'j_knee_{side}', sn, (0, 0, 0), (0.058, 0.058, 0.058), joint)
        ellipsoid(f'm_shin_{side}', sn, (0, 0.012, -0.21), (0.058, 0.062, 0.215), skin)
        J[f'foot_{side}'] = ft = node(f'foot_{side}', sn, (0, 0, -SHIN))
        ellipsoid(f'm_foot_{side}', ft, (0, -0.055, -0.045), (0.048, 0.12, 0.04), skin)
    return J


def dumbbell(parent, center, axis='Z', length=0.30):
    """Tạ đơn đầu lục giác. axis = trục cán."""
    iron = mat('iron', IRON, rough=0.45, metal=0.6)
    steel = mat('steel', (0.55, 0.56, 0.58, 1), rough=0.3, metal=0.9)
    root = node('dumbbell', parent, center)
    head_d = 0.075
    if axis == 'X':
        root.rotation_quaternion = Quaternion((0, 1, 0), math.pi / 2)
    cylinder('p_handle', root, (0, 0, 0), 0.017, length - 2 * head_d + 0.02, steel)
    off = length / 2 - head_d / 2
    cylinder('p_head_a', root, (0, 0, off), 0.068, head_d, iron, verts=6, smooth=False)
    cylinder('p_head_b', root, (0, 0, -off), 0.068, head_d, iron, verts=6, smooth=False)
    return root


# ---------- toán xoay ----------
def frame(d, side):
    """Ma trận xoay: trục -Z cục bộ → hướng d, trục X ≈ side."""
    z = (-d).normalized()
    x = side - z * side.dot(z)
    if x.length < 1e-6:
        x = Vector((1, 0, 0)) - z * z.x
    x.normalize()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed()


def two_bone(a, c, l1, l2, pole):
    """Vị trí khớp giữa (gối/khuỷu) từ điểm đầu a, điểm cuối c."""
    ac = c - a
    d = min(ac.length, l1 + l2 - 1e-4)
    u = ac.normalized()
    cos_a = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    cos_a = max(-1.0, min(1.0, cos_a))
    v = pole - u * pole.dot(u)
    v.normalize()
    return a + l1 * (cos_a * u + math.sqrt(1 - cos_a * cos_a) * v)


def rot_x(deg):
    return Matrix.Rotation(math.radians(deg), 3, 'X')


def rot_z(deg):
    return Matrix.Rotation(math.radians(deg), 3, 'Z')


def key(o, frame_no, loc=None, rot3=None):
    if loc is not None:
        o.location = loc
        o.keyframe_insert('location', frame=frame_no)
    if rot3 is not None:
        o.rotation_quaternion = rot3.to_quaternion()
        o.keyframe_insert('rotation_quaternion', frame=frame_no)


def pose_legs(J, f, pelvis_pos, pelvis_rot, ankles, toe_out_deg, knee_out=0.25):
    """Đặt chân bằng IK: bàn chân cố định trên sàn."""
    for side, sx in (('L', 1), ('R', -1)):
        hip = pelvis_pos + pelvis_rot @ Vector((HIP_X * sx, 0, 0))
        ank = ankles[side]
        yaw = rot_z(toe_out_deg * sx)
        toe_dir = yaw @ Vector((0, -1, 0))
        pole = (toe_dir + Vector((knee_out * sx, 0, 0))).normalized()
        knee = two_bone(hip, ank, THIGH, SHIN, pole)
        side_v = yaw @ Vector((1, 0, 0))
        r_th = frame(knee - hip, side_v)
        r_sn = frame(ank - knee, side_v)
        r_ft = yaw
        key(J[f'thigh_{side}'], f, rot3=pelvis_rot.inverted() @ r_th)
        key(J[f'shin_{side}'], f, rot3=r_th.inverted() @ r_sn)
        key(J[f'foot_{side}'], f, rot3=r_sn.inverted() @ r_ft)


def pose_arms_local(J, f, wrist_targets, poles):
    """Đặt tay trong hệ toạ độ ngực (tay đi theo ngực)."""
    for side, sx in (('L', 1), ('R', -1)):
        sh = Vector((SHOULDER.x * sx, SHOULDER.y, SHOULDER.z))
        w = wrist_targets[side]
        el = two_bone(sh, w, UPPER_ARM, FOREARM, poles[side])
        side_v = Vector((sx, 0, 0))
        r_ua = frame(el - sh, side_v)
        r_fa = frame(w - el, side_v)
        key(J[f'upperarm_{side}'], f, rot3=r_ua)
        key(J[f'forearm_{side}'], f, rot3=r_ua.inverted() @ r_fa)
        key(J[f'hand_{side}'], f, rot3=Matrix.Identity(3))


def ease(t):
    return 0.5 - 0.5 * math.cos(math.pi * t)


def timeline(phases):
    """phases: [(giây, từ, tới)] → hàm(frame) → tham số 0..1."""
    total = sum(p[0] for p in phases)
    n = round(total * FPS)

    def at(i):
        t = i / FPS
        for dur, a, b in phases:
            if t <= dur:
                return a + (b - a) * ease(t / dur)
            t -= dur
        return phases[-1][2]

    return n, at


# ---------- bài tập ----------
def goblet_squat(J):
    stand_z = ANKLE_Z + THIGH + SHIN - 0.006
    ankles = {'L': Vector((0.15, 0, ANKLE_Z)), 'R': Vector((-0.15, 0, ANKLE_Z))}
    # tay ôm đầu trên của tạ trước ngực (hệ toạ độ ngực)
    db = node('grip', J['chest'], (0, -0.205, 0.085))  # xoay quanh chỗ tay ôm
    dumbbell(db, (0, 0, -0.1125))
    wrists = {'L': Vector((0.055, -0.175, 0.035)), 'R': Vector((-0.055, -0.175, 0.035))}
    poles = {'L': Vector((0.05, -0.7, -1)), 'R': Vector((-0.05, -0.7, -1))}

    # đứng 0.5s → xuống 2s → dừng đáy 0.4s → lên 1.3s
    n, at = timeline([(0.5, 0, 0), (2.0, 0, 1), (0.4, 1, 1), (1.3, 1, 0)])
    for i in range(0, n + 1):
        f = i + 1
        t = at(i)
        pz = stand_z + (0.50 - stand_z) * t
        py = 0.0 + 0.13 * t
        lean = 4 + 21 * t  # thân nghiêng tới, lưng giữ thẳng
        r_pelvis = rot_x(lean)
        key(J['pelvis'], f, loc=Vector((0, py, pz)), rot3=r_pelvis)
        key(J['spine'], f, rot3=Matrix.Identity(3))
        key(J['chest'], f, rot3=rot_x(-2 * t))
        # tạ gần như thẳng đứng dù thân nghiêng (chỉ nghiêng theo 1/3)
        key(db, f, rot3=rot_x(-(lean - 2 * t) * 0.65))
        key(J['head'], f, rot3=rot_x(-(lean - 2 * t) * 0.6))
        pose_legs(J, f, Vector((0, py, pz)), r_pelvis, ankles, toe_out_deg=18, knee_out=0.35)
        pose_arms_local(J, f, wrists, poles)
    return n + 1


EXERCISES = {'goblet_squat': goblet_squat}


# ---------- xuất + render thử ----------
def set_linear(end):
    s = bpy.context.scene
    s.frame_start = 1
    s.frame_end = end


def export(name):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f'{name}.glb'
    kw = dict(filepath=str(path), export_format='GLB', export_animations=True, export_yup=True,
              export_apply=False, export_cameras=False, export_lights=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    if 'export_animation_mode' in props:
        kw['export_animation_mode'] = 'SCENE'
    if 'export_force_sampling' in props:
        kw['export_force_sampling'] = True
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', path, path.stat().st_size, 'bytes')


def render(png, frames):
    s = bpy.context.scene
    floor_m = mat('floor', (0.2, 0.21, 0.23, 1), rough=0.9)
    bpy.ops.mesh.primitive_plane_add(size=6)
    bpy.context.active_object.data.materials.append(floor_m)
    cam_d = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_d)
    s.collection.objects.link(cam)
    cam.location = (2.4, -2.6, 1.3)
    d = Vector((0, 0, 0.8)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = 40
    s.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    s.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.35, 0.37, 0.4, 1)
    s.world = world
    s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = 480, 600
    views = {'q': (2.4, -2.6, 1.3), 'front': (0, -3.4, 1.0), 'side': (3.4, 0, 1.0)}
    for vn, loc in views.items():
        cam.location = loc
        d = Vector((0, 0, 0.8)) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        for f in frames:
            s.frame_set(f)
            s.render.filepath = png.replace('.png', f'_{vn}_{f}.png')
            bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    name = argv[0] if argv else 'goblet_squat'
    clear_scene()
    J = build_mannequin()
    end = EXERCISES[name](J)
    set_linear(end)
    export(name)
    if '--render' in argv:
        render(argv[argv.index('--render') + 1], [1, 60, 80, end])


main()
