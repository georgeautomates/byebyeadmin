// Scroll-driven 3D story for the home page hero.
// Everything is a pure function of scroll progress `p` (0..1) plus a little
// ambient time, so scrubbing backwards and forwards always lands on the same
// frame. Acts: paper storm (night) -> rigid "screens" -> stream into the
// trailer -> dawn drive -> lorry leaves.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const MODEL_URL = '/models/lorry-v3.glb';
const LORRY_HEIGHT = 3.8;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 at night, 1 at sunrise. */
export const dawnAt = (p: number) => smooth(0.56, 0.7, p);
/** 0 at sunrise, 1 when the sky has reached the page's cream. */
export const dayAt = (p: number) => smooth(0.8, 0.97, p);

export type StoryScene = {
  render: (p: number, time: number, dt: number, pointerX: number, pointerY: number) => void;
  resize: () => void;
  dispose: () => void;
};

// ── Camera path: 9 keyframes, evenly spaced in p ─────────────────────────────
// Lorry sits at the origin facing +Z. `shift` slides the picture sideways so
// the copy has clear space (+1 = scene pushed right, copy on the left).
const KEYS: { pos: [number, number, number]; look: [number, number, number]; shift: number }[] = [
  { pos: [9.5, 1.7, 22], look: [0, 2.5, 1], shift: 1 },
  { pos: [19, 3.6, 15], look: [0, 2.6, 0], shift: 1 },
  { pos: [21, 6.5, -2], look: [0, 2.6, 0], shift: 1 },
  { pos: [12, 13, -17], look: [0, 2, 0], shift: 0.9 },
  { pos: [6, 4.6, -24], look: [0, 2.4, -7], shift: -0.9 },
  { pos: [-7, 2.6, -23], look: [0, 2.6, -5], shift: -0.9 },
  { pos: [-23, 1.5, 5], look: [0, 6.2, 2], shift: 0 },
  { pos: [-8, 2.6, -19], look: [0, 6.5, 14], shift: 0 },
  { pos: [0, 5.5, -26], look: [0, 14, 60], shift: 0 },
];

