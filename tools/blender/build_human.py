"""Bài tập 3D với người thật cơ bắp (MakeHuman/MPFB, tài sản CC0) — chạy không giao diện:

  blender -b -P tools/blender/build_human.py -- goblet_squat [--render out.png]

Cần extension MPFB trong Blender (đã cài: blender --online-mode -c extension install -s -e mpfb).
Khung xương kiểu Mixamo (bone "mixamorig:*") → sau này ghép được chuyển động Mixamo.
Chuyển động: IK (chân cố định trên sàn, tay ôm tạ theo ngực) → bake thành keyframe → .glb.
Vùng cơ: mỗi mặt lưới được gán vật liệu "mu_<vùng>" theo xương ảnh hưởng nhiều nhất + hướng mặt
(trước/sau/trong) — app đổi màu các vật liệu này để tô nhóm cơ.
Trục: Z lên, người nhìn về -Y, bên trái người là +X.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

from bl_ext.blender_org.mpfb.services.exportservice import ExportService
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / 'public' / 'models'
FPS = 30
P = 'mixamorig:'

STATUE = (0.66, 0.63, 0.60, 1)
IRON = (0.10, 0.10, 0.11, 1)

_mats = {}


def mat(name, rgba, rough=0.55, metal=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    _mats[name] = m
    return m


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bpy.context.scene.render.fps = FPS


def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.empty_display_size = 0.05
    o.location = loc
    return o


def parent_to_bone(obj, rig, bone):
    """Gắn obj vào xương, giữ nguyên vị trí thế giới hiện tại."""
    mw = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = mw


# ---------- người ----------
def build_human():
    macro = TargetService.get_default_macro_info_dict()
    macro.update(gender=1.0, age=0.5, muscle=1.0, weight=0.6, proportions=1.0, height=0.55)
    h = HumanService.create_human(macro_detail_dict=macro)
    # làm nổi khối cơ từng vùng (target có sẵn của MakeHuman)
    tdir = Path(LocationService.get_mpfb_data('targets'))
    boost = {'torso/torso-muscle-pectoral-incr': 1.0, 'torso/torso-muscle-dorsi-incr': 1.0,
             'stomach/stomach-tone-incr': 1.0}
    for s in ('l', 'r'):
        boost.update({f'arms/{s}-upperarm-muscle-incr': 1.0, f'arms/{s}-upperarm-shoulder-muscle-incr': 1.0,
                      f'arms/{s}-lowerarm-muscle-incr': 0.8, f'legs/{s}-upperleg-muscle-incr': 1.0,
                      f'legs/{s}-lowerleg-muscle-incr': 0.8})
    for rel, w in boost.items():
        f = tdir / f'{rel}.target.gz'
        if f.exists():
            TargetService.load_target(h, str(f), weight=w)
        else:
            print('MISSING TARGET', rel)
    rig = HumanService.add_builtin_rig(h, 'mixamo')
    ExportService.bake_modifiers_remove_helpers(h, bake_masks=True)
    if h.data.shape_keys:
        TargetService.bake_targets(h)
    for m in list(h.modifiers):
        if m.type != 'ARMATURE':
            h.modifiers.remove(m)
    h.name = h.data.name = 'body'
    rig.name = 'rig'
    for p in h.data.polygons:
        p.use_smooth = True
    assign_muscle_materials(h)
    return h, rig


def assign_muscle_materials(h):
    names = ['skin', 'mu_chest', 'mu_back', 'mu_abs', 'mu_glutes', 'mu_shoulders', 'mu_biceps', 'mu_triceps',
             'mu_forearms', 'mu_quads', 'mu_hamstrings', 'mu_adductors', 'mu_calves']
    h.data.materials.clear()
    for n in names:
        h.data.materials.append(mat(n, STATUE))
    idx = {n: i for i, n in enumerate(names)}
    # chỉ nhóm đỉnh của xương (MPFB còn nhóm "body", "helper-*"… phủ toàn thân)
    groups = {g.index: g.name.replace(P, '') for g in h.vertex_groups if g.name.startswith(P)}
    vw = []
    for v in h.data.vertices:
        d = {}
        for g in v.groups:
            n = groups.get(g.group)
            if n:
                d[n] = d.get(n, 0) + g.weight
        vw.append(d)
    for p in h.data.polygons:
        tot = {}
        for vi in p.vertices:
            for n, w in vw[vi].items():
                tot[n] = tot.get(n, 0) + w
        if not tot:
            continue
        bone = max(tot, key=tot.get)
        nrm = p.normal
        c = p.center
        side = 1 if c.x >= 0 else -1
        front, back = nrm.y < -0.25, nrm.y > 0.25
        inner = nrm.x * side < -0.45
        b = bone.replace('Left', '').replace('Right', '')
        r = 'skin'
        if b == 'Hips':
            r = 'mu_glutes' if nrm.y > 0.1 and c.z < 1.08 else ('mu_abs' if front and c.z > 1.0 else 'skin')
        elif b in ('Spine', 'Spine1'):
            r = 'mu_back' if back else 'mu_abs'
        elif b == 'Spine2':
            r = 'mu_back' if nrm.y > 0.0 else ('mu_chest' if abs(c.x) < 0.2 else 'mu_shoulders')
        elif b == 'Shoulder':
            r = 'mu_back' if nrm.y > 0.3 and nrm.z > 0 else 'mu_shoulders'
        elif b == 'Arm':
            r = 'mu_shoulders' if c.z > 1.40 else ('mu_triceps' if nrm.y > -0.05 else 'mu_biceps')
        elif b == 'ForeArm':
            r = 'mu_forearms'
        elif b == 'UpLeg':
            if c.z > 0.92 and nrm.y > 0.1:
                r = 'mu_glutes'
            elif inner:
                r = 'mu_adductors'
            elif back:
                r = 'mu_hamstrings'
            else:
                r = 'mu_quads'
        elif b == 'Leg':
            r = 'mu_calves' if nrm.y > 0.0 and c.z > 0.2 else 'skin'
        p.material_index = idx[r]
    from collections import Counter
    print('REGIONS', Counter(names[p.material_index] for p in h.data.polygons))


def dumbbell(name, center, length=0.32):
    iron = mat('iron', IRON, rough=0.45, metal=0.6)
    steel = mat('steel', (0.55, 0.56, 0.58, 1), rough=0.3, metal=0.9)
    head = 0.08
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.018, depth=length - 2 * head + 0.02, location=center)
    parts.append(bpy.context.active_object)
    parts[-1].data.materials.append(steel)
    bpy.ops.object.shade_smooth()
    off = length / 2 - head / 2
    for dz in (off, -off):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.072, depth=head, location=(center[0], center[1], center[2] + dz))
        parts.append(bpy.context.active_object)
        parts[-1].data.materials.append(iron)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    db = bpy.context.active_object
    db.name = db.data.name = name
    return db


# ---------- đặt tư thế (tự tính, không dùng IK của Blender) ----------
class Poser:
    """Đặt xương theo vị trí khớp mong muốn (hệ toạ độ armature, armature ở gốc toạ độ)."""

    def __init__(self, rig):
        self.rig = rig
        self.rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
        self.cur = {}  # ma trận đã đặt trong khung hình hiện tại
        for pb in rig.pose.bones:
            pb.rotation_mode = 'QUATERNION'

    def head(self, b):
        return self.rest[P + b].translation.copy()

    def tail(self, b):
        return self.rig.data.bones[P + b].tail_local.copy()

    def set(self, b, m, f):
        pb = self.rig.pose.bones[P + b]
        pb.matrix = m
        bpy.context.view_layer.update()
        pb.keyframe_insert('location', frame=f)
        pb.keyframe_insert('rotation_quaternion', frame=f)
        self.cur[b] = m

    def aim(self, b, new_head, new_dir, extra=None):
        """Ma trận xương: hướng xương (trục Y) = new_dir, xoắn ít nhất so với tư thế nghỉ."""
        r = self.rest[P + b]
        rest_dir = (self.tail(b) - self.head(b)).normalized()
        q = rest_dir.rotation_difference(new_dir.normalized())
        rot = q.to_matrix() @ r.to_3x3()
        if extra is not None:
            rot = extra @ rot
        m = rot.to_4x4()
        m.translation = new_head
        return m

    def follow(self, b, parent):
        """Xương con giữ nguyên quan hệ với xương cha như lúc nghỉ."""
        rel = self.rest[P + parent].inverted() @ self.rest[P + b]
        return self.cur[parent] @ rel


def two_bone(a, c, l1, l2, pole):
    ac = c - a
    d = min(ac.length, l1 + l2 - 1e-4)
    u = ac.normalized()
    cos_a = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    v = pole - u * pole.dot(u)
    v.normalize()
    return a + l1 * (cos_a * u + math.sqrt(1 - cos_a * cos_a) * v)


def pose_leg(ps, side, sx, f, toe_out):
    hips_m = ps.cur['Hips']
    hip = (hips_m @ ps.rest[P + 'Hips'].inverted() @ ps.rest[P + f'{side}UpLeg']).translation
    ank = ps.head(f'{side}Foot')
    l1 = (ps.head(f'{side}Leg') - ps.head(f'{side}UpLeg')).length
    l2 = (ank - ps.head(f'{side}Leg')).length
    yaw = Matrix.Rotation(math.radians(toe_out * sx), 3, 'Z')
    toe_dir = yaw @ Vector((0, -1, 0))
    pole = (toe_dir + Vector((0.3 * sx, 0, 0))).normalized()
    knee = two_bone(hip, ank, l1, l2, pole)
    ps.set(f'{side}UpLeg', ps.aim(f'{side}UpLeg', hip, knee - hip), f)
    ps.set(f'{side}Leg', ps.aim(f'{side}Leg', knee, ank - knee), f)
    foot = (yaw @ ps.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
    foot.translation = ank
    ps.set(f'{side}Foot', foot, f)


FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')


def curl_fingers(ps, side, f, deg, thumb_deg=20):
    for fn in FINGERS:
        for k in (1, 2, 3):
            pb = ps.rig.pose.bones[P + f'{side}Hand{fn}{k}']
            pb.rotation_quaternion = Quaternion((1, 0, 0), math.radians(deg))
            pb.keyframe_insert('rotation_quaternion', frame=f)
    for k in (2, 3):
        pb = ps.rig.pose.bones[P + f'{side}HandThumb{k}']
        pb.rotation_quaternion = Quaternion((1, 0, 0), math.radians(thumb_deg))
        pb.keyframe_insert('rotation_quaternion', frame=f)


def pose_arm(ps, side, sx, f, wrist, pole, hand_dir=None):
    # vai (clavicle) theo ngực
    ps.set(f'{side}Shoulder', ps.follow(f'{side}Shoulder', 'Spine2'), f)
    sh = ps.cur[f'{side}Shoulder'] @ (ps.rest[P + f'{side}Shoulder'].inverted() @ ps.rest[P + f'{side}Arm']).translation
    l1 = (ps.head(f'{side}ForeArm') - ps.head(f'{side}Arm')).length
    l2 = (ps.head(f'{side}Hand') - ps.head(f'{side}ForeArm')).length
    el = two_bone(sh, wrist, l1, l2, pole)
    ps.set(f'{side}Arm', ps.aim(f'{side}Arm', sh, el - sh), f)
    ps.set(f'{side}ForeArm', ps.aim(f'{side}ForeArm', el, wrist - el), f)
    if hand_dir is None:
        ps.set(f'{side}Hand', ps.follow(f'{side}Hand', f'{side}ForeArm'), f)
    else:
        ps.set(f'{side}Hand', ps.aim(f'{side}Hand', wrist, hand_dir), f)


def ease(t):
    return 0.5 - 0.5 * math.cos(math.pi * t)


def timeline(phases):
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
def goblet_squat(h, rig):
    ps = Poser(rig)
    rest_h = ps.rest[P + 'Hips']
    pivot = rest_h.translation.copy()
    chest_rest = ps.rest[P + 'Spine2']
    # điểm ôm tạ (đầu trên của tạ) trước ngực, tính trong hệ xương ngực lúc nghỉ
    grip_w = Vector((0, -0.25, 1.37))
    grip_local = chest_rest.inverted() @ grip_w
    db = dumbbell('dumbbell', (grip_w.x, grip_w.y, grip_w.z - 0.12))

    n, at = timeline([(0.5, 0, 0), (2.0, 0, 1), (0.4, 1, 1), (1.3, 1, 0)])
    for i in range(n + 1):
        f = i + 1
        t = at(i)
        lean = math.radians(3 + 22 * t)
        move = Vector((0, 0.16 * t, -0.50 * t))
        hm = Matrix.Translation(pivot + move) @ Matrix.Rotation(lean, 4, 'X') @ Matrix.Translation(-pivot) @ rest_h
        ps.set('Hips', hm, f)
        for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2')):
            ps.set(b, ps.follow(b, par), f)
        # đầu ngẩng lại một chút để mắt nhìn thẳng
        neck = ps.cur['Neck']
        hd = ps.follow('Head', 'Neck')
        piv = hd.translation.copy()
        hd = Matrix.Translation(piv) @ Matrix.Rotation(-lean * 0.75, 4, 'X') @ Matrix.Translation(-piv) @ hd
        ps.set('Head', hd, f)
        for side, sx in (('Left', 1), ('Right', -1)):
            pose_leg(ps, side, sx, f, toe_out=15)
        chest = ps.cur['Spine2']
        grip = chest @ grip_local
        rot = (chest @ chest_rest.inverted()).to_3x3()  # ngực xoay bao nhiêu so với lúc nghỉ
        fwd = rot @ Vector((0, -1, 0))
        down = rot @ Vector((0, 0, -1))
        for side, sx in (('Left', 1), ('Right', -1)):
            side_v = rot @ Vector((sx, 0, 0))
            # cổ tay dưới đầu tạ, bàn tay dựng lên ôm hai bên đầu tạ
            wrist = grip + side_v * 0.08 + down * 0.10 - fwd * 0.01
            pole = (down * 1.0 + fwd * 0.35 + side_v * 0.2).normalized()
            hand_dir = (-down * 1.0 - side_v * 0.45 - fwd * 0.1).normalized()
            pose_arm(ps, side, sx, f, wrist, pole, hand_dir)
            curl_fingers(ps, side, f, 40)
        # tạ gần như thẳng đứng, treo dưới chỗ tay ôm
        db.rotation_mode = 'QUATERNION'
        db.matrix_world = Matrix.Translation(grip) @ Matrix.Rotation(lean * 0.3, 4, 'X') @ Matrix.Translation((0, 0, -0.12))
        db.keyframe_insert('location', frame=f)
        db.keyframe_insert('rotation_quaternion', frame=f)
    return n + 1, []


EXERCISES = {'goblet_squat': goblet_squat}


def bake(rig, end, helpers):
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = end
    bpy.context.scene.frame_set(1)


def export(name):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f'{name}.glb'
    kw = dict(filepath=str(path), export_format='GLB', export_animations=True, export_yup=True,
              export_apply=False, export_cameras=False, export_lights=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    if 'export_animation_mode' in props:
        kw['export_animation_mode'] = 'SCENE'
    if 'export_draco_mesh_compression_enable' in props:
        kw['export_draco_mesh_compression_enable'] = False
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', path, path.stat().st_size, 'bytes')


def render(png, frames):
    s = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=6)
    bpy.context.active_object.data.materials.append(mat('floor', (0.2, 0.21, 0.23, 1), rough=0.9))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.lens = 45
    s.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(45), 0, math.radians(35))
    s.collection.objects.link(sun)
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.3, 0.32, 0.35, 1)
    s.world = w
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = 480, 640
    views = {'q': (2.2, -2.8, 1.4), 'front': (0, -3.6, 1.1), 'side': (3.6, 0, 1.1), 'back': (-1.5, 3.2, 1.4)}
    for vn, loc in views.items():
        cam.location = loc
        cam.rotation_euler = (Vector((0, 0, 0.85)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        for f in frames:
            s.frame_set(f)
            s.render.filepath = png.replace('.png', f'_{vn}_{f}.png')
            bpy.ops.render.render(write_still=True)


def export_selected(path, objs, animations):
    """Chỉ xuất các object được chọn (bỏ sàn/camera/đèn dùng để render thử)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    kw = dict(filepath=str(path), export_format='GLB', use_selection=True, export_animations=animations,
              export_yup=True, export_apply=False, export_cameras=False, export_lights=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    if animations and 'export_animation_mode' in props:
        kw['export_animation_mode'] = 'SCENE'
    if 'export_skins' in props:
        kw['export_skins'] = True
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', path, path.stat().st_size, 'bytes')


def main():
    """
    -- body           → public/models/body.glb   (người + khung xương, dùng chung cho mọi bài)
    -- <id>           → public/models/anim/<id>.glb (khung xương + dụng cụ + chuyển động, KHÔNG có người)
    App ghép 2 file lại. Khung xương phải giống hệt nhau → luôn dựng người bằng cùng build_human().
    """
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    name = argv[0] if argv else 'goblet_squat'
    clear()
    h, rig = build_human()
    if name == 'body':
        export_selected(OUT_DIR / 'body.glb', [h, rig], animations=False)
        return
    before = set(bpy.data.objects)
    end, helpers = EXERCISES[name](h, rig)
    bake(rig, end, helpers)
    props = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    if '--render' in argv:
        render(argv[argv.index('--render') + 1], [1, 80])
    export_selected(OUT_DIR / 'anim' / f'{name}.glb', [rig] + props, animations=True)


main()
