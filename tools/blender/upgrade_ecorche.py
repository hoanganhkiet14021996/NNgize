"""Nâng cấp mô hình người 3D thành dạng ecorche giải phẫu thể hình:
1. Đắp khối & rãnh chia múi cơ trực tiếp lên lưới 3D (body)
2. Bake Normal Map (thớ cơ + rãnh múi cơ) & Cavity/AO Map (1024x1024) theo UV
3. Tạo quần short gym tối màu & giày sneaker trắng gắn đúng xương rig
4. Xuất public/models/body.glb (giữ nguyên toàn bộ 52 xương mixamorig)

Chạy:
  blender -b -P tools/blender/upgrade_ecorche.py
"""
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BASE_GLB = Path(__file__).resolve().parent / 'base_body.glb'
OUT_DIR = ROOT / 'public' / 'models'
SIZE = 1024
P = 'mixamorig:'


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, rough=0.55, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


# ---------------------------------------------------------------------------
# Trường độ cao giải phẫu 3D: trả về (macro_height, micro_height, cavity)
# Tọa độ đầu vào p: (N, 3) theo hệ Blender (Z lên, nhìn về -Y, trái = +X)
# ---------------------------------------------------------------------------
def _gauss(d, s):
    return np.exp(-0.5 * (d / s) ** 2)


def _groove(d, w):
    """Rãnh lõm mượt dạng chữ V tròn quanh d = 0."""
    return -np.exp(-0.5 * (d / w) ** 2)


