// @ts-nocheck — mã vẽ thuần (hình học + chuỗi SVG), không dùng React; kiểu dữ liệu nằm ở 4 hàm export cuối file.
// Người 2D minh hoạ bài tập: 1 người dùng chung cho mọi bài, nhìn ngang (quay mặt sang phải) hoặc nhìn trước.
// Mỗi bài chỉ khai báo góc khớp ở 2 tư thế (EX bên dưới); máy tự chuyển động mượt giữa 2 tư thế.
// Cơ chính tô đỏ (var(--main)), cơ phụ tô cam (var(--sub)), đậm giữa nhạt mép. Bản thử gốc: private/demo-2d/index.html.
// Thêm bài: thêm 1 mục vào EX + 1 dòng vào KEY (id trong exercises.ts).

// ---- Người 2D nhìn ngang, quay mặt sang phải. Mọi bài dùng chung số đo này. ----
const BODY = { shin:44, thigh:45, torso:50, upper:29, fore:25, head:11, neck:13 };
const W = { shin:[5.2,7.2], thigh:[8.2,10.5], torso:[12,13.5], upper:[5.6,4.8], fore:[4.6,3.6] }; // bán kính đầu dưới/đầu trên
const C = { skin:'#d4d5db', skinBack:'#8d8e96', shade:'#bfc0c7', iron:'#55555c', ironHi:'#7a7a82', line:'#55565e', shadeDark:'#8b8c95' };

const rad = d => d * Math.PI / 180;
const up   = (p, L, a) => [p[0] + L*Math.sin(rad(a)), p[1] - L*Math.cos(rad(a))]; // góc tính từ phương thẳng đứng lên, + = nghiêng ra trước
const down = (p, L, a) => [p[0] + L*Math.sin(rad(a)), p[1] + L*Math.cos(rad(a))]; // góc tính từ phương thẳng đứng xuống, + = ra trước
const lerp = (a, b, t) => a + (b - a) * t;
const mix  = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];

// Tính vị trí khớp từ góc. Gốc = cổ chân (bàn chân luôn đứng yên trên sàn).
function solve(p, ankle) {
  const K = up(ankle, BODY.shin, p.shin);
  const H = up(K, BODY.thigh, p.thigh);
  const S = up(H, BODY.torso, p.torso);
  const N = up(S, BODY.neck, p.torso * 0.5 + (p.head || 0));
  const Hd = up(N, 8.5, p.torso * 0.4 + (p.head || 0));
  const E = down(S, BODY.upper, p.torso + p.upper);
  const Wr = down(E, BODY.fore, p.torso + p.fore);
  return { A: ankle, K, H, S, N, Hd, E, Wr };
}

// Khúc tay/chân thuôn: 2 hình tròn + hình thang nối tiếp tuyến
function capsule(a, b, ra, rb, fill, extra = '') {
  const dx = b[0]-a[0], dy = b[1]-a[1], L = Math.hypot(dx, dy) || 1;
  const nx = -dy/L, ny = dx/L;
  const k = (ra - rb) / L, c = Math.sqrt(Math.max(0, 1 - k*k)); // góc tiếp tuyến khi 2 đầu khác cỡ
  const ux = dx/L, uy = dy/L;
  const pa1 = [a[0] + ra*(nx*c - ux*k), a[1] + ra*(ny*c - uy*k)];
  const pa2 = [a[0] - ra*(nx*c + ux*k), a[1] - ra*(ny*c + uy*k)];
  const pb1 = [b[0] + rb*(nx*c - ux*k), b[1] + rb*(ny*c - uy*k)];
  const pb2 = [b[0] - rb*(nx*c + ux*k), b[1] - rb*(ny*c + uy*k)];
  const f = n => n.toFixed(2);
  return `<polygon points="${f(pa1[0])},${f(pa1[1])} ${f(pb1[0])},${f(pb1[1])} ${f(pb2[0])},${f(pb2[1])} ${f(pa2[0])},${f(pa2[1])}" fill="${fill}" ${extra}/>`
       + circle(a, ra, fill, extra) + circle(b, rb, fill, extra);
}
const circle = (p, r, fill, extra = '') => `<circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${r}" fill="${fill}" ${extra}/>`;

