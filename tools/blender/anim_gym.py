"""3D cho các bài trong lịch, dùng chung người ecorche public/models/body.glb (không cần MPFB).
Mỗi bài xuất public/models/anim/<id>.glb = khung xương + dụng cụ + chuyển động.

Chạy:
  blender -b -P tools/blender/anim_gym.py -- <id>[,<id>…]|all [--render thư_mục] [--views q,side] [--no-export]
Rồi: npm run models:compress; thêm id vào ANIMATED trong src/data/models.ts.
Trục: Z lên, người nhìn về -Y, bên trái người là +X. Đơn vị mét.

Thêm bài: viết 1 hàm dựng dụng cụ rồi trả về (các đoạn thời gian, hàm frame(f, t)); t = 0..1.
Tay luôn đặt theo CHỖ CẦM (`Poser.grip`): bàn tay ôm đúng tâm thanh, cổ tay thẳng với cẳng tay.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
BODY_GLB = ROOT / 'public' / 'models' / 'body.glb'
OUT_DIR = ROOT / 'public' / 'models' / 'anim'
FPS = 30
P = 'mixamorig:'
SIDES = (('Left', 1), ('Right', -1))
V = Vector
rad = math.radians


# ---------------------------------------------------------------- vật liệu + khối dụng cụ
MATS = {
    'pad': ((0.06, 0.065, 0.075, 1), 0.65, 0.0),
    'frame': ((0.14, 0.15, 0.17, 1), 0.35, 0.75),
    'stack': ((0.08, 0.085, 0.095, 1), 0.45, 0.3),
    'gold': ((0.85, 0.71, 0.43, 1), 0.35, 0.65),
    'grip': ((0.04, 0.042, 0.048, 1), 0.85, 0.0),
    'chrome': ((0.70, 0.72, 0.76, 1), 0.25, 0.92),
    'cable': ((0.55, 0.56, 0.6, 1), 0.4, 0.5),
}


def mat(key):
    m = bpy.data.materials.get('gym_' + key)
    if m:
        return m
    rgba, rough, metal = MATS[key]
    m = bpy.data.materials.new('gym_' + key)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def box(size, loc, m='frame', rx=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bev = o.modifiers.new('Bevel', 'BEVEL')
    bev.width = min(size) * 0.14
    bev.segments = 2
    bpy.ops.object.modifier_apply(modifier='Bevel')
    bpy.ops.object.shade_smooth()
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rx, 4, 'X')
    o.data.materials.append(mat(m))
    return o


def align(d):
    return V((0, 0, 1)).rotation_difference(V(d)).to_matrix().to_4x4()


def tube(a, b, r, m='frame', verts=16):
    a, b = V(a), V(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=(b - a).length)
    o = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    o.matrix_world = Matrix.Translation((a + b) / 2) @ align(b - a)
    o.data.materials.append(mat(m))
    return o


def beam(a, b, w, m='frame'):
    """Thanh vuông từ a tới b (nằm trong mặt phẳng YZ hoặc thẳng theo trục)."""
    a, b = V(a), V(b)
    o = box((w, w, (b - a).length + w), (0, 0, 0), m)
    o.matrix_world = Matrix.Translation((a + b) / 2) @ align(b - a)
    return o


def join(name, parts):
    """Gộp thành 1 object, gốc ở (0,0,0) → chuyển động = đặt matrix_world."""
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = o.data.name = name
    o.rotation_mode = 'QUATERNION'
    return o


def put(o, m, f, scale=False):
    o.matrix_world = m
    o.keyframe_insert('location', frame=f)
    o.keyframe_insert('rotation_quaternion', frame=f)
    if scale:
        o.keyframe_insert('scale', frame=f)


def move(o, d, f):
    put(o, Matrix.Translation(d), f)


def line(name, r=0.0045, m='cable'):
    """Dây dài 1 m theo z, kéo giãn bằng scale."""
    return join(name, [tube((0, 0, 0), (0, 0, 1), r, m, 8)])


def stretch(o, a, b, f):
    d = V(b) - V(a)
    put(o, Matrix.Translation(a) @ align(d) @ Matrix.Diagonal((1, 1, d.length, 1)), f, scale=True)


def tower(x, y, h, plates=10, lifted=4):
    """Tháp tạ. Trả về (các khối cố định, chồng tạ được nhấc)."""
    st = [box((0.05, 0.06, h), (x + dx, y, h / 2)) for dx in (-0.17, 0.17)]
    st += [box((0.42, 0.10, 0.06), (x, y, h)), box((0.50, 0.34, 0.05), (x, y, 0.025))]
    st += [tube((x + dx, y, 0.05), (x + dx, y, h), 0.009, 'chrome', 8) for dx in (-0.08, 0.08)]
    z = lambda k: 0.10 + k * 0.056
    st += [box((0.27, 0.13, 0.05), (x, y, z(k)), 'stack') for k in range(plates - lifted)]
    up = [box((0.27, 0.13, 0.05), (x, y, z(k)), 'gold' if k == plates - lifted else 'stack')
          for k in range(plates - lifted, plates)]
    up.append(tube((x, y, z(plates - 1)), (x, y, z(plates - 1) + 0.12), 0.012, 'chrome', 8))
    return st, up


# ---------------------------------------------------------------- người
def two_bone(a, c, l1, l2, pole):
    ac = c - a
    d = max(0.02, min(ac.length, l1 + l2 - 0.003))
    u = ac.normalized()
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    p = (pole - u * pole.dot(u)).normalized()
    return a + u * x + p * h, a + u * d


def basis(z, y):
    """Ma trận 3x3 trực chuẩn: cột 2 = z, cột 1 = y (vuông góc hoá)."""
    z = z.normalized()
    y = (y - z * y.dot(z)).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


class Poser:
    def __init__(self, rig):
        self.rig = rig
        self.rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
        self.parent = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
        self.cur = dict(self.rest)
        for pb in rig.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        self.hand = {}
        for side, _ in SIDES:
            r = lambda n: self.rest[P + side + n]
            w = r('Hand').translation
            mid = r('HandMiddle1')
            across = (r('HandIndex1').translation - r('HandPinky1').translation).normalized()
            fing = mid.translation - w
            fing = (fing - across * fing.dot(across)).normalized()
            palm = across.cross(fing)
            sgn = 1 if palm.dot(mid.to_3x3() @ V((0, 0, 1))) > 0 else -1
            palm = palm * sgn
            centre = mid.translation + palm * 0.030 - fing * 0.012
            self.hand[side] = (basis(across, fing), sgn, centre - w)
        self.fingers(80, 55)

    def fingers(self, deg, thumb, sides=('Left', 'Right')):
        for side in sides:
            for fn in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb'):
                for k in (1, 2, 3):
                    if fn == 'Thumb' and k == 1:
                        continue
                    pb = self.rig.pose.bones[P + f'{side}Hand{fn}{k}']
                    pb.rotation_quaternion = Quaternion((1, 0, 0), rad(thumb if fn == 'Thumb' else deg))
                    pb.keyframe_insert('rotation_quaternion', frame=1)

    def rp(self, b):
        return self.rest[P + b].translation

    def set(self, b, m, f):
        n, par = P + b, self.parent[P + b]
        self.cur[n] = m.copy()
        loc = self.rest[n].inverted() @ m if par is None else \
            self.rest[n].inverted() @ self.rest[par] @ self.cur[par].inverted() @ m
        pb = self.rig.pose.bones[n]
        pb.matrix_basis = loc
        pb.keyframe_insert('location', frame=f)
        pb.keyframe_insert('rotation_quaternion', frame=f)

    def follow(self, b):
        n = P + b
        par = self.parent[n]
        return self.cur[par] @ self.rest[par].inverted() @ self.rest[n]

    def chest_rot(self):
        return (self.cur[P + 'Spine2'] @ self.rest[P + 'Spine2'].inverted()).to_3x3()

    def bend(self, b, deg, f):
        """Xương theo cha + gập thêm quanh trục ngang (dương = gập ra trước)."""
        m = self.follow(b)
        piv = m.translation.copy()
        axis = self.chest_rot() @ V((1, 0, 0)) if b in ('Neck', 'Head') else V((1, 0, 0))
        self.set(b, Matrix.Translation(piv) @ Matrix.Rotation(rad(deg), 4, axis) @ Matrix.Translation(-piv) @ m, f)

    def torso(self, f, hips, pitch, spine=0.0, head=0.0, R=None):
        """hips: vị trí xương hông; pitch: gập người (độ, + = ra trước); spine: cong thêm cả cột sống; head: gập cổ."""
        r = self.rest[P + 'Hips']
        R = R or Matrix.Rotation(rad(pitch), 4, 'X')
        self.set('Hips', Matrix.Translation(hips) @ R @ Matrix.Translation(-r.translation) @ r, f)
        for b in ('Spine', 'Spine1', 'Spine2'):
            self.bend(b, spine / 3, f)
        self.bend('Neck', head * 0.4, f)
        self.bend('Head', head * 0.6, f)

    def limb(self, b, head, d, roll_from=None, roll_to=None, w=1.0):
        """Xương từ head theo hướng d; xoắn ít nhất, rồi xoay thêm để roll_from (lúc nghỉ) trùng roll_to."""
        r = self.rest[P + b].to_3x3()
        d = d.normalized()
        q = (r @ V((0, 1, 0))).rotation_difference(d).to_matrix()
        if roll_from is not None:
            a, c = q @ roll_from, roll_to
            a = (a - d * a.dot(d)).normalized()
            c = (c - d * c.dot(d)).normalized()
            q = Matrix.Rotation(math.atan2(d.dot(a.cross(c)), a.dot(c)) * w, 3, d) @ q
        m = (q @ r).to_4x4()
        m.translation = head
        return m

    def shoulder(self, side, sx, f, scap=(0, 0, 0)):
        """scap: đầu vai dời bao nhiêu mét (ra ngoài, ra sau, lên) theo hệ ngực."""
        b = f'{side}Shoulder'
        m = self.follow(b)
        v = self.chest_rot() @ V((sx * scap[0], scap[1], scap[2]))
        piv = m.translation.copy()
        tip = (self.cur[P + 'Spine2'] @ self.rest[P + 'Spine2'].inverted() @ self.rest[P + f'{side}Arm']).translation
        q = (tip - piv).rotation_difference(tip - piv + v).to_matrix().to_4x4()
        self.set(b, Matrix.Translation(piv) @ q @ Matrix.Translation(-piv) @ m, f)
        return self.follow(f'{side}Arm').translation

    def lens(self, side):
        return ((self.rp(f'{side}ForeArm') - self.rp(f'{side}Arm')).length,
                (self.rp(f'{side}Hand') - self.rp(f'{side}ForeArm')).length)

    def hand_rot(self, side, thumb, fing):
        """Phép xoay bàn tay (từ lúc nghỉ): trục cầm phía ngón cái = thumb, ngón tay hướng fing."""
        return basis(thumb, fing) @ self.hand[side][0].transposed()

    def grip_at(self, side, wrist, thumb, fing):
        return wrist + self.hand_rot(side, thumb, fing) @ self.hand[side][2]

    def grip(self, side, sx, f, g, thumb, pole, scap=(0, 0, 0), roll=0.5, fing=None):
        """Nắm tại điểm g, trục thanh về phía ngón cái = thumb, khuỷu lệch về phía pole.
        fing: ép hướng ngón tay (mặc định bàn tay thẳng với cẳng tay)."""
        g, thumb, pole = V(g), V(thumb).normalized(), V(pole)
        sh = self.shoulder(side, sx, f, scap)
        l1, l2 = self.lens(side)
        fixed = fing is not None
        fing = V(fing) if fixed else (g - sh).normalized()
        for _ in range(12):
            R = self.hand_rot(side, thumb, fing)
            wrist = g - R @ self.hand[side][2]
            el, wr = two_bone(sh, wrist, l1, l2, pole)
            if not fixed:
                fing = (wr - el).normalized()
        miss = (wr - wrist).length
        if miss > 0.012:
            print(f'  !! {side} f{f}: tay với không tới {miss:.3f} m')
        n0 = (self.rp(f'{side}ForeArm') - self.rp(f'{side}Arm')).cross(self.rp(f'{side}Hand') - self.rp(f'{side}ForeArm'))
        n1 = (el - sh).cross(wr - el)
        self.set(f'{side}Arm', self.limb(f'{side}Arm', sh, el - sh, n0, n1, roll), f)
        across = self.hand[side][0] @ V((0, 0, 1))
        self.set(f'{side}ForeArm', self.limb(f'{side}ForeArm', el, wr - el, across, thumb), f)
        hm = (R @ self.rest[P + f'{side}Hand'].to_3x3()).to_4x4()
        hm.translation = wr
        self.set(f'{side}Hand', hm, f)
        return el

    def arm(self, side, sx, f, u, d, thumb, scap=(0, 0, 0), roll=0.5):
        """Đặt tay theo hướng: u = cánh tay trên, d = cẳng tay. Trả về điểm cầm."""
        sh = self.shoulder(side, sx, f, scap)
        l1, l2 = self.lens(side)
        el = sh + V(u).normalized() * l1
        d = V(d).normalized()
        wr = el + d * l2
        g = self.grip_at(side, wr, V(thumb), d)
        self.grip(side, sx, f, g, thumb, el - (sh + wr) / 2, scap=scap, roll=roll)
        return g

    def anchor(self, p, bone='Spine2'):
        """Điểm p (toạ độ lúc nghỉ) dính theo xương."""
        return self.cur[P + bone] @ self.rest[P + bone].inverted() @ V(p)

    def leg(self, side, sx, f, ankle, pole, toe_out=8, foot_pitch=0.0, R=None):
        """foot_pitch (độ quanh trục X): 0 = bàn chân phẳng sàn, -90 = lòng bàn chân hướng ra trước."""
        hip = self.follow(f'{side}UpLeg').translation
        l1 = (self.rp(f'{side}Leg') - self.rp(f'{side}UpLeg')).length
        l2 = (self.rp(f'{side}Foot') - self.rp(f'{side}Leg')).length
        knee, ank = two_bone(hip, V(ankle), l1, l2, V(pole))
        if (ank - V(ankle)).length > 0.012:
            print(f'  !! {side} f{f}: chân với không tới {(ank - V(ankle)).length:.3f} m')
        self.set(f'{side}UpLeg', self.limb(f'{side}UpLeg', hip, knee - hip, V((0, -1, 0)), V(pole)), f)
        self.set(f'{side}Leg', self.limb(f'{side}Leg', knee, ank - knee, V((0, -1, 0)), V(pole)), f)
        R = R or Matrix.Rotation(rad(foot_pitch), 3, 'X') @ Matrix.Rotation(rad(toe_out * sx), 3, 'Z')
        m = (R @ self.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
        m.translation = ank
        self.set(f'{side}Foot', m, f)

    def stand(self, f, y=0.0, x=0.16, toe_out=10):
        for side, sx in SIDES:
            self.leg(side, sx, f, (sx * x, y - 0.014, 0.074), (sx * 0.25, -1, 0), toe_out)

    def sit(self, f, y, x=0.20, toe_out=12):
        for side, sx in SIDES:
            self.leg(side, sx, f, (sx * x, y, 0.074), (sx * 0.12, -0.4, 1), toe_out)


def lerp(a, b, t):
    return V(a).lerp(V(b), t)


def ease(t):
    return t * t * (3 - 2 * t)


# nhịp chung: chờ, co cơ, giữ, về chậm
REP = [(0.4, 0, 0), (1.1, 0, 1), (0.45, 1, 1), (1.6, 1, 0)]
# bài bắt đầu ở trên: giữ, hạ chậm, dừng, đẩy
PRESS = [(0.4, 1, 1), (1.6, 1, 0), (0.25, 0, 0), (1.1, 0, 1)]


# ---------------------------------------------------------------- dụng cụ dùng chung
def seat_back(y, z, back_h=0.80, w=0.30):
    """Ghế ngồi + tựa lưng thẳng; y = mặt trước tựa lưng, z = mặt trên đệm ngồi."""
    return [box((0.34, 0.38, 0.07), (0, y - 0.17, z - 0.035), 'pad'),
            box((w, 0.07, back_h), (0, y + 0.035, z + 0.06 + back_h / 2), 'pad'),
            box((0.07, 0.07, z - 0.05), (0, y - 0.15, (z - 0.05) / 2))]


BAR_R = 0.014


def barbell(name, plates=((0.80, 0.21, 0.042), (0.845, 0.17, 0.032)), half=0.98):
    ps = [tube((-half, 0, 0), (half, 0, 0), BAR_R, 'chrome')]
    for s in (-1, 1):
        ps.append(tube((s * 0.74, 0, 0), (s * half, 0, 0), 0.024, 'chrome'))
        for x, r, th in plates:
            ps.append(tube((s * (x - th / 2), 0, 0), (s * (x + th / 2), 0, 0), r, 'stack', 32))
            ps.append(tube((s * (x - th / 2 - 0.0015), 0, 0), (s * (x + th / 2 + 0.0015), 0, 0), r * 0.5, 'gold', 32))
    return ps


def smith(y):
    """Khung máy Smith (thanh trượt thẳng đứng tại y) + đòn có con trượt."""
    X, H = 0.66, 2.05
    st = []
    for s in (-1, 1):
        st += [tube((s * X, y, 0.05), (s * X, y, H), 0.016, 'chrome', 12),
               box((0.07, 0.07, H), (s * X, y + 0.14, H / 2)),
               box((0.08, 1.15, 0.05), (s * X, y, 0.025)),
               box((0.07, 0.22, 0.05), (s * X, y + 0.06, H)),
               box((0.07, 0.22, 0.05), (s * X, y + 0.06, 0.09))]
    st += [box((2 * X, 0.06, 0.06), (0, y + 0.14, H))]
    bar = barbell('bar') + [box((0.06, 0.07, 0.11), (s * X, 0, 0), 'stack') for s in (-1, 1)]
    return st, join('smith_bar', bar)


def d_handle(name):
    """Tay cầm chữ D: thanh cầm theo z qua gốc, đỉnh nối cáp ở +y 0.13."""
    return join(name, [tube((0, 0, -0.06), (0, 0, 0.06), 0.015, 'grip'),
                       tube((0, 0, 0.06), (0, 0.13, 0), 0.005, 'chrome', 8),
                       tube((0, 0, -0.06), (0, 0.13, 0), 0.005, 'chrome', 8)])


def pulley(c, ax='X'):
    d = V((0.02, 0, 0)) if ax == 'X' else V((0, 0.02, 0))
    return tube(V(c) - d, V(c) + d, 0.045, 'chrome', 20)


# ---------------------------------------------------------------- các bài
def chest_press_machine(ps):
    seat, back = 0.48, 0.12
    hips = V((0, back - 0.115, seat + 0.125))
    py, pz, R = -0.31, 0.13, 0.83  # tay đòn xoay từ dưới sàn lên → không che ngực
    st = seat_back(back, seat)
    st += [box((0.08, 0.08, 1.30), (0, back + 0.13, 0.65)), box((0.10, 1.25, 0.05), (0, back + 0.06, 0.025)),
           box((0.70, 0.07, 0.05), (0, back - 0.10, 0.025)), box((0.07, 0.07, 0.10), (0, py, 0.08)),
           tube((-0.49, py, pz), (0.49, py, pz), 0.024, 'chrome'), box((0.07, 0.42, 0.06), (0, back + 0.36, 1.27))]
    tw, up = tower(0, back + 0.58, 1.55)
    join('machine', st + tw)
    stack = join('stack_up', up)
    arm = []
    for s in (-1, 1):
        arm += [box((0.045, 0.045, R + 0.06), (s * 0.47, 0, R / 2)), tube((s * 0.49, 0, R), (s * 0.24, 0, R), 0.017, 'grip')]
    arm = join('press_arm', arm)
    a0, a1 = math.asin((-0.205 - py) / R), math.asin((-0.595 - py) / R)

    def frame(f, t):
        a = a0 + (a1 - a0) * t
        m = Matrix.Translation((0, py, pz)) @ Matrix.Rotation(-a, 4, 'X')
        put(arm, m, f)
        move(stack, (0, 0, 0.30 * t), f)
        ps.torso(f, hips, -3, head=2)
        ps.sit(f, hips.y - 0.46)
        for side, sx in SIDES:
            ps.grip(side, sx, f, m @ V((sx * 0.34, 0, R)), (-sx, 0, 0), (sx * 0.9, 0.35, -0.65), scap=(0, 0.015 * (1 - t), -0.01))
    return REP, frame


def cable_fly(ps, PZ=1.62, low=False):
    TX, TY = 0.98, 0.22
    st, stacks, wires, hs = [], {}, {}, {}
    for side, sx in SIDES:
        tw, up = tower(sx * (TX + 0.06), TY + 0.10, 1.95)
        st += tw + [pulley((sx * (TX - 0.12), TY, PZ)), box((0.16, 0.08, 0.10), (sx * (TX - 0.02), TY + 0.06, PZ))]
        stacks[side], wires[side], hs[side] = join('stack_' + side, up), line('wire_' + side), d_handle('handle_' + side)
    st.append(box((2 * TX + 0.1, 0.07, 0.07), (0, TY + 0.10, 1.97)))
    join('machine', st)

    def frame(f, t):
        ps.torso(f, V((0, 0.03, 0.965)), 9, head=-6)
        for side, sx in SIDES:  # chân trước chân sau
            ps.leg(side, sx, f, (sx * 0.14, -0.20 if sx > 0 else 0.24, 0.074), (sx * 0.2, -1, 0), 8 if sx > 0 else 14)
        rot = ps.chest_rot()
        for side, sx in SIDES:
            # tay vẽ vòng cung quanh vai, khuỷu hơi cong cố định
            sh = V((sx * 0.205, -0.09, 1.38))
            a = rad(-8 + 112 * t)
            d = V((sx * math.cos(a), -math.sin(a), -1.05 + 1.15 * t if low else 0.03 - 0.20 * t))
            th = V((0, 0, 1))
            if low:  # lòng bàn tay hướng lên / ra trước
                th = V((sx * 0.75, 0, 0.7)).lerp(V((sx * 0.45, 0, 0.9)), t)
                th = (th - d.normalized() * th.dot(d.normalized())).normalized()
            g = sh + d.normalized() * (0.612 - 0.015 * t - 0.02 * math.sin(math.pi * t))
            pole = V((sx * (0.5 + 0.5 * t), 0.8 - 0.3 * t, -0.55))
            ps.grip(side, sx, f, g, th, pole, scap=(0, 0.02 - 0.05 * t, 0))
            pul = V((sx * (TX - 0.12), TY, PZ))
            put(hs[side], Matrix.Translation(g) @ basis(th, pul - g).to_4x4(), f)
            stretch(wires[side], pul, hs[side].matrix_world @ V((0, 0.13, 0)), f)
            move(stacks[side], (0, 0, 0.42 * t), f)
    return REP, frame


def reverse_pec_deck(ps):
    seat = 0.48
    hips = V((0, 0.13, seat + 0.125))
    top = 1.60
    sh = V((0.205, hips.y - 0.03, hips.z + 0.42))
    R = 0.60
    fy = -0.86
    st = [box((0.34, 0.36, 0.07), (0, hips.y + 0.02, seat - 0.035), 'pad'), box((0.07, 0.07, seat - 0.05), (0, hips.y, (seat - 0.05) / 2)),
          box((0.24, 0.07, 0.46), (0, hips.y - 0.225, hips.z + 0.26), 'pad'),
          box((0.05, 0.05, 0.30), (0, hips.y - 0.285, hips.z + 0.20)),
          beam((0, hips.y - 0.285, hips.z + 0.06), (0, hips.y - 0.285, 0.05), 0.05),
          box((0.10, 1.35, 0.05), (0, -0.30, 0.025)), box((0.60, 0.07, 0.05), (0, 0.36, 0.025)),
          beam((0, fy, top + 0.05), (0, sh.y, top + 0.05), 0.07), box((0.52, 0.08, 0.06), (0, sh.y, top + 0.05))]
    tw, up = tower(0, fy, top + 0.05)
    join('machine', st + tw)
    stack = join('stack_up', up)
    arms = {}
    for side, sx in SIDES:
        arms[side] = join('fly_' + side, [
            tube((0, 0, -0.03), (0, 0, 0.05), 0.036, 'chrome'),
            box((R + 0.04, 0.045, 0.045), (sx * R / 2, 0, 0)),
            box((0.045, 0.045, top - sh.z - 0.05), (sx * R, 0, -(top - sh.z - 0.05) / 2)),
            tube((sx * R, 0, sh.z - top + 0.10), (sx * R, 0, sh.z - top - 0.09), 0.017, 'grip')])

    def frame(f, t):
        ps.torso(f, hips, 3, head=-3)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.27, hips.y - 0.36, 0.074), (sx * 0.5, -0.3, 1), 22)
        for side, sx in SIDES:
            a = rad(98 - 96 * t)  # 90 = thẳng ra trước, 0 = ngang vai
            m = Matrix.Translation((sx * sh.x, sh.y, top)) @ Matrix.Rotation(-sx * a, 4, 'Z')
            put(arms[side], m, f)
            g = m @ V((sx * R, 0, sh.z - top))
            pole = V((sx * (1 - 0.4 * t), 0.9 * t, -0.35))
            ps.grip(side, sx, f, g, (0, 0, 1), pole, scap=(0, -0.02 + 0.055 * t, 0))
        move(stack, (0, 0, 0.35 * t), f)
    return REP, frame


def pull_up(ps, assist=False):
    Z, Y = 2.14, -0.16
    st = [tube((-0.62, Y, Z), (0.62, Y, Z), 0.016, 'chrome')]
    for s in (-1, 1):
        st += [box((0.07, 0.07, Z + 0.05), (s * 0.62, 0.32, (Z + 0.05) / 2)), beam((s * 0.62, 0.32, Z), (s * 0.62, Y, Z), 0.05),
               box((0.08, 1.05, 0.05), (s * 0.62, 0.10, 0.025)), tube((s * 0.44, Y, Z), (s * 0.27, Y, Z), 0.018, 'grip')]
    st += [box((1.24, 0.06, 0.06), (0, 0.32, Z)), box((1.24, 0.06, 0.06), (0, 0.32, 0.16))]
    if assist:
        tw, up = tower(-0.96, 0.32, 1.75)
        st += tw
    join('machine', st)
    if assist:
        stack = join('stack_up', up)
        pad = join('knee_pad', [box((0.40, 0.46, 0.07), (0, 0.10, -0.035), 'pad'), box((0.10, 0.10, 0.05), (0, 0.30, -0.095)), box((1.24, 0.05, 0.05), (0, 0.32, -0.095))]
                   + [box((0.09, 0.11, 0.13), (s * 0.62, 0.32, -0.095), 'stack') for s in (-1, 1)])

    def frame(f, t):
        hips = lerp((0, -0.13, 1.035), (0, -0.05, 1.565), t)
        ps.torso(f, hips, 1 - 13 * t, spine=-6 * t, head=-14 + 10 * t)
        for side, sx in SIDES:  # gối gập, cẳng chân ra sau
            if assist:  # quỳ trên đệm chạy lên xuống cùng người
                z = hips.z - 0.533
                ps.leg(side, sx, f, (sx * 0.12, 0.365, z + 0.085), (0, -0.8, -1), foot_pitch=150)
                continue
            hip = hips + V((sx * 0.11, 0.02, -0.04))
            ps.leg(side, sx, f, hip + V((sx * 0.0, 0.30, -0.60)), (sx * 0.1, -1, -0.2), 0, 62)
        for side, sx in SIDES:
            ps.grip(side, sx, f, (sx * 0.355, Y, Z), (-sx, 0, 0), (sx * 0.75, 0.15 - 0.1 * t, -0.9),
                    scap=(0.0, 0.02 * t, 0.075 * (1 - t) - 0.01 * t))
        if assist:
            move(pad, (0, 0, hips.z - 0.533), f)
            move(stack, (0, 0, 0.53 * (1 - t)), f)
    return [(0.4, 0, 0), (1.3, 0, 1), (0.4, 1, 1), (1.8, 1, 0)], frame


def cable_row(ps):
    seat, hy = 0.42, 0.42
    pul = V((0, -0.93, 0.70))
    st = [box((0.34, 0.95, 0.08), (0, hy - 0.08, seat - 0.04), 'pad'), box((0.08, 1.60, 0.05), (0, -0.20, 0.10)),
          box((0.07, 0.07, seat - 0.08), (0, hy + 0.25, (seat - 0.08) / 2)), box((0.07, 0.07, seat - 0.08), (0, hy - 0.40, (seat - 0.08) / 2)),
          box((0.44, 0.07, 0.05), (0, hy + 0.25, 0.025)), pulley(pul), box((0.05, 0.12, 0.08), (0, pul.y - 0.07, pul.z))]
    for s in (-1, 1):  # bàn đạp chân
        st.append(box((0.17, 0.03, 0.32), (s * 0.17, hy - 0.965, 0.43), 'grip', rad(-10)))
        st.append(box((0.05, 0.36, 0.04), (s * 0.17, hy - 1.13, 0.33)))
    tw, up = tower(0, -1.08, 1.60)
    join('machine', st + tw)
    stack, wire = join('stack_up', up), line('wire')
    h = join('v_handle', [tube((s * 0.065, 0, -0.065), (s * 0.065, 0, 0.065), 0.015, 'grip') for s in (-1, 1)]
             + [tube((s * 0.065, 0, z), (0, -0.13, 0), 0.007, 'chrome', 8) for s in (-1, 1) for z in (-0.065, 0.065)])

    def frame(f, t):
        hips = V((0, hy, seat + 0.125))
        ps.torso(f, hips, 14 - 18 * t, spine=6 - 8 * t, head=-8 + 6 * t)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.17, hy - 0.855, 0.40), (sx * 0.15, 0, 1), 4, -80)
        g = lerp((0, hy - 0.765, 0.84), (0, hy - 0.235, 0.76), t)
        for side, sx in SIDES:
            ps.grip(side, sx, f, g + V((sx * 0.065, 0, 0)), (0, -0.15, 1), (sx * (0.35 + 0.1 * t), 0.5, -0.8),
                    scap=(0, -0.035 + 0.075 * t, -0.005))
        put(h, Matrix.Translation(g), f)
        stretch(wire, pul + V((0, 0.045, 0)), g + V((0, -0.13, 0)), f)
        move(stack, (0, 0, 0.46 * t), f)
    return REP, frame


def smith_row(ps):
    by = -0.12
    st, bar = smith(by)
    join('machine', st)

    def frame(f, t):
        ps.torso(f, V((0, 0.24, 0.93)), 56, spine=-4, head=-22)
        ps.stand(f, 0.06, 0.15, 8)
        z = 0.53 + (0.885 - 0.53) * t
        move(bar, (0, by, z), f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, (sx * 0.31, by, z), (-sx, 0, 0), (sx * 0.55, 0.8, 0.5), scap=(0, -0.03 + 0.07 * t, 0))
    return REP, frame


def face_pull(ps):
    pul = V((0, -0.88, 1.66))
    tw, up = tower(0, -1.02, 2.0)
    st = [pulley(pul), box((0.05, 0.10, 0.09), (0, pul.y - 0.06, pul.z))]
    join('machine', st + tw)
    stack, wire = join('stack_up', up), line('wire')
    ropes = {s: line('rope_' + s, 0.012, 'grip') for s, _ in SIDES}
    ends = {s: join('rope_end_' + s, [tube((0, 0, -0.06), (0, 0, 0.075), 0.013, 'grip'), tube((0, 0, 0.07), (0, 0, 0.095), 0.021, 'grip')])
            for s, _ in SIDES}
    y0 = 0.22

    def frame(f, t):
        ps.torso(f, V((0, y0, 0.985)), -4 - 2 * t, head=4)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.15, y0 + (-0.16 if sx > 0 else 0.18), 0.074), (sx * 0.2, -1, 0), 10)
        gs = {}
        for side, sx in SIDES:
            g = lerp((sx * 0.07, y0 - 0.60, 1.54), (sx * 0.30, y0 - 0.12, 1.66), t)
            g.x += sx * 0.05 * math.sin(math.pi * t)
            th = lerp((-sx * 0.1, 0.35, 1), (-sx * 0.25, 1, 0.45), t).normalized()
            ps.grip(side, sx, f, g, th, lerp((sx, 0.1, -0.45), (sx, 0.55, -0.25), t), scap=(0, -0.03 + 0.07 * t, 0.01))
            put(ends[side], Matrix.Translation(g) @ align(th), f)
            gs[side] = g - th * 0.055
        mid = (gs['Left'] + gs['Right']) / 2
        spread = (gs['Left'] - gs['Right']).length / 2
        knot = mid + (pul - mid).normalized() * math.sqrt(max(0.01, 0.30 ** 2 - min(spread, 0.27) ** 2))
        for side, _ in SIDES:
            stretch(ropes[side], knot, gs[side], f)
        stretch(wire, pul, knot, f)
        move(stack, (0, 0, 0.40 * t), f)
    return REP, frame


def smith_bench(ps, x=0.36, top_z=1.145, pole=(0.8, -0.35, -0.7)):
    top, hy = 0.45, -0.24
    by = hy + 0.33
    st, bar = smith(by)
    st += [box((0.30, 1.22, 0.08), (0, hy + 0.43, top - 0.04), 'pad'), box((0.10, 1.05, 0.05), (0, hy + 0.42, top - 0.10)),
           box((0.40, 0.07, 0.05), (0, hy, 0.025)), box((0.40, 0.07, 0.05), (0, hy + 0.85, 0.025)),
           box((0.06, 0.06, top - 0.10), (0, hy, (top - 0.10) / 2)), box((0.06, 0.06, top - 0.10), (0, hy + 0.85, (top - 0.10) / 2))]
    join('machine', st)

    def frame(f, t):
        ps.torso(f, V((0, hy, top + 0.115)), -90, spine=-5, head=8)
        ps.sit(f, hy - 0.36, 0.24, 14)
        z = 0.785 + (top_z - 0.785) * t
        move(bar, (0, by, z), f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, (sx * x, by, z), (-sx, 0, 0), (sx * pole[0], pole[1], pole[2]), scap=(0, 0.02, -0.01))
    return PRESS, frame


def triceps_pushdown(ps):
    pul = V((0, -0.56, 1.96))
    tw, up = tower(0, -0.72, 2.08)
    join('machine', tw + [pulley(pul), box((0.05, 0.16, 0.06), (0, pul.y - 0.08, pul.z + 0.04))])
    stack, wire = join('stack_up', up), line('wire')
    h = join('bar_handle', [tube((-0.25, 0, 0), (0.25, 0, 0), 0.014, 'chrome')]
             + [tube((s * 0.09, 0, 0), (0, 0, 0.08), 0.006, 'chrome', 8) for s in (-1, 1)]
             + [tube((s * 0.23, 0, 0), (s * 0.11, 0, 0), 0.017, 'grip') for s in (-1, 1)])

    def frame(f, t):
        ps.torso(f, V((0, 0.10, 0.985)), 10, head=-4)
        ps.stand(f, 0.03, 0.14)
        a = rad(112 - 100 * t)
        for side, sx in SIDES:
            sh = ps.shoulder(side, sx, f, (0, 0, -0.015))
            l1, l2 = ps.lens(side)
            el = sh + V((sx * 0.035, -0.015, -1)).normalized() * l1  # khuỷu ghim sát hông
            d = V((-sx * 0.22, -math.sin(a), -math.cos(a))).normalized()
            wr = el + d * l2
            g = ps.grip_at(side, wr, V((-sx, 0, 0)), d)
            ps.grip(side, sx, f, g, (-sx, 0, 0), el - (sh + wr) / 2, scap=(0, 0, -0.015))
            c = V((0, g.y, g.z))
        d = (pul - c).normalized()
        put(h, Matrix.Translation(c) @ align(d), f)
        stretch(wire, pul, c + d * 0.08, f)
        move(stack, (0, 0, 0.42 * t), f)
    return REP, frame


def leg_press(ps):
    hips = V((0, 0.42, 0.42))
    rec = 48
    u = V((0, -math.sin(rad(45)), math.sin(rad(45))))
    n = V((0, u.z, -u.y))  # vuông góc đường trượt, phía trên
    upv = V((0, math.sin(rad(rec)), math.cos(rad(rec))))
    bn = V((0, math.cos(rad(rec)), -math.sin(rad(rec))))
    st = [box((0.38, 0.07, 0.86), hips + upv * 0.40 + bn * 0.155, 'pad', rad(-rec)),
          box((0.38, 0.36, 0.07), hips + V((0, -0.05, -0.145)), 'pad', rad(-14)),
          box((0.07, 0.07, 0.62), (0, 0.92, 0.31)), box((0.07, 0.07, 0.24), (0, 0.42, 0.12)),
          box((0.10, 1.95, 0.05), (0, 0.10, 0.025)), box((0.80, 0.08, 0.05), (0, 1.0, 0.025)), box((0.80, 0.08, 0.05), (0, -0.82, 0.025))]
    r0 = hips - n * 0.17
    for s in (-1, 1):
        a, b = r0 + u * 0.12 + V((s * 0.33, 0, 0)), r0 + u * 1.40 + V((s * 0.33, 0, 0))
        st += [tube(a, b, 0.02, 'chrome'), beam((s * 0.33, a.y, 0.05), a, 0.05), beam((s * 0.33, b.y, 0.05), b, 0.05),
               tube((s * 0.27, 0.36, 0.34), (s * 0.27, 0.56, 0.34), 0.016, 'grip'),
               tube((s * 0.27, 0.46, 0.34), (s * 0.27, 0.46, 0.04), 0.014)]
    st.append(box((0.66, 0.05, 0.05), (0, (r0 + u * 1.40).y, (r0 + u * 1.40).z)))
    join('machine', st)
    R = basis(u, n).to_4x4()  # z = hướng đạp, y = phía trên
    sled = [box((0.60, 0.50, 0.04), (0, 0.03, 0.02), 'grip'), box((0.72, 0.08, 0.05), (0, -0.19, 0.065)),
            box((0.05, 0.10, 0.16), (0.24, 0.02, 0.10)), box((0.05, 0.10, 0.16), (-0.24, 0.02, 0.10))]
    for s in (-1, 1):
        sled += [tube((s * 0.33, -0.17, 0.02), (s * 0.33, -0.17, 0.14), 0.034, 'stack'), tube((s * 0.24, 0.02, 0.17), (s * 0.56, 0.02, 0.17), 0.02, 'chrome')]
        for x in (0.43, 0.485):
            sled += [tube((s * (x - 0.02), 0.02, 0.17), (s * (x + 0.02), 0.02, 0.17), 0.135, 'stack', 32),
                     tube((s * (x - 0.022), 0.02, 0.17), (s * (x + 0.022), 0.02, 0.17), 0.065, 'gold', 32)]
    sled = join('sled', sled)

    def frame(f, t):
        ps.torso(f, hips, -rec, head=16)
        d = 0.50 + 0.37 * t
        c = hips + u * d + n * 0.0
        for side, sx in SIDES:
            ps.leg(side, sx, f, c + V((sx * 0.17, 0, 0)), (sx * 0.35, 0.7, 0.7), 12, -135)
        put(sled, Matrix.Translation(c + u * 0.078 + n * 0.05) @ R, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, (sx * 0.27, 0.46, 0.34), (0, -1, 0), (sx * 0.6, 0.8, 0.2), scap=(0, 0, -0.01))
    return PRESS, frame


# ---------------------------------------------------------------- tạ đơn + ghế
def dumbbell(name, L=0.29, r=0.052):
    """Tạ đơn dọc trục z, tâm tay cầm ở gốc."""
    h = 0.075
    ps = [tube((0, 0, -L / 2 + 0.02), (0, 0, L / 2 - 0.02), 0.0145, 'chrome')]
    for s in (-1, 1):
        ps.append(tube((0, 0, s * (L / 2 - h)), (0, 0, s * L / 2), r, 'stack', 12))
        ps.append(tube((0, 0, s * (L / 2 - 0.01)), (0, 0, s * (L / 2 + 0.002)), r * 0.62, 'gold', 24))
    return join(name, ps)


def dumbbells(**kw):
    return {s: dumbbell('dumbbell_' + s, **kw) for s, _ in SIDES}


def held(o, g, thumb, f):
    put(o, Matrix.Translation(g) @ align(thumb), f)


def body_axes(pitch):
    """Trục dọc thân và hướng ra trước ngực khi thân nghiêng `pitch` độ."""
    a = rad(pitch)
    return V((0, -math.sin(a), math.cos(a))), V((0, -math.cos(a), -math.sin(a)))


def incline_bench_parts(hips, pitch, seat):
    up, fn = body_axes(pitch)
    c = hips + up * 0.40 - fn * 0.150
    foot = c - fn * 0.03
    return [box((0.32, 0.36, 0.07), (0, hips.y - 0.03, seat - 0.035), 'pad'),
            box((0.30, 0.07, 0.88), c, 'pad', rad(pitch)),
            box((0.07, 0.07, seat - 0.06), (0, hips.y - 0.03, (seat - 0.06) / 2)),
            box((0.06, 0.06, foot.z), (0, foot.y, foot.z / 2)),
            box((0.10, foot.y - hips.y + 0.45, 0.05), (0, (foot.y + hips.y) / 2, 0.025)),
            box((0.46, 0.07, 0.05), (0, foot.y + 0.10, 0.025)), box((0.40, 0.07, 0.05), (0, hips.y - 0.10, 0.025))]


# ---------------------------------------------------------------- đợt 2
def calf_raise(ps, by=None):
    H = 0.12  # bục
    join('machine', [box((0.62, 0.30, H), (0, -0.265, H / 2), 'pad'), box((0.66, 0.34, 0.03), (0, -0.265, 0.015))])
    if by is None:
        dbs = dumbbells()
    else:
        st, bar = smith(by)
        join('rack', st)

    def frame(f, t):
        a = -17 + 50 * t
        yaw = lambda sx: Matrix.Rotation(rad(6 * sx), 3, 'Z')
        ank = {}
        for side, sx in SIDES:
            toe = ps.rp(f'{side}ToeBase')
            piv = V((sx * 0.13, toe.y, toe.z + H))
            ank[side] = (piv, piv + Matrix.Rotation(rad(a), 3, 'X') @ yaw(sx) @ (ps.rp(f'{side}Foot') - toe))
        m = ank['Left'][1]
        hips = V((0, m.y - 0.012 - 0.02 * t, m.z + 0.929))
        if by is None:
            ps.torso(f, hips, 2, head=-1)
        else:
            c = on_back(ps, f, hips, 5, by, head=-3)
            move(bar, c, f)
        for side, sx in SIDES:
            R = Matrix.Rotation(rad(a), 3, 'X') @ yaw(sx)
            ps.leg(side, sx, f, ank[side][1], (sx * 0.1, -1, 0), R=R)
            toe = (yaw(sx) @ ps.rest[P + f'{side}ToeBase'].to_3x3()).to_4x4()  # ngón chân luôn áp mặt bục
            toe.translation = ank[side][0]
            ps.set(f'{side}ToeBase', toe, f)
            if by is not None:
                back_hand(ps, side, sx, f, c)
                continue
            g = ps.arm(side, sx, f, (sx * 0.20, 0.03, -1), (sx * 0.10, -0.14, -1), (0, -1, 0))
            held(dbs[side], g, (0, -1, 0), f)
    return [(0.4, 0, 0), (1.0, 0, 1), (0.6, 1, 1), (1.5, 1, 0)], frame


def bench_press(ps, x=0.36, lo=(0.30, 0.785), hi=(0.385, 1.15), pole=(0.8, -0.35, -0.7)):
    top, hy = 0.45, -0.24
    st = [box((0.30, 1.22, 0.08), (0, hy + 0.43, top - 0.04), 'pad'), box((0.10, 1.05, 0.05), (0, hy + 0.42, top - 0.10)),
          box((0.40, 0.07, 0.05), (0, hy, 0.025)), box((0.06, 0.06, top - 0.10), (0, hy, (top - 0.10) / 2)),
          box((0.06, 0.06, top - 0.10), (0, hy + 0.85, (top - 0.10) / 2)), box((1.16, 0.06, 0.06), (0, hy + 0.85, 0.20))]
    for s in (-1, 1):
        st += [box((0.06, 0.06, 1.16), (s * 0.56, hy + 0.85, 0.58)), box((0.07, 0.60, 0.05), (s * 0.56, hy + 0.80, 0.025)),
               box((0.05, 0.10, 0.03), (s * 0.56, hy + 0.79, 1.04), 'grip'), box((0.05, 0.02, 0.07), (s * 0.56, hy + 0.74, 1.06), 'grip')]
    join('machine', st)
    bar = join('barbell', barbell('bar'))

    def frame(f, t):
        ps.torso(f, V((0, hy, top + 0.115)), -90, spine=-5, head=8)
        ps.sit(f, hy - 0.36, 0.24, 14)
        c = lerp((0, hy + lo[0], lo[1]), (0, hy + hi[0], hi[1]), t)
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * x, 0, 0)), (-sx, 0, 0), (sx * pole[0], pole[1], pole[2]), scap=(0, 0.02, -0.01))
    return PRESS, frame


def smith_incline_bench(ps):
    seat, pitch = 0.44, -55
    hips = V((0, -0.16, seat + 0.125))
    up, fn = body_axes(pitch)
    lo = hips + up * 0.335 + fn * 0.205
    st, bar = smith(lo.y)
    join('machine', st + incline_bench_parts(hips, pitch, seat))

    def frame(f, t):
        ps.torso(f, hips, pitch, spine=-4, head=8)
        ps.sit(f, hips.y - 0.45, 0.23, 14)
        c = V((0, lo.y, lo.z + (1.385 - lo.z) * t))
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.35, 0, 0)), (-sx, 0, 0), (sx * 0.8, 0.1, -0.7), scap=(0, 0.02 - 0.02 * t, -0.01))
    return PRESS, frame


def incline_db_press(ps):
    seat, pitch = 0.44, -52
    hips = V((0, -0.10, seat + 0.125))
    up, fn = body_axes(pitch)
    join('machine', incline_bench_parts(hips, pitch, seat))
    dbs = dumbbells()
    lo = hips + up * 0.37 + fn * 0.165
    sh = hips + up * 0.42

    def frame(f, t):
        ps.torso(f, hips, pitch, spine=-4, head=8)
        ps.sit(f, hips.y - 0.45, 0.23, 14)
        for side, sx in SIDES:
            g = lerp((sx * 0.37, lo.y, lo.z), (sx * 0.185, sh.y - 0.09, sh.z + 0.625), t)
            g.x += sx * 0.05 * math.sin(math.pi * t)
            th = V((-sx, -0.25 * (1 - t), 0)).normalized()
            ps.grip(side, sx, f, g, th, (sx * 0.8, 0.1, -0.7), scap=(0, 0.02 - 0.03 * t, -0.01))
            held(dbs[side], g, th, f)
    return PRESS, frame


def db_shoulder_press(ps):
    seat, back = 0.48, 0.13
    hips = V((0, back - 0.115, seat + 0.125))
    join('machine', seat_back(back, seat, 0.62) + [box((0.06, 0.06, 0.72), (0, back + 0.10, 0.36)), box((0.10, 0.80, 0.05), (0, back - 0.02, 0.025)),
                                                box((0.46, 0.07, 0.05), (0, back + 0.34, 0.025)), box((0.40, 0.07, 0.05), (0, back - 0.32, 0.025))])
    dbs = dumbbells()

    def frame(f, t):
        ps.torso(f, hips, -5, head=3)
        ps.sit(f, hips.y - 0.45, 0.22, 14)
        for side, sx in SIDES:
            g = lerp((sx * 0.37, hips.y - 0.06, hips.z + 0.50), (sx * 0.185, hips.y - 0.02, hips.z + 1.105), t)
            g.x += sx * 0.05 * math.sin(math.pi * t)
            th = V((-sx, -0.2 * (1 - t), 0)).normalized()
            ps.grip(side, sx, f, g, th, (sx * 0.8, -0.25, -0.7), scap=(0, 0, 0.055 * t))
            held(dbs[side], g, th, f)
    return REP, frame


def copenhagen(ps):
    """Nằm nghiêng bên phải, khuỷu phải chống sàn, chân trái (trên) gác ghế; nâng hông thẳng người."""
    el = V((-0.45, 0.0, 0.05))
    l1, _ = ps.lens('Right')
    rh = ps.rp('Hips')

    def pose(up_deg):
        R = Matrix.Rotation(rad(-(90 - up_deg)), 3, 'Y')
        return R, el + V((0, 0, l1 - 0.006)) - R @ (ps.rp('RightArm') - rh)

    R1, h1 = pose(7)
    hipj = lambda R, h, s: h + R @ (ps.rp(s + 'UpLeg') - rh)
    foot = hipj(R1, h1, 'Left') + R1 @ V((0.05, 0, -1)).normalized() * 0.872
    top = foot.z - 0.052
    join('machine', [box((0.32, 1.05, 0.08), (foot.x + 0.04, 0.05, top - 0.04), 'pad'), box((0.10, 0.90, 0.05), (foot.x + 0.04, 0.05, top - 0.10))]
         + [box((0.06, 0.06, top - 0.10), (foot.x + 0.04, y, (top - 0.10) / 2)) for y in (-0.36, 0.46)]
         + [box((0.38, 0.07, 0.05), (foot.x + 0.04, y, 0.025)) for y in (-0.36, 0.46)]
         + [box((1.15, 0.62, 0.015), (-0.30, -0.05, 0.0075), 'grip')])

    def frame(f, t):
        R, h = pose(17 - 10 * t)
        ps.torso(f, h, 0, head=0, R=R.to_4x4())
        ps.leg('Left', 1, f, foot, (0, -1, 0), R=R1)
        a = hipj(R, h, 'Right') + R1 @ V((-0.03, 0, -1)).normalized() * 0.875
        low = V((a.x - 0.01, -0.02, 0.085))
        ps.leg('Right', -1, f, low.lerp(a, t), (0, -1, 0), R=R1)
        d = V((0.05, -1, 0)).normalized()
        g = ps.grip_at('Right', el + d * ps.lens('Right')[1], V((0, 0, 1)), d)
        ps.grip('Right', -1, f, g, (0, 0, 1), (-0.1, 0.6, -0.6))
        ps.grip('Left', 1, f, h + R @ V((0.195, -0.045, -0.02)), R @ V((0, -1, 0)), R @ V((0.5, 0.8, 0)))
    return [(0.5, 0, 0), (1.1, 0, 1), (2.0, 1, 1), (1.2, 1, 0)], frame


def single_leg_balance(ps):
    join('machine', [box((0.62, 0.52, 0.03), (0.07, -0.06, 0.015), 'grip')])
    z = 0.03

    def frame(f, t):
        sway = 0.012 * math.sin(f * 2 * math.pi / 55) * t
        ps.torso(f, V((0.085 * t + sway, -0.006, 0.990 + z)), 2, head=-1)
        ps.leg('Left', 1, f, (0.10, -0.014, 0.074 + z), (0.12, -1, 0), 6)
        a = lerp((-0.12, -0.014, 0.074 + z), (-0.075, -0.17, 0.44 + z), t)
        a.y += 0.10 * math.sin(math.pi * t)
        ps.leg('Right', -1, f, a, (-0.12, -1, 0.15), 5, 14 * math.sin(math.pi * t) + 8 * t)
        for side, sx in SIDES:
            w = 0.16 + (0.42 + sx * sway * 6) * t
            ps.arm(side, sx, f, (sx * w, 0.02, -1), (sx * (w + 0.05), -0.22, -1), (0, -1, 0))
    return [(0.5, 0, 0), (1.1, 0, 1), (3.0, 1, 1), (1.1, 1, 0)], frame


# ---------------------------------------------------------------- dựng lại các bài cũ
def goblet_squat(ps):
    parts = [tube((s * 0.062, 0, -0.07), (s * 0.062, 0, 0.055), 0.0155, 'chrome') for s in (-1, 1)]
    parts += [tube((-0.062, 0, 0.055), (0.062, 0, 0.055), 0.0155, 'chrome')]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=0.098, location=(0, 0, -0.155))
    ball = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    ball.data.materials.append(mat('stack'))
    parts += [ball, tube((0, 0, -0.262), (0, 0, -0.235), 0.06, 'stack', 24), tube((0, -0.0995, -0.155), (0, -0.09, -0.155), 0.04, 'gold', 24)]
    kb = join('kettlebell', parts)

    def frame(f, t):
        ps.torso(f, lerp((0, 0.0, 0.985), (0, 0.185, 0.50), t), 3 + 29 * t, spine=-3 * t, head=-14 * t)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.19, -0.014, 0.074), (sx * 0.50, -1, 0.1), 24)
        c = ps.anchor((0, -0.255, 1.33))
        up = ps.chest_rot() @ V((0, 0.12, 1))
        up = (up + V((0, 0, 0.6))).normalized()
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.062, 0, 0)), up, (sx * 0.35, -0.2, -1))
        held(kb, c, up, f)
    return [(0.4, 0, 0), (1.7, 0, 1), (0.35, 1, 1), (1.2, 1, 0)], frame


def lateral_raise(ps):
    dbs = dumbbells(L=0.26, r=0.046)

    def frame(f, t):
        ps.torso(f, V((0, 0.02, 0.996)), 6, head=-4)
        ps.stand(f, 0, 0.13)
        a = rad(13 + 71 * t)
        for side, sx in SIDES:
            u = (sx * math.sin(a), -0.10, -math.cos(a))
            d = (sx * math.sin(a), -0.36, -math.cos(a) + 0.02)
            th = V((-sx * 0.36, -1, 0)).normalized() if t > 1 else V((-sx * 0.36 * math.sin(a), -1, 0.36 * math.cos(a))).normalized()
            g = ps.arm(side, sx, f, u, d, th, scap=(0, 0, 0.035 * t))
            held(dbs[side], g, th, f)
    return REP, frame


def curl(ps, hammer):
    dbs = dumbbells(L=0.26, r=0.046)

    def frame(f, t):
        ps.torso(f, V((0, 0.005, 0.999)), 2, head=0)
        ps.stand(f, 0, 0.13)
        a = rad(14 + 118 * t)
        for side, sx in SIDES:
            d = V((sx * 0.08, -math.sin(a), -math.cos(a))).normalized()
            th = V((0, -math.cos(a), math.sin(a))) if hammer else V((sx, 0, 0))
            th = (th - d * th.dot(d)).normalized()
            g = ps.arm(side, sx, f, (sx * 0.13, 0.03 - 0.12 * t, -1), d, th)
            held(dbs[side], g, th, f)
    return REP, frame


def biceps_curl(ps):
    return curl(ps, False)


def hammer_curl(ps):
    return curl(ps, True)


def rdl(ps, by=None):
    if by is None:
        bar = join('barbell', barbell('bar'))
    else:
        st, bar = smith(by)
        join('machine', st)

    def frame(f, t):
        ps.torso(f, lerp((0, 0.0, 0.997), (0, 0.185, 0.905), t), 3 + 71 * t, spine=-3, head=-16 * t)
        ps.stand(f, 0, 0.13, 6)
        sh = (ps.shoulder('Left', 1, f, (0, -0.01, 0)) + ps.shoulder('Right', -1, f, (0, -0.01, 0))) / 2
        y = -0.135 - 0.015 * t if by is None else by
        x = 0.265
        z = sh.z - math.sqrt(0.632 ** 2 - (y - sh.y) ** 2 - (x - 0.205) ** 2)
        c = V((0, y, z))
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * x, 0, 0)), (-sx, 0, 0), (sx * 0.5, 1, 0), scap=(0, -0.01, 0))
    return [(0.4, 0, 0), (1.7, 0, 1), (0.3, 1, 1), (1.3, 1, 0)], frame


def overhead_axes(ps, lean):
    R = ps.chest_rot()
    up, back = R @ V((0, 0, 1)), R @ V((0, 1, 0))
    c, s = math.cos(rad(lean)), math.sin(rad(lean))
    return up * c - back * s, back * c + up * s


def triceps_overhead(ps):
    pul = V((0, 0.80, 1.30))
    tw, up = tower(0, 0.96, 2.0)
    join('machine', tw + [pulley(pul), box((0.05, 0.12, 0.09), (0, pul.y + 0.07, pul.z))])
    stack, wire = join('stack_up', up), line('wire')
    ropes = {s: line('rope_' + s, 0.012, 'grip') for s, _ in SIDES}
    ends = {s: join('rope_end_' + s, [tube((0, 0, -0.075), (0, 0, 0.06), 0.013, 'grip'), tube((0, 0, -0.095), (0, 0, -0.07), 0.021, 'grip')]) for s, _ in SIDES}

    def frame(f, t):
        ps.torso(f, V((0, -0.10, 0.955)), 24, head=-6)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.13, -0.36 if sx > 0 else 0.20, 0.074), (sx * 0.15, -1, 0), 6, 0 if sx > 0 else 6)
        u, b = overhead_axes(ps, 14)
        a = rad(10 + 108 * (1 - t))
        gs = {}
        for side, sx in SIDES:
            X = V((sx, 0, 0))
            d = (u * math.cos(a) + b * math.sin(a) - X * (0.10 - 0.16 * t)).normalized()
            th = b * math.cos(a) - u * math.sin(a)
            th = (th - d * th.dot(d)).normalized()
            g = ps.arm(side, sx, f, u - X * 0.18, d, th, scap=(-0.01, 0, 0.055))
            held(ends[side], g, th, f)
            gs[side] = g + th * 0.055
        mid = (gs['Left'] + gs['Right']) / 2
        spread = (gs['Left'] - gs['Right']).length / 2
        knot = mid + (pul - mid).normalized() * math.sqrt(max(0.01, 0.24 ** 2 - min(spread, 0.2) ** 2))
        for side, _ in SIDES:
            stretch(ropes[side], knot, gs[side], f)
        stretch(wire, pul, knot, f)
        move(stack, (0, 0, 0.36 * t), f)
    return REP, frame


def db_triceps_overhead(ps):
    L = 0.25
    db = dumbbell('dumbbell', L, 0.062)
    ps.fingers(14, 25)

    def frame(f, t):
        ps.torso(f, V((0, 0.0, 0.999)), -3, head=4)
        ps.stand(f, 0, 0.13)
        u, b = overhead_axes(ps, 2)
        a = rad(9 + 108 * (1 - t))
        d = u * math.cos(a) + b * math.sin(a)
        l1, l2 = ps.lens('Left')
        sh = (ps.shoulder('Left', 1, f, (-0.01, 0, 0.055)) + ps.shoulder('Right', -1, f, (-0.01, 0, 0.055))) / 2
        c = sh + u * l1 * 0.98 + d * (l2 * 0.95 + 0.05)  # mặt dưới đầu tạ trên, đặt trên lòng 2 bàn tay
        for side, sx in SIDES:
            fing = (b * math.cos(a * 0.55) - u * math.sin(a * 0.55) - V((sx * 0.35, 0, 0))).normalized()
            ps.grip(side, sx, f, c + V((sx * 0.045, 0, -0.022)), (-sx, 0, 0), u * 0.8 - b * 0.35 + V((sx * 0.35, 0, 0)), scap=(-0.01, 0, 0.055), fing=fing)
        put(db, Matrix.Translation(c + V((0, 0, -(L / 2 - 0.075)))), f)
    return REP, frame


# ---------------------------------------------------------------- đợt 3: thân trên
def lat_pulldown(ps, close=False):
    seat = 0.48
    hips = V((0, 0.08, seat + 0.125))
    pul = V((0, -0.13, 2.12))
    ky = hips.y - 0.33
    st = [box((0.36, 0.38, 0.07), (0, hips.y - 0.01, seat - 0.035), 'pad'), box((0.07, 0.07, seat - 0.05), (0, hips.y, (seat - 0.05) / 2)),
          box((0.10, 1.10, 0.05), (0, -0.30, 0.025)), box((0.56, 0.07, 0.05), (0, hips.y + 0.12, 0.025)),
          box((0.06, 0.06, 0.78), (0, ky - 0.10, 0.39)), beam((0, ky - 0.10, 0.745), (0, ky, 0.745), 0.04),
          tube((-0.27, ky, 0.735), (0.27, ky, 0.735), 0.055, 'pad', 24),
          beam((0, -0.80, 2.22), (0, pul.y, 2.22), 0.07), pulley(pul), box((0.05, 0.06, 0.10), (0, pul.y, 2.17))]
    tw, up = tower(0, -0.80, 2.22)
    join('machine', st + tw)
    stack, wire = join('stack_up', up), line('wire')
    bar = [tube((-0.36, 0, 0), (0.36, 0, 0), 0.014, 'chrome'), tube((0, 0, 0), (0, 0, 0.07), 0.010, 'chrome')]
    for s in (-1, 1):  # hai đầu bẻ xuống
        bar += [tube((s * 0.355, 0, 0.002), (s * 0.52, 0, -0.055), 0.014, 'chrome'), tube((s * 0.375, 0, -0.005), (s * 0.505, 0, -0.050), 0.018, 'grip')]
    if close:  # tay cầm V: hai thanh song song theo y, đỉnh nối cáp
        for o in bar:
            bpy.data.objects.remove(o)
        bar = [tube((s * 0.058, -0.065, 0), (s * 0.058, 0.065, 0), 0.015, 'grip') for s in (-1, 1)]
        bar += [tube((s * 0.058, y, 0), (0, 0, 0.115), 0.007, 'chrome', 8) for s in (-1, 1) for y in (-0.06, 0.06)]
    bar = join('lat_bar', bar)

    def frame(f, t):
        ps.torso(f, hips, -4 - 12 * t, spine=-3 * t, head=-6 + 8 * t)
        ps.sit(f, hips.y - 0.45, 0.19, 10)
        c = lerp((0, -0.12, 1.662), (0, -0.115, 1.055), t)
        if close:
            c = lerp((0, -0.12, 1.638), (0, -0.165, 1.035), t)
            m = Matrix.Translation(c) @ Matrix.Rotation(rad(22 * t), 4, 'X')
            put(bar, m, f)
            for side, sx in SIDES:
                ps.grip(side, sx, f, m @ V((sx * 0.058, 0, 0)), m.to_3x3() @ V((0, 1, 0)), (sx * 0.55, 0.05 + 0.25 * t, -0.9), scap=(0, 0.03 * t, 0.06 * (1 - t) - 0.015 * t))
            stretch(wire, pul, m @ V((0, 0, 0.115)), f)
            move(stack, (0, 0, 0.60 * t), f)
            return
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.43, 0, -0.024)), (-sx, 0, 0.33), (sx * 0.6, 0.25 + 0.15 * t, -0.9), scap=(0, 0.03 * t, 0.06 * (1 - t) - 0.015 * t))
        stretch(wire, pul, c + V((0, 0, 0.07)), f)
        move(stack, (0, 0, 0.60 * t), f)
    return REP, frame


def ohp(ps):
    bar = join('barbell', barbell('bar', plates=((0.80, 0.19, 0.040),)))

    def frame(f, t):
        k = math.sin(math.pi * min(1, t * 1.25)) if t < 0.8 else 0  # đầu lùi ra sau cho đòn đi thẳng
        ps.torso(f, V((0, -0.004, 0.999)), -3 - 2 * k, head=2 - 13 * k)
        ps.stand(f, 0, 0.15, 10)
        c = V((0, -0.185 + 0.165 * ease(max(0, (t - 0.35) / 0.65)), 1.475 + (2.108 - 1.475) * t))
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.29, 0, 0)), (-sx, 0, 0), (sx * (0.35 + 0.4 * t), -0.35 + 0.2 * t, -0.9), scap=(0, 0, 0.055 * t))
    return REP, frame


def chest_supported_row(ps):
    pitch = 50
    hips = V((0, 0.32, 0.86))
    up, fn = body_axes(pitch)
    c = hips + up * 0.31 + fn * 0.222
    b = c + fn * 0.05
    join('machine', [box((0.29, 0.07, 0.62), c, 'pad', rad(pitch)), beam((0, b.y, 0.05), (0, b.y, b.z), 0.06),
                     box((0.10, 0.95, 0.05), (0, b.y + 0.06, 0.025)), box((0.50, 0.07, 0.05), (0, b.y - 0.38, 0.025)), box((0.24, 0.07, 0.05), (0, b.y + 0.50, 0.025))])
    dbs = dumbbells(L=0.27, r=0.048)

    def frame(f, t):
        ps.torso(f, hips, pitch, spine=2 - 5 * t, head=-14)
        ps.stand(f, 0.46, 0.21, 12)
        for side, sx in SIDES:
            u = V((sx * 0.07, 0, -1)).lerp(V((sx * 0.36, 0.82, -0.16)), t)
            d = V((sx * 0.04, -0.24 + 0.10 * t, -1)).normalized()
            th = V((0, -1, 0))
            th = (th - d * th.dot(d)).normalized()
            g = ps.arm(side, sx, f, u, d, th, scap=(0, -0.03 + 0.075 * t, 0))
            held(dbs[side], g, th, f)
    return REP, frame


def rear_delt_fly(ps):
    dbs = dumbbells(L=0.25, r=0.043)

    def frame(f, t):
        ps.torso(f, V((0, 0.22, 0.93)), 64, spine=-4, head=-20)
        ps.stand(f, 0.05, 0.15, 8)
        R = ps.chest_rot()
        up, fn = R @ V((0, 0, 1)), R @ V((0, -1, 0))
        a = rad(6 + 80 * t)
        base = V((0, 0, -1)).lerp(fn, t).normalized()
        for side, sx in SIDES:
            X = V((sx, 0, 0))
            u = X * math.sin(a) + base * math.cos(a)
            a2 = a - rad(20)
            d = (X * math.sin(a2) + base * math.cos(a2)).normalized()
            th = V((0, -1, 0)).lerp(up, t)
            th = (th - d * th.dot(d)).normalized()
            g = ps.arm(side, sx, f, u, d, th, scap=(0, -0.03 + 0.065 * t, 0))
            held(dbs[side], g, th, f)
    return REP, frame


def push_up(ps):
    join('machine', [box((0.80, 1.95, 0.012), (0, 0.02, 0.006), 'grip')])
    ps.fingers(6, 8)
    a, fz = 64, 0.012
    ank, piv = {}, {}
    for side, sx in SIDES:
        toe = ps.rp(f'{side}ToeBase')
        piv[side] = V((sx * 0.10, 0.82, toe.z + fz))
        ank[side] = piv[side] + Matrix.Rotation(rad(a), 3, 'X') @ (ps.rp(f'{side}Foot') - toe)
    A = V((0, ank['Left'].y, ank['Left'].z))

    def frame(f, t):
        b = 5.0 + 12.0 * t  # độ dốc cả thân: ngực gần chạm sàn → duỗi tay
        up, fn = body_axes(90 - b)
        ps.torso(f, A + up * 0.928, 90 - b, head=-12)
        R = Matrix.Rotation(rad(a), 3, 'X')
        for side, sx in SIDES:
            ps.leg(side, sx, f, ank[side], -up * 0 + fn, R=R)
            m = ps.rest[P + f'{side}ToeBase'].copy()
            m.translation = piv[side]
            ps.set(f'{side}ToeBase', m, f)
            ps.grip(side, sx, f, (sx * 0.31, -0.50, fz + 0.002), (-sx, 0, 0), (sx * 0.75, 0.75, 0.25), scap=(0, 0.025 - 0.05 * t, 0),
                    fing=(sx * 0.12, -1, -0.10))
    return PRESS, frame


def arnold_press(ps):
    seat, back = 0.48, 0.13
    hips = V((0, back - 0.115, seat + 0.125))
    join('machine', seat_back(back, seat, 0.62) + [box((0.06, 0.06, 0.72), (0, back + 0.10, 0.36)), box((0.10, 0.80, 0.05), (0, back - 0.02, 0.025)),
                                                box((0.46, 0.07, 0.05), (0, back + 0.34, 0.025)), box((0.40, 0.07, 0.05), (0, back - 0.32, 0.025))])
    dbs = dumbbells(L=0.27, r=0.048)

    def frame(f, t):
        ps.torso(f, hips, -5, head=3)
        ps.sit(f, hips.y - 0.45, 0.22, 14)
        k = ease(min(1, t / 0.8))  # vừa đẩy vừa xoay lòng bàn tay từ mặt mình ra trước
        for side, sx in SIDES:
            x = 0.165 + 0.02 * t + 0.17 * math.sin(math.pi * min(1, t * 1.02)) ** 1.0
            g = V((sx * x, hips.y - 0.25 + 0.23 * k, hips.z + 0.47 + (1.105 - 0.47) * t))
            th = V((sx * math.cos(math.pi * k), math.sin(math.pi * k), 0))
            ps.grip(side, sx, f, g, th, lerp((sx * 0.15, -0.35, -1), (sx * 0.8, -0.25, -0.7), k), scap=(0, -0.02 * (1 - k), 0.055 * t))
            held(dbs[side], g, th, f)
    return [(0.4, 0, 0), (1.5, 0, 1), (0.35, 1, 1), (1.8, 1, 0)], frame


# ---------------------------------------------------------------- đợt 4: thân trên
def flat_bench(top, hy):
    return [box((0.30, 1.22, 0.08), (0, hy + 0.43, top - 0.04), 'pad'), box((0.10, 1.05, 0.05), (0, hy + 0.42, top - 0.10)),
            box((0.40, 0.07, 0.05), (0, hy, 0.025)), box((0.06, 0.06, top - 0.10), (0, hy, (top - 0.10) / 2)),
            box((0.06, 0.06, top - 0.10), (0, hy + 0.85, (top - 0.10) / 2)), box((0.40, 0.07, 0.05), (0, hy + 0.85, 0.025)),
            box((0.06, 0.85, 0.05), (0, hy + 0.42, 0.025))]


def db_bench(ps):
    top, hy = 0.45, -0.24
    join('machine', flat_bench(top, hy))
    dbs = dumbbells(L=0.28, r=0.050)

    def frame(f, t):
        ps.torso(f, V((0, hy, top + 0.115)), -90, spine=-5, head=8)
        ps.sit(f, hy - 0.36, 0.24, 14)
        for side, sx in SIDES:
            g = V((sx * (0.20 + 0.22 * (1 - t) ** 0.8), hy + 0.33 + 0.07 * t, 0.755 + 0.428 * t))
            th = V((-sx, -0.30 * (1 - t), 0)).normalized()
            ps.grip(side, sx, f, g, th, (sx * 0.85, -0.45, -0.7), scap=(0, 0.02 - 0.02 * t, -0.01))
            held(dbs[side], g, th, f)
    return PRESS, frame


def dip(ps):
    X, Z = 0.295, 1.18
    st = []
    for s in (-1, 1):
        st += [tube((s * X, -0.42, Z), (s * X, 0.46, Z), 0.019, 'chrome'), tube((s * X, -0.13, Z), (s * X, 0.09, Z), 0.023, 'grip'),
               box((0.06, 0.06, Z), (s * X, 0.46, Z / 2)), box((0.06, 0.06, Z), (s * X, -0.42, Z / 2)), box((0.07, 1.10, 0.05), (s * X, 0.02, 0.025))]
    st += [box((2 * X, 0.06, 0.06), (0, 0.46, 0.14))]
    join('machine', st)

    def frame(f, t):
        lean = 27 - 17 * t
        sy = -0.115 + 0.075 * t  # vai: hạ xuống thì đưa ra trước tay
        hips = V((0, sy + 0.46 * math.sin(rad(lean)), 1.140 + 0.258 * t))
        ps.torso(f, hips, lean, spine=3 * (1 - t), head=-lean * 0.6)
        for side, sx in SIDES:
            hip = hips + V((sx * 0.09, 0, -0.04))
            ps.leg(side, sx, f, hip + V((0, 0.36, -0.56)), (sx * 0.1, -1, -0.2), 0, 62)
            ps.grip(side, sx, f, (sx * X, -0.02, Z), (0, -1, 0), (sx * 0.35, 1, 0.1), scap=(0, 0.01 * (1 - t), 0.03 * (1 - t) - 0.02 * t))
    return PRESS, frame


def barbell_row(ps):
    bar = join('barbell', barbell('bar'))

    def frame(f, t):
        ps.torso(f, V((0, 0.24, 0.93)), 58 - 3 * t, spine=-4, head=-22)
        ps.stand(f, 0.06, 0.15, 8)
        c = lerp((0, -0.155, 0.518), (0, -0.055, 0.872), t)
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.30, 0, 0)), (-sx, 0, 0), (sx * 0.5, 0.9, 0.5), scap=(0, -0.03 + 0.07 * t, 0))
    return REP, frame


def ez_bar():
    pts = [(0, -0.012), (0.045, -0.012), (0.110, 0.016), (0.230, -0.016), (0.285, 0.0), (0.60, 0.0)]  # đòn EZ
    ez = []
    for s in (-1, 1):
        ez += [tube((s * a[0], a[1], 0), (s * b[0], b[1], 0), 0.0145, 'grip' if b[0] < 0.3 else 'chrome') for a, b in zip(pts, pts[1:])]
        ez += [tube((s * 0.36, 0, 0), (s * 0.60, 0, 0), 0.022, 'chrome'), tube((s * 0.40, 0, 0), (s * 0.445, 0, 0), 0.115, 'stack', 32),
               tube((s * 0.3985, 0, 0), (s * 0.4465, 0, 0), 0.058, 'gold', 32)]
    return join('ez_bar', ez)


def skull_crusher(ps):
    top, hy = 0.45, -0.24
    join('machine', flat_bench(top, hy))
    ez = ez_bar()

    def frame(f, t):
        ps.torso(f, V((0, hy, top + 0.115)), -90, spine=-5, head=6)
        ps.sit(f, hy - 0.36, 0.24, 14)
        u0 = 20 - 6 * t  # cánh tay trên gần như đứng yên, hơi ngả về đầu
        a = rad(u0 + 100 - 92 * t)
        fwd = V((0, math.sin(a), math.cos(a)))
        c = V((0, 0, 0))
        for side, sx in SIDES:
            sh = ps.shoulder(side, sx, f, (0, 0, 0.01))
            l1, l2 = ps.lens(side)
            el = sh + V((-sx * 0.03, math.sin(rad(u0)), math.cos(rad(u0)))).normalized() * l1
            d = (fwd + V((-sx * 0.09, 0, 0))).normalized()
            th = V((-sx, 0, 0)) + fwd * 0.26
            g = ps.grip_at(side, el + d * l2, th.normalized(), d)
            c += V((0, g.y, g.z)) / 2
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.17, 0, 0)), V((-sx, 0, 0)) + fwd * 0.26, (0, -0.6, 1) if t < 0.9 else (0, -1, 0.3), scap=(0, 0, 0.01))
        x = V((1, 0, 0))
        put(ez, Matrix.Translation(c) @ Matrix((x, fwd, x.cross(fwd))).transposed().to_4x4(), f)
    return PRESS, frame


def incline_db_curl(ps):
    pitch, seat = -42, 0.50
    hips = V((0, -0.10, seat + 0.125))
    join('machine', incline_bench_parts(hips, pitch, seat))
    dbs = dumbbells(L=0.25, r=0.045)

    def frame(f, t):
        ps.torso(f, hips, pitch, head=14)
        ps.sit(f, hips.y - 0.45, 0.22, 14)
        a = rad(8 + 122 * t)
        for side, sx in SIDES:
            d = V((sx * 0.10, -math.sin(a), -math.cos(a))).normalized()
            th = V((sx, 0, 0))
            th = (th - d * th.dot(d)).normalized()
            g = ps.arm(side, sx, f, (sx * 0.20, 0.06 - 0.10 * t, -1), d, th)
            held(dbs[side], g, th, f)
    return REP, frame


# ---------------------------------------------------------------- đợt 5: thân trên
def close_grip_bench(ps):
    return bench_press(ps, x=0.19, lo=(0.27, 0.785), hi=(0.39, 1.163), pole=(0.30, -0.8, -0.6))


def straight_arm_pulldown(ps):
    pul = V((0, -0.56, 1.96))
    tw, up = tower(0, -0.72, 2.08)
    join('machine', tw + [pulley(pul), box((0.05, 0.16, 0.06), (0, pul.y - 0.08, pul.z + 0.04))])
    stack, wire = join('stack_up', up), line('wire')
    h = join('bar_handle', [tube((-0.29, 0, 0), (0.29, 0, 0), 0.014, 'chrome')]
             + [tube((s * 0.09, 0, 0), (0, 0, 0.08), 0.006, 'chrome', 8) for s in (-1, 1)]
             + [tube((s * 0.27, 0, 0), (s * 0.14, 0, 0), 0.017, 'grip') for s in (-1, 1)])
    ln = {}

    def frame(f, t):
        ps.torso(f, V((0, 0.44, 0.965)), 27 - 7 * t, spine=-3, head=-14)
        ps.stand(f, 0.36, 0.14)
        a = rad(112 - 102 * t)
        b = a + rad(14)  # khuỷu hơi cong, giữ nguyên suốt động tác
        c, gs = V((0, 0, 0)), {}
        for side, sx in SIDES:
            sc = (0, -0.01, 0.03 * (1 - t) - 0.015 * t)
            sh = ps.shoulder(side, sx, f, sc)
            l1, l2 = ps.lens(side)
            el = sh + V((sx * 0.06, -math.sin(a), -math.cos(a))).normalized() * l1
            d = V((-sx * 0.05, -math.sin(b), -math.cos(b))).normalized()
            g = ps.grip_at(side, el + d * l2, V((-sx, 0, 0)), d)
            gs[side] = (el - (sh + el + d * l2) / 2, sc)
            c += V((0, g.y, g.z)) / 2
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.205, 0, 0)), (-sx, 0, 0), gs[side][0], scap=gs[side][1])
        d = (pul - c).normalized()
        put(h, Matrix.Translation(c) @ align(d), f)
        stretch(wire, pul, c + d * 0.08, f)
        n = (pul - c).length
        move(stack, (0, 0, max(0, n - ln.setdefault('a', n))), f)
    return REP, frame


def preacher_curl(ps):
    seat, lean, tilt = 0.48, 20, 52
    hips = V((0, 0.22, seat + 0.125))
    sc = (0, -0.035, 0.01)
    ps.torso(1, hips, lean, spine=4, head=-6)
    sh = ps.shoulder('Left', 1, 1, sc)
    sh.x = 0
    ut = V((0, -math.sin(rad(tilt)), -math.cos(rad(tilt))))
    n = V((0, math.cos(rad(tilt)), -math.sin(rad(tilt))))
    c = sh + ut * 0.33 + n * 0.082
    b = c + n * 0.03
    join('machine', [box((0.54, 0.055, 0.32), c, 'pad', rad(-tilt)), box((0.06, 0.06, b.z), (0, b.y, b.z / 2)),
                     box((0.36, 0.34, 0.07), (0, hips.y + 0.01, seat - 0.035), 'pad'), box((0.07, 0.07, seat - 0.05), (0, hips.y + 0.03, (seat - 0.05) / 2)),
                     box((0.08, hips.y + 0.10 - b.y + 0.10, 0.05), (0, (hips.y + 0.10 + b.y) / 2, 0.025)),
                     box((0.44, 0.07, 0.05), (0, b.y, 0.025)), box((0.44, 0.07, 0.05), (0, hips.y + 0.14, 0.025))])
    ez = ez_bar()

    def frame(f, t):
        ps.torso(f, hips, lean, spine=4, head=-6)
        ps.sit(f, hips.y - 0.47, 0.25, 12)
        a = rad(tilt + 10 + 95 * t)
        d0 = V((0, -math.sin(a), -math.cos(a)))
        up = V((0, -math.cos(a), math.sin(a)))
        c, el = V((0, 0, 0)), {}
        for side, sx in SIDES:
            s0 = ps.shoulder(side, sx, f, sc)
            l1, l2 = ps.lens(side)
            el[side] = s0 + (ut + V((-sx * 0.05, 0, 0))).normalized() * l1
            d = (d0 + V((-sx * 0.05, 0, 0))).normalized()
            g = ps.grip_at(side, el[side] + d * l2, (V((sx, 0, 0)) + up * 0.26).normalized(), d)
            c += V((0, g.y, g.z)) / 2
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.17, 0, 0)), V((sx, 0, 0)) + up * 0.26, ut * 1.0 + n * 0.8, scap=sc)
        x, y = V((1, 0, 0)), -up
        put(ez, Matrix.Translation(c) @ Matrix((x, y, x.cross(y))).transposed().to_4x4(), f)
    return REP, frame


def cable_lateral_raise(ps):
    """Tay trái dang, cáp thấp ở bên phải chạy ngang trước đùi."""
    tx, ty = -0.94, -0.20
    pul = V((tx + 0.29, ty, 0.17))
    tw, up = tower(tx, ty, 2.0)
    join('machine', tw + [pulley(pul, 'Y'), box((0.14, 0.05, 0.05), (pul.x - 0.07, ty, pul.z))])
    stack, wire, h = join('stack_up', up), line('wire'), d_handle('d_handle')
    ln = {}

    def frame(f, t):
        ps.torso(f, V((0, 0.02, 0.996)), 5, head=-3)
        ps.stand(f, 0, 0.14)
        a, b = rad(9 + 74 * t), rad(-13 + 91 * t)
        d = V((math.sin(b), -0.42 + 0.10 * t, -math.cos(b))).normalized()
        th = V((0, -1, 0)).lerp(V((-0.3, -1, 0)), t)
        th = (th - d * th.dot(d)).normalized()
        g = ps.arm('Left', 1, f, (math.sin(a), -0.12, -math.cos(a)), d, th, scap=(0, 0, 0.035 * t))
        ps.arm('Right', -1, f, (-0.20, 0.03, -1), (-0.08, -0.16, -1), (0, -1, 0))
        m = Matrix.Translation(g) @ basis(th, pul - g).to_4x4()
        put(h, m, f)
        e = m @ V((0, 0.13, 0))
        stretch(wire, pul, e, f)
        n = (pul - e).length
        move(stack, (0, 0, max(0, n - ln.setdefault('a', n))), f)
    return REP, frame


def one_arm_db_row(ps):
    """Tay trái kéo; gối + tay phải tựa ghế."""
    top, bx, by = 0.45, -0.15, 0.20
    join('machine', [box((0.30, 1.30, 0.08), (bx, by, top - 0.04), 'pad'), box((0.10, 1.10, 0.05), (bx, by, top - 0.10)), box((0.06, 0.90, 0.05), (bx, by, 0.025))]
         + [box((0.40, 0.07, 0.05), (bx, by + s * 0.45, 0.025)) for s in (-1, 1)] + [box((0.06, 0.06, top - 0.10), (bx, by + s * 0.45, (top - 0.10) / 2)) for s in (-1, 1)])
    db = dumbbell('dumbbell', L=0.30, r=0.056)
    ps.fingers(6, 8, ('Right',))

    def frame(f, t):
        ps.torso(f, V((-0.02, 0.32, 0.945)), 81, spine=-3, head=-28)
        ps.leg('Left', 1, f, (0.20, 0.36, 0.074), (0.3, -1, 0), 10)
        ps.leg('Right', -1, f, (-0.14, 0.72, top + 0.085), (0, -0.7, -1), foot_pitch=150)
        ps.grip('Right', -1, f, (-0.20, -0.17, top + 0.004), (1, 0, 0), (-0.6, 0.8, 0.2), fing=(-0.10, -1, -0.10))
        u = V((0.05, -0.02, -1)).lerp(V((0.24, 0.94, 0.06)), t)
        d = V((0.03, -0.24 + 0.14 * t, -1)).normalized()
        th = V((0, -1, 0))
        th = (th - d * th.dot(d)).normalized()
        g = ps.arm('Left', 1, f, u, d, th, scap=(0, -0.035 + 0.075 * t, 0))
        held(db, g, th, f)
    return REP, frame


# ---------------------------------------------------------------- đợt 6: core + háng
MAT_Z = 0.012


def floor_mat(w, l, x=0.0, y=0.0):
    return join('machine', [box((w, l, MAT_Z), (x, y, MAT_Z / 2), 'grip')])


def floor_arms(ps, f, y):
    """Nằm ngửa, hai tay duỗi dọc người, lòng bàn tay úp sàn."""
    for side, sx in SIDES:
        ps.grip(side, sx, f, (sx * 0.36, y, MAT_Z + 0.022), (-sx, 0, 0), (sx, 0, -0.15), fing=(sx * 0.08, -1, 0))


def side_plank(ps):
    """Nằm nghiêng bên phải, khuỷu phải chống sàn, hai chân chồng nhau; nâng hông tới khi người thẳng."""
    floor_mat(1.95, 0.62, 0.32, -0.08)
    el = V((-0.45, 0.0, 0.05))
    l1, _ = ps.lens('Right')
    rh = ps.rp('Hips')

    def pose(up_deg):
        R = Matrix.Rotation(rad(-(90 - up_deg)), 3, 'Y')
        return R, el + V((0, 0, l1 - 0.006)) - R @ (ps.rp('RightArm') - rh)

    R1, h1 = pose(17)
    hipj = lambda R, h, s: h + R @ (ps.rp(s + 'UpLeg') - rh)
    foot = {}
    for side, z in (('Right', MAT_Z + 0.048), ('Left', MAT_Z + 0.142)):  # chân thẳng, bàn chân chồng nhau
        a = hipj(R1, h1, side)
        foot[side] = V((a.x + math.sqrt(0.893 ** 2 - (a.z - z) ** 2), a.y - 0.01, z))

    def frame(f, t):
        R, h = pose(29 - 12 * t)
        ps.torso(f, h, 0, head=0, R=R.to_4x4())
        for side, sx in SIDES:
            ps.leg(side, sx, f, foot[side], (0, -1, 0), R=R1)
        d = V((0.05, -1, 0)).normalized()
        g = ps.grip_at('Right', el + d * ps.lens('Right')[1], V((0, 0, 1)), d)
        ps.grip('Right', -1, f, g, (0, 0, 1), (-0.1, 0.6, -0.6))
        ps.grip('Left', 1, f, h + R @ V((0.195, -0.045, -0.02)), R @ V((0, -1, 0)), R @ V((0.5, 0.8, 0)))
    return [(0.5, 0, 0), (1.1, 0, 1), (2.0, 1, 1), (1.2, 1, 0)], frame


def dead_bug(ps):
    """Nằm ngửa; duỗi tay phải + chân trái, về, rồi đổi bên (t = -1)."""
    floor_mat(0.72, 1.95, 0, 0.0)
    ps.fingers(10, 10)

    def frame(f, t):
        hips = V((0, 0, MAT_Z + 0.113))
        ps.torso(f, hips, -90, spine=-3, head=6)
        for side, sx in SIDES:
            k = max(0, t * sx)  # chân trái khi t > 0, chân phải khi t < 0
            hip = ps.follow(f'{side}UpLeg').translation
            a, b = rad(2 + 76 * k), rad(90 - 3 * k)
            knee = V((0, -math.sin(a), math.cos(a))) * 0.443
            ank = hip + knee + V((0, -math.sin(b), math.cos(b))) * 0.448 + V((sx * 0.01, 0, 0))
            ps.leg(side, sx, f, ank, knee - (ank - hip) / 2 + V((0, 0, 0.02)), 0, -88)
            m = max(0, -t * sx)  # tay đối diện
            a, b = rad(-4 + 78 * m), rad(6 + 80 * m)
            ps.arm(side, sx, f, (sx * 0.05, math.sin(a), math.cos(a)), (0, math.sin(b), math.cos(b)), (0, math.cos(b), -math.sin(b)), scap=(0, -0.02 * (1 - m), 0.045 * m), roll=1)
    return [(0.4, 0, 0), (1.4, 0, 1), (0.4, 1, 1), (1.2, 1, 0), (0.3, 0, 0), (1.4, 0, -1), (0.4, -1, -1), (1.2, -1, 0)], frame


def single_leg_glute_bridge(ps):
    """Nằm ngửa, chân trái đạp sàn nâng hông, chân phải duỗi thẳng song song đùi trái."""
    floor_mat(0.80, 1.75, 0, 0.08)
    ps.fingers(6, 8)
    piv = V((0, 0.51, MAT_Z))

    def frame(f, t):
        p = 28 * t
        R = Matrix.Rotation(rad(-90 - p), 3, 'X')
        ps.torso(f, piv - R @ V((0, 0.103, 0.51)), -90 - p, head=p + 2)
        ps.leg('Left', 1, f, (0.12, -0.34, 0.074 + MAT_Z), (0.05, -0.2, 1), 5)
        d = (ps.cur[P + 'LeftLeg'].translation - ps.cur[P + 'LeftUpLeg'].translation)
        d = V((0, d.y, d.z)).normalized()
        ps.leg('Right', -1, f, ps.follow('RightUpLeg').translation + d * 0.885, (0, 0, 1), 0, math.degrees(math.atan2(d.y, -d.z)))
        floor_arms(ps, f, -0.10)
    return [(0.4, 0, 0), (1.1, 0, 1), (1.2, 1, 1), (1.5, 1, 0)], frame


def nordic(ps):
    """Quỳ, cổ chân bị giữ dưới con lăn; cả người thẳng từ gối tới đầu ngả ra trước."""
    top, ay = 0.07, 0.455
    az = top + 0.085
    join('machine', [box((0.56, 0.80, top), (0, 0.18, top / 2), 'pad'), tube((-0.30, ay - 0.03, az + 0.095), (0.30, ay - 0.03, az + 0.095), 0.050, 'pad', 24),
                     tube((-0.36, ay - 0.03, az + 0.095), (0.36, ay - 0.03, az + 0.095), 0.014, 'chrome')]
         + [box((0.05, 0.06, az + 0.14), (s * 0.35, ay - 0.03, (az + 0.14) / 2)) for s in (-1, 1)]
         + [box((0.06, 0.50, 0.04), (s * 0.35, ay - 0.03, 0.02)) for s in (-1, 1)] + [box((0.70, 0.06, 0.04), (0, ay + 0.19, 0.02))])
    ps.fingers(12, 12)

    def frame(f, t):
        p = 3 + 60 * t
        R = Matrix.Rotation(rad(p), 3, 'X')
        ps.torso(f, V((0, 0, top + 0.062)) + R @ V((0, 0.012, 0.478)), p, head=-10 * t)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.125, ay, az), (0, -1, -0.8), foot_pitch=150)
            ps.arm(side, sx, f, R @ V((sx * 0.22, -0.25 - 0.25 * t, -1)), R @ V((-sx * 0.10, -0.62 - 0.2 * t, 0.70)), R @ V((-sx, 0, 0.1)))
    return [(0.4, 0, 0), (2.3, 0, 1), (0.3, 1, 1), (1.4, 1, 0)], frame


def adductor_squeeze(ps):
    """Nằm ngửa, gối gập, kẹp bóng giữa hai gối."""
    floor_mat(0.80, 1.75, 0, 0.08)
    ps.fingers(6, 8)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.115)
    ball = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    ball.data.materials.append(mat('gold'))
    ball = join('ball', [ball])

    def frame(f, t):
        ps.torso(f, V((0, 0, MAT_Z + 0.113)), -90, head=4)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.15, -0.44, 0.074 + MAT_Z), (sx * (0.115 - 0.032 * t), -0.05, 1), 4)
        k = [ps.cur[P + s + 'Leg'].translation for s, _ in SIDES]
        c = (k[0] + k[1]) / 2 + V((0, 0.01, -0.02))
        w = (abs(k[0].x - k[1].x) / 2 - 0.052) / 0.115
        put(ball, Matrix.Translation(c) @ Matrix.Diagonal((w, 1 + (1 - w) * 0.35, 1 + (1 - w) * 0.35, 1)), f, scale=True)
        floor_arms(ps, f, -0.10)
    return [(0.5, 0, 0), (0.8, 0, 1), (1.8, 1, 1), (0.8, 1, 0)], frame


# ---------------------------------------------------------------- đợt 7: nốt thân trên
def smith_close_grip(ps):
    return smith_bench(ps, x=0.19, top_z=1.155, pole=(0.30, -0.8, -0.6))


def low_cable_fly(ps):
    return cable_fly(ps, PZ=0.22, low=True)


def db_fly(ps):
    top, hy = 0.45, -0.24
    join('machine', flat_bench(top, hy))
    dbs = dumbbells(L=0.26, r=0.046)

    def frame(f, t):
        ps.torso(f, V((0, hy, top + 0.115)), -90, spine=-5, head=8)
        ps.sit(f, hy - 0.36, 0.24, 14)
        a = rad(80 - 74 * t)
        for side, sx in SIDES:
            g = V((sx * (0.205 + 0.605 * math.sin(a) - 0.03 * t), hy + 0.39, 0.585 + 0.605 * math.cos(a)))
            ps.grip(side, sx, f, g, (0, 1, 0), (sx * math.cos(a), -0.35, -math.sin(a)), scap=(0, 0.025 - 0.035 * t, 0), roll=1)
            held(dbs[side], g, (0, 1, 0), f)
    return PRESS, frame


def side_frame(X, y0, y1, h=0.05):
    """Hai chân đế dọc + thanh ngang nối."""
    return [box((0.07, y1 - y0, h), (s * X, (y0 + y1) / 2, h / 2)) for s in (-1, 1)] + [box((2 * X, 0.07, h), (0, y1 - 0.05, h / 2))]


def incline_chest_press_machine(ps):
    """Máy đẩy dốc: tay cầm trượt trên hai ray nghiêng, lắp đĩa hai bên."""
    seat, pitch, X = 0.44, -40, 0.50
    hips = V((0, -0.10, seat + 0.125))
    up, fn = body_axes(pitch)
    lo = hips + up * 0.345 + fn * 0.205
    dr = V((0, -0.17, 1)).normalized()
    at = lambda z: lo + dr * ((z - lo.z) / dr.z) + V((0, 0.02, 0))
    st = incline_bench_parts(hips, pitch, seat) + side_frame(X, -0.55, 0.78)
    for s in (-1, 1):
        dx = V((s * X, 0, 0))
        st += [beam(at(0.06) + dx, at(1.86) + dx, 0.05), beam(at(1.70) + dx, V((s * X, 0.70, 0.05)), 0.05)]
    st.append(tube(at(1.86) + V((-X, 0, 0)), at(1.86) + V((X, 0, 0)), 0.024, 'frame'))
    join('machine', st)
    c = []
    for s in (-1, 1):
        c += [tube((s * X, 0, 0), (s * 0.23, 0, 0), 0.017, 'grip'), box((0.075, 0.085, 0.15), (s * X, 0.02, 0), 'stack'),
              tube((s * X, 0.02, 0), (s * (X + 0.17), 0.02, 0), 0.022, 'chrome'), tube((s * (X + 0.07), 0.02, 0), (s * (X + 0.13), 0.02, 0), 0.17, 'stack', 32),
              tube((s * (X + 0.068), 0.02, 0), (s * (X + 0.132), 0.02, 0), 0.085, 'gold', 32)]
    c = join('press_arm', c)

    def frame(f, t):
        ps.torso(f, hips, pitch, spine=-4, head=8)
        ps.sit(f, hips.y - 0.45, 0.23, 14)
        g = lo + dr * (0.463 * t)
        move(c, g, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, g + V((sx * 0.33, 0, 0)), (-sx, 0, 0), (sx * 0.8, 0.1, -0.7), scap=(0, 0.02 - 0.02 * t, -0.01))
    return REP, frame


def shoulder_press_machine(ps):
    seat, back, X = 0.48, 0.13, 0.52
    hips = V((0, back - 0.115, seat + 0.125))
    lo, hi = V((0, hips.y - 0.07, hips.z + 0.53)), hips.z + 1.075
    pv = V((0, 0.80, (lo.z + hi) / 2))
    R = (lo - pv).length
    a1 = math.asin((hi - pv.z) / R)
    tw, up = tower(0, 1.06, 1.75)
    join('machine', seat_back(back, seat, 0.66) + side_frame(X, -0.40, 0.90) + tw
         + [box((0.06, 0.06, 0.72), (0, back + 0.10, 0.36)), box((0.08, 1.10, 0.05), (0, 0.40, 0.025)), tube((-X - 0.03, pv.y, pv.z), (X + 0.03, pv.y, pv.z), 0.026, 'chrome')]
         + [box((0.07, 0.07, pv.z), (s * (X - 0.08), pv.y + 0.02, pv.z / 2)) for s in (-1, 1)])
    stack = join('stack_up', up)
    arm = []
    for s in (-1, 1):  # tay đòn dọc -y, gốc ở trục xoay
        arm += [box((0.045, R + 0.06, 0.045), (s * X, -R / 2, 0)), tube((s * (X + 0.02), -R, 0), (s * 0.23, -R, 0), 0.017, 'grip')]
    arm = join('press_arm', arm)

    def frame(f, t):
        a = -a1 + 2 * a1 * t
        m = Matrix.Translation(pv) @ Matrix.Rotation(-a, 4, 'X')
        put(arm, m, f)
        move(stack, (0, 0, 0.34 * t), f)
        ps.torso(f, hips, -5, head=3)
        ps.sit(f, hips.y - 0.45, 0.22, 14)
        for side, sx in SIDES:
            ps.grip(side, sx, f, m @ V((sx * 0.33, -R, 0)), (-sx, 0, 0), (sx * 0.8, -0.25, -0.7), scap=(0, 0, 0.055 * t))
    return REP, frame


def machine_lateral_raise(ps):
    """Khuỷu gập 90 độ, đệm tì ngoài cánh tay; đòn xoay quanh trục vai."""
    seat, back = 0.48, 0.13
    hips = V((0, back - 0.115, seat + 0.125))
    ps.torso(1, hips, -4)
    sh = ps.shoulder('Left', 1, 1)
    tw, up = tower(0, 0.72, 1.60)
    join('machine', seat_back(back, seat, 0.56) + tw
         + [box((0.08, 1.10, 0.05), (0, 0.18, 0.025)), box((0.50, 0.07, 0.05), (0, back - 0.30, 0.025)), box((0.07, 0.07, sh.z + 0.05), (0, 0.36, (sh.z + 0.05) / 2)),
            box((0.52, 0.06, 0.07), (0, 0.36, sh.z)), box((0.06, 0.36, 0.06), (0, 0.54, sh.z))]
         + [tube((s * sh.x, 0.36, sh.z), (s * sh.x, sh.y + 0.13, sh.z), 0.028, 'chrome') for s in (-1, 1)])
    stack = join('stack_up', up)
    arms = {}
    for side, sx in SIDES:
        o = sx * 0.105
        arms[side] = join('lever_' + side, [
            beam((0, 0.17, 0.02), (0, 0.17, -0.12), 0.042), beam((0, 0.17, -0.12), (o, 0.17, -0.24), 0.042), beam((o, 0.17, -0.24), (o, -0.36, -0.24), 0.034),
            box((0.045, 0.17, 0.13), (sx * 0.078, -0.02, -0.225), 'pad'), tube((o, -0.362, -0.24), (0, -0.362, -0.24), 0.012, 'chrome', 8),
            tube((0, -0.362, -0.30), (0, -0.362, -0.18), 0.016, 'grip')])

    def frame(f, t):
        ps.torso(f, hips, -4, head=2)
        ps.sit(f, hips.y - 0.45, 0.20, 12)
        a = rad(12 + 73 * t)
        for side, sx in SIDES:
            sc = (0, 0, 0.03 * t)
            s0 = ps.shoulder(side, sx, f, sc)
            m = Matrix.Translation(s0) @ Matrix.Rotation(-sx * a, 4, 'Y')
            put(arms[side], m, f)
            q = m.to_3x3()
            ps.grip(side, sx, f, m @ V((0, -0.362, -0.24)), q @ V((0, 0, 1)), q @ V((0, 0.25, -1)), scap=sc, roll=1)
        move(stack, (0, 0, 0.32 * t), f)
    return REP, frame


def smith_shoulder_press(ps):
    seat, back = 0.48, 0.13
    hips = V((0, back - 0.115, seat + 0.125))
    by = hips.y - 0.165
    st, bar = smith(by)
    join('machine', st + seat_back(back, seat, 0.62) + [box((0.06, 0.06, 0.72), (0, back + 0.10, 0.36)), box((0.10, 0.80, 0.05), (0, back - 0.02, 0.025)),
                                                     box((0.46, 0.07, 0.05), (0, back + 0.34, 0.025)), box((0.40, 0.07, 0.05), (0, back - 0.32, 0.025))])

    def frame(f, t):
        ps.torso(f, hips, -7, head=1)
        ps.sit(f, hips.y - 0.45, 0.22, 14)
        c = V((0, by, 1.165 + 0.49 * t))
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.35, 0, 0)), (-sx, 0, 0), (sx * 0.8, -0.15, -0.7), scap=(0, -0.01, 0.055 * t))
    return REP, frame


def t_bar_row(ps):
    """Đòn chốt một đầu sau lưng, đứng dạng chân hai bên; tay cầm nhô cao trên đòn để đĩa không chạm ngực."""
    pv, L, H = V((0, 1.15, 0.08)), 1.36, 0.17
    join('machine', [box((0.30, 0.30, 0.03), (0, pv.y + 0.03, 0.015)), box((0.07, 0.09, 0.09), (0, pv.y + 0.03, 0.07))])
    bar = [tube((0, 0, 0), (0, -L - 0.42, 0), 0.015, 'chrome'), tube((0, -L - 0.13, 0), (0, -L - 0.42, 0), 0.025, 'chrome')]
    for y, th in ((0.20, 0.045), (0.25, 0.045)):
        bar += [tube((0, -L - y - th / 2, 0), (0, -L - y + th / 2, 0), 0.155, 'stack', 32), tube((0, -L - y - th / 2 - 0.0015, 0), (0, -L - y + th / 2 + 0.0015, 0), 0.078, 'gold', 32)]
    bar += [box((0.05, 0.05, H), (0, -L, H / 2)), tube((-0.13, -L, H), (0.13, -L, H), 0.013, 'chrome')]
    bar += [tube((k * 0.13, -L - 0.075, H), (k * 0.13, -L + 0.075, H), 0.017, 'grip') for k in (-1, 1)]
    bar = join('barbell', bar)
    a0, a1 = rad(14), rad(28)

    def frame(f, t):
        ps.torso(f, V((0, 0.24, 0.93)), 54 - 3 * t, spine=-4, head=-22)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.24, 0.05, 0.074), (sx * 0.35, -1, 0), 14)
        a = a0 + (a1 - a0) * t
        m = Matrix.Translation(pv) @ Matrix.Rotation(-a, 4, 'X')
        put(bar, m, f)
        e = m.to_3x3() @ V((0, -1, 0))
        for side, sx in SIDES:
            ps.grip(side, sx, f, m @ V((sx * 0.13, -L, H)), e, (sx * 0.45, 0.9, 0.3), scap=(0, -0.03 + 0.07 * t, 0))
    return REP, frame


def machine_row(ps):
    """Ngồi tựa ngực, kéo tay cầm đòn bẩy về hai bên sườn."""
    seat = 0.48
    hips = V((0, 0.13, seat + 0.125))
    py, pz, R, X = -0.42, 0.15, 0.85, 0.45
    fy = -1.02
    st = [box((0.34, 0.36, 0.07), (0, hips.y + 0.02, seat - 0.035), 'pad'), box((0.07, 0.07, seat - 0.05), (0, hips.y, (seat - 0.05) / 2)),
          box((0.24, 0.07, 0.42), (0, hips.y - 0.225, hips.z + 0.24), 'pad'), box((0.05, 0.05, 0.30), (0, hips.y - 0.285, hips.z + 0.20)),
          beam((0, hips.y - 0.285, hips.z + 0.06), (0, hips.y - 0.285, 0.05), 0.05),
          box((0.10, 1.50, 0.05), (0, -0.38, 0.025)), box((0.60, 0.07, 0.05), (0, 0.36, 0.025)), box((0.80, 0.07, 0.05), (0, py, 0.025)),
          tube((-X - 0.02, py, pz), (X + 0.02, py, pz), 0.024, 'chrome')] + [box((0.05, 0.07, 0.14), (s * 0.34, py, 0.09)) for s in (-1, 1)]
    tw, up = tower(0, fy, 1.55)
    join('machine', st + tw)
    stack = join('stack_up', up)
    arm = []
    for s in (-1, 1):
        arm += [box((0.045, 0.045, R + 0.12), (s * X, 0, (R + 0.08) / 2)), tube((s * X, 0, R + 0.09), (s * 0.27, 0, R + 0.09), 0.013, 'chrome'),
                tube((s * 0.28, 0, R + 0.09), (s * 0.28, 0, R - 0.08), 0.017, 'grip')]
    arm = join('press_arm', arm)
    a0, a1 = math.asin((-0.535 - py) / R), math.asin((-0.115 - py) / R)

    def frame(f, t):
        m = Matrix.Translation((0, py, pz)) @ Matrix.Rotation(-(a0 + (a1 - a0) * t), 4, 'X')
        put(arm, m, f)
        ps.torso(f, hips, 3, head=-3)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.27, hips.y - 0.32, 0.074), (sx * 0.5, -0.3, 1), 22)
            ps.grip(side, sx, f, m @ V((sx * 0.28, 0, R)), m.to_3x3() @ V((0, 0, 1)), (sx * (0.6 + 0.1 * t), 0.7, -0.6), scap=(0, -0.03 + 0.07 * t, 0))
        move(stack, (0, 0, 0.36 * t), f)
    return REP, frame


def close_grip_pulldown(ps):
    return lat_pulldown(ps, close=True)


def assisted_pull_up(ps):
    return pull_up(ps, assist=True)


def db_shrug(ps):
    dbs = dumbbells(L=0.31, r=0.060)

    def frame(f, t):
        ps.torso(f, V((0, 0.0, 0.998)), 3, head=-2)
        ps.stand(f, 0, 0.13)
        for side, sx in SIDES:
            g = ps.arm(side, sx, f, (sx * 0.20, 0.03, -1), (sx * 0.10, -0.14, -1), (0, -1, 0), scap=(-0.010 * t, 0.005, -0.012 + 0.082 * t))
            held(dbs[side], g, (0, -1, 0), f)
    return [(0.4, 0, 0), (0.8, 0, 1), (0.7, 1, 1), (1.2, 1, 0)], frame


def smith_shrug(ps):
    by = -0.165
    st, bar = smith(by)
    join('machine', st)

    def frame(f, t):
        ps.torso(f, V((0, 0.0, 0.998)), 4, head=-3)
        ps.stand(f, 0, 0.13)
        c = V((0, by, 0.795 + 0.078 * t))
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.29, 0, 0)), (-sx, 0, 0), (sx * 0.6, 1, 0), scap=(-0.010 * t, 0, -0.012 + 0.082 * t))
    return [(0.4, 0, 0), (0.8, 0, 1), (0.7, 1, 1), (1.2, 1, 0)], frame


def bar_curl(ps, place, tilt, x=0.17, y=0.0, a0=24, a1=132):
    """Đứng cuốn thanh hai tay; place(f, c, d, up) đặt thanh theo tâm hai tay."""
    def frame(f, t):
        ps.torso(f, V((0, y + 0.005, 0.999)), 2, head=0)
        ps.stand(f, y, 0.13)
        a = rad(a0 + (a1 - a0) * t)
        d0, up = V((0, -math.sin(a), -math.cos(a))), V((0, -math.cos(a), math.sin(a)))
        c, el = V((0, 0, 0)), {}
        for side, sx in SIDES:
            s0 = ps.shoulder(side, sx, f)
            l1, l2 = ps.lens(side)
            el[side] = s0 + V((sx * 0.06, -0.02 - 0.12 * t, -1)).normalized() * l1
            d = (d0 + V((-sx * 0.12, 0, 0))).normalized()
            g = ps.grip_at(side, el[side] + d * l2, (V((sx, 0, 0)) + up * tilt).normalized(), d)
            c += V((0, g.y, g.z)) / 2
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * x, 0, 0)), V((sx, 0, 0)) + up * tilt, (sx * 0.15, 1, -0.6), roll=1)
        place(f, c, d0, up)
    return frame


def ez_bar_curl(ps):
    ez = ez_bar()

    def place(f, c, d, up):
        x, y = V((1, 0, 0)), -up
        put(ez, Matrix.Translation(c) @ Matrix((x, y, x.cross(y))).transposed().to_4x4(), f)
    return REP, bar_curl(ps, place, 0.26)


def cable_curl(ps):
    pul = V((0, -0.50, 0.14))
    tw, up_ = tower(0, -0.70, 1.90)
    join('machine', tw + [pulley(pul), box((0.05, 0.16, 0.06), (0, pul.y - 0.07, pul.z))])
    stack, wire = join('stack_up', up_), line('wire')
    h = join('bar_handle', [tube((-0.25, 0, 0), (0.25, 0, 0), 0.014, 'chrome')]
             + [tube((s * 0.07, 0, 0), (0, 0, 0.08), 0.006, 'chrome', 8) for s in (-1, 1)]
             + [tube((s * 0.23, 0, 0), (s * 0.10, 0, 0), 0.017, 'grip') for s in (-1, 1)])
    ln = {}

    def place(f, c, d, up):
        v = (pul - c).normalized()
        put(h, Matrix.Translation(c) @ align(v), f)
        stretch(wire, pul, c + v * 0.08, f)
        n = (pul - c).length
        move(stack, (0, 0, max(0, n - ln.setdefault('a', n))), f)
    return REP, bar_curl(ps, place, 0.0, y=0.14)


def dip_machine(ps):
    seat, back, X = 0.48, 0.13, 0.42
    hips = V((0, back - 0.115, seat + 0.125))
    pv, R = V((0, 0.66, 0.60)), 0.68
    tw, up = tower(0, 0.96, 1.55)
    join('machine', seat_back(back, seat, 0.62) + side_frame(X, -0.30, 0.80) + tw
         + [box((0.06, 0.06, 0.72), (0, back + 0.10, 0.36)), box((0.08, 1.00, 0.05), (0, 0.32, 0.025)), tube((-X - 0.03, pv.y, pv.z), (X + 0.03, pv.y, pv.z), 0.026, 'chrome')]
         + [box((0.06, 0.07, pv.z), (s * (X - 0.09), pv.y + 0.02, pv.z / 2)) for s in (-1, 1)])
    stack = join('stack_up', up)
    arm = []
    for s in (-1, 1):
        arm += [box((0.042, R - 0.06, 0.042), (s * X, -(R - 0.09) / 2, 0)), tube((s * X, -R + 0.10, 0), (s * 0.29, -R + 0.10, 0), 0.015, 'chrome'),
                tube((s * 0.29, -R + 0.11, 0), (s * 0.29, -R - 0.08, 0), 0.017, 'grip')]
    arm = join('press_arm', arm)
    a0, a1 = math.asin((0.775 - pv.z) / R), math.asin((0.405 - pv.z) / R)

    def frame(f, t):
        a = a0 + (a1 - a0) * t
        m = Matrix.Translation(pv) @ Matrix.Rotation(-a, 4, 'X')
        put(arm, m, f)
        move(stack, (0, 0, 0.32 * t), f)
        ps.torso(f, hips, -2 + 6 * t, head=2 - 4 * t)
        ps.sit(f, hips.y - 0.45, 0.20, 12)
        for side, sx in SIDES:
            ps.grip(side, sx, f, m @ V((sx * 0.29, -R, 0)), m.to_3x3() @ V((0, -1, 0)), (sx * 0.35, 1, 0.15), scap=(0, 0, 0.025 * (1 - t) - 0.015 * t))
    return REP, frame


# ---------------------------------------------------------------- đợt 8: chân
SQUAT = [(0.4, 0, 0), (1.7, 0, 1), (0.35, 1, 1), (1.2, 1, 0)]
BACK_BAR = (0, 0.130, 1.478)  # chỗ đòn nằm trên cơ thang (toạ độ lúc nghỉ)


def on_back(ps, f, hips, pitch, by, spine=0.0, head=0.0, at=BACK_BAR):
    """Đặt thân sao cho đòn tựa người nằm đúng mặt phẳng y = by. Trả về tâm đòn."""
    hips = V(hips)
    for _ in range(3):
        ps.torso(f, hips, pitch, spine=spine, head=head)
        c = ps.anchor(at)
        hips.y += by - c.y
    return V((0, by, c.z))


def back_hand(ps, side, sx, f, c, x=0.40):
    R = ps.chest_rot()
    ps.grip(side, sx, f, c + V((sx * x, 0, 0)), (-sx, 0, 0), R @ V((sx * 0.25, 0.25, -1)), scap=(0, 0.02, 0))


def squat_legs(ps, f, x=0.19, y=-0.014, toe=22):
    for side, sx in SIDES:
        ps.leg(side, sx, f, (sx * x, y, 0.074), (sx * 0.48, -1, 0.1), toe)


def back_squat(ps):
    bar = join('barbell', barbell('bar'))

    def frame(f, t):
        c = on_back(ps, f, (0, 0.1 * t, 0.990 - 0.490 * t), 12 + 26 * t, -0.045, spine=-3 * t, head=-4 - 16 * t)
        squat_legs(ps, f)
        move(bar, c, f)
        for side, sx in SIDES:
            back_hand(ps, side, sx, f, c)
    return SQUAT, frame


def smith_squat(ps):
    by = 0.03
    st, bar = smith(by)
    join('machine', st)

    def frame(f, t):
        c = on_back(ps, f, (0, 0.1, 0.980 - 0.475 * t), 5 + 19 * t, by, spine=-3 * t, head=-4 - 10 * t)
        squat_legs(ps, f, y=-0.12)
        move(bar, c, f)
        for side, sx in SIDES:
            back_hand(ps, side, sx, f, c)
    return SQUAT, frame


def front_squat(ps):
    bar = join('barbell', barbell('bar'))

    def frame(f, t):
        c = on_back(ps, f, (0, 0.1 * t, 0.985 - 0.485 * t), 1 + 21 * t, -0.115, spine=-4 * t, head=-2 - 8 * t, at=(0, -0.140, 1.462))
        squat_legs(ps, f)
        move(bar, c, f)
        R = ps.chest_rot()
        for side, sx in SIDES:  # đòn nằm trên vai trước, khuỷu đưa cao ra trước
            ps.grip(side, sx, f, c + V((sx * 0.265, 0, 0)), (-sx, 0, 0), R @ V((sx * 0.10, -1, -0.12)), scap=(0, -0.02, 0.02))
    return SQUAT, frame


def deadlift(ps):
    bar = join('barbell', barbell('bar'))

    def frame(f, t):
        k = ease(max(0, (t - 0.25) / 0.75)) * 0.55 + t * 0.45  # gối duỗi trước, hông duỗi sau
        c = V((0, -0.150 + 0.012 * t, 0.216 + 0.585 * t))
        hips = V((0, 0.285 * (1 - t) ** 0.9, 0.7 + 0.3 * t))
        for _ in range(3):  # hông cao thấp sao cho tay luôn thẳng
            ps.torso(f, hips, 60 - 57 * k, spine=-4 * (1 - t), head=-24 * (1 - k))
            sh = (ps.shoulder('Left', 1, f, (0, -0.01, 0)) + ps.shoulder('Right', -1, f, (0, -0.01, 0))) / 2
            hips.z += c.z + math.sqrt(0.632 ** 2 - (c.y - sh.y) ** 2 - 0.075 ** 2) - sh.z
            hips.z = min(hips.z, 0.997)
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.13, -0.014, 0.074), (sx * 0.22, -1, 0.1), 10)
        move(bar, c, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, c + V((sx * 0.28, 0, 0)), (-sx, 0, 0), (sx * 0.5, 1, 0), scap=(0, -0.01, 0))
    return [(0.5, 0, 0), (1.4, 0, 1), (0.4, 1, 1), (1.6, 1, 0)], frame


def smith_rdl(ps):
    return rdl(ps, by=-0.150)


def smith_calf_raise(ps):
    return calf_raise(ps, by=0.10)


def toe_foot(ps, side, sx, f, toe, a, pole, yaw=4):
    """Đứng trên mũi chân: toe = vị trí khớp ngón, a = độ nhấc gót."""
    Y = Matrix.Rotation(rad(yaw * sx), 3, 'Z')
    R = Matrix.Rotation(rad(a), 3, 'X') @ Y
    ps.leg(side, sx, f, V(toe) + R @ (ps.rp(f'{side}Foot') - ps.rp(f'{side}ToeBase')), pole, R=R)
    m = (Y @ ps.rest[P + f'{side}ToeBase'].to_3x3()).to_4x4()
    m.translation = V(toe)
    ps.set(f'{side}ToeBase', m, f)


def carry(ps, f, dbs):
    """Hai tay xách tạ đơn dọc người."""
    for side, sx in SIDES:
        g = ps.arm(side, sx, f, (sx * 0.22, 0.03, -1), (sx * 0.10, -0.14, -1), (0, -1, 0))
        held(dbs[side], g, (0, -1, 0), f)


def bulgarian_split_squat(ps):
    top, by = 0.42, 0.66
    join('machine', [box((0.95, 0.30, 0.08), (0, by, top - 0.04), 'pad'), box((0.80, 0.10, 0.05), (0, by, top - 0.10))]
         + [box((0.06, 0.06, top - 0.10), (s * 0.34, by, (top - 0.10) / 2)) for s in (-1, 1)] + [box((0.07, 0.36, 0.05), (s * 0.34, by, 0.025)) for s in (-1, 1)])
    dbs = dumbbells(L=0.28, r=0.050)

    def frame(f, t):
        ps.torso(f, lerp((0, -0.03, 0.935), (0, 0.05, 0.560), t), 6 + 13 * t, head=-4 - 6 * t)
        ps.leg('Left', 1, f, (0.115, -0.27, 0.074), (0.12, -1, 0.1), 5)
        ps.leg('Right', -1, f, (-0.115, by - 0.02, top + 0.080), (-0.10, -0.5, -1), foot_pitch=140)
        carry(ps, f, dbs)
    return SQUAT, frame


def smith_split_squat(ps):
    by = 0.06
    st, bar = smith(by)
    join('machine', st)

    def frame(f, t):
        c = on_back(ps, f, (0, 0.1, 0.925 - 0.375 * t), 4 + 3 * t, by, head=-4 - 3 * t)
        ps.leg('Left', 1, f, (0.115, -0.32, 0.074), (0.12, -1, 0.1), 5)
        toe_foot(ps, 'Right', -1, f, (-0.115, 0.42, 0.030), 42 + 18 * t, (-0.10, -1, -0.6))
        move(bar, c, f)
        for side, sx in SIDES:
            back_hand(ps, side, sx, f, c)
    return SQUAT, frame


def walking_lunge(ps):
    """Bước chân trái chùng xuống, về, rồi chân phải (t = -1)."""
    dbs = dumbbells(L=0.28, r=0.050)

    def frame(f, t):
        k = abs(t)
        fr, bk = (('Left', 1), ('Right', -1)) if t >= 0 else (('Right', -1), ('Left', 1))
        p = ease(min(1, k / 0.6))
        dn = ease(max(0, (k - 0.25) / 0.75))
        ps.torso(f, V((0, 0.0 - 0.33 * ease(k), 0.988 - 0.418 * dn - 0.035 * p * (1 - dn))), 3 + 6 * k, head=-3 - 3 * k)
        side, sx = fr
        ps.leg(side, sx, f, (sx * 0.115, -0.014 - 0.66 * p, 0.074 + 0.10 * math.sin(math.pi * p)), (sx * 0.12, -1, 0.1), 5, -14 * math.sin(math.pi * p))
        side, sx = bk
        toe_foot(ps, side, sx, f, (sx * 0.115, -0.162, 0.030), 58 * ease(k), (sx * 0.10, -1, -0.5 * k))
        carry(ps, f, dbs)
    return [(0.3, 0, 0), (1.5, 0, 1), (0.2, 1, 1), (1.2, 1, 0), (0.3, 0, 0), (1.5, 0, -1), (0.2, -1, -1), (1.2, -1, 0)], frame


def step_up(ps):
    H, by = 0.38, -0.40
    join('machine', [box((0.62, 0.42, 0.05), (0, by, H - 0.025), 'pad'), box((0.56, 0.36, H - 0.05), (0, by, (H - 0.05) / 2))])
    dbs = dumbbells(L=0.28, r=0.050)

    def frame(f, t):
        lean = 17 * math.sin(math.pi * min(1, 0.35 + 0.65 * t))
        ps.torso(f, V((0, -0.06 - 0.31 * ease(min(1, t * 1.15)), 0.955 + (0.990 + H - 0.955) * t)), lean + 2, head=-lean * 0.6)
        ps.leg('Left', 1, f, (0.115, by + 0.05, 0.074 + H), (0.12, -1, 0.1), 5)
        q = max(0, (t - 0.06) / 0.94)
        up = ease(min(1, q * 1.25))
        y = 0.02 + (by + 0.03) * ease(max(0, (q - 0.45) / 0.55))
        ps.leg('Right', -1, f, (-0.115, y, 0.074 + H * up + 0.07 * math.sin(math.pi * q)), (-0.10, -1, 0.05), 5, 45 * math.sin(math.pi * min(1, q * 1.1)) if q < 0.91 else 0)
        carry(ps, f, dbs)
    return [(0.5, 0, 0), (1.5, 0, 1), (0.5, 1, 1), (1.6, 1, 0)], frame


def rx(a):
    return Matrix.Rotation(rad(a), 3, 'X')


def leg_ang(ps, side, sx, f, thigh, knee, foot=0, spread=0.03):
    """Đặt chân theo góc: thigh = góc đùi (0 = thẳng xuống, -90 = ra trước), knee = độ gập gối. Trả về (gối, góc cẳng chân)."""
    hip = ps.follow(f'{side}UpLeg').translation
    l1 = (ps.rp(f'{side}Leg') - ps.rp(f'{side}UpLeg')).length
    l2 = (ps.rp(f'{side}Foot') - ps.rp(f'{side}Leg')).length
    k = hip + (rx(thigh) @ V((0, 0, -1)) + V((sx * spread, 0, 0))).normalized() * l1
    sh = thigh + knee
    front = rx(thigh) @ V((0, -1, 0)) + rx(sh) @ V((0, -1, 0))
    ps.leg(side, sx, f, k + rx(sh) @ V((0, 0, -l2)), front, 4, sh + foot)
    return k, sh


def shin_lever(front, r=0.45, x=0.30):
    """Tay đòn quay quanh gối (gốc = trục gối), con lăn trước hoặc sau cổ chân."""
    y = -0.095 if front else 0.095
    z = -(r - 0.085)
    return join('lever', [box((0.045, 0.045, r - 0.04), (-x, 0, z / 2)), box((0.045, abs(y) + 0.04, 0.045), (-x, y / 2, z)),
                          tube((-x, y, z), (0.21, y, z), 0.014, 'chrome'), tube((-0.20, y, z), (0.20, y, z), 0.045, 'pad', 24),
                          tube((-x - 0.05, 0, 0), (-x + 0.04, 0, 0), 0.05, 'stack', 24)])


def knee_machine(ps, curl):
    """Ghế ngồi đá đùi trước / cuốn đùi sau."""
    seat, hy, rec = 0.56, 0.16, 14
    hips = V((0, hy, seat + 0.125))
    ps.torso(1, hips, -rec)
    k, _ = leg_ang(ps, 'Left', 1, 1, -84, 90)
    front = k.y + 0.055
    bk = lambda y, z: hips + rx(-rec) @ V((0, y, z))
    st = [box((0.42, hy + 0.10 - front, 0.08), (0, (hy + 0.10 + front) / 2, seat - 0.04), 'pad'),
          box((0.36, 0.08, 0.74), bk(0.165, 0.33), 'pad', rad(-rec)),
          beam((0, hy + 0.12, 0.05), bk(0.225, 0.25), 0.06), box((0.07, 0.07, seat - 0.08), (0, front + 0.16, (seat - 0.08) / 2)),
          box((0.09, 1.15, 0.05), (0, 0.30, 0.025)), box((0.62, 0.08, 0.05), (0, front + 0.10, 0.025)),
          tube((-0.36, k.y, k.z), (-0.22, k.y, k.z), 0.022, 'chrome'), beam((-0.27, k.y + 0.09, seat - 0.10), (-0.27, k.y, k.z), 0.045),
          box((0.30, 0.05, 0.05), (-0.13, k.y + 0.09, seat - 0.10))]
    for s_ in (-1, 1):
        st += [tube((s_ * 0.27, hy - 0.13, seat + 0.01), (s_ * 0.27, hy + 0.03, seat + 0.01), 0.016, 'grip'), tube((s_ * 0.27, hy, seat + 0.01), (s_ * 0.18, hy, seat - 0.06), 0.013)]
    if curl:
        y = k.y + 0.10
        st += [tube((-0.22, y, k.z + 0.135), (0.22, y, k.z + 0.135), 0.05, 'pad', 24), tube((-0.27, y, k.z + 0.135), (0.22, y, k.z + 0.135), 0.014, 'chrome'),
               beam((-0.27, y, seat - 0.10), (-0.27, y, k.z + 0.135), 0.04)]
    tw, up = tower(0, 0.84, 1.55)
    join('machine', st + tw)
    stack = join('stack_up', up)
    lev = shin_lever(not curl)

    def frame(f, t):
        ps.torso(f, hips, -rec, head=8)
        kn = 10 + 95 * t if curl else 98 - 90 * t
        for side, sx in SIDES:
            c, a = leg_ang(ps, side, sx, f, -84, kn, -8 if curl else 12)
            ps.grip(side, sx, f, (sx * 0.27, hy - 0.05, seat + 0.01), (0, -1, 0), (sx * 0.5, 1, 0))
        put(lev, Matrix.Translation((0, c.y, c.z)) @ rx(a).to_4x4(), f)
        move(stack, (0, 0, 0.30 * t), f)
    return REP, frame


def leg_extension(ps):
    return knee_machine(ps, False)


def seated_leg_curl(ps):
    return knee_machine(ps, True)


def leg_curl(ps):
    """Nằm sấp, gối vừa ra khỏi mép ghế."""
    top = 0.64
    hips = V((0, 0.0, top + 0.125))
    ps.torso(1, hips, 90)
    k, _ = leg_ang(ps, 'Left', 1, 1, 86, 5)
    end = k.y - 0.06
    st = [box((0.40, end + 0.62, 0.08), (0, (end - 0.62) / 2, top - 0.04), 'pad'), box((0.07, end + 0.50, 0.06), (0, (end - 0.62) / 2, top - 0.11)),
          box((0.07, 0.07, top - 0.12), (0, end - 0.14, (top - 0.12) / 2)), box((0.07, 0.07, top - 0.12), (0, -0.48, (top - 0.12) / 2)),
          box((0.09, 1.75, 0.05), (0, -0.25, 0.025)), box((0.62, 0.08, 0.05), (0, end - 0.10, 0.025)),
          tube((-0.36, k.y, k.z), (-0.22, k.y, k.z), 0.022, 'chrome'), beam((-0.27, end - 0.10, top - 0.12), (-0.27, k.y, k.z), 0.045), box((0.30, 0.05, 0.05), (-0.13, end - 0.10, top - 0.12))]
    hy, hz = -0.60, top - 0.16
    st += [box((0.36, 0.045, 0.045), (0, hy, hz))] + [tube((s_ * 0.16, hy, hz), (s_ * 0.33, hy, hz), 0.017, 'grip') for s_ in (-1, 1)]
    tw, up = tower(0, -1.16, 1.45)
    join('machine', st + tw)
    stack = join('stack_up', up)
    lev = shin_lever(False)

    def frame(f, t):
        ps.torso(f, hips, 90, head=-22)
        for side, sx in SIDES:
            c, a = leg_ang(ps, side, sx, f, 86, 6 + 106 * t, 14)
            ps.grip(side, sx, f, (sx * 0.25, hy, hz), (-sx, 0, 0), (sx, 0.4, 0.1))
        put(lev, Matrix.Translation((0, c.y, c.z)) @ rx(a).to_4x4(), f)
        move(stack, (0, 0, 0.32 * t), f)
    return REP, frame


def hack_squat(ps):
    """Lưng tựa đệm trượt trên ray nghiêng, vai đội đệm, chân đạp bàn nghiêng."""
    rec, tilt = 35, -24
    R = rx(-rec)
    u, b = R @ V((0, 0, 1)), R @ V((0, 1, 0))
    foot = V((0, -0.36, 0.33))
    at = lambda h: foot + u * h + b * 0.17
    sole = foot + rx(tilt) @ V((0, -0.05, -0.098))
    st = [box((0.72, 0.46, 0.05), sole, 'grip', rad(tilt))]
    lo, hi = at(0.10) + b * 0.27, at(1.52) + b * 0.27
    for s_ in (-1, 1):
        st += [tube(lo + V((s_ * 0.27, 0, 0)), hi + V((s_ * 0.27, 0, 0)), 0.022, 'chrome'), beam((s_ * 0.27, hi.y, 0.05), hi + V((s_ * 0.27, 0, 0)), 0.055),
               beam((s_ * 0.27, lo.y, 0.05), lo + V((s_ * 0.27, 0, 0)), 0.055), box((0.07, hi.y + 0.62, 0.05), (s_ * 0.27, (hi.y - 0.54) / 2, 0.025)),
               beam((s_ * 0.27, -0.50, 0.05), (s_ * 0.27, sole.y - 0.10, sole.z + 0.0), 0.05)]
    st += [box((0.60, 0.05, 0.05), hi), box((0.60, 0.07, 0.05), (0, hi.y, 0.025)), box((0.60, 0.07, 0.05), (0, -0.50, 0.025))]
    join('machine', st)
    sl = [box((0.36, 0.07, 0.86), (0, 0.165, 0.33), 'pad'), box((0.62, 0.045, 0.06), (0, 0.225, 0.58)), box((0.62, 0.045, 0.06), (0, 0.225, 0.10))]
    for s_ in (-1, 1):
        sl += [box((0.12, 0.26, 0.075), (s_ * 0.165, 0.03, 0.555), 'pad'), box((0.05, 0.30, 0.04), (s_ * 0.165, 0.06, 0.612)),
               tube((s_ * 0.165, -0.08, 0.612), (s_ * 0.25, -0.20, 0.52), 0.014), tube((s_ * 0.25, -0.20, 0.54), (s_ * 0.25, -0.20, 0.37), 0.017, 'grip'),
               tube((s_ * 0.27, 0.225, 0.10), (s_ * 0.56, 0.225, 0.10), 0.02, 'chrome')]
        for x in (0.42, 0.475):
            sl += [tube((s_ * (x - 0.02), 0.225, 0.10), (s_ * (x + 0.02), 0.225, 0.10), 0.17, 'stack', 32),
                   tube((s_ * (x - 0.022), 0.225, 0.10), (s_ * (x + 0.022), 0.225, 0.10), 0.08, 'gold', 32)]
    sled = join('sled', sl)

    def frame(f, t):
        h = at(0.88 - 0.42 * t)
        ps.torso(f, h, -rec, head=14)
        m = Matrix.Translation(h) @ R.to_4x4()
        put(sled, m, f)
        for side, sx in SIDES:
            ps.leg(side, sx, f, foot + V((sx * 0.17, 0, 0)), (sx * 0.38, -0.5, 1), 14, tilt)
            ps.grip(side, sx, f, m @ V((sx * 0.25, -0.20, 0.45)), u, R @ V((sx * 0.45, -0.1, -1)))
    return SQUAT, frame


def seated_calf_raise(ps):
    seat, hy = 0.47, 0.30
    hips = V((0, hy, seat + 0.125))
    ps.torso(1, hips, 3)
    l1 = (ps.rp('LeftLeg') - ps.rp('LeftUpLeg')).length
    ky = hy - l1
    toe = V((0, ky - 0.10, 0.145))
    pv = V((0, ky - 0.62, 0.36))
    join('machine', [box((0.40, 0.34, 0.08), (0, hy + 0.0, seat - 0.04), 'pad'), box((0.07, 0.07, seat - 0.08), (0, hy, (seat - 0.08) / 2)),
                     box((0.09, 1.45, 0.05), (0, hy - 0.60, 0.025)), box((0.50, 0.08, 0.05), (0, hy + 0.08, 0.025)), box((0.56, 0.08, 0.05), (0, pv.y, 0.025)),
                     box((0.56, 0.16, 0.05), (0, toe.y - 0.02, 0.09), 'grip'), box((0.30, 0.10, 0.05), (0, toe.y - 0.02, 0.05)),
                     box((0.07, 0.07, pv.z), (0, pv.y, pv.z / 2)), tube((-0.07, pv.y, pv.z), (0.07, pv.y, pv.z), 0.03, 'chrome')])
    L = 0.70  # trục -> đệm đùi, tay đòn dọc theo +Y
    ar = [box((0.05, L - 0.02, 0.05), (0, L / 2, 0.055)), box((0.46, 0.14, 0.07), (0, L, 0.0), 'pad'), box((0.40, 0.06, 0.04), (0, L, 0.05)),
          beam((0, L, 0.05), (0, L - 0.02, 0.24), 0.04), tube((-0.20, L - 0.02, 0.25), (0.20, L - 0.02, 0.25), 0.016, 'grip'),
          tube((-0.30, 0.27, 0.055), (0.30, 0.27, 0.055), 0.02, 'chrome')]
    for s_ in (-1, 1):
        for x in (0.10, 0.15):
            ar += [tube((s_ * (x - 0.018), 0.27, 0.055), (s_ * (x + 0.018), 0.27, 0.055), 0.15, 'stack', 32),
                   tube((s_ * (x - 0.02), 0.27, 0.055), (s_ * (x + 0.02), 0.27, 0.055), 0.07, 'gold', 32)]
    arm = join('press_arm', ar)

    def frame(f, t):
        ps.torso(f, hips, 4, head=4)
        for side, sx in SIDES:
            toe_foot(ps, side, sx, f, toe + V((sx * 0.13, 0, 0)), -14 + 46 * t, (sx * 0.06, -0.5, 1))
        k = ps.cur[P + 'LeftLeg'].translation + V((0, 0.07, 0.115)) - pv
        m = Matrix.Translation(pv) @ Matrix.Rotation(math.atan2(k.z, k.y), 4, 'X')
        put(arm, m, f)
        for side, sx in SIDES:
            ps.grip(side, sx, f, m @ V((sx * 0.13, L - 0.02, 0.25)), (-sx, 0, 0), (sx * 0.7, 0.3, -1))
    return REP, frame


def back_extension(ps):
    """Ghế 45°: chân cố định, gập và duỗi ở hông."""
    A = 45
    hips = V((0, -0.16, 0.98))
    leg, front = rx(A) @ V((0, 0, -1)), rx(A) @ V((0, -1, 0))
    ps.torso(1, hips, A)
    hj = ps.follow('LeftUpLeg').translation
    hj.x = 0
    off = rx(A).transposed() @ (hj - hips)
    ank = hj + leg * 0.890
    pad = hj + leg * 0.15 + front * 0.155
    plate = ank + leg * 0.10 + front * 0.05
    st = [box((0.17, 0.08, 0.30), pad + V((s_ * 0.115, 0, 0)), 'pad', rad(A)) for s_ in (-1, 1)]
    beam_lo, beam_hi = plate + front * 0.10, pad + front * 0.075 + leg * 0.05
    st += [box((0.50, 0.30, 0.04), plate, 'grip', rad(A)), box((0.36, 0.05, 0.10), pad + front * 0.055, 'frame', rad(A)), beam(beam_lo, beam_hi, 0.06),
           beam((0, beam_hi.y, 0.05), beam_hi, 0.06), box((0.09, 1.25, 0.05), (0, (beam_hi.y + plate.y) / 2, 0.025)),
           beam((0, plate.y + 0.02, 0.05), plate + leg * 0.03, 0.06), box((0.62, 0.08, 0.05), (0, beam_hi.y, 0.025)), box((0.62, 0.08, 0.05), (0, plate.y + 0.05, 0.025))]
    rol = ank - leg * 0.10 - front * 0.10
    st += [tube(rol + V((-0.24, 0, 0)), rol + V((0.24, 0, 0)), 0.045, 'pad', 24), beam(plate - V((0.27, 0, 0)), rol - V((0.27, 0, 0)), 0.035), beam(plate + V((0.27, 0, 0)), rol + V((0.27, 0, 0)), 0.035)]
    join('machine', st)
    ps.fingers(14, 12)

    def frame(f, t):
        a = A - 2 + 76 * t
        ps.torso(f, hj - rx(a) @ off, a, spine=8 * t, head=-10 + 6 * t)  # quay quanh khớp hông
        for side, sx in SIDES:
            ps.leg(side, sx, f, ank + V((sx * 0.12, 0, 0)), front, 6, A)
        C = ps.chest_rot()
        for side, sx, y, z in (('Left', 1, -0.190, 1.345), ('Right', -1, -0.245, 1.300)):
            ps.grip(side, sx, f, ps.anchor((-sx * 0.085, y, z)), C @ V((0, 0, 1)), C @ V((sx * 0.55, -0.35, -1)), scap=(-0.02, -0.03, 0), fing=C @ V((-sx, 0.1, 0.25)))
    return SQUAT, frame


def hip_thrust(ps, by=None):
    """Lưng trên tựa mép ghế, đòn (có đệm) nằm ở nếp gập hông."""
    top, W = 0.40, 0.40
    flat = [box((1.0, 0.32, 0.09), (0, W + 0.12, top - 0.045), 'pad'), box((0.86, 0.10, 0.05), (0, W + 0.12, top - 0.11))]
    bench = flat + [box((0.06, 0.06, top - 0.10), (s_ * 0.36, W + 0.12, (top - 0.10) / 2)) for s_ in (-1, 1)] + [box((0.07, 0.38, 0.05), (s_ * 0.36, W + 0.12, 0.025)) for s_ in (-1, 1)]
    if by is None:
        join('machine', bench)
        bar = join('barbell', barbell('bar') + [tube((-0.20, 0, 0), (0.20, 0, 0), 0.040, 'pad', 24)])
    else:
        st, bar = smith(by)
        join('machine', bench + st)
        pad = join('bar_pad', [tube((-0.20, 0, 0), (0.20, 0, 0), 0.040, 'pad', 24)])
    H = ps.rp('Hips').copy()
    touch = V((0, 0.115, 1.36)) - V((0, H.y, H.z))

    def frame(f, t):
        p = -58 - 33 * t
        hips = V((0, W, top)) - rx(p) @ touch
        ps.torso(f, hips, p, head=16 + 14 * t)
        c = ps.anchor((0, -0.165, H.z + 0.015), 'Hips')
        if by is not None:
            hips.y += by - c.y
            ps.torso(f, hips, p, head=16 + 14 * t)
            c = ps.anchor((0, -0.165, H.z + 0.015), 'Hips')
            move(pad, c, f)
        move(bar, c, f)
        fy = -0.44 if by is None else by - 0.44
        for side, sx in SIDES:
            ps.leg(side, sx, f, (sx * 0.18, fy, 0.074), (sx * 0.25, -0.5, 1), 14)
            ps.grip(side, sx, f, c + V((sx * 0.33, 0, 0)), (-sx, 0, 0), (sx, 0.2, -0.3))
    return REP, frame


def smith_hip_thrust(ps):
    return hip_thrust(ps, by=-0.03)


EXERCISES = {f.__name__: f for f in (chest_press_machine, cable_fly, reverse_pec_deck, pull_up, cable_row, smith_row,
                                     face_pull, smith_bench, triceps_pushdown, leg_press,
                                     calf_raise, bench_press, smith_incline_bench, incline_db_press, db_shoulder_press, copenhagen,
                                     single_leg_balance, goblet_squat, lateral_raise, biceps_curl, hammer_curl, rdl,
                                     triceps_overhead, db_triceps_overhead,
                                     lat_pulldown, ohp, chest_supported_row, rear_delt_fly, push_up, arnold_press,
                                     db_bench, dip, barbell_row, skull_crusher, incline_db_curl,
                                     one_arm_db_row, straight_arm_pulldown, preacher_curl, cable_lateral_raise, close_grip_bench,
                                     side_plank, dead_bug, single_leg_glute_bridge, nordic, adductor_squeeze,
                                     smith_close_grip, low_cable_fly, db_fly, incline_chest_press_machine, shoulder_press_machine,
                                     machine_lateral_raise, smith_shoulder_press,
                                     t_bar_row, machine_row, close_grip_pulldown, assisted_pull_up, db_shrug, smith_shrug,
                                     ez_bar_curl, cable_curl, dip_machine,
                                     back_squat, smith_squat, front_squat, deadlift, smith_rdl, smith_calf_raise, bulgarian_split_squat,
                                     smith_split_squat, walking_lunge, step_up, leg_extension, seated_leg_curl, leg_curl, hack_squat,
                                     seated_calf_raise, back_extension, hip_thrust, smith_hip_thrust)}


# ---------------------------------------------------------------- xuất + ảnh thử
def render(out, name, end, peak, views):
    s = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=8)
    bpy.context.active_object.data.materials.append(mat('stack'))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.lens = 45
    s.camera = cam
    for loc, e in (((2.5, -3, 4), 420), ((-3, -2, 2), 200), ((-1.6, 3, 3), 320), ((2.5, 3, 2), 200)):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
        l.data.energy, l.data.size, l.location = e, 1.5, loc
        l.rotation_euler = (V((0, 0, 0.9)) - l.location).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(l)
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.25, 0.27, 0.30, 1)
    s.world = w
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = 480, 560
    pos = {'q': (2.7, -3.1, 1.6), 'side': (4.1, 0, 1.1), 'front': (0, -4.1, 1.2), 'back': (2.2, 3.4, 1.7), 'top': (1.2, -1.5, 3.6)}
    for v in views:
        for tag, fr in (('a', 1), ('b', peak)):
            s.frame_set(fr)
            cam.location = pos[v]
            cam.rotation_euler = (V((0, 0, 1.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            s.render.filepath = str(Path(out) / f'{name}_{v}_{tag}.png')
            bpy.ops.render.render(write_still=True)


def build(name, out=None, views=('q', 'side'), export=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=str(BODY_GLB))
    rig = bpy.data.objects['rig']
    before = set(bpy.data.objects)
    ps = Poser(rig)
    phases, frame = EXERCISES[name](ps)
    f, peak = 1, 1
    s.frame_set(1)
    frame(1, phases[0][1])
    for dur, a, b in phases:
        k = round(dur * FPS)
        for i in range(1, k + 1):
            f += 1
            frame(f, a + (b - a) * ease(i / k))
        if a != b and peak == 1:
            peak = f
    s.frame_start, s.frame_end = 1, f
    props = [o for o in bpy.data.objects if o not in before]
    if export:
        s.frame_set(1)
        bpy.ops.object.select_all(action='DESELECT')
        for o in [rig] + props:
            o.select_set(True)
        path = OUT_DIR / f'{name}.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_animations=True,
                                  export_animation_mode='SCENE', export_yup=True, export_apply=False, export_skins=True,
                                  export_cameras=False, export_lights=False)
        print('EXPORTED', path.name, path.stat().st_size, 'bytes,', f, 'frames')
    if out:
        render(out, name, f, peak, views)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
    names = list(EXERCISES) if argv[0] == 'all' else argv[0].split(',')
    for n in names:
        print('==', n)
        build(n, opt('--render'), opt('--views', 'q,side').split(','), '--no-export' not in argv)


if __name__ == '__main__':
    main()