def anatomy_field(p, n):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    xa = np.abs(x)
    ny, nz = n[:, 1], n[:, 2]
    front = np.clip(-ny, 0.0, 1.0)
    back = np.clip(ny, 0.0, 1.0)

    macro = np.zeros(len(p), dtype=np.float32)
    micro = np.zeros(len(p), dtype=np.float32)
    cavity = np.zeros(len(p), dtype=np.float32)

    # ---- 1. NGỰC (Pectoralis Major: bó trên + bó dưới + rãnh giữa ngực) ----
    pec_mask = (xa < 0.21) & (z > 1.22) & (z < 1.49) & (y < 0.02)
    # Rãnh giữa xương ức
    sternum = _groove(xa, 0.014) * np.clip((z - 1.24) / 0.06, 0, 1) * np.clip((1.47 - z) / 0.05, 0, 1)
    # Đường chia ngực trên (clavicular) & ngực dưới (sternal)
    pec_split = _groove(z - (1.39 - 0.14 * xa), 0.011) * np.clip((xa - 0.02) / 0.04, 0, 1)
    # Viền dưới cơ ngực cong lên phía nách
    pec_bottom = _groove(z - (1.245 + 0.75 * np.maximum(xa - 0.07, 0.0) ** 1.3), 0.013) * np.clip((xa - 0.015) / 0.04, 0, 1)
    # Độ phồng bắp ngực
    pec_belly = _gauss(xa - 0.095, 0.055) * _gauss(z - 1.34, 0.065)
    # Thớ cơ ngực tỏa hình quạt về phía khớp vai
    ang_pec = np.arctan2(z - 1.40, xa - 0.22)
    pec_fibers = np.sin(ang_pec * 58.0) * 0.5 + 0.5

    macro += pec_mask * front * (0.0055 * pec_belly + 0.004 * sternum + 0.0022 * pec_split + 0.0038 * pec_bottom)
    micro += pec_mask * front * pec_belly * (pec_fibers - 0.5) * 0.0011
    cavity += pec_mask * front * (-sternum * 0.85 - pec_split * 0.55 - pec_bottom * 0.8)

    # ---- 2. BỤNG & LIÊN SƯỜN (6 múi + linea alba + serratus + obliques) ----
    abs_mask = (xa < 0.17) & (z > 0.99) & (z < 1.255) & (y < 0.02)
    linea_alba = _groove(xa, 0.011)
    linea_semi = _groove(xa - 0.062, 0.010)
    # 3 rãnh ngang chia múi bụng
    abs_h = (_groove(z - 1.205, 0.009) + _groove(z - 1.145, 0.009) + _groove(z - 1.080, 0.009)) * (xa < 0.065)
    pack_belly = _gauss(xa - 0.032, 0.022) * (
        _gauss(z - 1.23, 0.022) + _gauss(z - 1.175, 0.022) + _gauss(z - 1.112, 0.024) + _gauss(z - 1.045, 0.028)
    )
    macro += abs_mask * front * (0.0038 * pack_belly + 0.0032 * linea_alba + 0.0028 * linea_semi + 0.0025 * abs_h)
    cavity += abs_mask * front * (-linea_alba * 0.75 - linea_semi * 0.65 - abs_h * 0.7)

    # Răng cưa sườn (Serratus anterior) & Cơ chéo bụng (Obliques)
    serr_mask = (xa > 0.09) & (xa < 0.19) & (z > 1.14) & (z < 1.32)
    serr_wave = np.sin((z - 0.55 * xa) * 145.0)
    obl_groove = _groove(xa - 0.115 - 0.15 * (z - 1.05), 0.012) * (z > 1.01) * (z < 1.20)
    macro += serr_mask * (0.0018 * serr_wave * _gauss(xa - 0.145, 0.03))
    macro += ((z > 1.01) & (z < 1.22)) * 0.0022 * obl_groove
    cavity += serr_mask * np.maximum(-serr_wave, 0.0) * 0.35 * _gauss(xa - 0.145, 0.03)
    cavity += np.clip(-obl_groove, 0, 1) * 0.55 * (z > 1.01) * (z < 1.22)

    # ---- 3. VAI (Deltoid: bó trước, bó giữa, bó sau) ----
    # Tâm khớp vai ở tư thế nghỉ: (±0.211, -0.018, 1.429)
    dx = xa - 0.215
    dy = y + 0.018
    dz = z - 1.415
    d_sh = np.sqrt(dx * dx + dy * dy + dz * dz)
    delt_mask = (d_sh < 0.135) & (xa > 0.155) & (z > 1.26)
    # 2 rãnh chia 3 bó vai
    delt_ant_lat = _groove(dy + 0.025, 0.011) * (z < 1.47)
    delt_lat_post = _groove(dy - 0.032, 0.011) * (z < 1.47)
    # Đường cắt dưới chỏm vai (deltoid insertion)
    delt_ins = _groove(d_sh - 0.105, 0.012) * (z < 1.38)
    delt_belly = _gauss(d_sh - 0.04, 0.055)
    # Thớ cơ vai chạy hội tụ xuống cánh tay
    delt_fibers = np.sin((np.arctan2(dy, dz + 0.08)) * 42.0) * 0.5 + 0.5

    macro += delt_mask * (0.0048 * delt_belly + 0.0025 * delt_ant_lat + 0.0025 * delt_lat_post + 0.0028 * delt_ins)
    micro += delt_mask * delt_belly * (delt_fibers - 0.5) * 0.0012
    cavity += delt_mask * (-delt_ant_lat * 0.6 - delt_lat_post * 0.6 - delt_ins * 0.7)

    # ---- 4. TAY TRÊN & CẲNG TAY (Biceps, Triceps, Forearms) ----
    # Trục cánh tay từ (0.211, -0.018, 1.429) đến (0.389, -0.017, 1.232)
    arm_a = np.array([0.211, -0.018, 1.429])
    arm_b = np.array([0.389, -0.017, 1.232])
    arm_d = arm_b - arm_a
    arm_l = np.linalg.norm(arm_d)
    arm_u = arm_d / arm_l
    p_abs = np.column_stack([xa, y, z])
    t_arm = ((p_abs - arm_a) @ arm_u) / arm_l
    arm_mask = (t_arm > 0.18) & (t_arm < 0.98) & (xa > 0.22)
    # Rãnh chia tay trước / tay sau ở mặt ngoài & trong
    arm_split = _groove(y + 0.018, 0.010)
    bi_belly = _gauss(t_arm - 0.55, 0.22) * np.clip(-ny, 0, 1)
    tri_belly = _gauss(t_arm - 0.50, 0.24) * np.clip(ny, 0, 1)
    arm_fibers = np.sin(np.arctan2(y + 0.018, nz) * 34.0) * 0.5 + 0.5

    macro += arm_mask * (0.004 * bi_belly + 0.0038 * tri_belly + 0.0028 * arm_split)
    micro += arm_mask * (arm_fibers - 0.5) * 0.0010
    cavity += arm_mask * (-arm_split * 0.75)

    # Cẳng tay: từ (0.389, -0.017, 1.232) đến (0.526, -0.214, 1.10)
    fa_a = arm_b
    fa_b = np.array([0.526, -0.214, 1.100])
    fa_d = fa_b - fa_a
    fa_l = np.linalg.norm(fa_d)
    fa_u = fa_d / fa_l
    t_fa = ((p_abs - fa_a) @ fa_u) / fa_l
    fa_mask = (t_fa > 0.05) & (t_fa < 0.90) & (xa > 0.36)
    fa_belly = _gauss(t_fa - 0.32, 0.22)
    fa_fibers = np.sin(np.arctan2(y + 0.1, z - 1.16) * 28.0) * 0.5 + 0.5
    macro += fa_mask * 0.0025 * fa_belly
    micro += fa_mask * fa_belly * (fa_fibers - 0.5) * 0.0009

    # ---- 5. LƯNG, CẦU VAI & XÔ (Traps, Lats, Erectors) ----
    back_mask = (z > 1.05) & (z < 1.56) & (y > -0.02)
    spine_groove = _groove(xa, 0.014) * (z > 1.02) * (z < 1.52)
    trap_border = _groove(z - (1.20 + 1.3 * xa), 0.013) * (xa < 0.18) * (z > 1.20)
    trap_belly = _gauss(xa - 0.055, 0.045) * _gauss(z - 1.43, 0.08)
    lat_belly = _gauss(xa - 0.145, 0.045) * _gauss(z - 1.27, 0.09)
    lat_fibers = np.sin(np.arctan2(z - 1.12, xa) * 44.0) * 0.5 + 0.5

    macro += back_mask * back * (0.0045 * trap_belly + 0.0045 * lat_belly + 0.004 * spine_groove + 0.0025 * trap_border)
    micro += back_mask * back * (lat_fibers - 0.5) * 0.0010
    cavity += back_mask * back * (-spine_groove * 0.85 - trap_border * 0.6)

    # ---- 6. ĐÙI TRƯỚC, ĐÙI SAU, BẮP CHÂN (Quads, Hamstrings, Calves) ----
    # Đùi: z từ 0.52 đến 0.96
    quad_mask = (z > 0.52) & (z < 0.96) & (xa > 0.03) & (xa < 0.27) & (y < 0.05)
    # Trục đùi hơi nghiêng từ x=0.111 (z=0.967) ra x=0.148 (z=0.526)
    leg_cx = 0.111 + 0.037 * (0.967 - z) / 0.441
    # 2 rãnh dọc chia Rectus Femoris ở giữa với Vastus Lateralis / Medialis
    rf_l = _groove(xa - (leg_cx + 0.032), 0.011)
    rf_m = _groove(xa - (leg_cx - 0.028), 0.011)
    quad_belly = _gauss(xa - leg_cx, 0.055) * _gauss(z - 0.74, 0.14)
    # VMO giọt nước ngay trên đầu gối
    vmo_belly = _gauss(xa - (leg_cx - 0.038), 0.025) * _gauss(z - 0.59, 0.045)
    quad_fibers = np.sin((xa - leg_cx) * 190.0) * 0.5 + 0.5

    macro += quad_mask * front * (0.0042 * quad_belly + 0.0035 * vmo_belly + 0.0026 * rf_l + 0.0026 * rf_m)
    micro += quad_mask * front * (quad_fibers - 0.5) * 0.0010
    cavity += quad_mask * front * (-rf_l * 0.7 - rf_m * 0.7)

    # Bắp chân (Calves): z từ 0.14 đến 0.49, mặt sau
    calf_mask = (z > 0.14) & (z < 0.49) & (y > -0.05)
    calf_cx = 0.148 + 0.055 * (0.526 - z) / 0.452
    calf_split = _groove(xa - calf_cx, 0.010) * (z > 0.28) * (z < 0.46)
    calf_belly = _gauss(xa - calf_cx, 0.042) * _gauss(z - 0.36, 0.075)
    macro += calf_mask * back * (0.0042 * calf_belly + 0.0028 * calf_split)
    cavity += calf_mask * back * (-calf_split * 0.8)

    cavity = np.clip(cavity, 0.0, 1.0)
    return macro, micro, cavity


