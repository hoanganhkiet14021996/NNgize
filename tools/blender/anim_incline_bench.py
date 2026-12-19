"""Tạo animation 3D cho bài Incline Barbell Bench Press (incline_bench) từ public/models/body.glb.
Không phụ thuộc MPFB: dùng trực tiếp rig mixamorig trong body.glb, xuất rig + dụng cụ + animation
ra public/models/anim/incline_bench.glb.

Chạy:
  blender -b -P tools/blender/anim_incline_bench.py [-- --render path.png]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
BODY_GLB = ROOT / 'public' / 'models' / 'body.glb'
OUT_GLB = ROOT / 'public' / 'models' / 'anim' / 'incline_bench.glb'
FPS = 30
P = 'mixamorig:'
INCLINE_DEG = 38.0  # góc dốc ghế chuẩn 38 độ cho ngực trên


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def mat(name, rgba, rough=0.5, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


class Poser:
    def __init__(self, rig):
        self.rig = rig
        self.rest = {b.name: rig.matrix_world @ b.matrix_local for b in rig.data.bones}
        self.cur = dict(self.rest)
        self.pose = rig.pose.bones

    def head(self, b):
        return self.cur[P + b].translation.copy()

    def tail(self, b):
        return self.cur[P + b] @ Vector((0, self.rig.data.bones[P + b].length, 0))

    def set(self, b, m, f):
        name = P + b
        self.cur[name] = m.copy()
        pb = self.pose[name]
        pb.matrix = self.rig.matrix_world.inverted() @ m
        bpy.context.view_layer.update()
        pb.keyframe_insert('location', frame=f)
        pb.keyframe_insert('rotation_quaternion', frame=f)

    def aim(self, b, new_head, new_dir, extra=None):
        m0 = self.rest[P + b]
        d0 = m0.to_3x3() @ Vector((0, 1, 0))
        q = d0.rotation_difference(new_dir.normalized())
        if extra:
            q = extra @ q
        m = (q.to_matrix() @ m0.to_3x3()).to_4x4()
        m.translation = new_head
        return m

    def follow(self, b, parent):
        name, pname = P + b, P + parent
        return self.cur[pname] @ self.rest[pname].inverted() @ self.rest[name]


def two_bone(a, c, l1, l2, pole):
    ac = c - a
    d = max(0.02, min(ac.length, l1 + l2 - 0.005))
    u = ac.normalized()
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    p = (pole - u * pole.dot(u)).normalized()
    return a + u * x + p * h


def curl_fingers(ps, side, f, deg=65, thumb_deg=25):
    for fn, s in (('Index', 1), ('Middle', 1), ('Ring', 1), ('Pinky', 1), ('Thumb', 0)):
        for j in (1, 2, 3):
            b = f'{side}Hand{fn}{j}'
            ang = math.radians((thumb_deg if s == 0 else deg) * (0.7 if j == 1 else 1.0))
            axis = 'Z' if s == 0 else 'X'
            q = Quaternion((1, 0, 0) if axis == 'X' else (0, 0, 1), ang)
            m = ps.follow(b, f'{side}Hand' if j == 1 else f'{side}Hand{fn}{j-1}')
            m3 = m.to_3x3() @ q.to_matrix()
            out = m3.to_4x4()
            out.translation = m.translation
            ps.set(b, out, f)


def pose_arm(ps, side, sx, f, wrist, pole, hand_dir, thumb):
    sh = ps.head(f'{side}Arm')
    l1 = (ps.rest[P + f'{side}ForeArm'].translation - ps.rest[P + f'{side}Arm'].translation).length
    l2 = (ps.rest[P + f'{side}Hand'].translation - ps.rest[P + f'{side}ForeArm'].translation).length
    el = two_bone(sh, wrist, l1, l2, pole)
    ps.set(f'{side}Arm', ps.aim(f'{side}Arm', sh, el - sh), f)
    fa = ps.aim(f'{side}ForeArm', el, wrist - el)
    # Xoay cẳng tay theo hướng ngón cái để bàn tay nắm đòn ngang tự nhiên
    fa_y = (fa.to_3x3() @ Vector((0, 1, 0))).normalized()
    t_proj = (thumb - fa_y * thumb.dot(fa_y)).normalized()
    cur_t = (fa.to_3x3() @ Vector((-sx, 0, 0))).normalized()
    tw = cur_t.rotation_difference(t_proj)
    fa_m = (tw.to_matrix() @ fa.to_3x3()).to_4x4()
    fa_m.translation = el
    ps.set(f'{side}ForeArm', fa_m, f)

    hm = ps.aim(f'{side}Hand', wrist, hand_dir)
    hy = (hm.to_3x3() @ Vector((0, 1, 0))).normalized()
    ht_proj = (thumb - hy * thumb.dot(hy)).normalized()
    cur_ht = (hm.to_3x3() @ Vector((-sx, 0, 0))).normalized()
    htw = cur_ht.rotation_difference(ht_proj)
    hm_f = (htw.to_matrix() @ hm.to_3x3()).to_4x4()
    hm_f.translation = wrist
    ps.set(f'{side}Hand', hm_f, f)
    curl_fingers(ps, side, f)


def ease(t):
    return t * t * (3 - 2 * t)


def timeline(phases):
    fs, ts, acc = [0], [phases[0][1]], 0
    for dur, a, b in phases:
        acc += round(dur * FPS)
        fs.append(acc)
        ts.append((a, b))

    def at(i):
        for k in range(1, len(fs)):
            if i <= fs[k]:
                u = (i - fs[k - 1]) / max(1, fs[k] - fs[k - 1])
                a, b = ts[k]
                return a + (b - a) * ease(u)
        return ts[-1][1]

    return acc, at


def box(name, size, m, mat_obj):
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bev = o.modifiers.new('Bevel', 'BEVEL')
    bev.width = min(size) * 0.14
    bev.segments = 2
    bpy.ops.object.modifier_apply(modifier='Bevel')
    for p in o.data.polygons:
        p.use_smooth = True
    o.matrix_world = m
    o.data.materials.append(mat_obj)
    return o


def build_bench_and_rack(hip_w, recline, seat_z):
    pad_mat = mat('bench_pad', (0.06, 0.065, 0.075, 1.0), rough=0.65)
    frame_mat = mat('bench_frame', (0.14, 0.15, 0.17, 1.0), rough=0.35, metal=0.75)

    up = Vector((0, math.sin(recline), math.cos(recline)))
    back_n = Vector((0, math.cos(recline), -math.sin(recline)))

    # Đệm ngồi + lưng ghế dốc
    box('bench_seat', (0.31, 0.36, 0.07), Matrix.Translation((0, hip_w.y - 0.02, seat_z - 0.035)), pad_mat)
    rest_c = hip_w + up * 0.44 + back_n * 0.125
    box('bench_back', (0.30, 0.90, 0.07),
        Matrix.Translation(rest_c) @ Matrix.Rotation(math.pi / 2 - recline, 4, 'X'), pad_mat)
    # Khung thép nâng ghế & chân đế
    box('bench_post_f', (0.065, 0.065, seat_z - 0.05), Matrix.Translation((0, hip_w.y - 0.08, (seat_z - 0.05) / 2)), frame_mat)
    box('bench_post_b', (0.065, 0.065, 0.62), Matrix.Translation((0, hip_w.y + 0.48, 0.31)), frame_mat)
    box('bench_base', (0.48, 1.15, 0.05), Matrix.Translation((0, hip_w.y + 0.22, 0.025)), frame_mat)

    # 2 trụ rack đỡ đòn phía sau (tăng tính chân thật phòng gym)
    rack_y = hip_w.y + 0.56
    for sx in (1, -1):
        box(f'rack_post_{sx}', (0.06, 0.06, 1.38), Matrix.Translation((sx * 0.56, rack_y, 0.69)), frame_mat)
        box(f'rack_foot_{sx}', (0.08, 0.46, 0.045), Matrix.Translation((sx * 0.56, rack_y - 0.08, 0.0225)), frame_mat)
    box('rack_cross', (1.12, 0.055, 0.055), Matrix.Translation((0, rack_y, 0.12)), frame_mat)


def build_barbell():
    chrome = mat('bar_chrome', (0.72, 0.74, 0.78, 1.0), rough=0.22, metal=0.95)
    plate_dark = mat('plate_dark', (0.07, 0.075, 0.085, 1.0), rough=0.50, metal=0.2)
    plate_gold = mat('plate_gold', (0.85, 0.71, 0.43, 1.0), rough=0.35, metal=0.6)

    parts = []
    # Thanh đòn 2.0m dọc theo trục X (sau khi xoay 90° quanh Y)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.014, depth=2.0, rotation=(0, math.pi / 2, 0))
    bar = bpy.context.active_object
    bar.data.materials.append(chrome)
    bpy.ops.object.shade_smooth()
    parts.append(bar)

    for sx in (-1, 1):
        # Ống lồng đòn (sleeve)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.024, depth=0.32,
                                            location=(sx * 0.82, 0, 0), rotation=(0, math.pi / 2, 0))
        sl = bpy.context.active_object
        sl.data.materials.append(chrome)
        bpy.ops.object.shade_smooth()
        parts.append(sl)

        # Bánh tạ 20kg + bánh phụ 10kg
        for ox, rad, thk in ((0.71, 0.21, 0.042), (0.765, 0.17, 0.032)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=rad, depth=thk,
                                                location=(sx * ox, 0, 0), rotation=(0, math.pi / 2, 0))
            pl = bpy.context.active_object
            pl.data.materials.append(plate_dark)
            bpy.ops.object.shade_smooth()
            parts.append(pl)

            # Viền vàng nhận diện NNgize
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=rad * 0.82, depth=thk + 0.003,
                                                location=(sx * ox, 0, 0), rotation=(0, math.pi / 2, 0))
            ring = bpy.context.active_object
            ring.data.materials.append(plate_gold)
            bpy.ops.object.shade_smooth()
            parts.append(ring)

    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    bb = bpy.context.active_object
    bb.name = 'barbell'
    bb.data.name = 'barbell'
    return bb


def animate_incline_bench(rig):
    ps = Poser(rig)
    recline = math.radians(INCLINE_DEG)
    rest_h = ps.rest[P + 'Hips']
    pivot = rest_h.translation.copy()
    seat_z = 0.45
    move = Vector((0.0, 0.06, seat_z + 0.075 - pivot.z))
    hip_w = pivot + move

    build_bench_and_rack(hip_w, recline, seat_z)
    barbell = build_barbell()

    # Hai chân đạp chắc xuống sàn
    def pose_legs(f):
        for side, sx in (('Left', 1), ('Right', -1)):
            hip = (ps.cur[P + 'Hips'] @ ps.rest[P + 'Hips'].inverted() @ ps.rest[P + f'{side}UpLeg']).translation
            ank0 = ps.head(f'{side}Foot')
            l1 = (ps.head(f'{side}Leg') - ps.head(f'{side}UpLeg')).length
            l2 = (ank0 - ps.head(f'{side}Leg')).length
            ank = Vector((sx * 0.21, hip.y - l1 * 1.05, ank0.z))
            knee = two_bone(hip, ank, l1, l2, Vector((sx * 0.16, -0.35, 1.0)).normalized())
            ps.set(f'{side}UpLeg', ps.aim(f'{side}UpLeg', hip, knee - hip), f)
            ps.set(f'{side}Leg', ps.aim(f'{side}Leg', knee, ank - knee), f)
            yaw = Matrix.Rotation(math.radians(14 * sx), 3, 'Z')
            foot = (yaw @ ps.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
            foot.translation = ank
            ps.set(f'{side}Foot', foot, f)

    # Chu kỳ chuyển động: giữ trên 0.4s -> hạ chậm 1.5s -> dừng chạm ngực trên 0.3s -> đẩy mạnh 1.1s
    n, at = timeline([(0.4, 1, 1), (1.5, 1, 0), (0.3, 0, 0), (1.1, 0, 1)])
    grip_x = 0.34  # rộng tay ~68cm (rộng hơn vai vừa phải)

    for i in range(n + 1):
        f, t = i + 1, at(i)
        hm = Matrix.Translation(pivot + move) @ Matrix.Rotation(-recline, 4, 'X') @ Matrix.Translation(-pivot) @ rest_h
        ps.set('Hips', hm, f)
        for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck')):
            ps.set(b, ps.follow(b, par), f)
        for side in ('Left', 'Right'):
            ps.set(f'{side}Shoulder', ps.follow(f'{side}Shoulder', 'Spine2'), f)
            ps.cur[P + f'{side}Arm'] = ps.follow(f'{side}Arm', f'{side}Shoulder')
        pose_legs(f)

        # Vị trí vai thực tế sau khi ngả lưng
        sh_l = ps.head('LeftArm')
        sh_r = ps.head('RightArm')
        sh_mid = (sh_l + sh_r) * 0.5
        l1 = (ps.rest[P + 'LeftForeArm'].translation - ps.rest[P + 'LeftArm'].translation).length
        l2 = (ps.rest[P + 'LeftHand'].translation - ps.rest[P + 'LeftForeArm'].translation).length

        # Điểm thấp: ngay trên ngực trên; điểm cao: thẳng tay trên vai
        bar_lo = sh_mid + Vector((0.0, -0.17, 0.09))
        bar_hi = sh_mid + Vector((0.0, -0.10, (l1 + l2) * 0.88))
        bar_pos = bar_lo.lerp(bar_hi, t)

        barbell.location = bar_pos
        barbell.keyframe_insert('location', frame=f)

        for side, sx in (('Left', 1), ('Right', -1)):
            wrist = Vector((sx * grip_x, bar_pos.y + 0.008, bar_pos.z - 0.032))
            # Khuỷu tay khép góc ~55 độ so với thân (không banh ngang)
            pole = Vector((sx * 0.75, 0.35, -0.58)).normalized()
            hand_dir = Vector((0.0, -0.25, 1.0)).normalized()
            thumb = Vector((-sx, 0.0, 0.0))
            pose_arm(ps, side, sx, f, wrist, pole, hand_dir, thumb)

    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = n + 1
    bpy.context.scene.frame_set(1)
    return n + 1


def render_preview(png_base, frames):
    s = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=6)
    bpy.context.active_object.data.materials.append(mat('floor', (0.16, 0.17, 0.19, 1.0), rough=0.85))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.lens = 45
    s.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(40), 0, math.radians(35))
    s.collection.objects.link(sun)
    rim = bpy.data.objects.new('rim', bpy.data.lights.new('rim', 'AREA'))
    rim.data.energy = 120
    rim.location = (-1.6, 2.0, 2.0)
    rim.rotation_euler = (Vector((0, 0, 0.85)) - rim.location).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(rim)

    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.18, 0.20, 0.22, 1)
    s.world = w
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = 540, 675

    for vn, loc in (('q', (2.1, -2.5, 1.35)), ('side', (2.9, 0.0, 1.05))):
        for f in frames:
            s.frame_set(f)
            cam.location = loc
            cam.rotation_euler = (Vector((0, 0.05, 0.82)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            s.render.filepath = png_base.replace('.png', f'_{vn}_{f}.png')
            bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(BODY_GLB))
    rig = bpy.data.objects['rig']
    body_objs = set(bpy.data.objects)

    end = animate_incline_bench(rig)
    props = [o for o in bpy.data.objects if o not in body_objs and o.type == 'MESH']

    if '--render' in argv:
        idx = argv.index('--render')
        render_preview(argv[idx + 1], [1, end // 2])

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [rig] + props:
        o.select_set(True)
    kw = dict(filepath=str(OUT_GLB), export_format='GLB', use_selection=True, export_animations=True,
              export_yup=True, export_apply=False, export_skins=True, export_cameras=False, export_lights=False)
    if 'export_animation_mode' in bpy.ops.export_scene.gltf.get_rna_type().properties.keys():
        kw['export_animation_mode'] = 'SCENE'
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', OUT_GLB, OUT_GLB.stat().st_size, 'bytes')


main()
