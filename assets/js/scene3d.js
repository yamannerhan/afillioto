/* AFİLLİOTO – Gerçek zamanlı 3D garaj sahnesi (Three.js)
   - GLB araç modeli, döner platform, yansıtmalı ıslak zemin, neon mimari
   - Su yağmuru, köpük, kabarcık ve kıvılcım partikülleri, hacimsel ışık hüzmesi
   - Mouse/dokunma ile kamera parallax, sürükleyerek 360° döndürme
   - Kaydırmaya bağlı sinematik kamera geçişleri ve bölüm atmosferleri
   - Cihaza göre uyarlanan grafik kalitesi */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CYAN = new THREE.Color(0x22e4ff), BLUE = new THREE.Color(0x1e7bff), ICE = new THREE.Color(0xbff4ff);

/* Bölüm kamera planları: konum, hedef, atmosfer */
const SHOTS = {
  hero:     { pos: [4.9, 1.55, 5.1], tgt: [0, 0.62, 0],     shift: -0.17, yaw: null, rain: 1,   foam: 1,   shield: 0, spin: 0,  light: CYAN },
  about:    { pos: [-5.6, 2.3, 4.2], tgt: [0.2, 0.7, 0],    shift: 0.2,  yaw: 0.5,  rain: 0.3, foam: 0.4, shield: 0, spin: 0,  light: BLUE },
  wash:     { pos: [1.4, 4.6, 4.6],  tgt: [0, 0.35, 0],     shift: -0.2, yaw: 0.9,  rain: 1.6, foam: 1.6, shield: 0, spin: 0,  light: CYAN },
  polish:   { pos: [4.3, 1.5, 3.0],  tgt: [0.8, 0.75, 0.2], shift: 0.2,  yaw: 0.35, rain: 0,   foam: 0.2, shield: 0, spin: 0,  light: ICE, sparkle: 1 },
  ceramic:  { pos: [6.4, 1.3, 1.6],  tgt: [0, 0.65, 0],     shift: -0.2, yaw: 0,    rain: 0.2, foam: 0.3, shield: 1, spin: 0,  light: CYAN },
  tire:     { pos: [3.4, 0.75, 3.7], tgt: [1.2, 0.42, 0.6], shift: 0.22, yaw: 0.25, rain: 0,   foam: 0.2, shield: 0, spin: 1,  light: BLUE },
  shop:     { pos: [-5.2, 1.9, -5.4],tgt: [0, 0.7, 0],      shift: 0,    yaw: 2.6,  rain: 0.2, foam: 0.3, shield: 0, spin: 0,  light: BLUE },
  campaign: { pos: [0.2, 2.0, 7.6],  tgt: [0, 0.8, 0],      shift: 0,    yaw: 1.57, rain: 0.4, foam: 0.5, shield: 0, spin: 0.4, light: CYAN },
  booking:  { pos: [7.2, 3.2, 6.6],  tgt: [0, 0.5, 0],      shift: 0,    yaw: null, rain: 0.5, foam: 0.6, shield: 0, spin: 0,  light: BLUE },
  contact:  { pos: [-6.8, 3.8, 6.4], tgt: [0, 0.4, 0],      shift: 0,    yaw: null, rain: 0.3, foam: 0.3, shield: 0, spin: 0,  light: CYAN }
};

function supportsWebGL() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}

function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(120,230,255,.5)') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, inner); r.addColorStop(0.25, mid); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bubbleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(26, 24, 2, 32, 32, 30);
  r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.18, 'rgba(180,240,255,.15)'); r.addColorStop(0.82, 'rgba(120,220,255,.12)'); r.addColorStop(0.94, 'rgba(200,245,255,.8)'); r.addColorStop(1, 'rgba(200,245,255,0)');
  g.fillStyle = r; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* Zemin deseni: neon fayans çizgileri ve platform işaretleri */