// Hướng "mặt trước" của 1 khúc (vuông góc, phía bụng/phía trước)
function front(a, b, sign = 1) { const dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy)||1; return [sign*-dy/L, sign*dx/L]; }
const off = (p, n, d) => [p[0] + n[0]*d, p[1] + n[1]*d];

// ---- Dáng cơ: mỗi khúc tay/chân = đường viền cong theo "hồ sơ độ dày" phía trước và phía sau ----
// Hồ sơ: [[t, độ dày]]: t = vị trí dọc khúc (0 = đầu a, 1 = đầu b), độ dày tính từ trục giữa.
const PROFILE = {
  thigh: { // gối → hông
    f: [[-0.1,0],[0,5.6],[0.14,7.4],[0.42,9.8],[0.72,9.6],[1,8.6],[1.12,0]],      // đùi trước phồng giữa
    b: [[-0.1,0],[0,5.4],[0.22,7.8],[0.55,9.4],[0.85,10],[1.1,0]] },              // đùi sau
  shin: { // cổ chân → gối
    f: [[-0.06,0],[0,3.4],[0.35,4],[0.75,4.8],[1,5.6],[1.1,0]],
    b: [[-0.06,0],[0,3.2],[0.28,4.4],[0.58,8],[0.8,7.6],[1,5.6],[1.1,0]] },       // bắp chân
  torso: { // hông → vai
    f: [[-0.14,0],[0,10.5],[0.3,10.2],[0.52,10.8],[0.74,14.4],[0.9,13],[1.02,8],[1.12,0]],  // bụng → ngực
    b: [[-0.14,0],[0,12.5],[0.1,14],[0.28,10.4],[0.48,9.6],[0.78,12.6],[0.97,11.5],[1.1,0]] }, // mông → lưng dưới → lưng trên
  upper: { // vai → khuỷu
    f: [[-0.2,0],[-0.06,7.6],[0.14,7.8],[0.34,6.2],[0.6,7.6],[0.86,5.6],[1,4.8],[1.1,0]],   // vai trước + bắp tay
    b: [[-0.2,0],[-0.06,8],[0.18,8],[0.4,7.4],[0.72,5.6],[1,4.8],[1.1,0]] },          // vai sau + tay sau
  fore: { // khuỷu → cổ tay
    f: [[-0.1,0],[0,4.5],[0.24,5.8],[0.6,4.2],[1,3.1],[1.12,0]],
    b: [[-0.1,0],[0,4.5],[0.2,5.2],[0.6,3.9],[1,2.9],[1.12,0]] },
  neck: { // gốc cổ → đầu
    f: [[0,6],[0.5,4.6],[1,4.6],[1.2,0]],
    b: [[0,8],[0.35,6.2],[0.7,5.2],[1,5.2],[1.2,0]] },                            // cơ cầu vai dốc xuống
};

function sampleProfile(pts, t) { // nội suy mượt (smoothstep) giữa các điểm hồ sơ
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) {
    const [t0, w0] = pts[i-1], [t1, w1] = pts[i], u = (t - t0) / (t1 - t0 || 1), s = u*u*(3-2*u);
    return w0 + (w1 - w0) * s;
  }
  return pts[pts.length-1][1];
}