# ---------------------------------------------------------------------------
# Bake Normal Map + Cavity/AO Map từ trường giải phẫu vào không gian UV 1024x1024
# ---------------------------------------------------------------------------
def bake_maps(obj):
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_layer = bm.loops.layers.uv.active

    pos_map = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    nrm_map = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    tan_map = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    mask = np.zeros((SIZE, SIZE), dtype=bool)

    for face in bm.faces:
        loops = face.loops
        p0, p1, p2 = [np.array(l.vert.co, dtype=np.float32) for l in loops]
        n0, n1, n2 = [np.array(l.vert.normal, dtype=np.float32) for l in loops]
        u0, u1, u2 = [np.array(l[uv_layer].uv, dtype=np.float32) for l in loops]

        # Tangent theo hướng U tăng
        dp1 = p1 - p0
        dp2 = p2 - p0
        du1 = u1 - u0
        du2 = u2 - u0
        det = du1[0] * du2[1] - du2[0] * du1[1]
        if abs(det) > 1e-8:
            tang = (dp1 * du2[1] - dp2 * du1[1]) / det
            tlen = np.linalg.norm(tang)
            tang = tang / tlen if tlen > 1e-8 else np.array([1.0, 0.0, 0.0], dtype=np.float32)
        else:
            tang = np.array([1.0, 0.0, 0.0], dtype=np.float32)

        # UV sang tọa độ pixel (y ảnh tính từ dưới lên trong Blender image buffer)
        px = np.array([u0[0] * (SIZE - 1), u1[0] * (SIZE - 1), u2[0] * (SIZE - 1)])
        py = np.array([u0[1] * (SIZE - 1), u1[1] * (SIZE - 1), u2[1] * (SIZE - 1)])
        x0 = max(0, int(math.floor(px.min())))
        x1 = min(SIZE - 1, int(math.ceil(px.max())))
        y0 = max(0, int(math.floor(py.min())))
        y1 = min(SIZE - 1, int(math.ceil(py.max())))
        if x1 < x0 or y1 < y0:
            continue

        denom = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
        if abs(denom) < 1e-6:
            continue

        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((py[1] - py[2]) * (gx - px[2]) + (px[2] - px[1]) * (gy - py[2])) / denom
        w1 = ((py[2] - py[0]) * (gx - px[2]) + (px[0] - px[2]) * (gy - py[2])) / denom
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not np.any(inside):
            continue

        iw0, iw1, iw2 = w0[inside], w1[inside], w2[inside]
        ys, xs = gy[inside], gx[inside]
        pos_map[ys, xs] = iw0[:, None] * p0 + iw1[:, None] * p1 + iw2[:, None] * p2
        n_interp = iw0[:, None] * n0 + iw1[:, None] * n1 + iw2[:, None] * n2
        n_len = np.linalg.norm(n_interp, axis=1, keepdims=True)
        nrm_map[ys, xs] = n_interp / np.maximum(n_len, 1e-6)
        tan_map[ys, xs] = tang
        mask[ys, xs] = True

    bm.free()

    # Tính trường giải phẫu tại các pixel nằm trong UV
    idx = np.where(mask)
    p_flat = pos_map[idx]
    n_flat = nrm_map[idx]
    macro, micro, cav = anatomy_field(p_flat, n_flat)

    height_img = np.zeros((SIZE, SIZE), dtype=np.float32)
    cav_img = np.zeros((SIZE, SIZE), dtype=np.float32)
    # Phóng đại nhẹ độ cao trên normal map để ánh sáng Three.js bắt khối sắc nét
    height_img[idx] = macro * 1.4 + micro * 2.2
    cav_img[idx] = cav

    # Nới rộng biên UV (dilation) để tránh viền đen khi lọc texture
    for _ in range(6):
        inv = ~mask
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh_m = np.roll(mask, (dy, dx), axis=(0, 1))
            fill = inv & sh_m
            if np.any(fill):
                height_img[fill] = np.roll(height_img, (dy, dx), axis=(0, 1))[fill]
                cav_img[fill] = np.roll(cav_img, (dy, dx), axis=(0, 1))[fill]
                pos_map[fill] = np.roll(pos_map, (dy, dx), axis=(0, 1))[fill]
                nrm_map[fill] = np.roll(nrm_map, (dy, dx), axis=(0, 1))[fill]
                tan_map[fill] = np.roll(tan_map, (dy, dx), axis=(0, 1))[fill]
                mask[fill] = True

    # Tính Tangent-Space Normal Map từ gradient độ cao theo pixel UV
    dh_du = np.zeros_like(height_img)
    dh_dv = np.zeros_like(height_img)
    dh_du[:, 1:-1] = (height_img[:, 2:] - height_img[:, :-2]) * 0.5
    dh_dv[1:-1, :] = (height_img[2:, :] - height_img[:-2, :]) * 0.5

    # Chuyển gradient UV sang đơn vị mét xấp xỉ (~0.0025m / pixel)
    strength = 420.0
    nx = -dh_du * strength
    ny = -dh_dv * strength
    nz = np.ones_like(nx)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= nlen
    ny /= nlen
    nz /= nlen

    normal_rgba = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    normal_rgba[..., 0] = np.clip(nx * 0.5 + 0.5, 0.0, 1.0)
    normal_rgba[..., 1] = np.clip(ny * 0.5 + 0.5, 0.0, 1.0)
    normal_rgba[..., 2] = np.clip(nz * 0.5 + 0.5, 0.0, 1.0)

    # AO / Cavity Map: 1.0 ở bề mặt phẳng, 0.25 ở rãnh cơ sâu
    ao_val = np.clip(1.0 - cav_img * 0.72, 0.25, 1.0)
    ao_rgba = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    ao_rgba[..., 0] = ao_val
    ao_rgba[..., 1] = ao_val
    ao_rgba[..., 2] = ao_val

    def save_png(arr, path):
        img = bpy.data.images.new(path.stem, width=SIZE, height=SIZE, alpha=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(arr.ravel())
        img.filepath_raw = str(path)
        img.file_format = 'PNG'
        img.save()
        bpy.data.images.remove(img)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    save_png(normal_rgba, OUT_DIR / 'muscle_normal.png')
    save_png(ao_rgba, OUT_DIR / 'muscle_ao.png')
    print('BAKED', OUT_DIR / 'muscle_normal.png', 'and muscle_ao.png')


# ---------------------------------------------------------------------------
# Tạo quần short thể thao ôm gọn từ chính lưới body (giữ nguyên skinning!)
# ---------------------------------------------------------------------------
def build_shorts(body, rig):
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.duplicate()
    shorts = bpy.context.active_object
    shorts.name = 'shorts'
    shorts.data.name = 'shorts'

    mesh = shorts.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Cắt phẳng bằng bisect_plane để mép cạp quần & gấu quần thẳng mượt, không răng cưa
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                           plane_co=(0, 0, 1.06), plane_no=(0, 0, 1), clear_outer=True)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                           plane_co=(0, 0, 0.78), plane_no=(0, 0, -1), clear_outer=True)

    # Đẩy phồng nhẹ ra ngoài da (+8mm; vùng cạp quần +12mm tạo độ dày cạp chun)
    bm.normal_update()
    for v in bm.verts:
        z = v.co.z
        offset = 0.012 if z > 1.025 else 0.0085
        if z < 0.89 and abs(v.co.x) < 0.035:
            offset += 0.005
        v.co += v.normal * offset

    bm.to_mesh(mesh)
    bm.free()

    mod_sub = shorts.modifiers.new('Smooth', 'SMOOTH')
    mod_sub.factor = 0.45
    mod_sub.iterations = 4
    bpy.ops.object.modifier_apply(modifier='Smooth')

    for p in mesh.polygons:
        p.use_smooth = True

    shorts.data.materials.clear()
    shorts.data.materials.append(make_mat('shorts_mat', (0.045, 0.048, 0.055, 1.0), rough=0.82, metal=0.0))
    return shorts