function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(40,200,255,.22)'; g.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function platformTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  g.translate(512, 512);
  g.strokeStyle = 'rgba(34,228,255,.9)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 500, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(34,228,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 450, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * Math.PI * 2); g.fillStyle = i % 6 === 0 ? 'rgba(34,228,255,.95)' : 'rgba(34,228,255,.35)'; g.fillRect(462, -2, i % 6 === 0 ? 30 : 14, 4); g.restore(); }
  g.strokeStyle = 'rgba(30,123,255,.55)'; g.lineWidth = 3; g.setLineDash([24, 18]); g.beginPath(); g.arc(0, 0, 330, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* Neon yansımalar için özel ortam haritası */
function neonEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x020306);
  const box = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ color: 0x05070c, side: THREE.BackSide }));
  env.add(box);
  const strip = (w, h, color, x, y, z, ry = 0, rx = 0, k = 3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  // tavan halkası ve ışık panelleri
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.25, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fefff).multiplyScalar(4) }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 6; env.add(ring);
  strip(16, 1.2, 0xffffff, 0, 6.9, 0, 0, Math.PI / 2, 2.2);
  for (let i = -2; i <= 2; i++) strip(0.35, 9, i % 2 ? 0x1e7bff : 0x22e4ff, i * 4, 3, -14.5, 0, 0, 4);
  for (let i = -2; i <= 2; i++) strip(0.35, 9, i % 2 ? 0x22e4ff : 0x1e7bff, -14.5, 3, i * 4, Math.PI / 2, 0, 4);
  for (let i = -2; i <= 2; i++) strip(0.35, 9, 0x22e4ff, 14.5, 3, i * 4, -Math.PI / 2, 0, 3);
  strip(20, 0.4, 0xffffff, 0, 1.2, 14.5, Math.PI, 0, 2);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture; pm.dispose();
  return tex;
}