// Đường cong khép kín đi qua các điểm (Catmull-Rom → Bezier)
function smoothPath(P) {
  const n = P.length, f = v => v.toFixed(2);
  let d = `M${f(P[0][0])},${f(P[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i-1+n)%n], p1 = P[i], p2 = P[(i+1)%n], p3 = P[(i+2)%n];
    const c1 = [p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6];
    const c2 = [p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + 'Z';
}

// Vẽ 1 khúc theo hồ sơ. sign: phía "trước" của khúc (xem front()).
function limb(a, b, prof, fill, sign = 1, scale = 1) {
  const dx = b[0]-a[0], dy = b[1]-a[1], L = Math.hypot(dx, dy) || 1, u = [dx/L, dy/L];
  const n = [sign * -u[1], sign * u[0]];
  const pf = prof.f.filter(p => p[1] > 0), pb = prof.b.filter(p => p[1] > 0);
  const t0 = Math.max(pf[0][0], pb[0][0]), t1 = Math.min(pf[pf.length-1][0], pb[pb.length-1][0]), N = 22;
  const grid = Array.from({ length: N + 1 }, (_, i) => t0 + (t1 - t0) * i / N);
  const at = (t, w) => [a[0] + u[0]*t*L + n[0]*w, a[1] + u[1]*t*L + n[1]*w];
  const wf = t => sampleProfile(pf, t) * scale, wb = t => sampleProfile(pb, t) * scale;
  // đầu tròn: nửa vòng nối mép trước và mép sau
  const cap = (t, dir) => {
    const f = wf(t), b = wb(t), r = (f + b) / 2, c = (f - b) / 2, pts = [];
    for (let i = 1; i < 6; i++) { const ang = Math.PI * i / 6; pts.push(at(t + dir * Math.sin(ang) * r / L, c + Math.cos(ang) * r)); }
    return pts;
  };
  const P = [
    ...grid.map(t => at(t, wf(t))),
    ...cap(t1, 1),
    ...grid.slice().reverse().map(t => at(t, -wb(t))),
    ...cap(t0, -1).reverse(),
  ];
  return `<path d="${smoothPath(P)}" fill="${fill}"/>`;
}

function head(j, fill) {
  const ax = [j.Hd[0]-j.N[0], j.Hd[1]-j.N[1]], L = Math.hypot(...ax) || 1, u = [ax[0]/L, ax[1]/L], n = [-u[1], u[0]]; // n = phía mặt
  const ang = Math.atan2(u[1], u[0]) * 180 / Math.PI + 90;
  const at = (fw, upv) => [j.Hd[0] + n[0]*fw + u[0]*upv, j.Hd[1] + n[1]*fw + u[1]*upv];
  const jaw = at(3.2, -6.5), chin = at(6.8, -7.6), nose = at(9.6, -0.6);
  return `<ellipse cx="${j.Hd[0].toFixed(2)}" cy="${j.Hd[1].toFixed(2)}" rx="9.4" ry="10.6" transform="rotate(${ang.toFixed(1)} ${j.Hd[0].toFixed(2)} ${j.Hd[1].toFixed(2)})" fill="${fill}"/>`
       + circle(jaw, 6.4, fill) + circle(chin, 3, fill) + circle(nose, 2, fill);
}

function foot(A, fill) {
  const f = n => n.toFixed(2);
  return `<path d="M${f(A[0]-6.5)},${f(A[1]+5)} C${f(A[0]-8)},${f(A[1]-2)} ${f(A[0]-4)},${f(A[1]-5)} ${f(A[0]+1)},${f(A[1]-4.5)} C${f(A[0]+6)},${f(A[1]-3)} ${f(A[0]+12)},${f(A[1]-1)} ${f(A[0]+17)},${f(A[1]+0.5)} C${f(A[0]+21)},${f(A[1]+1.5)} ${f(A[0]+21.5)},${f(A[1]+4)} ${f(A[0]+19.5)},${f(A[1]+5)} Z" fill="${fill}"/>`;
}
const fist = (W, fill, r = 4.2) => circle(W, r, fill);

// Vẽ cả người theo lớp: thân → chân → tay. Mỗi lớp có viền mảnh, sáng/tối cho ra khối, cơ tô trong đúng lớp đó.
function drawBody(j, jb, muscles, id) {
  const has = p => muscles.filter(m => m.part === p);
  const col = k => k === 'main' ? 'var(--main)' : 'var(--sub)';
  let out = '';
  // Tay/chân phía xa (tối hơn, vẽ trước)
  out += limb(jb.K, jb.H, PROFILE.thigh, C.skinBack) + limb(jb.A, jb.K, PROFILE.shin, C.skinBack) + foot(jb.A, C.skinBack);
  out += limb(jb.S, jb.E, PROFILE.upper, C.skinBack, -1, .95) + limb(jb.E, jb.Wr, PROFILE.fore, C.skinBack, -1, .95) + fist(jb.Wr, C.skinBack, 3.9);

  const fwd = front(j.H, j.S), back = front(j.H, j.S, -1);
  const neckBase = off(mix(j.H, j.S, .9), back, 0.5);
  const tAt = (t) => mix(j.H, j.S, t);
  const layers = [
    { name: 'torso',
      shapes: (f) => limb(j.H, j.S, PROFILE.torso, f) + limb(neckBase, j.N, PROFILE.neck, f) + head(j, f),
      light: () => limbLight(j.H, j.S, 1, 12, 9),
      mus: () => {
        let m = '';
        for (const x of has('glutes')) m += circle(off(tAt(.1), back, 9), 8, col(x.kind));
        for (const x of has('abs')) m += capsule(off(tAt(.16), fwd, 8.5), off(tAt(.6), fwd, 8.5), 3.4, 4, col(x.kind));
        return m;
      } },
    { name: 'leg',
      shapes: (f) => limb(j.K, j.H, PROFILE.thigh, f) + limb(j.A, j.K, PROFILE.shin, f) + foot(j.A, f),
      light: () => limbLight(j.K, j.H, 1, 7, 7) + limbLight(j.A, j.K, 1, 3.5, 6),
      mus: () => {
        let m = '';
        for (const x of has('quads')) { const n = front(j.K, j.H); m += capsule(off(mix(j.K, j.H, .14), n, 5), off(mix(j.K, j.H, .78), n, 5.5), 4.5, 6, col(x.kind)); }
        for (const x of has('hams'))  { const n = front(j.K, j.H, -1); m += capsule(off(mix(j.K, j.H, .22), n, 5.5), off(mix(j.K, j.H, .8), n, 6.5), 3.4, 4.4, col(x.kind)); }
        return m;
      } },
    { name: 'arm',
      shapes: (f) => limb(j.S, j.E, PROFILE.upper, f, -1) + limb(j.E, j.Wr, PROFILE.fore, f, -1) + fist(j.Wr, f),
      light: () => limbLight(j.S, j.E, -1, 5, 5) + limbLight(j.E, j.Wr, -1, 3.6, 3.6),
      mus: () => {
        let m = '';
        for (const x of has('biceps')) { const n = front(j.S, j.E, -1); m += capsule(off(mix(j.S, j.E, .84), n, 2.6), off(mix(j.S, j.E, .3), n, 3), 3, 4.2, col(x.kind)); }
        for (const x of has('fore'))   { const n = front(j.E, j.Wr, -1); m += capsule(off(mix(j.E, j.Wr, .1), n, 2.2), off(mix(j.E, j.Wr, .55), n, 1.6), 3.4, 2.4, col(x.kind)); }
        return m;
      } },
  ];
  let defs = '';
  for (const L of layers) {
    const cid = `${id}-${L.name}`;
    defs += `<clipPath id="${cid}">${L.shapes('#000').replace(/ fill="[^"]*"/g, '')}</clipPath>`;
    out += `<g stroke="${C.line}" stroke-width="2.2" stroke-linejoin="round">${L.shapes(C.line)}</g>`; // viền
    out += L.shapes(C.skin);
    out += `<g clip-path="url(#${cid})"><g filter="url(#${id}-soft)">${L.light()}</g>`;
    const m = L.mus();
    if (m) out += `<g filter="url(#${id}-soft)" opacity=".9">${m}</g>`;
    out += `</g>`;
  }
  return { defs, out };
}

