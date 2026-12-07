"""Bài tập 3D với người thật cơ bắp (MakeHuman/MPFB, tài sản CC0) — chạy không giao diện:

  blender -b -P tools/blender/build_human.py -- goblet_squat [--render out.png]

Cần extension MPFB trong Blender (đã cài: blender --online-mode -c extension install -s -e mpfb).
Khung xương kiểu Mixamo (bone "mixamorig:*") → sau này ghép được chuyển động Mixamo.
Chuyển động: IK (chân cố định trên sàn, tay ôm tạ theo ngực) → bake thành keyframe → .glb.
Vùng cơ: ảnh mặt nạ public/models/muscles.png (tools/blender/muscle_mask.py, theo UV của người) —
app đọc ảnh này để tô đỏ cơ chính, cam cơ phụ.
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
    h.data.materials.clear()
    h.data.materials.append(mat('skin', STATUE))
    return h, rig


def dumbbell(name, center, length=0.32, radius=0.072):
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
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=radius, depth=head, location=(center[0], center[1], center[2] + dz))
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


def pose_arm(ps, side, sx, f, wrist, pole, hand_dir=None, twist=0.0, thumb=None, shrug=0.0):
    """thumb: hướng mong muốn của trục tạ (phía ngón cái) → tự xoay cẳng tay cho khớp."""
    # vai (clavicle) theo ngực
    sm = ps.follow(f'{side}Shoulder', 'Spine2')
    if shrug:  # nâng xương đòn khi tay giơ cao → vai không bị bẹp
        fwd = (ps.cur['Spine2'] @ ps.rest[P + 'Spine2'].inverted()).to_3x3() @ Vector((0, 1, 0))
        piv = sm.translation.copy()
        sm = Matrix.Translation(piv) @ Matrix.Rotation(-sx * math.radians(shrug), 4, fwd) @ Matrix.Translation(-piv) @ sm
    ps.set(f'{side}Shoulder', sm, f)
    sh = ps.cur[f'{side}Shoulder'] @ (ps.rest[P + f'{side}Shoulder'].inverted() @ ps.rest[P + f'{side}Arm']).translation
    l1 = (ps.head(f'{side}ForeArm') - ps.head(f'{side}Arm')).length
    l2 = (ps.head(f'{side}Hand') - ps.head(f'{side}ForeArm')).length
    el = two_bone(sh, wrist, l1, l2, pole)
    ps.set(f'{side}Arm', ps.aim(f'{side}Arm', sh, el - sh), f)
    fd = (wrist - el).normalized()
    if thumb is not None:
        rh = ps.rest[P + f'{side}Hand']
        rf = ps.rest[P + f'{side}ForeArm']
        across = (ps.head(f'{side}HandIndex1') - ps.head(f'{side}HandPinky1')).normalized()
        a_loc = rf.to_3x3().inverted() @ across  # trong hệ cẳng tay lúc nghỉ
        rot0 = ps.aim(f'{side}ForeArm', el, fd).to_3x3()
        cur = rot0 @ a_loc
        u = (cur - fd * cur.dot(fd)).normalized()
        v = (thumb - fd * thumb.dot(fd)).normalized()
        twist = math.atan2(fd.dot(u.cross(v)), u.dot(v))
    tw = Matrix.Rotation(twist, 3, fd) if twist else None
    ps.set(f'{side}ForeArm', ps.aim(f'{side}ForeArm', el, wrist - el, tw), f)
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



# ---------- khung chung cho bài đứng ----------
def stand(ps, f, move=None, pitch=0.0, head_comp=0.3, toe_out=8):
    """Hông (dời + gập người về trước 'pitch' rad), cột sống + đầu theo hông, 2 chân bám sàn."""
    rest_h = ps.rest[P + 'Hips']
    pivot = rest_h.translation.copy()
    move = move or Vector()
    hm = Matrix.Translation(pivot + move) @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Translation(-pivot) @ rest_h
    ps.set('Hips', hm, f)
    for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2')):
        ps.set(b, ps.follow(b, par), f)
    hd = ps.follow('Head', 'Neck')
    piv = hd.translation.copy()
    ps.set('Head', Matrix.Translation(piv) @ Matrix.Rotation(-pitch * head_comp, 4, 'X') @ Matrix.Translation(-piv) @ hd, f)
    for side, sx in (('Left', 1), ('Right', -1)):
        pose_leg(ps, side, sx, f, toe_out)


def shoulder_pt(ps, side):
    """Vị trí khớp vai hiện tại (theo ngực)."""
    return (ps.cur['Spine2'] @ ps.rest[P + 'Spine2'].inverted() @ ps.rest[P + f'{side}Arm']).translation


def arm_reach(ps, side):
    return ((ps.head(f'{side}ForeArm') - ps.head(f'{side}Arm')).length,
            (ps.head(f'{side}Hand') - ps.head(f'{side}ForeArm')).length)


def grip_local(ps, side):
    """Ma trận đặt tạ trong hệ xương bàn tay: tâm lòng bàn tay, trục tạ (z) ngang các khớp ngón."""
    hand = ps.rest[P + f'{side}Hand']
    mid = ps.rest[P + f'{side}HandMiddle1']
    across = (ps.head(f'{side}HandIndex1') - ps.head(f'{side}HandPinky1')).normalized()
    palm = (mid.to_3x3() @ Vector((0, 0, 1))).normalized()  # phía ngón tay co vào
    palm = (palm - across * palm.dot(across)).normalized()
    x = across.cross(palm)
    m = Matrix((x, palm, across)).transposed().to_4x4()
    m.translation = mid.translation + palm * GRIP_DEPTH - (mid.to_3x3() @ Vector((0, 1, 0))) * 0.01
    return hand.inverted() @ m


GRIP_DEPTH = 0.03
GRIP_CURL = 82
GRIP_THUMB = 55


def hold(ps, side, db, local, f):
    db.matrix_world = ps.cur[f'{side}Hand'] @ local
    db.keyframe_insert('location', frame=f)
    db.keyframe_insert('rotation_quaternion', frame=f)


def two_dumbbells(ps, length=0.30, radius=0.05):
    out = {}
    for side in ('Left', 'Right'):
        db = dumbbell(f'dumbbell_{side[0].lower()}', (0, 0, 0), length=length, radius=radius)
        db.rotation_mode = 'QUATERNION'
        out[side] = (db, grip_local(ps, side))
    return out


def lateral_raise(h, rig):
    ps = Poser(rig)
    dbs = two_dumbbells(ps, length=0.26, radius=0.042)
    n, at = timeline([(0.5, 0, 0), (1.3, 0, 1), (0.35, 1, 1), (1.6, 1, 0)])
    for i in range(n + 1):
        f, t = i + 1, at(i)
        stand(ps, f, move=Vector((0, 0.02, -0.025)), pitch=math.radians(8))
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            l1, l2 = arm_reach(ps, side)
            a = math.radians(16 + 66 * t)
            d = Vector((sx * math.sin(a), -0.32, -math.cos(a))).normalized()
            wrist = sh + d * (l1 + l2) * 0.90  # khuỷu hơi cong, tay hơi ra trước (mặt phẳng xương bả vai)
            pole = Vector((sx * 0.25, 0.7, 0.6 * t)).normalized()
            pose_arm(ps, side, sx, f, wrist, pole, thumb=Vector((0, -1, 0.15)), shrug=8 * t)
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
            hold(ps, side, *dbs[side], f)
    return n + 1, []



def curl(h, rig, hammer):
    ps = Poser(rig)
    dbs = two_dumbbells(ps, length=0.25, radius=0.042)
    n, at = timeline([(0.5, 0, 0), (1.1, 0, 1), (0.35, 1, 1), (1.6, 1, 0)])
    for i in range(n + 1):
        f, t = i + 1, at(i)
        stand(ps, f)
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            l1, l2 = arm_reach(ps, side)
            el = sh + Vector((sx * 0.05, 0.03, -l1 * 0.99))
            a = math.radians(10 + 125 * t)
            wrist = el + l2 * Vector((sx * 0.10, -math.sin(a), -math.cos(a))).normalized()
            pose_arm(ps, side, sx, f, wrist, Vector((0, 1, 0)),
                     thumb=Vector((0, -math.cos(a), math.sin(a))) if hammer else Vector((sx, 0, 0)))
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
            hold(ps, side, *dbs[side], f)
    return n + 1, []


def rdl(h, rig):
    ps = Poser(rig)
    dbs = two_dumbbells(ps, length=0.26, radius=0.05)
    n, at = timeline([(0.5, 0, 0), (1.8, 0, 1), (0.3, 1, 1), (1.4, 1, 0)])
    for i in range(n + 1):
        f, t = i + 1, at(i)
        stand(ps, f, move=Vector((0, 0.15 * t, -0.03 - 0.09 * t)), pitch=math.radians(3 + 66 * t), head_comp=0.15)
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            l1, l2 = arm_reach(ps, side)
            wrist = sh + Vector((-sx * 0.01, -0.02, -(l1 + l2) * 0.96))
            pose_arm(ps, side, sx, f, wrist, Vector((sx * 0.3, 1, 0)).normalized(), thumb=Vector((-sx, 0, 0)))
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
            hold(ps, side, *dbs[side], f)
    return n + 1, []



def calf_raise(h, rig):
    ps = Poser(rig)
    dbs = two_dumbbells(ps, length=0.28, radius=0.045)
    n, at = timeline([(0.5, 0, 0), (0.9, 0, 1), (0.5, 1, 1), (1.3, 1, 0)])
    for i in range(n + 1):
        f, t = i + 1, at(i)
        a = math.radians(32 * t)
        # bàn chân xoay quanh khớp ngón (ToeBase): gót nhấc lên, người lên theo
        rise = None
        for side, sx in (('Left', 1), ('Right', -1)):
            piv = ps.head(f'{side}ToeBase')
            ank = ps.head(f'{side}Foot')
            new = piv + Matrix.Rotation(a, 3, 'X') @ (ank - piv)
            rise = new.z - ank.z
        stand_calf(ps, f, rise, a)
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            l1, l2 = arm_reach(ps, side)
            wrist = sh + Vector((sx * 0.07, 0.01, -(l1 + l2) * 0.97))
            pose_arm(ps, side, sx, f, wrist, Vector((0, 1, 0)), thumb=Vector((0, -1, 0)))
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
            hold(ps, side, *dbs[side], f)
    return n + 1, []


def stand_calf(ps, f, rise, a):
    rest_h = ps.rest[P + 'Hips']
    ps.set('Hips', Matrix.Translation((0, 0, rise)) @ rest_h, f)
    for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck')):
        ps.set(b, ps.follow(b, par), f)
    for side, sx in (('Left', 1), ('Right', -1)):
        piv = ps.head(f'{side}ToeBase')
        R = Matrix.Rotation(a, 3, 'X')
        ank = piv + R @ (ps.head(f'{side}Foot') - piv)
        hip = (ps.cur['Hips'] @ rest_h.inverted() @ ps.rest[P + f'{side}UpLeg']).translation
        l1 = (ps.head(f'{side}Leg') - ps.head(f'{side}UpLeg')).length
        l2 = (ps.head(f'{side}Foot') - ps.head(f'{side}Leg')).length
        knee = two_bone(hip, ank, l1, l2, Vector((0.3 * sx, -1, 0)).normalized())
        ps.set(f'{side}UpLeg', ps.aim(f'{side}UpLeg', hip, knee - hip), f)
        ps.set(f'{side}Leg', ps.aim(f'{side}Leg', knee, ank - knee), f)
        foot = (R @ ps.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
        foot.translation = ank
        ps.set(f'{side}Foot', foot, f)
        toe = ps.rest[P + f'{side}ToeBase'].copy()
        toe.translation = piv
        ps.set(f'{side}ToeBase', toe, f)


def rod(name, r, color=(0.08, 0.08, 0.09, 1)):
    """Thanh/dây dài 1 m theo trục z, gốc ở 1 đầu → kéo giãn bằng scale z."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=r, depth=1, location=(0, 0, 0.5))
    o = bpy.context.active_object
    o.name = o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    o.data.materials.append(mat(name + '_m', color, rough=0.6))
    o.rotation_mode = 'QUATERNION'
    return o