export async function initScene(opts = {}) {
  const canvas = opts.canvas;
  if (!supportsWebGL()) { document.documentElement.classList.add('no-webgl'); opts.onFail && opts.onFail(); return null; }

  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Q = { // grafik kalitesi
    mobile: coarse || small,
    dprMax: (coarse || small) ? 1.5 : 2,
    reflector: !(coarse || small),
    bloom: !(coarse && small),
    shadows: !(coarse || small),
    rain: (coarse || small) ? 900 : 3200,
    foam: (coarse || small) ? 240 : 700,
    bubbles: (coarse || small) ? 40 : 110
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !Q.mobile, powerPreference: 'high-performance', alpha: false });
  } catch (e) { document.documentElement.classList.add('no-webgl'); opts.onFail && opts.onFail(); return null; }
  let dpr = Math.min(devicePixelRatio || 1, Q.dprMax);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03060c);
  scene.fog = new THREE.FogExp2(0x03060c, Q.mobile ? 0.04 : 0.03);
  scene.environment = neonEnvironment(renderer);
  scene.environmentIntensity = 1.0;

  const camera = new THREE.PerspectiveCamera(Q.mobile ? 50 : 38, innerWidth / innerHeight, 0.1, 120);
  camera.position.set(14, 6, 16);

  /* ---------- Işıklar ---------- */
  scene.add(new THREE.HemisphereLight(0x5f8cff, 0x05070c, 0.35));
  const key = new THREE.SpotLight(0xdff8ff, 70, 18, Math.PI / 5.5, 0.7, 1.4);
  key.position.set(0, 7.5, 0.5); key.target.position.set(0, 0, 0); key.castShadow = Q.shadows;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.radius = 4;
  scene.add(key, key.target);
  const rimL = new THREE.PointLight(0x22e4ff, 40, 14, 1.6); rimL.position.set(-5, 2.2, -2); scene.add(rimL);
  const rimR = new THREE.PointLight(0x1e7bff, 40, 14, 1.6); rimR.position.set(5, 2.4, -3); scene.add(rimR);
  const mouseLight = new THREE.PointLight(0x7fe9ff, 26, 9, 1.8); mouseLight.position.set(3, 2, 4); scene.add(mouseLight);
  const under = new THREE.PointLight(0x22e4ff, 8, 4, 2); under.position.set(0, 0.15, 0); scene.add(under);

  /* ---------- Zemin ---------- */
  const floorGroup = new THREE.Group(); scene.add(floorGroup);
  if (Q.reflector) {
    const mirror = new Reflector(new THREE.PlaneGeometry(60, 60), { textureWidth: Math.round(innerWidth * dpr * 0.6), textureHeight: Math.round(innerHeight * dpr * 0.6), color: 0x6b7a90, clipBias: 0.003 });
    mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.002; floorGroup.add(mirror);
  }
  const floorTex = floorTexture();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({
    color: 0x05080e, metalness: Q.reflector ? 0.2 : 0.75, roughness: Q.reflector ? 0.55 : 0.22,
    transparent: Q.reflector, opacity: Q.reflector ? 0.82 : 1, emissive: 0xffffff, emissiveMap: floorTex, emissiveIntensity: 0.22
  }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floorGroup.add(floor);

  /* ---------- Döner platform ---------- */
  const turntable = new THREE.Group(); scene.add(turntable);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 0.1, 96), new THREE.MeshStandardMaterial({ color: 0x0b0f16, metalness: 0.9, roughness: 0.28 }));
  plat.position.y = 0.05; plat.receiveShadow = true; turntable.add(plat);
  const platTop = new THREE.Mesh(new THREE.CircleGeometry(3.28, 96), new THREE.MeshStandardMaterial({ color: 0x0a0d13, metalness: 0.85, roughness: 0.3, emissive: 0xffffff, emissiveMap: platformTexture(), emissiveIntensity: 0.55 }));
  platTop.rotation.x = -Math.PI / 2; platTop.position.y = 0.101; platTop.receiveShadow = true; turntable.add(platTop);
  const neonMat = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.6), toneMapped: false });
  const edge = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.035, 10, 160), neonMat(0x22e4ff)); edge.rotation.x = Math.PI / 2; edge.position.y = 0.1; scene.add(edge);
  const edge2 = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.018, 8, 160), neonMat(0x1e7bff)); edge2.rotation.x = Math.PI / 2; edge2.position.y = 0.02; scene.add(edge2);

  /* ---------- Tavan halkası, ışık hüzmesi ---------- */
  const halo = new THREE.Group(); halo.position.y = 4.6; scene.add(halo);
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.06, 12, 160), neonMat(0x6fdfff)); haloRing.rotation.x = Math.PI / 2; halo.add(haloRing);
  const haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.025, 8, 160), neonMat(0x22e4ff)); haloRing2.rotation.x = Math.PI / 2; halo.add(haloRing2);
  const haloDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.16, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x0b0f16, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }));
  halo.add(haloDisc);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0x5fdcff) }, uTime: { value: 0 }, uOpacity: { value: 0.18 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vY = position.y; vN = normalize(normalMatrix*normal); vV = normalize(-(viewMatrix*wp).xyz); gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uTime; uniform float uOpacity; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float h = clamp((vY+2.3)/4.6,0.0,1.0); float f = pow(1.0-abs(dot(vN,vV)),1.5); float n = 0.85+0.15*sin(vY*6.0+uTime*2.0); gl_FragColor = vec4(uColor, uOpacity*h*(0.35+f)*n); }'
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 4.6, 64, 1, true), beamMat); beam.position.y = 2.3; scene.add(beam);

  /* ---------- Mimari: kolonlar, neon şeritler, tavan kirişleri ---------- */
  const arch = new THREE.Group(); scene.add(arch);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0a0e15, metalness: 0.8, roughness: 0.35 });
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = Math.PI * 0.15 + (i / (N - 1)) * Math.PI * 1.7; // arkada yarım daire
    const r = 11;
    const x = Math.cos(a) * r, z = -Math.abs(Math.sin(a)) * r * 0.9 + (Math.sin(a) > 0 ? 0 : 0);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7, 0.7), pillarMat); p.position.set(x, 3.5, z); p.lookAt(0, 3.5, 0); arch.add(p);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 6, 0.06), neonMat(i % 2 ? 0x1e7bff : 0x22e4ff)); s.position.set(x * 0.965, 3.4, z * 0.965); arch.add(s);
    if (i % 2 === 0) { const beamB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, r * 0.75), pillarMat); beamB.position.set(x * 0.6, 7, z * 0.6); beamB.lookAt(0, 7, 0); arch.add(beamB); }
  }
  // zemin neon şeritleri (ışınsal)
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.BoxGeometry(5, 0.01, 0.04), neonMat(0x1e7bff)); l.position.set(Math.cos(a) * 6.6, 0.006, Math.sin(a) * 6.6); l.rotation.y = -a; scene.add(l);
  }
  // arka duvar: yatay ışık bantları + logo paneli
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshStandardMaterial({ color: 0x05070b, metalness: 0.6, roughness: 0.5 }));
  wall.position.set(0, 5, -10.5); scene.add(wall);
  for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(18 - k * 4, 0.05, 0.05), neonMat(k ? 0x1e7bff : 0x22e4ff)); b.position.set(0, 1.4 + k * 2.6, -10.4); scene.add(b); }
  const logoTex = new THREE.TextureLoader().load(opts.logo || 'assets/img/logo-512.png');
  logoTex.colorSpace = THREE.SRGBColorSpace;
  const logoPanel = new THREE.Mesh(new THREE.CircleGeometry(1.6, 64), new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, toneMapped: false, color: 0xbfbfbf }));
  logoPanel.position.set(0, 4.2, -10.35); scene.add(logoPanel);

  /* ---------- Su yağmuru ---------- */
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(Q.rain * 3), rainVel = new Float32Array(Q.rain);
  const resetDrop = (i, initial) => {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2.55;
    rainPos[i * 3] = Math.cos(a) * r; rainPos[i * 3 + 1] = initial ? Math.random() * 4.4 + 0.1 : 4.5; rainPos[i * 3 + 2] = Math.sin(a) * r;
    rainVel[i] = 4 + Math.random() * 3;
  };
  for (let i = 0; i < Q.rain; i++) resetDrop(i, true);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xbff4ff, size: Q.mobile ? 0.045 : 0.035, map: glowTexture(), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const rain = new THREE.Points(rainGeo, rainMat); scene.add(rain);

  /* ---------- Köpük / sıçrama ---------- */
  const foamGeo = new THREE.BufferGeometry();
  const foamPos = new Float32Array(Q.foam * 3), foamVel = new Float32Array(Q.foam * 3), foamLife = new Float32Array(Q.foam);
  const resetFoam = i => {
    const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6;
    foamPos[i * 3] = Math.cos(a) * r * 1.4; foamPos[i * 3 + 1] = 0.14; foamPos[i * 3 + 2] = Math.sin(a) * r * 0.8;
    foamVel[i * 3] = Math.cos(a) * (0.2 + Math.random() * 0.6); foamVel[i * 3 + 1] = 0.6 + Math.random() * 1.2; foamVel[i * 3 + 2] = Math.sin(a) * (0.2 + Math.random() * 0.6);
    foamLife[i] = Math.random();
  };
  for (let i = 0; i < Q.foam; i++) resetFoam(i);
  foamGeo.setAttribute('position', new THREE.BufferAttribute(foamPos, 3));
  const foamMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, map: glowTexture('rgba(255,255,255,1)', 'rgba(220,245,255,.6)'), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const foam = new THREE.Points(foamGeo, foamMat); scene.add(foam);

  /* ---------- Kabarcıklar ---------- */
  const bubGeo = new THREE.BufferGeometry();
  const bubPos = new Float32Array(Q.bubbles * 3), bubSpd = new Float32Array(Q.bubbles);
  const resetBub = (i, initial) => {
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 2.6;
    bubPos[i * 3] = Math.cos(a) * r; bubPos[i * 3 + 1] = initial ? Math.random() * 4 : 0.1; bubPos[i * 3 + 2] = Math.sin(a) * r;
    bubSpd[i] = 0.25 + Math.random() * 0.5;
  };
  for (let i = 0; i < Q.bubbles; i++) resetBub(i, true);
  bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
  const bubbles = new THREE.Points(bubGeo, new THREE.PointsMaterial({ size: Q.mobile ? 0.26 : 0.2, map: bubbleTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
  scene.add(bubbles);

  /* ---------- Cila kıvılcımları ---------- */
  const SPK = Q.mobile ? 80 : 220;
  const spkGeo = new THREE.BufferGeometry(); const spkPos = new Float32Array(SPK * 3), spkPh = new Float32Array(SPK);
  for (let i = 0; i < SPK; i++) { spkPos[i * 3] = (Math.random() - 0.5) * 4.4; spkPos[i * 3 + 1] = 0.6 + Math.random() * 0.9; spkPos[i * 3 + 2] = (Math.random() - 0.5) * 2; spkPh[i] = Math.random() * 10; }
  spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(spkGeo, sparkMat); turntable.add(sparks);

  /* ---------- Seramik kalkanı (altıgen kubbe) ---------- */
  const shieldMat = new THREE.MeshBasicMaterial({ color: 0x22e4ff, wireframe: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), shieldMat);
  shield.scale.set(2.9, 1.25, 1.35); shield.position.y = 0.55; turntable.add(shield);

  /* ---------- Araç ---------- */
  const carPivot = new THREE.Group(); turntable.add(carPivot);
  let car = null; const carMeshes = []; const wheels = [];
  const loader = new GLTFLoader();
  await new Promise(res => {
    loader.load(opts.model || 'assets/models/afillioto-car.glb', gltf => {
      car = gltf.scene; car.position.y = 0.1;
      car.traverse(o => {
        if (o.isMesh) {
          o.castShadow = Q.shadows; o.receiveShadow = Q.shadows; carMeshes.push(o);
          const m = o.material;
          if (m && m.name === 'paint') { m.envMapIntensity = 1.6; m.clearcoat = 1; m.clearcoatRoughness = 0.03; }
          if (m && m.name === 'glass') { m.envMapIntensity = 2; }
          if (m && m.name === 'headlight') { m.emissiveIntensity = 1.6; }
          if (m && m.name === 'taillight') { m.emissiveIntensity = 2.2; }
          if (m && m.name === 'chrome') m.envMapIntensity = 1.6;
        }
        if (/^Wheel\d/.test(o.name)) wheels.push(o);
      });
      carPivot.add(car);
      res();
    }, e => { if (e.total && opts.onProgress) opts.onProgress(e.loaded / e.total); }, err => { console.warn('Model yüklenemedi', err); res(); });
  });

  /* ---------- Son işlem: bloom ---------- */
  let composer = null, bloom = null;
  if (Q.bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), Q.mobile ? 0.45 : 0.55, 0.42, 0.9);
    if (Q.mobile) bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
  }

  /* ---------- Etkileşim durumu ---------- */
  const S = {
    pointer: new THREE.Vector2(0, 0), pointerS: new THREE.Vector2(0, 0),
    dragging: false, dragX: 0, yawUser: 0, yawVel: 0, yawAuto: 0, yaw: 0,
    camPos: new THREE.Vector3(14, 6, 16), camTgt: new THREE.Vector3(0, 0.7, 0),
    rain: 1, foam: 1, shield: 0, spin: 0, sparkle: 0, light: CYAN.clone(), hover: false,
    shot: 'hero', mix: null, intro: reduce ? 1 : 0, visible: true
  };
  const raycaster = new THREE.Raycaster();

  addEventListener('pointermove', e => {
    S.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (S.dragging) { const dx = e.clientX - S.dragX; S.dragX = e.clientX; S.yawUser += dx * 0.008; S.yawVel = dx * 0.008; }
  }, { passive: true });
  canvas.addEventListener('pointerdown', e => {
    S.dragging = true; S.dragX = e.clientX; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    document.documentElement.classList.add('is-dragging');
  });
  const endDrag = () => { S.dragging = false; document.documentElement.classList.remove('is-dragging'); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  // mobil: yatay kaydırma aracı döndürür, dikey kaydırma sayfayı kaydırır
  canvas.style.touchAction = 'pan-y';

  /* ---------- Kaydırma: bölüm → kamera planı ---------- */
  const sections = [...document.querySelectorAll('[data-shot]')];
  function computeShot() {
    const mid = innerHeight * 0.5;
    let a = sections[0], b = sections[0], t = 0;
    for (let i = 0; i < sections.length; i++) {
      const r = sections[i].getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        a = sections[i];
        const next = sections[i + 1];
        // bölümün son %40'ında bir sonraki plana yumuşak geçiş
        const p = (mid - r.top) / Math.max(1, r.height);
        if (next && p > 0.6) { b = next; t = (p - 0.6) / 0.4; } else { b = a; t = 0; }
        break;
      }
    }
    return { A: SHOTS[a.dataset.shot] || SHOTS.hero, B: SHOTS[b.dataset.shot] || SHOTS.hero, t: t * t * (3 - 2 * t), name: a.dataset.shot };
  }

  /* ---------- Boyut ---------- */
  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h;
    camera.fov = w < h ? 52 : (Q.mobile ? 46 : 38);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) { composer.setSize(w, h); if (Q.mobile && bloom) bloom.resolution.set(w / 2, h / 2); }
  }
  addEventListener('resize', resize); resize();

  document.addEventListener('visibilitychange', () => { S.visible = !document.hidden; if (S.visible && !running) { clock.update(); loop(); } });

  /* ---------- Döngü ---------- */
  const clock = new THREE.Timer(); clock.connect && clock.connect(document);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpT = new THREE.Vector3();
  let frameAvg = 16, slowFor = 0, frameN = 0, running = false;
  const lerp = (a, b, t) => a + (b - a) * t;

  function loop() {
    if (!S.visible) { running = false; return; }
    running = true;
    requestAnimationFrame(loop);
    clock.update(); const dt = Math.min(clock.getDelta(), 0.05), time = clock.getElapsed();

    // açılış kamera hareketi
    S.intro = Math.min(1, S.intro + dt * 0.45);
    const ie = 1 - Math.pow(1 - S.intro, 3);

    const { A, B, t, name } = computeShot();
    S.shot = name;
    tmpA.fromArray(A.pos).lerp(tmpB.fromArray(B.pos), t);
    tmpT.fromArray(A.tgt).lerp(new THREE.Vector3().fromArray(B.tgt), t);
    // dikey ekranda aracı tam kadraja almak için geri çekil
    if (camera.aspect < 1) tmpA.multiplyScalar(1 + (1 - camera.aspect) * 0.9);
    // intro: uzaktan yaklaş
    tmpA.lerp(new THREE.Vector3(tmpA.x * 2.2, tmpA.y + 4, tmpA.z * 2.2), 1 - ie);

    // mouse parallax (dokunmatikte çok hafif)
    S.pointerS.lerp(S.pointer, Q.mobile ? 0.03 : 0.06);
    const par = Q.mobile ? 0.25 : 0.9;
    const right = new THREE.Vector3().subVectors(tmpA, tmpT).cross(camera.up).normalize();
    tmpA.addScaledVector(right, -S.pointerS.x * par).add(new THREE.Vector3(0, S.pointerS.y * par * 0.45, 0));

    S.camPos.lerp(tmpA, 0.06); S.camTgt.lerp(tmpT, 0.07);
    const shiftT = Q.mobile && camera.aspect < 1 ? 0 : lerp(A.shift || 0, B.shift || 0, t);
    S.shift = lerp(S.shift || 0, shiftT, 0.06);
    // dikey ekranda aracı ekranın alt-orta bölgesine indir (metin üstte kalsın)
    const yShiftT = camera.aspect < 1 ? (S.shot === 'hero' ? -0.1 : -0.2) : 0;
    S.yShift = lerp(S.yShift || 0, yShiftT, 0.06);
    camera.setViewOffset(innerWidth, innerHeight, innerWidth * S.shift, innerHeight * S.yShift, innerWidth, innerHeight);
    camera.position.copy(S.camPos);
    camera.lookAt(S.camTgt.x + S.pointerS.x * 0.15, S.camTgt.y + S.pointerS.y * 0.08, S.camTgt.z);

    // atmosfer geçişi
    const k = 0.04;
    S.rain = lerp(S.rain, lerp(A.rain, B.rain, t), k);
    S.foam = lerp(S.foam, lerp(A.foam, B.foam, t), k);
    S.shield = lerp(S.shield, lerp(A.shield, B.shield, t), k);
    S.spin = lerp(S.spin, lerp(A.spin, B.spin, t), k);
    S.sparkle = lerp(S.sparkle, lerp(A.sparkle || 0, B.sparkle || 0, t), k);
    S.light.lerp(tmpCol.copy(A.light).lerp(B.light, t), k);

    // araç yönü: kahraman bölümünde otomatik dönüş, diğerlerinde plan açısı + kullanıcı
    if (!S.dragging) { S.yawVel *= 0.94; S.yawUser += S.yawVel; }
    const targetYaw = A.yaw === null ? null : lerp(A.yaw, B.yaw === null ? A.yaw : B.yaw, t);
    if (targetYaw === null && !reduce && !S.dragging) S.yawAuto += dt * 0.18;
    const desired = (targetYaw === null ? S.yawAuto : targetYaw) + S.yawUser;
    S.yaw = lerp(S.yaw, desired, S.dragging ? 0.35 : 0.05);
    turntable.rotation.y = S.yaw;
    if (targetYaw !== null) S.yawAuto = lerp(S.yawAuto, Math.round(S.yawAuto / (Math.PI * 2)) * Math.PI * 2, 0.02);

    // tekerlek dönüşü (lastik bölümü)
    for (const w of wheels) w.rotation.z -= dt * S.spin * 9 * (w.rotation.y ? -1 : 1);

    // ışıklar mouse'a tepki verir
    mouseLight.position.lerp(tmpB.set(S.pointerS.x * 5, 1.6 + S.pointerS.y * 1.8, 3.2), 0.08);
    mouseLight.color.copy(S.light);
    rimL.color.copy(S.light); edge.material.color.copy(S.light).multiplyScalar(1.6);
    haloRing2.material.color.copy(S.light).multiplyScalar(1.6);
    beamMat.uniforms.uTime.value = time; beamMat.uniforms.uOpacity.value = 0.035 + 0.05 * Math.min(1, S.rain);
    under.intensity = 6 + Math.sin(time * 2) * 2 + (S.hover ? 10 : 0);
    key.intensity = 70 + (S.hover ? 35 : 0);

    // yağmur
    const rp = rainGeo.attributes.position.array; const rainOn = S.rain;
    for (let i = 0; i < Q.rain; i++) {
      rp[i * 3 + 1] -= rainVel[i] * dt * (0.4 + rainOn);
      if (rp[i * 3 + 1] < 0.1) resetDrop(i, false);
    }
    rainGeo.attributes.position.needsUpdate = true; rainMat.opacity = Math.min(0.6, rainOn * 0.42);
    rain.visible = rainOn > 0.02;

    // köpük
    const fp = foamGeo.attributes.position.array;
    for (let i = 0; i < Q.foam; i++) {
      foamLife[i] += dt * 0.9;
      if (foamLife[i] > 1) { resetFoam(i); foamLife[i] = 0; }
      foamVel[i * 3 + 1] -= dt * 3.2;
      fp[i * 3] += foamVel[i * 3] * dt; fp[i * 3 + 1] = Math.max(0.12, fp[i * 3 + 1] + foamVel[i * 3 + 1] * dt); fp[i * 3 + 2] += foamVel[i * 3 + 2] * dt;
    }
    foamGeo.attributes.position.needsUpdate = true; foamMat.opacity = Math.min(0.6, S.foam * 0.4); foam.visible = S.foam > 0.02;

    // kabarcıklar
    const bp = bubGeo.attributes.position.array;
    for (let i = 0; i < Q.bubbles; i++) {
      bp[i * 3 + 1] += bubSpd[i] * dt; bp[i * 3] += Math.sin(time * 1.3 + i) * dt * 0.08;
      if (bp[i * 3 + 1] > 4.2) resetBub(i, false);
    }
    bubGeo.attributes.position.needsUpdate = true;

    // kıvılcım + kalkan
    sparkMat.opacity = S.sparkle * (0.6 + 0.4 * Math.sin(time * 6));
    sparkMat.size = 0.05 + 0.06 * Math.abs(Math.sin(time * 4));
    shieldMat.opacity = S.shield * 0.32; shield.visible = S.shield > 0.02;
    shield.rotation.y = time * 0.25; const sp = 1 + Math.sin(time * 2) * 0.01 * S.shield; shield.scale.set(2.9 * sp, 1.25 * sp, 1.35 * sp);
    halo.rotation.y = time * 0.1;

    // fareyle araca gelme
    if (!Q.mobile && car && (frameN++ % 4 === 0)) {
      raycaster.setFromCamera(S.pointer, camera);
      const hit = raycaster.intersectObjects(carMeshes, false).length > 0;
      if (hit !== S.hover) { S.hover = hit; document.documentElement.classList.toggle('car-hover', hit); }
    }

    if (composer) composer.render(); else renderer.render(scene, camera);

    // uyarlanabilir kalite
    frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
    if (frameAvg > 30) slowFor += dt; else slowFor = Math.max(0, slowFor - dt);
    if (slowFor > 2.5) {
      slowFor = 0;
      if (dpr > 0.8) { dpr = Math.max(0.75, dpr - 0.25); renderer.setPixelRatio(dpr); if (composer) composer.setPixelRatio(dpr); resize(); }
      else if (composer) { composer = null; }
    }
  }
  const tmpCol = new THREE.Color();
  loop();

  /* Dışarıya açılan kontroller */
  return {
    rotateBy(r) { S.yawVel = 0; S.yawUser += r; },
    quality: Q,
    get shot() { return S.shot; },
    renderOnce() { if (composer) composer.render(); else renderer.render(scene, camera); },
    setTime(sec) { /* test için */ }
  };
}