// Sáng phía trước-trên, tối phía sau → có khối tròn
function limbLight(a, b, sign, wf, wb) {
  const nf = front(a, b, sign), nb = front(a, b, -sign);
  return capsule(off(mix(a, b, .08), nb, wb * 1.05), off(mix(a, b, .92), nb, wb * 1.05), 2.6, 2.6, C.shadeDark, 'opacity=".55"')
       + capsule(off(mix(a, b, .15), nf, wf * .45), off(mix(a, b, .85), nf, wf * .45), 1.8, 1.8, '#ffffff', 'opacity=".55"');
}

function dumbbellSide(p, r = 8) { // tạ đơn nhìn ngang trục: thấy mặt đĩa tròn
  return circle(p, r, C.iron) + circle(p, r - 2.6, C.ironHi, 'opacity=".35"') + circle(p, 2.2, '#2a2a2e');
}
function dumbbellUpright(top, tilt) { // tạ đơn dựng đứng, ôm đầu trên trước ngực (goblet)
  const L = 22, b = down(top, L, tilt);
  const plate = (c) => `<g transform="translate(${c[0].toFixed(2)},${c[1].toFixed(2)}) rotate(${-tilt})"><rect x="-9" y="-3.5" width="18" height="7" rx="2.5" fill="${C.iron}"/><rect x="-9" y="-3.5" width="18" height="2.4" rx="1.2" fill="${C.ironHi}" opacity=".5"/></g>`;
  return capsule(top, b, 2.2, 2.2, '#3a3a40') + plate(top) + plate(b);
}