def stretch(o, a, b, f):
    d = b - a
    o.matrix_world = (Matrix.Translation(a) @ Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
                      @ Matrix.Diagonal((1, 1, d.length, 1)))
    for k in ('location', 'rotation_quaternion', 'scale'):
        o.keyframe_insert(k, frame=f)


def overhead_ext(h, rig, cable):
    """Duỗi tay sau qua đầu. Tạ đơn: đứng thẳng, 2 tay ôm 1 quả tạ.
    Cáp: quay lưng vào máy, đổ người trước, dây thừng sau đầu, đẩy ra trước-lên."""
    ps = Poser(rig)
    if cable:
        tower = box('cable_tower', (0.16, 0.16, 2.1), Matrix.Translation((0, 0.95, 1.05)), (0.22, 0.22, 0.24, 1))
        pulley_p = Vector((0, 0.86, 1.25))
        pulley = box('cable_pulley', (0.06, 0.1, 0.1), Matrix.Translation(pulley_p), (0.5, 0.5, 0.52, 1))
        wire = rod('cable_wire', 0.004, (0.6, 0.6, 0.62, 1))
        ropes = [rod('rope_l', 0.011), rod('rope_r', 0.011)]
    else:
        db = dumbbell('dumbbell', (0, 0, 0), length=0.28, radius=0.058)
        db.rotation_mode = 'QUATERNION'
    n, at = timeline([(0.5, 0, 0), (1.3, 0, 1), (0.3, 1, 1), (1.4, 1, 0)])
    l1, l2 = arm_reach(ps, 'Left')
    lean = math.radians(28 if cable else -3)
    for i in range(n + 1):
        f, t = i + 1, at(i)
        if cable:
            stand(ps, f, move=Vector((0, 0.06, -0.04)), pitch=lean, head_comp=0.6)
        else:
            stand(ps, f, pitch=lean, head_comp=0.0)
        rot = (ps.cur['Spine2'] @ ps.rest[P + 'Spine2'].inverted()).to_3x3()
        up, back = rot @ Vector((0, 0, 1)), rot @ Vector((0, 1, 0))
        if cable:  # tay trên hướng ra trước-lên nhiều hơn thân
            up = (up - back * 0.35).normalized()
            back = (back + up * 0.35 * up.dot(back)).normalized()
            back = (back - up * back.dot(up)).normalized()
        a = math.radians(10 + 122 * (1 - t))  # t=0: gập sau đầu, t=1: duỗi
        d = (up * math.cos(a) + back * math.sin(a)).normalized()
        wr = {}
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            side_v = rot @ Vector((sx, 0, 0))
            el = sh + up * l1 * 0.96 - side_v * 0.05 - back * 0.01  # khuỷu sát hai bên đầu, chỉ lên trời
            w = el + d * l2 * 0.98 - side_v * (0.03 + 0.04 * (1 - math.sin(a)))
            wr[side] = w
            pose_arm(ps, side, sx, f, w, (up - back * 0.3 + side_v * 0.25).normalized(), hand_dir=d, shrug=22)
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
        mid = (wr['Left'] + wr['Right']) / 2
        if cable:
            knot = mid + d * 0.02 + (pulley_p - mid).normalized() * 0.12
            stretch(wire, pulley_p, knot, f)
            for rp, side in zip(ropes, ('Left', 'Right')):
                stretch(rp, knot, wr[side] + d * 0.05, f)
        else:
            db.matrix_world = Matrix.Translation(mid + d * 0.10) @ Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
            db.keyframe_insert('location', frame=f)
            db.keyframe_insert('rotation_quaternion', frame=f)
    return n + 1, []


