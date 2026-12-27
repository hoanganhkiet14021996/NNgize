"""Mặt nạ vùng cơ cho người 3D: ảnh xám public/models/muscles.png phủ theo UV của body.glb.

Mỗi điểm trên da (tư thế nghỉ, chữ A) được xếp vào 1 nhóm cơ theo vị trí giải phẫu:
- thân: theo độ cao/độ xa giữa người + mặt trước/sau (ngực, bụng, cầu vai–lưng trên, lưng xô, mông, hông ngoài)
- tay/chân: theo vị trí dọc xương (t: 0 ở khớp trên → 1 ở khớp dưới) + góc quanh xương
  (θ: 0 = phía trước, +90 = phía ngoài/trên, -90 = phía trong, ±180 = phía sau).
Kênh đỏ = id × 16 (id theo MUSCLE_IDS, 0 = da không tô); kênh xanh lá = độ sâu trong vùng (0 ở mép → 1 cách
mép ≥ FADE) để app tô đậm ở giữa bắp cơ, nhạt dần và hoà vào da ở mép.
THỨ TỰ MUSCLE_IDS PHẢI GIỐNG src/data/models.ts.
"""
import numpy as np

MUSCLE_IDS = ['chest', 'back', 'lats', 'shoulders', 'rear_delts', 'biceps', 'triceps', 'forearms', 'quads',
              'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'core']
ID = {m: i + 1 for i, m in enumerate(MUSCLE_IDS)}
P = 'mixamorig:'
SIZE = 1024
FADE = 0.05  # mét: từ mép vào 5 cm thì đậm hẳn


def _bones(rig):
    return {b.name.replace(P, ''): (np.array(b.head_local), np.array(b.tail_local)) for b in rig.data.bones}


def _limb(p, head, tail):
    """t dọc xương và góc θ quanh xương (độ)."""
    d = tail - head
    L = np.linalg.norm(d)
    u = d / L
    t = (p - head) @ u / L
    r = p - (head + np.outer(t * L, u))
    f = np.array([0.0, -1.0, 0.0])
    f = f - u * (f @ u)
    f /= np.linalg.norm(f)
    o = np.cross(f, u)
    th = np.degrees(np.arctan2(r @ o, r @ f))
    return t, th


def classify(p, n, bone, B):
    """p, n: (N,3) vị trí + pháp tuyến đã lật sang bên trái (x ≥ 0); bone: (N,) tên xương (bỏ Left/Right)."""
    xa, y, z = p[:, 0], p[:, 1], p[:, 2]
    ny, nz = n[:, 1], n[:, 2]
    out = np.zeros(len(p), dtype=np.int16)
    front, back = ny < -0.3, ny > 0.3
    side = ~front & ~back
    torso = np.isin(bone, ['Hips', 'Spine', 'Spine1', 'Spine2', 'Shoulder', 'Neck'])
    upleg, leg = bone == 'UpLeg', bone == 'Leg'
    arm, fore = bone == 'Arm', bone == 'ForeArm'

    def put(mask, m):
        out[(out == 0) & mask] = ID[m]

    def ell(cx, cz, rx, rz):
        return ((xa - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1

    upper = torso | arm
    # vai (cơ delta): chỏm tròn quanh khớp vai, trừ mặt dưới nách; trước/giữa = shoulders, sau = rear_delts
    sh = np.array([0.215, -0.012, 1.425])
    dist = np.linalg.norm(p - sh, axis=1)
    cap = upper & (dist < 0.105) & (xa > 0.165) & ~((n[:, 2] < -0.45) & (xa < 0.25))
    put(cap & (ny < 0.35), 'shoulders')
    put(cap, 'rear_delts')
    # cầu vai + lưng trên (cơ thang): hình thoi từ gáy xuống giữa lưng
    trap_w = np.where(z > 1.42, 0.19, 0.19 * np.clip((z - 1.13) / 0.29, 0, 1))
    top = (nz > 0.55) & (ny > -0.1)
    put((torso | (bone == 'Neck')) & (back | top) & (z > 1.13) & (z < 1.56) & (xa < trap_w), 'back')
    # ngực: dưới xương đòn, mép dưới cong lên phía nách
    chest_lo = 1.235 + 0.9 * np.clip(xa - 0.09, 0, None)
    put(upper & front & (z > chest_lo) & (z < 1.475 - 0.08 * xa) & (xa < 0.19), 'chest')
    # lưng dưới (2 cột cơ dựng sống): xếp TRƯỚC lưng xô để nối liền cơ thang, không thành 2 đốm rời
    put(torso & back & (z > 0.995) & (z < 1.20) & (xa < 0.05), 'back')
    # lưng xô: hình chữ V từ nách xuống thắt lưng, ngoài cơ thang
    lat_lo = 1.065 + 0.45 * xa
    put(torso & (back | (side & (ny > -0.15))) & (z > lat_lo) & (z < 1.355) & (xa >= trap_w) & (xa < 0.21), 'lats')
    # bụng + cơ chéo: trước và hai bên, trên nếp bẹn
    inguinal = 0.93 + 1.0 * xa
    put(torso & front & (z > inguinal) & (z < chest_lo), 'core')
    put(torso & side & (z > 1.03) & (z < 1.25), 'core')
    # mông: hình bầu dục; hông ngoài (cơ mông nhỡ/căng mạc đùi): bầu dục nhỏ bên hông
    hipzone = (torso | upleg) & (z > 0.78)
    put(hipzone & (n[:, 0] > 0.4) & (ny > -0.45) & (ny < 0.3) & ell(0.165, 0.985, 0.08, 0.075), 'abductors')
    put(hipzone & (ny > 0.05) & ell(0.088, 0.935, 0.085, 0.105) & (xa > 0.01), 'glutes')

    if upleg.any():
        t, th = _limb(p, *B['LeftUpLeg'])
        put(upleg & (th > -45) & (th < 108) & (t > 0.08) & (t < 0.93) & (z < inguinal - 0.01), 'quads')
        put(upleg & (th > -85) & (th <= -45) & (t > 0.62) & (t < 0.93), 'quads')  # cơ đùi trong hình giọt nước
        put(upleg & (th > -140) & (th <= -45) & (t > 0.05) & (t <= 0.66) & (z < inguinal - 0.01), 'adductors')
        put(upleg & ((th >= 112) | (th <= -140)) & (t > 0.1) & (t < 0.9), 'hamstrings')
    if leg.any():
        t, th = _limb(p, *B['LeftLeg'])
        # bắp chân: 2 đầu cơ, thuôn xuống giữa cẳng chân
        put(leg & (np.abs(th) >= 92) & (t > 0.05) & (t < 0.66 - 0.22 * (180 - np.abs(th)) / 88), 'calves')
    if arm.any():
        t, th = _limb(p, *B['LeftArm'])
        put(arm & (t > 0.36) & (t < 0.90) & (th > -75) & (th < 55), 'biceps')
        put(arm & (t > 0.32) & (t < 0.92) & ((th > 115) | (th < -105)), 'triceps')
    if fore.any():
        t, th = _limb(p, *B['LeftForeArm'])
        put(fore & (t < 0.72), 'forearms')
    return out


def bake(h, rig, png_path, preview_path=None):
    import bpy
    me = h.data
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vn = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('normal', vn)
    vn = vn.reshape(-1, 3)
    uvl = me.uv_layers.active.data
    uv = np.empty(len(uvl) * 2)
    uvl.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    # xương chính của từng mặt
    gname = {g.index: g.name.replace(P, '') for g in h.vertex_groups if g.name.startswith(P)}
    vbone = []
    for v in me.vertices:
        d = {}
        for g in v.groups:
            nm = gname.get(g.group)
            if nm:
                nm = nm.replace('Left', '').replace('Right', '')
                d[nm] = d.get(nm, 0) + g.weight
        vbone.append(d)
    poly_bone = []
    for poly in me.polygons:
        tot = {}
        for vi in poly.vertices:
            for k, w in vbone[vi].items():
                tot[k] = tot.get(k, 0) + w
        poly_bone.append(max(tot, key=tot.get) if tot else '')

    ids = -np.ones((SIZE, SIZE), dtype=np.int16)
    samples_p, samples_n, samples_b, samples_ij = [], [], [], []
    for tri in me.loop_triangles:
        tuv = uv[list(tri.loops)] * SIZE
        x0, y0 = np.floor(tuv.min(0)).astype(int)
        x1, y1 = np.ceil(tuv.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, SIZE)), np.arange(max(y0, 0), min(y1, SIZE)))
        if not xs.size:
            continue
        q = np.c_[xs.ravel() + 0.5, ys.ravel() + 0.5]
        a, b, c = tuv
        m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
        if abs(np.linalg.det(m)) < 1e-12:
            continue
        l12 = np.linalg.solve(m, (q - a).T).T
        w = np.c_[1 - l12.sum(1), l12]
        inside = (w >= -1e-4).all(1)
        if not inside.any():
            continue
        w = w[inside]
        vi = list(tri.vertices)
        samples_p.append(w @ co[vi])
        samples_n.append(w @ vn[vi])
        samples_b.append(np.full(len(w), poly_bone[tri.polygon_index], dtype=object))
        samples_ij.append(q[inside].astype(int))
    p = np.concatenate(samples_p)
    nrm = np.concatenate(samples_n)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
    side = np.where(p[:, 0] >= 0, 1.0, -1.0)
    p[:, 0] *= side
    nrm[:, 0] *= side
    res = classify(p, nrm, np.concatenate(samples_b).astype(str), _bones(rig))
    ij = np.concatenate(samples_ij)
    ids[ij[:, 1], ij[:, 0]] = res
    # độ sâu trong vùng cơ (khoảng cách 3D tới mép vùng) → app tô đậm ở giữa, nhạt dần ra mép
    depth = np.zeros((SIZE, SIZE), dtype=np.float32)
    dv = np.zeros(len(res), dtype=np.float32)
    from mathutils.kdtree import KDTree
    for r in np.unique(res):
        if r == 0:
            continue
        inside = np.nonzero(res == r)[0]
        other = np.nonzero(res != r)[0][::4]
        kd = KDTree(len(other))
        for k, i in enumerate(other):
            kd.insert(p[i], k)
        kd.balance()
        for i in inside:
            dv[i] = kd.find(p[i])[2]
    depth[ij[:, 1], ij[:, 0]] = np.clip(dv / FADE, 0, 1)
    # loang ra ô trống quanh mép đảo UV để không lộ đường nối
    for _ in range(4):
        empty = ids < 0
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            nb = np.roll(ids, (dy, dx), (0, 1))
            fill = empty & (nb >= 0)
            ids[fill] = nb[fill]
            depth[fill] = np.roll(depth, (dy, dx), (0, 1))[fill]
            empty &= ~fill
    ids[ids < 0] = 0
    print('MASK', {MUSCLE_IDS[i - 1] if i else 'skin': int((ids == i).sum()) for i in range(len(MUSCLE_IDS) + 1)})

    def save(path, rgb):
        img = bpy.data.images.new('mask', SIZE, SIZE, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        px = np.ones((SIZE, SIZE, 4), dtype=np.float32)
        px[:, :, :3] = rgb
        img.pixels.foreach_set(px.ravel())
        img.filepath_raw = str(path)
        img.file_format = 'PNG'
        img.save()
        return img

    rgb = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    rgb[:, :, 0] = (ids * 16) / 255.0  # đỏ = id × 16
    rgb[:, :, 1] = np.round(depth * 255) / 255.0  # xanh lá = độ sâu 0..1
    save(png_path, rgb)
    print('MASK SAVED', png_path)
    if preview_path:
        import colorsys
        pal = np.array([(0.75, 0.75, 0.75)] + [colorsys.hsv_to_rgb((i * 0.618) % 1, 0.8, 0.95)
                                                 for i in range(len(MUSCLE_IDS))])
        return save(preview_path, pal[ids])