// ================= NGƯỜI NHÌN TRƯỚC (cùng số đo, cùng màu, cùng cách vẽ) =================
// Góc tay: tính từ phương thẳng đứng xuống, + = dang ra ngoài. side = -1 (bên trái màn hình) / +1 (bên phải).
const FRONT = { cx: 100, ankleY: 182, ankleX: 7.5, kneeX: 7.5, hipX: 9.5, shoulderX: 20, shoulderDrop: 4 };
const PF = { // hồ sơ độ dày nhìn trước: f = phía ngoài, b = phía trong
  thigh: { f: [[-0.08,0],[0,8.6],[0.3,9.8],[0.68,8.2],[1,5.8],[1.1,0]], b: [[-0.08,0],[0,7.6],[0.16,8.4],[0.5,6.6],[0.86,5.4],[1,5.2],[1.1,0]] },
  shin:  { f: [[-0.08,0],[0,5.4],[0.28,7],[0.7,4.6],[1,3.2],[1.08,0]], b: [[-0.08,0],[0,5.2],[0.3,6.4],[0.7,4.3],[1,3],[1.08,0]] },
  torso: { // hông → vai (hai bên bằng nhau)
    f: [[-0.12,5],[-0.04,12],[0.06,15],[0.24,14.2],[0.46,12.6],[0.72,15.6],[0.9,17.4],[1,15.5]],
    b: [[-0.12,5],[-0.04,12],[0.06,15],[0.24,14.2],[0.46,12.6],[0.72,15.6],[0.9,17.4],[1,15.5]] },
  upper: { f: [[-0.16,0],[-0.04,7.4],[0.12,8.4],[0.36,6.6],[0.62,6.2],[1,4.8],[1.1,0]], b: [[-0.04,0],[0.06,5],[0.4,5.8],[0.7,5.6],[1,4.6],[1.1,0]] },
  fore:  { f: [[-0.1,0],[0,4.6],[0.24,5.6],[0.6,4.2],[1,3.1],[1.12,0]], b: [[-0.1,0],[0,4.4],[0.24,5.2],[0.6,4],[1,3],[1.12,0]] },
  neck:  { f: [[0,5.6],[0.5,5],[1,5],[1.15,0]], b: [[0,5.6],[0.5,5],[1,5],[1.15,0]] },
};