# ---------------------------------------------------------------------------
# Tạo giày sneaker trắng dáng thể thao bo tròn, gắn xương LeftFoot/LeftToeBase
# ---------------------------------------------------------------------------
def build_sneaker(side, rig, body):
    sx = 1.0 if side == 'Left' else -1.0
    cx = sx * 0.203
    parts = []

    def make_shoe_part(name, scale, loc, rot_x, mat_obj, taper_toe=True):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.5, location=(0, 0, 0))
        o = bpy.context.active_object
        o.name = name
        o.scale = scale
        bpy.ops.object.transform_apply(scale=True)
        # Làm phẳng mặt dưới & vuốt gọn mũi giày
        for v in o.data.vertices:
            if v.co.z < -scale[2] * 0.28:
                v.co.z = -scale[2] * 0.30
            if taper_toe and v.co.y < -scale[1] * 0.15:
                t = min(1.0, (-v.co.y - scale[1] * 0.15) / (scale[1] * 0.35))
                v.co.x *= (1.0 - 0.22 * t)
                if v.co.z > 0:
                    v.co.z *= (1.0 - 0.32 * t)
        o.rotation_euler = (rot_x, 0.0, sx * math.radians(5.0))
        o.location = loc
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.materials.append(mat_obj)
        parts.append(o)
        return o

    white_upper = make_mat('sneaker_upper', (0.87, 0.89, 0.91, 1.0), rough=0.48, metal=0.0)
    white_sole = make_mat('sneaker_sole', (0.96, 0.97, 0.98, 1.0), rough=0.35, metal=0.0)
    dark_tread = make_mat('sneaker_tread', (0.10, 0.11, 0.13, 1.0), rough=0.75, metal=0.0)

    # Đế ngoài tối màu sát sàn
    make_shoe_part(f'{side}_tread', (0.108, 0.295, 0.022), (cx, -0.112, 0.007), 0.0, dark_tread)
    # Đế giữa trắng thể thao (nối liền thân giày, không hở khe)
    make_shoe_part(f'{side}_sole', (0.106, 0.290, 0.048), (cx, -0.112, 0.026), 0.0, white_sole)
    # Thân giày chính bo tròn
    make_shoe_part(f'{side}_upper', (0.098, 0.272, 0.096), (cx, -0.108, 0.052), math.radians(3.0), white_upper)
    # Cổ giày quanh mắt cá
    make_shoe_part(f'{side}_collar', (0.088, 0.135, 0.080), (cx, -0.025, 0.082), 0.0, white_upper, taper_toe=False)

    # Gộp các phần thành 1 mesh giày
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    shoe = bpy.context.active_object
    shoe.name = f'sneaker_{side.lower()}'
    shoe.data.name = shoe.name

    # Gắn Armature rig & phân bổ weight Foot / ToeBase theo trục Y
    shoe.parent = rig
    mod = shoe.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    vg_foot = shoe.vertex_groups.new(name=f'{P}{side}Foot')
    vg_toe = shoe.vertex_groups.new(name=f'{P}{side}ToeBase')
    for v in shoe.data.vertices:
        # y > -0.13: phần gót/giữa chân -> Foot; y < -0.17: mũi chân -> ToeBase
        t = max(0.0, min(1.0, (-0.12 - v.co.y) / 0.06))
        if t < 0.99:
            vg_foot.add([v.index], 1.0 - t, 'REPLACE')
        if t > 0.01:
            vg_toe.add([v.index], t, 'REPLACE')

    # Thu gọn nhẹ bàn chân trần bên trong giày để không bị lòi da ra ngoài
    for v in body.data.vertices:
        if (sx * v.co.x > 0.12) and v.co.z < 0.115:
            v.co.z = max(0.02, v.co.z * 0.85 + 0.015)
            v.co.x = cx + (v.co.x - cx) * 0.72
            v.co.y = -0.11 + (v.co.y + 0.11) * 0.82

    return shoe


