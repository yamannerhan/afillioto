/* AFİLLİOTO – Prosedürel spor sedan modeli
   Bu dosya assets/models/afillioto-car.glb dosyasını üretmek için kullanılır (tools/export-car.html).
   Ölçüler metre cinsindendir. Araç +X yönüne bakar, Y yukarı, Z genişlik. */
export function buildCar(THREE) {
  const car = new THREE.Group();
  car.name = 'AFILLIOTO_Car';

  /* ---------- Malzemeler ---------- */
  const M = {
    paint: new THREE.MeshPhysicalMaterial({ name: 'paint', color: 0x07090d, metalness: 0.55, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 }),
    glass: new THREE.MeshPhysicalMaterial({ name: 'glass', color: 0x1b2a3d, metalness: 0.9, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.0 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'chrome', color: 0xdfe6ee, metalness: 1, roughness: 0.12 }),
    darkChrome: new THREE.MeshStandardMaterial({ name: 'darkChrome', color: 0x2a3038, metalness: 1, roughness: 0.25 }),
    trim: new THREE.MeshStandardMaterial({ name: 'trim', color: 0x050608, metalness: 0.3, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ name: 'rubber', color: 0x0b0b0c, metalness: 0, roughness: 0.85 }),
    rim: new THREE.MeshStandardMaterial({ name: 'rim', color: 0x15181d, metalness: 0.9, roughness: 0.22 }),
    caliper: new THREE.MeshStandardMaterial({ name: 'caliper', color: 0xd11a1a, metalness: 0.3, roughness: 0.35 }),
    disc: new THREE.MeshStandardMaterial({ name: 'disc', color: 0x6b7078, metalness: 0.9, roughness: 0.35 }),
    headlight: new THREE.MeshStandardMaterial({ name: 'headlight', color: 0x9fe8ff, emissive: 0x3cc8ff, emissiveIntensity: 6, roughness: 0.2 }),
    lensInner: new THREE.MeshStandardMaterial({ name: 'lensInner', color: 0x0d1622, metalness: 0.8, roughness: 0.1 }),
    taillight: new THREE.MeshStandardMaterial({ name: 'taillight', color: 0xff2a2a, emissive: 0xff1010, emissiveIntensity: 5, roughness: 0.3 }),
    grille: new THREE.MeshStandardMaterial({ name: 'grille', color: 0x030405, metalness: 0.6, roughness: 0.4 })
  };

  /* ---------- Yardımcılar ---------- */
  const L = 4.72, HALF = L / 2;
  // Catmull-Rom ile pürüzsüz profil eğrisi
  function curve(keys) {
    return x => {
      if (x <= keys[0][0]) return keys[0][1];
      if (x >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
      let i = 0; while (x > keys[i + 1][0]) i++;
      const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
      const t = (x - p1[0]) / (p2[0] - p1[0]);
      const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]);
      const m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
    };
  }
  const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

  /* Kesit taramalı yüzey: her x için süperelips kesit */
  function loft({ x0, x1, nx = 180, nr = 72, top, bot, hw, n = 4, nTop, th0 = 0, th1 = Math.PI * 2, closed = true, cap = 0 }) {
    const pos = [], idx = [];
    const ring = closed ? nr : nr + 1;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      // uçlarda yoğunlaştır
      const s = 0.5 - 0.5 * Math.cos(Math.PI * u);
      const x = x0 + (x1 - x0) * s;
      let T = top(x), B = bot(x), W = hw(x);
      // burun/kuyruk yuvarlatma
      if (cap > 0) {
        const d = Math.min(x - x0, x1 - x);
        if (d < cap) { const k = Math.sqrt(Math.max(0, 1 - Math.pow(1 - d / cap, 2))); const cy = (T + B) / 2; T = cy + (T - cy) * k; B = cy + (B - cy) * k; W *= k; }
      }
      const cy = (T + B) / 2, hh = (T - B) / 2;
      for (let j = 0; j < ring; j++) {
        const th = th0 + (th1 - th0) * (j / nr);
        const c = Math.cos(th), sn = Math.sin(th);
        const ee = 2 / ((sn > 0 && nTop) ? nTop : n);
        pos.push(x, cy + hh * sp(sn, ee), W * sp(c, ee));
      }
    }
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < (closed ? nr : nr); j++) {
        const a = i * ring + j, b = i * ring + ((j + 1) % ring), c = (i + 1) * ring + j, d = (i + 1) * ring + ((j + 1) % ring);
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function add(geo, mat, name, pos, rot, scale) {
    const m = new THREE.Mesh(geo, mat); m.name = name;
    if (pos) m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    if (scale) m.scale.set(...scale);
    car.add(m); return m;
  }

  /* ---------- Gövde ---------- */
  const WB_F = 1.42, WB_R = -1.44, WR = 0.37, WY = 0.37; // aks konumları, teker yarıçapı
  const topBody = curve([[-HALF, 0.66], [-2.22, 0.93], [-1.98, 1.0], [-1.6, 0.99], [-0.9, 0.965], [0, 0.955], [0.8, 0.92], [1.45, 0.82], [2.0, 0.7], [HALF, 0.52]]);
  const hwBody = curve([[-HALF, 0.82], [-2.1, 0.9], [-1.4, 0.955], [0, 0.93], [1.3, 0.955], [1.95, 0.92], [HALF, 0.86]]);
  const arch = (x, xa) => { const R = WR + 0.035, d = x - xa; return Math.abs(d) < R ? WY + Math.sqrt(R * R - d * d) * 1.0 : 0; };
  const botBody = x => Math.max(0.2, arch(x, WB_F), arch(x, WB_R)) + (x > 1.95 ? (x - 1.95) * 0.35 : 0) + (x < -2.0 ? (-2.0 - x) * 0.5 : 0);
  add(loft({ x0: -HALF, x1: HALF, top: topBody, bot: botBody, hw: hwBody, n: 6, nTop: 4.2, cap: 0.12, nx: 220, nr: 84 }), M.paint, 'Body');

  // Kabin (cam) ve boyalı tavan
  const topCab = curve([[-1.72, 0.95], [-1.45, 1.13], [-1.05, 1.31], [-0.6, 1.375], [-0.1, 1.38], [0.3, 1.3], [0.62, 1.12], [0.92, 0.95]]);
  const hwCab = curve([[-1.72, 0.78], [-1.0, 0.83], [0, 0.84], [0.9, 0.8]]);
  add(loft({ x0: -1.72, x1: 0.92, top: topCab, bot: () => 0.86, hw: hwCab, n: 3.4, nTop: 2.8, nx: 140, nr: 64 }), M.glass, 'Glass');
  const topRoof = x => topCab(x) + 0.006;
  add(loft({ x0: -1.0, x1: 0.18, top: topRoof, bot: () => 0.86, hw: x => hwCab(x) * 1.004, n: 3.4, nTop: 2.8, nx: 60, nr: 64, th0: Math.PI * 0.2, th1: Math.PI * 0.8, closed: false }), M.paint, 'Roof');
  // Cam çevresi krom bandı
  for (const z of [-1, 1]) {
    const pts = []; for (let x = -1.65; x <= 0.86; x += 0.05) pts.push(new THREE.Vector3(x, 0.965 + (x > 0.6 ? -(x - 0.6) * 0.05 : 0), z * (hwBody(x) * 0.93)));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.008, 6, false), M.chrome, 'ChromeLine');
  }

  // omuz çizgisi (krom olmayan ince ışık yakalayan hat)
  for (const z of [-1, 1]) {
    const pts = []; for (let x = -2.1; x <= 1.95; x += 0.05) pts.push(new THREE.Vector3(x, 0.8 + (x > 1.3 ? -(x - 1.3) * 0.12 : 0), z * hwBody(x) * 1.0));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 100, 0.006, 6, false), M.paint, 'Shoulder');
  }

  /* ---------- Ön yüz ---------- */
  // Panamericana tarzı ızgara
  const grille = new THREE.Group(); grille.name = 'Grille';
  const gShape = new THREE.Shape(); const gw = 0.4, gh = 0.13;
  gShape.moveTo(-gw, -gh); gShape.lineTo(gw, -gh); gShape.quadraticCurveTo(gw + 0.06, 0, gw, gh); gShape.lineTo(-gw, gh); gShape.quadraticCurveTo(-gw - 0.06, 0, -gw, -gh);
  const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(gShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), M.grille);
  gm.rotation.y = Math.PI / 2; grille.add(gm);
  for (let i = -7; i <= 7; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, gh * 1.8, 0.012), M.chrome); s.position.set(0.062, 0, i * 0.054); grille.add(s); }
  const frame = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 48), M.chrome); frame.scale.set(gw + 0.035, gh * 1.08, 1); frame.rotation.y = Math.PI / 2; frame.position.x = 0.06; grille.add(frame);
  grille.position.set(HALF - 0.1, 0.43, 0); car.add(grille);
  // Logo yuvası
  add(new THREE.TorusGeometry(0.055, 0.008, 8, 32), M.chrome, 'Badge', [HALF - 0.02, 0.45, 0], [0, Math.PI / 2, 0]);
  // Farlar (LED bantlı)
  for (const z of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), M.lensInner); lens.scale.set(0.1, 0.06, 0.24); lens.position.set(HALF - 0.24, 0.6, z * 0.6); lens.rotation.y = z * 0.42; lens.name = 'HeadLens'; car.add(lens);
    const pts = []; for (let t = 0; t <= 1; t += 0.05) { const a = t; pts.push(new THREE.Vector3(HALF - 0.1 - a * 0.26, 0.585 + a * 0.04 + Math.sin(a * Math.PI) * 0.015, z * (0.4 + a * 0.4))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 8, false), M.headlight, 'HeadLED');
    for (let k = 0; k < 2; k++) add(new THREE.SphereGeometry(0.03, 16, 12), M.headlight, 'HeadProj', [HALF - 0.17 - k * 0.07, 0.6, z * (0.5 + k * 0.12)]);
  }
  // Tampon hava alıkları ve splitter
  for (const z of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.12, 0.3), M.grille, 'Intake', [HALF - 0.1, 0.36, z * 0.62], [0, z * 0.25, 0]);
  add(new THREE.BoxGeometry(0.1, 0.02, 1.45), M.trim, 'Splitter', [HALF - 0.16, 0.3, 0]);

  /* ---------- Arka ---------- */
  const tail = []; for (let t = -1; t <= 1.0001; t += 0.05) tail.push(new THREE.Vector3(-HALF + 0.07 + Math.pow(Math.abs(t), 3) * 0.2, 0.8 - Math.abs(t) * 0.02, t * 0.8));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tail), 80, 0.022, 8, false), M.taillight, 'TailLED');
  add(new THREE.BoxGeometry(0.14, 0.06, 1.3), M.trim, 'Diffuser', [-HALF + 0.16, 0.36, 0]);
  for (const z of [-0.5, -0.36, 0.36, 0.5]) add(new THREE.CylinderGeometry(0.038, 0.038, 0.12, 24, 1, true), M.chrome, 'Exhaust', [-HALF + 0.1, 0.37, z], [0, 0, Math.PI / 2]);
  add(new THREE.BoxGeometry(0.06, 0.02, 1.2), M.paint, 'Spoiler', [-2.05, 1.025, 0]);

  /* ---------- Yan detaylar ---------- */
  for (const z of [-1, 1]) {
    // ayna
    const mir = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), M.paint); mir.scale.set(0.11, 0.06, 0.09); mir.position.set(0.66, 1.03, z * 0.98); mir.name = 'Mirror'; car.add(mir);
    add(new THREE.BoxGeometry(0.06, 0.05, 0.1), M.trim, 'MirrorArm', [0.7, 0.99, z * 0.9]);
    // marşpiyel
    add(new THREE.BoxGeometry(2.0, 0.05, 0.05), M.trim, 'Skirt', [-0.01, 0.225, z * 0.92]);
    // kapı kolları
    for (const x of [0.1, -0.85]) add(new THREE.BoxGeometry(0.14, 0.018, 0.02), M.chrome, 'Handle', [x, 0.92, z * (hwBody(x) * 0.985)]);
    // kapı çizgisi
    add(new THREE.BoxGeometry(0.004, 0.5, 0.004), M.trim, 'DoorLine', [-0.45, 0.66, z * 0.955]);
    add(new THREE.BoxGeometry(0.004, 0.5, 0.004), M.trim, 'DoorLine', [0.62, 0.66, z * 0.955]);
  }

  /* ---------- Tekerlekler ---------- */
  function wheel(name) {
    const w = new THREE.Group(); w.name = name;
    // lastik: yuvarlatılmış dikdörtgen profil döndürme
    const prof = []; const r0 = 0.235, r1 = WR, wd = 0.13;
    for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12; prof.push(new THREE.Vector2(r1 - 0.035 + Math.cos(a) * 0.035, Math.sin(a) * wd)); }
    prof.unshift(new THREE.Vector2(r0, -wd)); prof.push(new THREE.Vector2(r0, wd));
    const tire = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), M.rubber); tire.rotation.x = Math.PI / 2; w.add(tire);
    // jant
    const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.005, r0 + 0.005, 0.2, 64, 1, true), M.rim); rimOuter.rotation.x = Math.PI / 2; w.add(rimOuter);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r0, 0.012, 8, 64), M.chrome); lip.position.z = 0.1; w.add(lip);
    const barrel = new THREE.Mesh(new THREE.CircleGeometry(r0, 48), M.trim); barrel.position.z = -0.05; w.add(barrel);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.026, r0 - 0.04, 0.03), M.rim);
      const a = i / 10 * Math.PI * 2; s.position.set(Math.cos(a) * (r0 / 2 + 0.01), Math.sin(a) * (r0 / 2 + 0.01), 0.085); s.rotation.z = a - Math.PI / 2;
      s.rotation.y = (i % 2 ? 0.12 : -0.12); w.add(s);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.04, 32), M.darkChrome); hub.rotation.x = Math.PI / 2; hub.position.z = 0.09; w.add(hub);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 48), M.disc); disc.rotation.x = Math.PI / 2; disc.position.z = 0.0; w.add(disc);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.05), M.caliper); cal.position.set(0.12, 0.1, 0.03); cal.rotation.z = -0.8; w.add(cal);
    return w;
  }
  const wheels = new THREE.Group(); wheels.name = 'Wheels';
  [[WB_F, 1], [WB_F, -1], [WB_R, 1], [WB_R, -1]].forEach(([x, z], i) => {
    const w = wheel('Wheel' + i); w.position.set(x, WY, z * 0.84);
    if (z < 0) w.rotation.y = Math.PI;
    wheels.add(w);
  });
  car.add(wheels);

  // Teker içi karanlık (çamurluk boşluğu)
  const well = new THREE.MeshStandardMaterial({ name: 'well', color: 0x020203, roughness: 0.9, side: THREE.DoubleSide });
  for (const x of [WB_F, WB_R]) add(new THREE.CylinderGeometry(WR + 0.07, WR + 0.07, 1.62, 40, 1, true, Math.PI / 2, Math.PI), well, 'WheelWell', [x, WY, 0], [Math.PI / 2, 0, 0]);

  car.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return car;
}