function solveFront(p) {
  const { cx, ankleY } = FRONT;
  const side = s => {
    const A = [cx + s*FRONT.ankleX, ankleY], K = [cx + s*FRONT.kneeX, ankleY - BODY.shin], H = [cx + s*FRONT.hipX, K[1] - BODY.thigh];
    const S = [cx + s*FRONT.shoulderX, H[1] - BODY.torso + FRONT.shoulderDrop];
    const E = [S[0] + s*BODY.upper*Math.sin(rad(p.upper)), S[1] + BODY.upper*Math.cos(rad(p.upper))];
    const Wr = [E[0] + s*BODY.fore*Math.sin(rad(p.fore)), E[1] + BODY.fore*Math.cos(rad(p.fore))];
    return { A, K, H, S, E, Wr };
  };
  const L = side(-1), R = side(1);
  const pelvis = [cx, L.H[1] + 4], chestTop = [cx, L.S[1] + 6];
  const neckBase = [cx, L.S[1] + 2], N = [cx, neckBase[1] - BODY.neck - 1], Hd = [cx, N[1] - 8];
  return { L, R, pelvis, chestTop, neckBase, N, Hd };
}

function footFront(A, s, fill) {
  const f = n => n.toFixed(2), x = A[0], y = A[1];
  return `<path d="M${f(x - s*3.5)},${f(y - 3)} C${f(x - s*4.5)},${f(y + 3)} ${f(x - s*1)},${f(y + 6.5)} ${f(x + s*4)},${f(y + 6)} C${f(x + s*8)},${f(y + 5.5)} ${f(x + s*7)},${f(y)} ${f(x + s*3.5)},${f(y - 3)} Z" fill="${fill}"/>`;
}
function headFront(j, fill) {
  const c = j.Hd;
  return `<ellipse cx="${c[0]}" cy="${c[1].toFixed(2)}" rx="9.8" ry="11.2" fill="${fill}"/>`
       + `<ellipse cx="${c[0]}" cy="${(c[1] + 5).toFixed(2)}" rx="7.6" ry="7" fill="${fill}"/>`
       + circle([c[0] - 9, c[1] + 0.5], 2.2, fill) + circle([c[0] + 9, c[1] + 0.5], 2.2, fill);
}
function trapsFront(j, fill) { // cơ cầu vai: dốc từ cổ xuống vai
  const f = n => n.toFixed(2), L = j.L.S, R = j.R.S, n = [j.N[0], j.N[1] + 2];
  return `<path d="M${f(n[0]-4.6)},${f(n[1]+3)} C${f(n[0]-6)},${f(n[1]+8)} ${f(L[0]+6)},${f(L[1]-6)} ${f(L[0]-1)},${f(L[1]-2)} L${f(R[0]+1)},${f(R[1]-2)} C${f(R[0]-6)},${f(R[1]-6)} ${f(n[0]+6)},${f(n[1]+8)} ${f(n[0]+4.6)},${f(n[1]+3)} Z" fill="${fill}"/>`;
}