def box(name, size, m, color=(0.16, 0.16, 0.18, 1)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = o.data.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.matrix_world = m
    o.data.materials.append(mat('pad_%d' % round(color[0] * 100), color, rough=0.7))
    return o


def incline_db_press(h, rig):
    """Nằm ghế dốc ~40°, đẩy 2 tạ đơn thẳng lên trên ngực trên."""
    ps = Poser(rig)
    recline = math.radians(INCLINE_RECLINE)
    rest_h = ps.rest[P + 'Hips']
    pivot = rest_h.translation.copy()
    seat_z = 0.46
    move = Vector((0, 0.05, seat_z + 0.08 - pivot.z))
    dbs = two_dumbbells(ps, length=0.30, radius=0.05)
    # ghế: mặt ngồi + lưng tựa (song song cột sống, nằm sau lưng)
    up = Vector((0, math.sin(recline), math.cos(recline)))
    back_n = Vector((0, math.cos(recline), -math.sin(recline)))
    hip_w = pivot + move
    seat = box('bench_seat', (0.30, 0.38, 0.07), Matrix.Translation((0, hip_w.y - 0.02, seat_z - 0.035)))
    rest_c = hip_w + up * 0.48 + back_n * BACK_OFF
    back = box('bench_back', (0.30, 0.95, 0.07),
               Matrix.Translation(rest_c) @ Matrix.Rotation(math.pi / 2 - recline, 4, 'X'))
    post = box('bench_post', (0.08, 0.08, seat_z - 0.07), Matrix.Translation((0, hip_w.y, (seat_z - 0.07) / 2)))
    foot_bar = box('bench_base', (0.12, 1.1, 0.06), Matrix.Translation((0, hip_w.y + 0.25, 0.03)))
    n, at = timeline([(0.5, 0, 0), (1.2, 0, 1), (0.3, 1, 1), (1.6, 1, 0)])
    for i in range(n + 1):
        f, t = i + 1, at(i)
        hm = Matrix.Translation(pivot + move) @ Matrix.Rotation(-recline, 4, 'X') @ Matrix.Translation(-pivot) @ rest_h
        ps.set('Hips', hm, f)
        for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck')):
            ps.set(b, ps.follow(b, par), f)
        for side, sx in (('Left', 1), ('Right', -1)):
            seated_leg(ps, side, sx, f)
        for side, sx in (('Left', 1), ('Right', -1)):
            sh = shoulder_pt(ps, side)
            l1, l2 = arm_reach(ps, side)
            lo = sh + Vector((sx * 0.21, -0.08, 0.07))
            hi = sh + Vector((-sx * 0.01, -0.05, (l1 + l2) * 0.90))
            wrist = lo.lerp(hi, t)
            pose_arm(ps, side, sx, f, wrist, Vector((sx * 0.8, 0.3, -0.6)).normalized(), thumb=Vector((-sx, 0, 0)))
            curl_fingers(ps, side, f, GRIP_CURL, GRIP_THUMB)
            hold(ps, side, *dbs[side], f)
    return n + 1, []


INCLINE_RECLINE = 50
BACK_OFF = 0.13


def seated_leg(ps, side, sx, f):
    hip = (ps.cur['Hips'] @ ps.rest[P + 'Hips'].inverted() @ ps.rest[P + f'{side}UpLeg']).translation
    ank0 = ps.head(f'{side}Foot')
    l1 = (ps.head(f'{side}Leg') - ps.head(f'{side}UpLeg')).length
    l2 = (ank0 - ps.head(f'{side}Leg')).length
    ank = Vector((sx * 0.19, hip.y - l1 * 1.08, ank0.z))
    knee = two_bone(hip, ank, l1, l2, Vector((sx * 0.15, -0.3, 1)).normalized())
    ps.set(f'{side}UpLeg', ps.aim(f'{side}UpLeg', hip, knee - hip), f)
    ps.set(f'{side}Leg', ps.aim(f'{side}Leg', knee, ank - knee), f)
    yaw = Matrix.Rotation(math.radians(12 * sx), 3, 'Z')
    foot = (yaw @ ps.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
    foot.translation = ank
    ps.set(f'{side}Foot', foot, f)


EXERCISES = {'goblet_squat': goblet_squat, 'lateral_raise': lateral_raise, 'biceps_curl': lambda h, r: curl(h, r, False),
             'hammer_curl': lambda h, r: curl(h, r, True), 'rdl': rdl, 'calf_raise': calf_raise,
             'triceps_overhead': lambda h, r: overhead_ext(h, r, True),
             'db_triceps_overhead': lambda h, r: overhead_ext(h, r, False), 'incline_db_press': incline_db_press}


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


def render(png, frames, only=None):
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
    views = {'q': (2.2, -2.8, 1.4), 'front': (0, -3.6, 1.1), 'side': (3.6, 0, 1.1), 'back': (-1.5, 3.2, 1.4),
             'feet': (1.1, -0.5, 0.25), 'hand': (0.35, -0.45, 0.15), 'hand2': (0.45, 0.2, 0.25)}
    for vn, loc in views.items():
        if (only and vn not in only) or (not only and vn in ('feet', 'hand', 'hand2')):
            continue
        for f in frames:
            s.frame_set(f)
            if vn.startswith('hand'):
                look = bpy.data.objects['dumbbell_l'].matrix_world.translation.copy()
                cam.location = look + Vector(loc)
            else:
                look = Vector((0.1, 0, 0.08)) if vn == 'feet' else Vector((0, 0, 0.85))
                cam.location = loc
            cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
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
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import muscle_mask
        muscle_mask.bake(h, rig, OUT_DIR / 'muscles.png')
        export_selected(OUT_DIR / 'body.glb', [h, rig], animations=False)
        return
    before = set(bpy.data.objects)
    end, helpers = EXERCISES[name](h, rig)
    bake(rig, end, helpers)
    props = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    if '--render' in argv:
        fr = [int(x) for x in argv[argv.index('--frames') + 1].split(',')] if '--frames' in argv else [1, 80]
        only = argv[argv.index('--views') + 1].split(',') if '--views' in argv else None
        render(argv[argv.index('--render') + 1], fr, only)
    export_selected(OUT_DIR / 'anim' / f'{name}.glb', [rig] + props, animations=True)


main()