function paperTexture(kind: number, aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 362;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf9f5';
  g.fillRect(0, 0, 256, 362);
  const titles = ['INVOICE', 'PROOF OF DELIVERY', 'ORDER', 'CMR'];
  const heads = ['#E8612D', '#2D8B8B', '#1F2937', '#4B5563'];
  g.fillStyle = heads[kind];
  g.fillRect(18, 18, 220, 30);
  g.fillStyle = '#ffffff';
  g.font = '700 15px sans-serif';
  g.textBaseline = 'middle';
  g.fillText(titles[kind], 28, 34);
  g.fillStyle = '#c9c4bc';
  let y = 66;
  const line = (w: number, h = 6) => {
    g.fillRect(18, y, w, h);
    y += h + 9;
  };
  if (kind === 0 || kind === 3) {
    line(120); line(90); y += 8;
    g.strokeStyle = '#c9c4bc';
    g.lineWidth = 2;
    for (let r = 0; r < 6; r++) {
      g.strokeRect(18, y + r * 26, 220, 26);
      g.fillRect(26, y + r * 26 + 10, 60 + ((r * 37) % 60), 6);
      g.fillRect(180, y + r * 26 + 10, 44, 6);
    }
    y += 6 * 26 + 16;
    g.fillStyle = '#1F2937';
    g.fillRect(150, y, 88, 12);
  } else {
    for (let r = 0; r < 12; r++) line(120 + ((r * 53) % 100));
    y += 6;
  }
  if (kind === 1) {
    g.strokeStyle = '#1F2937';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(30, 300);
    g.bezierCurveTo(60, 250, 80, 340, 110, 290);
    g.bezierCurveTo(130, 260, 150, 320, 190, 285);
    g.stroke();
  }
  if (kind === 3 || kind === 0) {
    g.save();
    g.translate(176, 300);
    g.rotate(-0.25);
    g.strokeStyle = kind === 3 ? '#c0392b' : '#E8612D';
    g.lineWidth = 4;
    g.strokeRect(-48, -18, 96, 36);
    g.fillStyle = g.strokeStyle;
    g.font = '800 15px sans-serif';
    g.textAlign = 'center';
    g.fillText(kind === 3 ? 'OVERDUE' : 'CHASE', 0, 1);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

function radialTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a2d33';
  g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${0.015 + ((i * 7) % 10) * 0.004})`;
    g.fillRect((i * 97) % 256, (i * 193) % 512, 2, 2);
  }
  g.fillStyle = '#f1ede6';
  g.fillRect(12, 0, 7, 512);
  g.fillRect(237, 0, 7, 512);
  g.fillRect(124, 40, 8, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

export function createStoryScene(canvas: HTMLCanvasElement, onReady: () => void): StoryScene {
  const mobile = window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d1424, 0.012);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 700);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  // ── Sky dome ───────────────────────────────────────────────────────────────
  const skyU = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color('#ffb070') },
    sunDir: { value: new THREE.Vector3(0, 0.02, 1).normalize() },
    sunAmt: { value: 0 },
  };
  const sky = new THREE.Mesh(
    track(new THREE.SphereGeometry(500, 32, 16)),
    track(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: skyU,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunAmt;
          varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            vec3 col = mix(horizon, top, smoothstep(-0.04, 0.5, d.y));
            float s = max(dot(d, sunDir), 0.0);
            col += sunColor * (pow(s, 90.0) * 1.6 + pow(s, 8.0) * 0.45) * sunAmt;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    ),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  // Stars
  const starCount = 500;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.08 + Math.random() * 1.3;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 420;
    starPos[i * 3 + 1] = Math.sin(e) * 420;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 420;
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = track(new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // ── Ground + road ──────────────────────────────────────────────────────────
  const groundMat = track(new THREE.MeshStandardMaterial({ color: 0x0e1118, roughness: 0.92, metalness: 0 }));
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(900, 900)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const roadTex = track(roadTexture(aniso));
  const ROAD_LEN = 720;
  const ROAD_TILE = 18;
  roadTex.repeat.set(1, ROAD_LEN / ROAD_TILE);
  const road = new THREE.Mesh(
    track(new THREE.PlaneGeometry(9, ROAD_LEN)),
    track(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.8, metalness: 0.05 })),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.015;
  scene.add(road);

  // Lamp posts, wrapped along the road so they stream past while driving
  const LAMPS = 16;
  const LAMP_GAP = 40;
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.6, metalness: 0.4 }));
  const poles = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.09, 0.14, 9, 8)), poleMat, LAMPS);
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffa050, fog: true }));
  const bulbs = new THREE.InstancedMesh(track(new THREE.BoxGeometry(1.5, 0.14, 0.42)), bulbMat, LAMPS);
  poles.frustumCulled = bulbs.frustumCulled = false;
  scene.add(poles, bulbs);

  // ── Lights ─────────────────────────────────────────────────────────────────
  const hemi = new THREE.HemisphereLight(0x8fa3d6, 0x1a1410, 0.35);
  const sun = new THREE.DirectionalLight(0x7d8fb8, 0.5);
  const sodiumA = new THREE.PointLight(0xff8a3c, 110, 46, 1.8);
  sodiumA.position.set(8, 8, 9);
  const sodiumB = new THREE.PointLight(0xff8a3c, 90, 46, 1.8);
  sodiumB.position.set(-9, 8, -9);
  scene.add(hemi, sun, sun.target, sodiumA, sodiumB);

  // ── Lorry rig ──────────────────────────────────────────────────────────────
  const rig = new THREE.Group();
  scene.add(rig);
  let halfX = 1.3;
  let halfZ = 8;
  const wheels: THREE.Object3D[] = [];
  let wheelRadius = 0.5;
  let wheelSign = 1;
  const doors: { obj: THREE.Object3D; q0: THREE.Quaternion; dir: number }[] = [];

  const blob = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1, 1)),
    track(new THREE.MeshBasicMaterial({ map: track(radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)')), transparent: true, depthWrite: false, fog: false })),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  rig.add(blob);

  const glowTex = track(radialTexture('rgba(255,244,220,1)', 'rgba(255,200,120,0)'));
  const headMat = track(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  const headL = new THREE.Sprite(headMat);
  const headR = new THREE.Sprite(headMat);
  rig.add(headL, headR);
  const beam = new THREE.SpotLight(0xffe2b8, 500, 70, 0.5, 0.7, 1.6);
  rig.add(beam, beam.target);

  // Glowing trailer mouth: where the paperwork goes
  const portalMat = track(new THREE.MeshBasicMaterial({ map: track(radialTexture('rgba(255,236,200,1)', 'rgba(255,96,20,1)')), transparent: true, opacity: 0, fog: false }));
  portalMat.color.setScalar(1.9);
  const portal = new THREE.Mesh(track(new THREE.PlaneGeometry(2.05, 2.35)), portalMat);
  portal.rotation.y = Math.PI;
  const portalLight = new THREE.PointLight(0xff6a2a, 0, 40, 1.8);
  rig.add(portal, portalLight);

  const placeRigParts = () => {
    blob.scale.set(halfX * 2 * 2.1, halfZ * 2 * 1.22, 1);
    headL.position.set(-halfX * 0.68, 0.98, halfZ + 0.12);
    headR.position.set(halfX * 0.68, 0.98, halfZ + 0.12);
    beam.position.set(0, 1.3, halfZ - 0.5);
    beam.target.position.set(0, 0, halfZ + 26);
    portal.position.set(0, 2.42, -halfZ + 0.35);
    portalLight.position.set(0, 2.4, -halfZ - 1.5);
  };
  placeRigParts();

  let disposed = false;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    MODEL_URL,
    (gltf) => {
      if (disposed) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      // Face the cab towards +Z whatever way the asset was exported
      const body = root.getObjectByName('Body');
      const trailer = root.getObjectByName('Trailers');
      if (body && trailer) {
        const bz = new THREE.Box3().setFromObject(body).getCenter(new THREE.Vector3()).z;
        const tz = new THREE.Box3().setFromObject(trailer).getCenter(new THREE.Vector3()).z;
        if (bz < tz) {
          root.rotation.y = Math.PI;
          wheelSign = -1;
        }
      }
      root.updateMatrixWorld(true);
      const raw = new THREE.Box3().setFromObject(root);
      root.scale.setScalar(LORRY_HEIGHT / raw.getSize(new THREE.Vector3()).y);
      root.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(root);
      const c = sb.getCenter(new THREE.Vector3());
      root.position.set(-c.x, -sb.min.y, -c.z);
      root.updateMatrixWorld(true);

      const wheelMeshes: THREE.Mesh[] = [];
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = (Array.isArray(obj.material) ? obj.material : [obj.material]) as THREE.MeshStandardMaterial[];
        if (obj.name.toLowerCase().includes('steer')) {
          obj.visible = false;
          return;
        }
        for (const m of mats) {
          const name = (m.name || '').toLowerCase();
          if (name.includes('glass')) {
            const pm = m as THREE.MeshPhysicalMaterial;
            if ('transmission' in pm) pm.transmission = 0;
            m.transparent = false;
            m.opacity = 1;
            if (name.includes('light')) {
              m.color.set(0xfff1d6);
              m.emissive.set(0xffd9a0);
              m.emissiveIntensity = 1.4;
            } else {
              m.color.set(0x1a1e26);
              m.roughness = 0.1;
              m.metalness = 0.4;
            }
          }
        }
        if (/wheel/i.test(obj.name)) wheelMeshes.push(obj);
        if (/^T_Door_/.test(obj.name)) {
          doors.push({ obj, q0: obj.quaternion.clone(), dir: obj.name.endsWith('L') ? 1 : -1 });
        }
      });
      for (const w of wheelMeshes) {
        const parent = w.parent;
        if (!parent) continue;
        w.geometry.computeBoundingBox();
        const centre = w.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(w.matrix);
        const pivot = new THREE.Object3D();
        pivot.position.copy(centre);
        parent.add(pivot);
        w.position.sub(centre);
        pivot.add(w);
        wheels.push(pivot);
      }
      root.updateMatrixWorld(true);
      if (wheelMeshes[0]) {
        wheelRadius = Math.max(0.2, new THREE.Box3().setFromObject(wheelMeshes[0]).getSize(new THREE.Vector3()).y / 2);
      }
      const fs = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      halfX = fs.x / 2;
      halfZ = fs.z / 2;
      placeRigParts();
      buildStream();
      rig.add(root);
      onReady();
    },
    undefined,
    () => onReady(),
  );

  // ── Paperwork ──────────────────────────────────────────────────────────────
  const KINDS = 4;
  const COLS = mobile ? 8 : 10;
  const ROWS = mobile ? 5 : 7;
  const PANELS = 6;
  const N = COLS * ROWS * PANELS;
  const PER = N / KINDS;
  const paperGeo = track(new THREE.PlaneGeometry(0.62, 0.88));
  const paperMats: THREE.MeshStandardMaterial[] = [];
  const papers: THREE.InstancedMesh[] = [];
  for (let k = 0; k < KINDS; k++) {
    const tex = track(paperTexture(k, aniso));
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.16, side: THREE.DoubleSide, roughness: 0.9 }));
    const im = new THREE.InstancedMesh(paperGeo, mat, PER);
    im.frustumCulled = false;
    paperMats.push(mat);
    papers.push(im);
    scene.add(im);
  }
  // Per-sheet seeds
  const sR = new Float32Array(N), sA = new Float32Array(N), sH = new Float32Array(N), sW = new Float32Array(N);
  const sU = new Float32Array(N), sG = new Float32Array(N), sPh = new Float32Array(N);
  const sSpin = new Float32Array(N * 3), sOff = new Float32Array(N * 3);
  const gridPos = new Float32Array(N * 3);
  const gridQ: THREE.Quaternion[] = [];
  const rnd = (() => {
    let s = 1234567;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  })();
  for (let i = 0; i < N; i++) {
    const r = 4.4 + Math.pow(rnd(), 0.8) * 6.2;
    sR[i] = r;
    sA[i] = rnd() * Math.PI * 2;
    sH[i] = 0.5 + Math.pow(rnd(), 1.15) * 11;
    sW[i] = (0.5 + rnd() * 0.6) * (2.4 / (r + 2));
    sU[i] = rnd();
    sG[i] = rnd();
    sPh[i] = rnd() * Math.PI * 2;
    for (let a = 0; a < 3; a++) {
      sSpin[i * 3 + a] = (rnd() - 0.5) * 2.6;
      sOff[i * 3 + a] = rnd() - 0.5;
    }
    // Grid target: PANELS flat "screens" in an ellipse around the lorry
    const panel = i % PANELS;
    const cell = Math.floor(i / PANELS);
    const col = cell % COLS;
    const row = Math.floor(cell / COLS);
    // leave the rear open (70 degrees) for the camera and the stream
    const pa = THREE.MathUtils.degToRad(-145 + (290 * (panel + 0.5)) / PANELS);
    const cx = Math.sin(pa) * 11.5;
    const cz = Math.cos(pa) * 17;
    const yaw = Math.atan2(-cx, -cz);
    const lx = (col - (COLS - 1) / 2) * 0.7;
    gridPos[i * 3] = cx + Math.cos(yaw) * lx;
    gridPos[i * 3 + 1] = 0.9 + row * 0.97;
    gridPos[i * 3 + 2] = cz - Math.sin(yaw) * lx;
    gridQ.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)));
  }
  let stream = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
  const buildStream = () => {
    stream = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 13, 2),
      new THREE.Vector3(0, 12.5, -7),
      new THREE.Vector3(0, 9.5, -halfZ - 5),
      new THREE.Vector3(0, 4.6, -halfZ - 7),
      new THREE.Vector3(0, 2.45, -halfZ - 2),
      new THREE.Vector3(0, 2.45, -halfZ + 4),
    ]);
  };
  buildStream();

  // ── Post ───────────────────────────────────────────────────────────────────
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const camCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.pos)), false, 'catmullrom', 0.4);
  const lookCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.look)), false, 'catmullrom', 0.4);

  let W = 1, H = 1;
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    // Phones fire resize when the address bar hides; skip if nothing changed
    if (w === W && h === H) return;
    W = w;
    H = h;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    camera.aspect = W / H;
    camera.fov = W / H < 0.8 ? 58 : W / H < 1.25 ? 48 : 40;
    camera.updateProjectionMatrix();
  };
  resize();

  // Reusable temporaries
  const m4 = new THREE.Matrix4();
  const vP = new THREE.Vector3(), vS = new THREE.Vector3(), vT = new THREE.Vector3();
  const q = new THREE.Quaternion(), qS = new THREE.Quaternion();
  const eu = new THREE.Euler();
  const camP = new THREE.Vector3(), camL = new THREE.Vector3();
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const mix3 = (out: THREE.Color, n: string, s: string, d: string, d1: number, d2: number) =>
    out.set(n).lerp(cB.set(s), d1).lerp(cC.set(d), d2);

  let drive = 0;
  let sx = 0, sy = 0;

  const render: StoryScene['render'] = (p, time, dt, px, py) => {
    const d1 = dawnAt(p);
    const d2 = dayAt(p);
    const night = 1 - d1;

    // Sky, fog, ground
    mix3(skyU.top.value, '#04060e', '#8fa8cf', '#f5f2ef', d1, d2);
    mix3(skyU.horizon.value, '#121b33', '#ffb98a', '#f8ece2', d1, d2);
    skyU.sunAmt.value = d1 * (1 - d2 * 0.45);
    skyU.sunDir.value.set(0, 0.015 + d1 * 0.05 + d2 * 0.08, 1).normalize();
    const fog = scene.fog as THREE.FogExp2;
    mix3(fog.color, '#0b1222', '#f0b594', '#f5efe8', d1, d2);
    fog.density = lerp(0.012, 0.0075, d1);
    mix3(groundMat.color, '#0e1118', '#b5a99b', '#ddd6cc', d1, d2);
    starMat.opacity = night * 0.9;
    stars.visible = night > 0.01;

    // Lights
    hemi.intensity = lerp(0.6, 1.25, d1) + d2 * 0.5;
    hemi.color.set('#8fa3d6').lerp(cB.set('#fff3e6'), d1);
    hemi.groundColor.set('#1a1410').lerp(cB.set('#b9a99a'), d1);
    sun.color.set('#7d8fb8').lerp(cB.set('#ffc08f'), d1).lerp(cC.set('#fff1e0'), d2);
    sun.intensity = lerp(1.1, 2.4, d1) + d2 * 0.4;
    sun.position.set(lerp(-6, 5, d1), lerp(12, 5, d1) + d2 * 8, lerp(-4, 30, d1));
    sodiumA.intensity = 110 * night;
    sodiumB.intensity = 90 * night;
    beam.intensity = 500 * (1 - d1 * 0.85);
    headMat.opacity = (0.8 - d1 * 0.5) * smooth(0, 6, camera.position.z - rig.position.z - halfZ);
    const hs = 0.62 + Math.sin(time * 3.1) * 0.015;
    headL.scale.setScalar(hs);
    headR.scale.setScalar(hs);
    bulbMat.color.set('#ffa050').lerp(cB.set('#8a8780'), d1);
    (blob.material as THREE.MeshBasicMaterial).opacity = lerp(0.55, 0.42, d1);

    // Trailer doors + glowing mouth
    const open = smooth(0.44, 0.5, p) * (1 - smooth(0.635, 0.68, p));
    for (const d of doors) {
      d.obj.quaternion.copy(d.q0).multiply(q.setFromAxisAngle(zAxis, d.dir * open * 1.75));
    }
    portalMat.opacity = open * (0.82 + Math.sin(time * 5) * 0.08);
    portal.visible = open > 0.01;
    portalLight.intensity = open * 150;

    // Driving
    const speed = 15 * smooth(0.63, 0.72, p);
    drive += speed * dt;
    const away = smooth(0.84, 1, p);
    rig.position.z = away * away * 58;
    const roll = (drive + rig.position.z) / wheelRadius;
    for (const w of wheels) w.rotation.x = roll * wheelSign;
    rig.position.y = speed > 0.1 ? Math.sin(time * 9) * 0.012 : 0;
    roadTex.offset.y = -drive / ROAD_TILE;
    const span = LAMPS / 2 * LAMP_GAP;
    for (let i = 0; i < LAMPS; i++) {
      const side = i % 2 ? 1 : -1;
      let z = Math.floor(i / 2) * LAMP_GAP + (side > 0 ? LAMP_GAP / 2 : 0) - drive;
      z = ((z % span) + span) % span - span / 2 + 30;
      const lx = side > 0 ? 19 : -30;
      m4.makeTranslation(lx, 4.5, z);
      poles.setMatrixAt(i, m4);
      m4.makeTranslation(lx - side * 0.6, 9, z);
      bulbs.setMatrixAt(i, m4);
    }
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;

    // Paperwork
    const grid = clamp01((p - 0.285) / 0.085);
    const flow = clamp01((p - 0.475) / 0.155);
    cA.set('#ffffff').lerp(cB.set('#9cc0ff'), grid).lerp(cC.set('#ffb48a'), smooth(0, 0.25, flow));
    const glow = lerp(0.16, 0.42, grid) * (1 - smooth(0, 0.3, flow) * 0.55);
    for (const m of paperMats) {
      m.emissive.copy(cA);
      m.emissiveIntensity = glow;
    }
    const appear = 0.42 + 0.7 * smooth(0.03, 0.2, p);
    const allGone = flow >= 1;
    for (const im of papers) im.visible = !allGone;
    if (!allGone) {
      const SPREAD = 1.7;
      for (let i = 0; i < N; i++) {
        const i3 = i * 3;
        // A: storm
        const ang = sA[i] + time * sW[i];
        const rr = sR[i] + Math.sin(time * 0.5 + sPh[i]) * 0.7;
        vP.set(Math.sin(ang) * rr * 0.85, sH[i] + Math.sin(time * 0.8 + sPh[i] * 2) * 0.55, Math.cos(ang) * rr * 1.08);
        eu.set(sPh[i] + time * sSpin[i3], sPh[i] * 2 + time * sSpin[i3 + 1], time * sSpin[i3 + 2]);
        q.setFromEuler(eu);
        let scale = 1;
        // The storm starts thin and builds: late sheets drop in from above
        const born = clamp01((appear - sG[i]) / 0.1);
        if (born < 1) {
          vP.y += (1 - born) * (1 - born) * 9;
          scale = born;
        }
        // B: snap to the grid, staggered per sheet
        if (grid > 0) {
          const gi = smooth(0, 1, clamp01(grid * 1.6 - sG[i] * 0.6));
          vS.set(gridPos[i3], gridPos[i3 + 1], gridPos[i3 + 2]);
          vP.lerp(vS, gi);
          q.slerp(gridQ[i], gi);
          // C: peel off the grid into the stream and down into the trailer
          if (flow > 0) {
            const j = clamp01(flow * (1 + SPREAD) - sU[i] * SPREAD);
            if (j > 0) {
              const off = 0.9 * (1 - j) * (1 - j) + 0.22;
              if (j < 0.2) {
                stream.getPoint(0, vT);
                vT.x += sOff[i3] * 3; vT.y += sOff[i3 + 1] * 3; vT.z += sOff[i3 + 2] * 3;
                vP.lerp(vT, smooth(0, 0.2, j));
              } else {
                stream.getPoint((j - 0.2) / 0.8, vP);
                vP.x += sOff[i3] * 2 * off; vP.y += sOff[i3 + 1] * 1.6 * off; vP.z += sOff[i3 + 2] * 2 * off;
              }
              eu.set(time * 2 * sSpin[i3] + sPh[i], time * 2 * sSpin[i3 + 1], sPh[i]);
              q.slerp(qS.setFromEuler(eu), Math.min(1, j * 5));
              scale = 1 - smooth(0.9, 1, j);
            }
            if (j <= 0 && scale < 1) {
              scale = 1;
            }
          }
        }
        vS.setScalar(Math.max(scale, 0.0001));
        m4.compose(vP, q, vS);
        papers[i % KINDS].setMatrixAt(Math.floor(i / KINDS), m4);
      }
      for (const im of papers) im.instanceMatrix.needsUpdate = true;
    }

    // Camera
    camCurve.getPoint(p, camP);
    lookCurve.getPoint(p, camL);
    const narrow = camera.aspect < 0.8;
    if (narrow) camP.sub(camL).multiplyScalar(1.3).add(camL);
    sx += (px - sx) * Math.min(1, dt * 3);
    sy += (py - sy) * Math.min(1, dt * 3);
    camP.x += sx * 0.9 + Math.sin(time * 0.35) * 0.18;
    camP.y += -sy * 0.45 + Math.sin(time * 0.27) * 0.1;
    camP.y = Math.max(0.6, camP.y);
    camera.position.copy(camP);
    camera.lookAt(camL);
    const seg = Math.min(KEYS.length - 2, Math.floor(p * (KEYS.length - 1)));
    const f = p * (KEYS.length - 1) - seg;
    const shift = narrow ? 0 : lerp(KEYS[seg].shift, KEYS[seg + 1].shift, f * f * (3 - 2 * f));
    camera.setViewOffset(W, H, -shift * 0.17 * W, narrow ? 0.2 * H : 0, W, H);
    sky.position.copy(camP);
    stars.position.copy(camP);

    bloom.strength = lerp(0.5, 0.14, d1) * (1 - d2 * 0.6);
    composer.render();
  };

  const dispose = () => {
    disposed = true;
    for (const d of disposables) d.dispose();
    composer.dispose();
    renderer.dispose();
  };

  return { render, resize, dispose };
}