function drawFront(j, muscles, id) {
  const has = p => muscles.filter(m => m.part === p);
  const col = k => k === 'main' ? 'var(--main)' : 'var(--sub)';
  const sides = [[j.L, 1, -1], [j.R, -1, 1]]; // [khớp, sign cho limb (phía ngoài), hướng x]
  const tAt = t => mix(j.pelvis, j.chestTop, t);
  const layers = [
    { name: 'leg',
      shapes: f => sides.map(([s, sg, dir]) => limb(s.H, s.K, PF.thigh, f, sg) + limb(s.K, s.A, PF.shin, f, sg) + footFront(s.A, dir, f)).join(''),
      light: () => sides.map(([s, sg]) => limbLight(s.H, s.K, -sg, 5, 6) + limbLight(s.K, s.A, -sg, 3, 4)).join(''),
      mus: () => '' },
    { name: 'torso',
      shapes: f => limb(j.pelvis, j.chestTop, PF.torso, f) + trapsFront(j, f),
      light: () => capsule(tAt(.15), tAt(.85), 3, 3, '#ffffff', 'opacity=".35"')
                 + capsule(off(tAt(.1), [-1, 0], 14), off(tAt(.9), [-1, 0], 16), 3, 3, C.shadeDark, 'opacity=".5"')
                 + capsule(off(tAt(.1), [1, 0], 14), off(tAt(.9), [1, 0], 16), 3, 3, C.shadeDark, 'opacity=".5"'),
      lines: () => { // nét cơ ngực + bụng
        const f = n => n.toFixed(2), c = j.chestTop, y = c[1] - 4;
        let d = `M${f(c[0]-14)},${f(y+15)} Q${f(c[0]-7)},${f(y+19)} ${f(c[0])},${f(y+15)} Q${f(c[0]+7)},${f(y+19)} ${f(c[0]+14)},${f(y+15)}`; // dưới ngực
        d += ` M${f(c[0])},${f(y+8)} L${f(c[0])},${f(y+40)}`;                                                               // giữa bụng
        for (const k of [22, 28, 34]) d += ` M${f(c[0]-6.5)},${f(y+k)} Q${f(c[0]-3)},${f(y+k+1.2)} ${f(c[0])},${f(y+k)} Q${f(c[0]+3)},${f(y+k+1.2)} ${f(c[0]+6.5)},${f(y+k)}`;
        return `<path d="${d}" fill="none" stroke="${C.shadeDark}" stroke-width=".9" stroke-linecap="round" opacity=".7"/>`;
      },
      mus: () => {
        let m = '';
        for (const x of has('traps')) for (const s of [-1, 1]) m += capsule([j.N[0] + s*5, j.N[1] + 6], [j.N[0] + s*13, j.L.S[1] - 2], 3, 3.4, col(x.kind));
        return m;
      } },
    { name: 'head',
      shapes: f => limb(j.neckBase, j.N, PF.neck, f) + headFront(j, f),
      light: () => capsule([j.N[0] - 4, j.neckBase[1]], [j.N[0] - 4, j.N[1]], 1.6, 1.6, C.shadeDark, 'opacity=".5"'),
      mus: () => '' },
    { name: 'arm',
      shapes: f => sides.map(([s, sg]) => limb(s.S, s.E, PF.upper, f, sg) + limb(s.E, s.Wr, PF.fore, f, sg) + fist(s.Wr, f)).join(''),
      light: () => sides.map(([s, sg]) => limbLight(s.S, s.E, -sg, 4, 5) + limbLight(s.E, s.Wr, -sg, 3, 3.5)).join(''),
      mus: () => {
        let m = '';
        for (const x of has('sideDelt')) for (const [s, sg] of sides) { const n = front(s.S, s.E, sg); m += capsule(off(mix(s.S, s.E, .02), n, 4.2), off(mix(s.S, s.E, .3), n, 3.6), 5, 3.8, col(x.kind)); }
        for (const x of has('frontDelt')) for (const [s, sg] of sides) { m += capsule(off(mix(s.S, s.E, .05), front(s.S, s.E, -sg), 1), off(mix(s.S, s.E, .2), front(s.S, s.E, -sg), 1), 3.6, 3, col(x.kind)); }
        return m;
      } },
  ];
  let defs = '', out = '';
  for (const L of layers) {
    const cid = `${id}-${L.name}`;
    defs += `<clipPath id="${cid}">${L.shapes('#000').replace(/ fill="[^"]*"/g, '')}</clipPath>`;
    out += `<g stroke="${C.line}" stroke-width="2.2" stroke-linejoin="round">${L.shapes(C.line)}</g>`;
    out += L.shapes(C.skin);
    out += `<g clip-path="url(#${cid})"><g filter="url(#${id}-soft)">${L.light()}</g>`;
    if (L.lines) out += L.lines();
    const m = L.mus();
    if (m) out += `<g filter="url(#${id}-soft)" opacity=".9">${m}</g>`;
    out += `</g>`;
  }
  return { defs, out };
}

