"""Tạo animation 3D cho bài Pec Deck / Machine Fly (pec_deck) từ public/models/body.glb.
Dựng máy ép ngực bướm (ghế ngồi, tựa lưng, tháp tạ, 2 tay đòn xoay theo góc ép) + animation.

Chạy:
  blender -b -P tools/blender/anim_pec_deck.py [-- --render path.png]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
BODY_GLB = ROOT / 'public' / 'models' / 'body.glb'
OUT_GLB = ROOT / 'public' / 'models' / 'anim' / 'pec_deck.glb'
FPS = 30
P = 'mixamorig:'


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


def box(name, size, loc, mat_obj, rot=(0, 0, 0)):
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
    o.rotation_euler = rot
    o.location = loc
    o.data.materials.append(mat_obj)
    return o


def build_pec_deck_machine(seat_z, back_y, top_z):
    pad_mat = mat('machine_pad', (0.06, 0.065, 0.075, 1.0), rough=0.65)
    frame_mat = mat('machine_frame', (0.14, 0.15, 0.17, 1.0), rough=0.35, metal=0.75)
    stack_mat = mat('weight_stack', (0.08, 0.085, 0.095, 1.0), rough=0.45, metal=0.3)
    gold_mat = mat('machine_gold', (0.85, 0.71, 0.43, 1.0), rough=0.35, metal=0.65)
    grip_mat = mat('grip_rubber', (0.04, 0.042, 0.048, 1.0), rough=0.85)
    chrome_mat = mat('machine_chrome', (0.70, 0.72, 0.76, 1.0), rough=0.25, metal=0.92)

    # Đệm ngồi + tựa lưng thẳng
    box('seat_pad', (0.32, 0.36, 0.07), (0, back_y - 0.16, seat_z - 0.035), pad_mat)
    box('back_pad', (0.28, 0.07, 0.84), (0, back_y + 0.035, seat_z + 0.42), pad_mat)

    # Khung trụ chính + đế máy
    box('seat_post', (0.07, 0.07, seat_z - 0.05), (0, back_y - 0.16, (seat_z - 0.05) / 2), frame_mat)
    box('main_post', (0.08, 0.08, top_z), (0, back_y + 0.14, top_z / 2), frame_mat)
    box('base_rail', (0.12, 1.15, 0.05), (0, back_y + 0.18, 0.025), frame_mat)
    box('base_cross_f', (0.68, 0.07, 0.05), (0, back_y - 0.25, 0.025), frame_mat)
    box('base_cross_b', (0.78, 0.07, 0.05), (0, back_y + 0.65, 0.025), frame_mat)

    # Tháp tạ phía sau
    tower_y = back_y + 0.56
    for sx in (-0.18, 0.18):
        box(f'tower_post_{sx}', (0.06, 0.06, top_z), (sx, tower_y, top_z / 2), frame_mat)
    box('tower_top', (0.44, 0.10, 0.07), (0, tower_y, top_z), frame_mat)
    box('top_beam', (0.10, 0.52, 0.07), (0, back_y + 0.34, top_z), frame_mat)
    # Các bánh tạ xếp chồng + 1 tấm điểm vàng
    for k in range(10):
        pz = 0.22 + k * 0.062
        box(f'stack_{k}', (0.28, 0.14, 0.048), (0, tower_y, pz), gold_mat if k == 5 else stack_mat)

    # Giá đỡ tay đòn phía trên đầu người
    box('arm_bracket', (0.46, 0.08, 0.06), (0, back_y + 0.10, top_z - 0.04), frame_mat)

    # 2 tay đòn xoay độc lập (tâm xoay ở (sx * 0.18, back_y + 0.08, top_z - 0.05))
    fly_arms = {}
    for side, sx in (('Left', 1), ('Right', -1)):
        pivot_pos = Vector((sx * 0.18, back_y + 0.08, top_z - 0.05))
        piv = bpy.data.objects.new(f'fly_pivot_{side}', None)
        bpy.context.scene.collection.objects.link(piv)
        piv.location = pivot_pos

        # Thanh ngang vươn ra ngoài (x = 0 -> sx * 0.38 ở local pivot)
        hbar = box(f'fly_top_{side}', (0.40, 0.045, 0.045), (sx * 0.19, 0, 0), frame_mat)
        hbar.parent = piv
        # Thanh dọc thả xuống ngang ngực (z = -0.58)
        vbar = box(f'fly_drop_{side}', (0.045, 0.045, 0.60), (sx * 0.38, 0, -0.30), frame_mat)
        vbar.parent = piv
        # Tay cầm dọc bọc cao su + vòng chrome
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.019, depth=0.28, location=(sx * 0.38, 0, -0.56))
        grip = bpy.context.active_object
        grip.name = f'fly_grip_{side}'
        grip.data.materials.append(grip_mat)
        bpy.ops.object.shade_smooth()
        grip.parent = piv
        # Khớp xoay phía trên
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.036, depth=0.08, location=(0, 0, 0))
        hub = bpy.context.active_object
        hub.name = f'fly_hub_{side}'
        hub.data.materials.append(chrome_mat)
        bpy.ops.object.shade_smooth()
        hub.parent = piv

        fly_arms[side] = piv

    return fly_arms


def animate_pec_deck(rig):
    ps = Poser(rig)
    rest_h = ps.rest[P + 'Hips']
    seat_z = 0.48
    move = Vector((0.0, 0.04, seat_z + 0.065 - rest_h.translation.z))
    back_y = 0.145
    top_z = 1.72

    fly_arms = build_pec_deck_machine(seat_z, back_y, top_z)

    def pose_legs(f):
        for side, sx in (('Left', 1), ('Right', -1)):
            hip = (ps.cur[P + 'Hips'] @ ps.rest[P + 'Hips'].inverted() @ ps.rest[P + f'{side}UpLeg']).translation
            ank0 = ps.head(f'{side}Foot')
            l1 = (ps.head(f'{side}Leg') - ps.head(f'{side}UpLeg')).length
            l2 = (ank0 - ps.head(f'{side}Leg')).length
            ank = Vector((sx * 0.20, hip.y - l1 * 1.02, ank0.z))
            knee = two_bone(hip, ank, l1, l2, Vector((sx * 0.12, -0.35, 1.0)).normalized())
            ps.set(f'{side}UpLeg', ps.aim(f'{side}UpLeg', hip, knee - hip), f)
            ps.set(f'{side}Leg', ps.aim(f'{side}Leg', knee, ank - knee), f)
            yaw = Matrix.Rotation(math.radians(10 * sx), 3, 'Z')
            foot = (yaw @ ps.rest[P + f'{side}Foot'].to_3x3()).to_4x4()
            foot.translation = ank
            ps.set(f'{side}Foot', foot, f)

    # Chu kỳ: mở rộng (0.4s) -> ép vào trước ngực (1.1s) -> dừng siết cơ (0.5s) -> mở chậm (1.5s)
    n, at = timeline([(0.4, 0, 0), (1.1, 0, 1), (0.5, 1, 1), (1.5, 1, 0)])

    for i in range(n + 1):
        f, t = i + 1, at(i)
        # Ngồi thẳng hơi ưỡn ngực nhẹ
        hm = Matrix.Translation(rest_h.translation + move) @ Matrix.Rotation(math.radians(-4), 4, 'X') @ Matrix.Translation(-rest_h.translation) @ rest_h
        ps.set('Hips', hm, f)
        for b, par in (('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck')):
            ps.set(b, ps.follow(b, par), f)
        for side in ('Left', 'Right'):
            ps.set(f'{side}Shoulder', ps.follow(f'{side}Shoulder', 'Spine2'), f)
            ps.cur[P + f'{side}Arm'] = ps.follow(f'{side}Arm', f'{side}Shoulder')
        pose_legs(f)

        # Góc xoay tay đòn: mở (t=0) ở +10° (hơi ra sau/ngang vai), ép vào (t=1) ở -72° (vòng ra trước ngực, -Y)
        for side, sx in (('Left', 1), ('Right', -1)):
            piv = fly_arms[side]
            ang = math.radians(10.0 - 82.0 * t) * sx
            piv.rotation_euler = (0.0, 0.0, ang)
            piv.keyframe_insert('rotation_euler', frame=f)

            # Vị trí tay cầm thực tế theo góc xoay pivot
            bpy.context.view_layer.update()
            grip_world = piv.matrix_world @ Vector((sx * 0.38, 0.0, -0.56))
            # Cổ tay hơi chếch vào trong nắm tay cầm dọc
            radial = (piv.matrix_world.to_3x3() @ Vector((sx, 0, 0))).normalized()
            fwd = (piv.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
            wrist = grip_world - radial * 0.02 + fwd * 0.015

            # Khuỷu tay ngang vai hơi thấp hơn tay cầm 1 chút, mở ra ngoài
            pole = (radial * 0.85 + Vector((0, 0.35, -0.35))).normalized()
            hand_dir = fwd
            thumb = Vector((0, 0, 1))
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

    for vn, loc in (('q', (2.1, -2.5, 1.35)), ('front', (0.0, -3.0, 1.15))):
        for f in frames:
            s.frame_set(f)
            cam.location = loc
            cam.rotation_euler = (Vector((0, 0.05, 0.88)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            s.render.filepath = png_base.replace('.png', f'_{vn}_{f}.png')
            bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(BODY_GLB))
    rig = bpy.data.objects['rig']
    body_objs = set(bpy.data.objects)

    end = animate_pec_deck(rig)
    props = [o for o in bpy.data.objects if o not in body_objs and o.type in ('MESH', 'EMPTY')]

    if '--render' in argv:
        idx = argv.index('--render')
        render_preview(argv[idx + 1], [1, round(end * 0.48)])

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