def main():
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(BASE_GLB))

    # Dọn các object thừa nếu có, chỉ giữ rig & body
    rig = bpy.data.objects.get('rig')
    body = bpy.data.objects.get('body')
    for o in list(bpy.data.objects):
        if o not in (rig, body):
            bpy.data.objects.remove(o, do_unlink=True)

    # 1. Bake Normal & Cavity/AO map từ lưới gốc trước khi biến dạng
    bake_maps(body)

    # 2. Đắp khối & rãnh cơ 3D trực tiếp lên đỉnh lưới body
    mesh = body.data
    coords = np.array([v.co for v in mesh.vertices], dtype=np.float32)
    norms = np.array([v.normal for v in mesh.vertices], dtype=np.float32)
    macro, _, _ = anatomy_field(coords, norms)
    new_coords = coords + norms * macro[:, None]
    for i, v in enumerate(mesh.vertices):
        v.co = Vector(new_coords[i])
    mesh.update()

    # Đổi vật liệu da sang nền than chì tối (app sẽ phủ thêm normal/ao & tô màu cơ)
    body.data.materials.clear()
    body.data.materials.append(make_mat('skin', (0.14, 0.15, 0.17, 1.0), rough=0.62, metal=0.04))

    # 3. Quần short + 2 chiếc giày sneaker trắng
    shorts = build_shorts(body, rig)
    shoe_l = build_sneaker('Left', rig, body)
    shoe_r = build_sneaker('Right', rig, body)

    # 4. Xuất body.glb mới
    bpy.ops.object.select_all(action='DESELECT')
    for o in (rig, body, shorts, shoe_l, shoe_r):
        o.select_set(True)
    out_path = OUT_DIR / 'body.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        use_selection=True,
        export_animations=False,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_cameras=False,
        export_lights=False,
    )
    print('EXPORTED', out_path, out_path.stat().st_size, 'bytes')


main()