// ---- Bài tập: chỉ cần khai báo các tư thế ----
const EX = {
  goblet: {
    ankle: [100, 182], dur: 3.2, hold: [0.25, 0.12],
    poses: [
      { shin: 0,  thigh: 0,   torso: 4,  upper: 14, fore: 168, head: -2 },
      { shin: 36, thigh: -86, torso: 36, upper: 12, fore: 170, head: -14 },
    ],
    muscles: [{ part:'abs', kind:'sub' }, { part:'quads', kind:'main' }, { part:'glutes', kind:'main' }],
    props: (j) => dumbbellUpright(off(j.Wr, [0, -1], 4), 4),
    propsFront: true,
  },
  curl: {
    ankle: [92, 182], dur: 2.6, hold: [0.18, 0.12],
    poses: [
      { shin: 0, thigh: 0, torso: 2, upper: 4, fore: 6,   head: 0 },
      { shin: 0, thigh: 0, torso: 1, upper: 0, fore: 142, head: 0 },
    ],
    muscles: [{ part:'fore', kind:'sub' }, { part:'biceps', kind:'main' }],
    props: (j) => dumbbellSide(j.Wr),
    propsBack: (jb) => dumbbellSide(jb.Wr, 7.5),
  },
  raise: {
    view: 'front', dur: 3, hold: [0.2, 0.12],
    poses: [
      { upper: 9,  fore: 5 },
      { upper: 88, fore: 80 },
    ],
    muscles: [{ part:'traps', kind:'sub' }, { part:'frontDelt', kind:'sub' }, { part:'sideDelt', kind:'main' }],
    props: (j) => dumbbellSide(j.L.Wr, 7) + dumbbellSide(j.R.Wr, 7),
  },
};

const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
function phase(t, ex) { // 0 → 1 → 0 có nghỉ ở 2 đầu
  const [h0, h1] = ex.hold, x = (t % ex.dur) / ex.dur, move = (1 - h0 - h1) / 2;
  if (x < h0) return 0;
  if (x < h0 + move) return ease((x - h0) / move);
  if (x < h0 + move + h1) return 1;
  return 1 - ease((x - h0 - move - h1) / move);
}

export function figureFrame(exId: string, t: number, uid: string): string {
  const id = uid;
  const ex = EX[KEY[exId]], k = phase(t, ex);
  const p = {}; for (const key in ex.poses[0]) p[key] = lerp(ex.poses[0][key], ex.poses[1][key], k);
  const soft = `<filter id="${id}-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>`;
  const floor = (cx, w) => `<ellipse cx="${cx.toFixed(1)}" cy="188" rx="${w.toFixed(1)}" ry="4" fill="#000" opacity=".35"/><line x1="20" y1="188" x2="180" y2="188" stroke="#3a3a40" stroke-width="1"/>`;
  if (ex.view === 'front') {
    const j = solveFront(p), d = drawFront(j, ex.muscles, id);
    return `<defs>${d.defs}${soft}</defs>${floor(100, 26)}${d.out}${ex.props ? ex.props(j) : ''}`;
  }
  const j = solve(p, ex.ankle);
  const jb = solve(p, [ex.ankle[0] - 4, ex.ankle[1] - 1.5]);
  const d = drawBody(j, jb, ex.muscles, id);
  return `<defs>${d.defs}${soft}</defs>${floor(j.A[0] + 6, 30 + Math.abs(j.H[0] - j.A[0]) * .6)}${ex.propsBack ? ex.propsBack(jb) : ''}${d.out}${ex.props ? ex.props(j) : ''}`;
}

/** id bài trong app → bài vẽ 2D */
const KEY = { goblet_squat: 'goblet', biceps_curl: 'curl', lateral_raise: 'raise' };
export const hasFigure = (exId: string): boolean => exId in KEY;
/** Thời gian 1 lần lặp (giây) */
export const figureDuration = (exId: string): number => EX[KEY[exId]].dur;
/** Thời điểm ở tư thế cuối (để chụp ảnh tĩnh / khi tắt chuyển động) */
export const figurePeakTime = (exId: string): number => { const ex = EX[KEY[exId]]; return ex.dur * (ex.hold[0] + (1 - ex.hold[0] - ex.hold[1]) / 2 + 0.01); };
