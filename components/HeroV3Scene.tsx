'use client';

// Hero v3 WebGL scene: lorry on a bright open road, document cards that pile
// up (act 1), get pulled into the orange agent node and flip to DONE (act 2),
// then a clear road as the camera rises top-down (act 3).
//
// Everything is a pure function of scroll progress p (plus a wobble clock), so
// poster mode can pin any state and the live canvas can crossfade in over a
// poster at exactly the matching camera position.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HERO_V3_MODEL_URL, clamp01, smoothstep } from '@/lib/heroV3Timeline';

// ── Palette ──────────────────────────────────────────────────────────────────
const BG = 0xf5f2ef;
const GROUND = 0xe9e3d9;
const ROAD = 0x77716a;
const ACCENT = 0xe8612d;
const TREE = 0x93a088;
const TRUNK = 0x9a8a78;
const BLOOM_LAYER = 1;
const LORRY_HEIGHT = 3.8;

// ── Route (extends the v2 route so the road runs well past both ends) ─────────
const ROUTE_PTS: [number, number][] = [
  [9.0, 45], [7.5, 33], [5.5, 21], [2.5, 10.5], [-2.5, 1.5], [-4.5, -9], [-2.5, -19.5],
  [3.0, -28.5], [5.5, -39], [3.0, -49.5], [-0.5, -60], [-3.5, -71], [-2.5, -83],
  [2.5, -94], [6.0, -106], [4.0, -118], [-1.0, -130], [-4.0, -142], [-3.0, -156],
];
const LORRY_START: [number, number] = [5.5, 21];
const DRIVE_TOTAL = 115; // world units driven across the whole hero (route has ~55 more ahead)

// ── Camera shots ─────────────────────────────────────────────────────────────
// yaw: 0 = in front of the lorry, 90 = side-on, 180 = behind (degrees)
// size: target size of the lorry on screen (fraction of frame width, or of
//       frame height when fh = 1). Distance is solved every frame to hit it.
// sx/sy: lens shift of the aim point in NDC (sx 0.36 = 68% across the frame)
// ay/az: aim point, as fractions of lorry height / half-length
interface Shot { p: number; yaw: number; pitch: number; size: number; fh: number; fov: number; sx: number; sy: number; ay: number; az: number }

const DESKTOP_SHOTS: Shot[] = [
  { p: 0.0, yaw: 38, pitch: 9, size: 0.4, fh: 0, fov: 30, sx: 0.36, sy: -0.08, ay: 0.55, az: 0 },
  { p: 0.28, yaw: 33, pitch: 8, size: 0.44, fh: 0, fov: 30, sx: 0.36, sy: -0.08, ay: 0.55, az: 0 },
  { p: 0.4, yaw: 90, pitch: 9, size: 0.44, fh: 0, fov: 30, sx: 0.46, sy: -0.4, ay: 0.8, az: 0.1 },
  { p: 0.6, yaw: 84, pitch: 11, size: 0.44, fh: 0, fov: 30, sx: 0.46, sy: -0.4, ay: 0.8, az: 0.1 },
  { p: 0.68, yaw: 120, pitch: 30, size: 0.38, fh: 0, fov: 32, sx: 0.4, sy: -0.3, ay: 0.5, az: 0.6 },
  { p: 0.76, yaw: 165, pitch: 52, size: 0.26, fh: 1, fov: 34, sx: 0.36, sy: -0.1, ay: 0.3, az: 1.2 },
  { p: 1.0, yaw: 212, pitch: 76, size: 0.28, fh: 1, fov: 34, sx: 0.36, sy: -0.1, ay: 0, az: 1.8 },
];

// Mobile: no side-on tracking shot. Front 3/4, then higher 3/4, then top-down.
const MOBILE_SHOTS: Shot[] = [
  { p: 0.0, yaw: 36, pitch: 12, size: 0.56, fh: 0, fov: 36, sx: 0, sy: -0.4, ay: 0.55, az: 0 },
  { p: 0.28, yaw: 32, pitch: 12, size: 0.58, fh: 0, fov: 36, sx: 0, sy: -0.4, ay: 0.55, az: 0 },
  { p: 0.42, yaw: 28, pitch: 24, size: 0.52, fh: 0, fov: 36, sx: 0, sy: -0.36, ay: 0.9, az: 0.1 },
  { p: 0.6, yaw: 22, pitch: 28, size: 0.52, fh: 0, fov: 36, sx: 0, sy: -0.36, ay: 0.9, az: 0.1 },
  { p: 0.68, yaw: 90, pitch: 40, size: 0.5, fh: 0, fov: 37, sx: 0, sy: -0.1, ay: 0.5, az: 0.6 },
  { p: 0.76, yaw: 140, pitch: 55, size: 0.22, fh: 1, fov: 38, sx: 0, sy: 0.02, ay: 0.3, az: 1.2 },
  { p: 1.0, yaw: 178, pitch: 76, size: 0.22, fh: 1, fov: 38, sx: 0, sy: 0.06, ay: 0, az: 1.8 },
];

function sampleShot(shots: Shot[], p: number, out: Shot): Shot {
  let i = 0;
  while (i < shots.length - 2 && p > shots[i + 1].p) i++;
  const a = shots[i];
  const b = shots[i + 1];
  const u = smoothstep(a.p, b.p, p);
  (Object.keys(a) as (keyof Shot)[]).forEach((k) => { out[k] = a[k] + (b[k] - a[k]) * u; });
  return out;
}

// ── Lorry drive profile: parked in act 1, rolls in act 2, drives on in act 3 ─
function buildDriveTable(n = 512) {
  // Rolling from the first scroll notch: constant speed through acts 1-2,
  // accelerating into the act 3 open road.
  const vel = (p: number) => 1 + 1.5 * smoothstep(0.64, 0.78, p);
  const table = new Float32Array(n + 1);
  for (let i = 1; i <= n; i++) table[i] = table[i - 1] + vel((i - 0.5) / n) / n;
  const total = table[n];
  for (let i = 0; i <= n; i++) table[i] = (table[i] / total) * DRIVE_TOTAL;
  return (p: number) => {
    const x = clamp01(p) * n;
    const i = Math.min(n - 1, Math.floor(x));
    return table[i] + (table[i + 1] - table[i]) * (x - i);
  };
}

// ── Document cards ───────────────────────────────────────────────────────────
// Invented customers and numbers only. Never real clients.
interface CardSpec { title: string; time: string; l1: string; l2: string; problem: string; icon: 'mail' | 'pod' | 'invoice' | 'portal' | 'sheet' }
const CARD_TYPES: CardSpec[] = [
  { icon: 'mail', title: 'New order email', time: '07:42', l1: 'Hartley Freight · 26 pallets', l2: 'Leeds DC to Bristol, Thu AM', problem: 'NOT KEYED IN' },
  { icon: 'pod', title: 'POD · JOB-48213', time: '14:32', l1: 'Ridgeway Foods, Avonmouth', l2: 'Signed copy not received', problem: 'MISSING POD' },
  { icon: 'invoice', title: 'Invoice INV-20917', time: 'Due 12 Oct', l1: 'Kestrel Building Supplies', l2: '£1,284.60 · 3 drops', problem: 'OVERDUE' },
  { icon: 'portal', title: 'Customer portal', time: '6h ago', l1: 'Northgate Retail bookings', l2: '3 new loads waiting', problem: 'NOT CHECKED' },
  { icon: 'sheet', title: 'Rates · row 214', time: 'v7', l1: 'JOB-48197 · Pennine Drinks', l2: '£486.00 vs £512.00 quoted', problem: 'MISMATCH' },
];
const TEX_W = 640;
const TEX_H = 400;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawIcon(ctx: CanvasRenderingContext2D, kind: CardSpec['icon'], cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'mail') {
    roundRect(ctx, cx - 17, cy - 12, 34, 24, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 15, cy - 9); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx + 15, cy - 9); ctx.stroke();
  } else if (kind === 'pod') {
    roundRect(ctx, cx - 13, cy - 15, 26, 32, 4); ctx.stroke();
    ctx.fillRect(cx - 7, cy - 19, 14, 7);
    ctx.beginPath(); ctx.moveTo(cx - 7, cy - 2); ctx.lineTo(cx + 7, cy - 2); ctx.moveTo(cx - 7, cy + 7); ctx.lineTo(cx + 4, cy + 7); ctx.stroke();
  } else if (kind === 'invoice') {
    ctx.font = '900 36px "Nunito Sans", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('£', cx, cy + 2);
  } else if (kind === 'portal') {
    roundRect(ctx, cx - 14, cy - 3, 28, 20, 4); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy - 4, 9, Math.PI, 0); ctx.stroke();
  } else {
    roundRect(ctx, cx - 16, cy - 14, 32, 28, 3); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - 4); ctx.lineTo(cx + 16, cy - 4);
    ctx.moveTo(cx - 16, cy + 5); ctx.lineTo(cx + 16, cy + 5);
    ctx.moveTo(cx - 5, cy - 14); ctx.lineTo(cx - 5, cy + 14);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCard(spec: CardSpec, done: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  const state = done ? '#2D8B8B' : '#E8612D';
  const stateDim = done ? 'rgba(45,139,139,0.12)' : 'rgba(232,97,45,0.12)';
  const x = 18, y = 14, w = TEX_W - 36, h = TEX_H - 40;

  ctx.save();
  ctx.shadowColor = 'rgba(31,41,55,0.22)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 24);
  ctx.strokeStyle = '#E5E1DC';
  ctx.lineWidth = 2;
  ctx.stroke();

  // State stripe down the left edge
  ctx.save();
  roundRect(ctx, x, y, w, h, 24);
  ctx.clip();
  ctx.fillStyle = state;
  ctx.fillRect(x, y, 12, h);
  ctx.restore();

  // Icon
  ctx.beginPath();
  ctx.arc(x + 66, y + 62, 34, 0, Math.PI * 2);
  ctx.fillStyle = stateDim;
  ctx.fill();
  drawIcon(ctx, spec.icon, x + 66, y + 62, state);

  // Title + timestamp
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1F2937';
  // Big title: it is the one line that has to read at hero scale
  ctx.font = '900 54px "Nunito Sans", sans-serif';
  ctx.fillText(spec.title, x + 116, y + 82, w - 136);

  // Two data lines
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4B5563';
  ctx.font = '700 36px "Nunito Sans", sans-serif';
  ctx.fillText(spec.l1, x + 40, y + 162, w - 70);
  ctx.fillText(spec.l2, x + 40, y + 210, w - 70);

  // Status chip
  const label = done ? 'DONE' : spec.problem;
  ctx.font = '900 32px "Nunito Sans", sans-serif';
  const tw = ctx.measureText(label).width;
  const chipW = tw + (done ? 92 : 56);
  const cx0 = x + 40, cy0 = y + h - 92;
  roundRect(ctx, cx0, cy0, chipW, 60, 30);
  ctx.fillStyle = state;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  if (done) {
    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx0 + 26, cy0 + 31); ctx.lineTo(cx0 + 37, cy0 + 42); ctx.lineTo(cx0 + 56, cy0 + 19);
    ctx.stroke();
    ctx.restore();
    ctx.fillText(label, cx0 + 68, cy0 + 32);
  } else {
    ctx.fillText(label, cx0 + 28, cy0 + 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function radialTexture(stops: [number, string][]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => grad.addColorStop(o, col));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Card quad sample points (fractions of width/height): 4 corners + centre
const QUAD: [number, number][] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]];

const easeInOut =(x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// Mix shader for selective bloom (bloom texture added on top of the base pass)
const MIX_SHADER = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main(){ gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }',
};

// Debug/QA hook (only populated with ?heroDebug or in poster mode)
type ScreenBox = { minX: number; maxX: number; minY: number; maxY: number };
export interface HeroV3Debug {
  ready: boolean;
  p: number;
  // Screen-space boxes as fractions of the canvas (0..1, y down); null when nothing visible
  lorry: ScreenBox;
  cards: ScreenBox | null;
  node: ScreenBox | null;
  safe: HeroSafeRegion;
  cardsInTextZone: number;
  cardsVisible: number;
  frames: number;
  drive?: number;
  wheelDeg?: number;
  // Screen position (fractions) of a world point, and of the lorry origin
  screenOf?: (x: number, y: number, z: number) => [number, number];
  lorryScreen?: () => [number, number];
  // World position of the visible marker post nearest the lorry
  nearestPost?: () => [number, number, number] | null;
  routeLeft?: () => number;
  check?: (steps: number) => { samples: number; points: number; violations: number; minClearance: number; worst: string };
}

// Part of the canvas the subject (lorry, cards, node) must stay inside, as
// fractions of the canvas (y down). HeroV3 measures it from the text column.
export interface HeroSafeRegion { x0: number; x1: number; y0: number; y1: number }

interface HeroV3SceneProps {
  progressRef: React.MutableRefObject<number>;
  safeRef: React.MutableRefObject<HeroSafeRegion>;
  poster: boolean;
  debug: boolean;
  onReady: () => void;
  onLost?: () => void;
}

export default function HeroV3Scene({ progressRef, safeRef, poster, debug, onReady, onLost }: HeroV3SceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const cbRef = useRef({ onReady, onLost });

  useEffect(() => {
    cbRef.current = { onReady, onLost };
  }, [onReady, onLost]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const isMobile = window.innerWidth < 768;
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    const shots = isMobile ? MOBILE_SHOTS : DESKTOP_SHOTS;
    const driveAt = buildDriveTable();
    let disposed = false;

    // ── Renderer ────────────────────────────────────────────────────────────
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return; // no WebGL: the posters stay on screen
    }
    const dpr = poster ? window.devicePixelRatio : Math.min(window.devicePixelRatio, 1.5);
    let W = mount.clientWidth;
    let H = mount.clientHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H);
    renderer.setClearColor(BG, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);
    const onContextLost = (e: Event) => { e.preventDefault(); cbRef.current.onLost?.(); };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(BG, isMobile ? 70 : 90, isMobile ? 210 : 260);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.75;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(30, W / H, 0.5, 700);
    const disposables: { dispose: () => void }[] = [envRT];
    const track = <T extends { dispose: () => void }>(d: T) => { disposables.push(d); return d; };

    // ── Lights ──────────────────────────────────────────────────────────────
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc2, 0.5));
    const sun = new THREE.DirectionalLight(0xfff4e6, 0.85);
    sun.castShadow = !isMobile;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const SUN_OFFSET = new THREE.Vector3(-14, 28, 16);

    // ── Route + road ────────────────────────────────────────────────────────
    const route = new THREE.CatmullRomCurve3(ROUTE_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5);
    const routeLen = route.getLength();
    const ROUTE_N = 600;
    const routeSamples = route.getSpacedPoints(ROUTE_N);
    let startS = 0;
    {
      let best = Infinity;
      routeSamples.forEach((pt, i) => {
        const d = Math.hypot(pt.x - LORRY_START[0], pt.z - LORRY_START[1]);
        if (d < best) { best = d; startS = (i / ROUTE_N) * routeLen; }
      });
    }

    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    function stripPositions(offset: number, halfW: number, s0: number, s1: number, steps: number, y: number, pos: number[], idx: number[]) {
      const base = pos.length / 3;
      for (let i = 0; i <= steps; i++) {
        const u = clamp01((s0 + ((s1 - s0) * i) / steps) / routeLen);
        route.getPointAt(u, tmpP);
        route.getTangentAt(u, tmpT);
        const nx = -tmpT.z, nz = tmpT.x; // left normal in XZ
        const cx = tmpP.x + nx * offset, cz = tmpP.z + nz * offset;
        pos.push(cx + nx * halfW, y, cz + nz * halfW, cx - nx * halfW, y, cz - nz * halfW);
        if (i < steps) {
          const b = base + i * 2;
          idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); // wound to face +Y
        }
      }
    }
    function stripMesh(pos: number[], idx: number[], mat: THREE.Material) {
      const g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return new THREE.Mesh(g, mat);
    }

    // Ground, road and markings are coplanar-ish: draw them first, in order,
    // without depth writes, so distant top-down shots never z-fight.
    const groundMat = track(new THREE.MeshBasicMaterial({ color: GROUND, depthWrite: false }));
    const groundGeo = track(new THREE.PlaneGeometry(1400, 1400));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -50);
    ground.renderOrder = -3;
    scene.add(ground);

    {
      const pos: number[] = [], idx: number[] = [];
      stripPositions(0, 3.6, 0, routeLen, 500, 0.01, pos, idx);
      const road = stripMesh(pos, idx, track(new THREE.MeshBasicMaterial({ color: ROAD, depthWrite: false })));
      road.renderOrder = -2;
      scene.add(road);
    }
    {
      const pos: number[] = [], idx: number[] = [];
      stripPositions(3.2, 0.09, 0, routeLen, 500, 0.02, pos, idx);
      stripPositions(-3.2, 0.09, 0, routeLen, 500, 0.02, pos, idx);
      const edges = stripMesh(pos, idx, track(new THREE.MeshBasicMaterial({ color: ACCENT, depthWrite: false })));
      edges.renderOrder = -1;
      scene.add(edges);
    }
    {
      const pos: number[] = [], idx: number[] = [];
      for (let s = 0; s < routeLen - 2; s += 3.2) stripPositions(0, 0.08, s, s + 1.4, 2, 0.02, pos, idx);
      const dashes = stripMesh(pos, idx, track(new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false })));
      dashes.renderOrder = -1;
      scene.add(dashes);
    }

    // ── Roadside trees + marker posts (instanced, deterministic) ────────────
    // These are the speed cues: the camera tracks the lorry, so motion reads
    // from the road and these objects sliding past. Any instance that would
    // sit in the text column is scaled away per frame (see maskProps).
    const spots: THREE.Matrix4[] = [];
    const trunks: THREE.Matrix4[] = [];
    const treeKill: boolean[] = [];
    let canopy: THREE.InstancedMesh | null = null;
    let trunk: THREE.InstancedMesh | null = null;
    const posts: THREE.Matrix4[] = [];
    const bands: THREE.Matrix4[] = [];
    let postMesh: THREE.InstancedMesh | null = null;
    let bandMesh: THREE.InstancedMesh | null = null;
    {
      const rng = mulberry32(7);
      const step = isMobile ? 7 : 5;
      for (let s = 0; s < routeLen; s += step) {
        for (const side of [-1, 1]) {
          if (rng() > 0.62) continue;
          const u = s / routeLen;
          route.getPointAt(u, tmpP);
          route.getTangentAt(u, tmpT);
          const lat = side * (8 + rng() * 18);
          const x = tmpP.x - tmpT.z * lat, z = tmpP.z + tmpT.x * lat;
          let near = Infinity;
          for (let i = 0; i <= ROUTE_N; i += 4) near = Math.min(near, Math.hypot(routeSamples[i].x - x, routeSamples[i].z - z));
          if (near < 7) continue;
          const h = 3.2 + rng() * 3.2;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, h * 0.62, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6.28, 0)), new THREE.Vector3(h * 0.42, h * 0.5, h * 0.42));
          spots.push(m);
          trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h * 0.18, z), new THREE.Quaternion(), new THREE.Vector3(h * 0.07, h * 0.36, h * 0.07)));
        }
      }
      const canopyGeo = track(new THREE.IcosahedronGeometry(1, 0));
      const canopyMat = track(new THREE.MeshLambertMaterial({ color: TREE, flatShading: true }));
      canopy = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
      spots.forEach((m, i) => canopy.setMatrixAt(i, m));
      canopy.castShadow = !isMobile;
      scene.add(canopy);
      const trunkGeo = track(new THREE.CylinderGeometry(1, 1, 1, 5));
      const trunkMat = track(new THREE.MeshLambertMaterial({ color: TRUNK }));
      trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
      trunks.forEach((m, i) => trunk.setMatrixAt(i, m));
      scene.add(trunk);
      spots.forEach(() => treeKill.push(false));

      // Marker posts on both verges every 6 units: white post, orange band
      for (let s = 0; s < routeLen; s += 6) {
        const u = s / routeLen;
        route.getPointAt(u, tmpP);
        route.getTangentAt(u, tmpT);
        for (const side of [-1, 1]) {
          const lat = side * 4.6;
          const x = tmpP.x - tmpT.z * lat, z = tmpP.z + tmpT.x * lat;
          posts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.6, z), new THREE.Quaternion(), new THREE.Vector3(0.11, 1.2, 0.11)));
          bands.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 1.05, z), new THREE.Quaternion(), new THREE.Vector3(0.125, 0.22, 0.125)));
        }
      }
      const postGeo = track(new THREE.CylinderGeometry(1, 1, 1, 6));
      postMesh = new THREE.InstancedMesh(postGeo, track(new THREE.MeshLambertMaterial({ color: 0xffffff })), posts.length);
      bandMesh = new THREE.InstancedMesh(postGeo, track(new THREE.MeshBasicMaterial({ color: ACCENT })), bands.length);
      posts.forEach((m, i) => postMesh!.setMatrixAt(i, m));
      bands.forEach((m, i) => bandMesh!.setMatrixAt(i, m));
      scene.add(postMesh, bandMesh);
    }

    // Per-frame text-column mask: shrink any roadside instance whose projected
    // extent reaches into the text column (desktop: left of safe.x0; mobile:
    // above safe.y0), easing over a narrow band so nothing pops.
    const mPos = new THREE.Vector3();
    const mQ = new THREE.Quaternion();
    const mS = new THREE.Vector3();
    const mOut = new THREE.Matrix4();
    function maskOne(base: THREE.Matrix4, killed: boolean): number {
      if (killed) return 0;
      base.decompose(mPos, mQ, mS);
      let edge = Infinity;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        mProbe.set(mPos.x + dx * mS.x, mPos.y + dy * mS.y * 0.5, mPos.z).applyMatrix4(camera.matrixWorldInverse);
        if (mProbe.z > -camera.near) return 1; // behind the camera: invisible anyway
        mProbe.applyMatrix4(camera.projectionMatrix);
        edge = Math.min(edge, isMobile ? (1 - mProbe.y) / 2 : (mProbe.x + 1) / 2);
      }
      const safe = safeRef.current;
      return smoothstep(isMobile ? safe.y0 : safe.x0, (isMobile ? safe.y0 : safe.x0) + 0.05, edge);
    }
    const mProbe = new THREE.Vector3();
    function applyMask(mesh: THREE.InstancedMesh | null, list: THREE.Matrix4[], scales: number[]) {
      if (!mesh) return;
      list.forEach((base, i) => {
        base.decompose(mPos, mQ, mS);
        mS.multiplyScalar(Math.max(0.0001, scales[i]));
        mOut.compose(mPos, mQ, mS);
        mesh.setMatrixAt(i, mOut);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    function maskProps() {
      const ts = spots.map((m, i) => maskOne(m, treeKill[i]));
      applyMask(canopy, spots, ts);
      applyMask(trunk, trunks, ts);
      const ps = posts.map((m) => maskOne(m, false));
      applyMask(postMesh, posts, ps);
      applyMask(bandMesh, bands, ps);
    }

    // ── Rig: follows the lorry along the route (cards + node live in here) ──
    const rig = new THREE.Group();
    scene.add(rig);
    // Ground and road are unlit (exact brand colours); this plane catches the
    // lorry shadow on top of them.
    const shadowCatcher = new THREE.Mesh(track(new THREE.PlaneGeometry(70, 70)), track(new THREE.ShadowMaterial({ opacity: 0.16 })));
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.035;
    shadowCatcher.receiveShadow = true;
    shadowCatcher.visible = !isMobile;
    rig.add(shadowCatcher);
    const model = new THREE.Group();
    rig.add(model);

    // Lorry dimensions (replaced with the real bbox once the model loads)
    let halfX = 1.3, halfZ = 6.5, lorryH = LORRY_HEIGHT;
    const bboxCorners: THREE.Vector3[] = [];
    const setBBox = () => {
      bboxCorners.length = 0;
      for (const x of [-halfX, halfX]) for (const y of [0, lorryH]) for (const z of [-halfZ, halfZ]) bboxCorners.push(new THREE.Vector3(x, y, z));
    };
    setBBox();

    // Soft contact shadow under the lorry
    const blobTex = track(radialTexture([[0, 'rgba(70,55,40,0.55)'], [0.55, 'rgba(70,55,40,0.22)'], [1, 'rgba(70,55,40,0)']]));
    const blob = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), track(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.03;
    rig.add(blob);

    // ── Agent node ──────────────────────────────────────────────────────────
    const node = new THREE.Group();
    rig.add(node);
    const coreMat = track(new THREE.MeshBasicMaterial({ color: ACCENT }));
    const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 32, 32)), coreMat);
    core.layers.enable(BLOOM_LAYER);
    const hotMat = track(new THREE.MeshBasicMaterial({ color: 0xffd2bd }));
    const hot = new THREE.Mesh(track(new THREE.SphereGeometry(0.34, 24, 24)), hotMat);
    hot.position.z = 0.4;
    hot.layers.enable(BLOOM_LAYER);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85 }));
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(1.15, 0.06, 12, 64)), ringMat);
    ring.layers.enable(BLOOM_LAYER);
    const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(1.5, 0.035, 8, 64)), ringMat);
    ring2.layers.enable(BLOOM_LAYER);
    const haloTex = track(radialTexture([[0, 'rgba(232,97,45,0.65)'], [0.35, 'rgba(232,97,45,0.28)'], [1, 'rgba(232,97,45,0)']]));
    const haloMat = track(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false }));
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(4.2);
    node.add(halo, core, hot, ring, ring2);
    node.visible = false;
    const nodeLocal = new THREE.Vector3();

    // ── Cards ───────────────────────────────────────────────────────────────
    // Hard rule: no card ever intersects the lorry. Every card is bounded by a
    // sphere of radius CARD_R * scale around its centre; keeping that centre
    // outside the lorry box grown by (KEEP_OUT + radius) on every axis
    // guarantees all four corners stay at least KEEP_OUT away from the lorry,
    // whatever way the card is facing, wobbling or flipping.
    interface Card {
      group: THREE.Group; fm: THREE.MeshBasicMaterial; bm: THREE.MeshBasicMaterial;
      roof: boolean; s0: number; d: number; ax: number; az: number; y: number;
      drift: number; ph: number; f1: number; f2: number; f3: number; cap: number;
    }
    const cards: Card[] = [];
    const CARD_COUNT = isMobile ? 12 : 13;
    const CARD_W = isMobile ? 4.0 : 4.8;
    const CARD_H = (CARD_W * TEX_H) / TEX_W;
    const CARD_R = Math.hypot(CARD_W / 2, CARD_H / 2);
    const KEEP_OUT = 0.5;
    const JITTER = 0.3;
    const CAP_DUR = 0.1;
    const streamB = new THREE.Vector3();

    function buildCards() {
      const aniso = renderer.capabilities.getMaxAnisotropy();
      const front = CARD_TYPES.map((t) => track(drawCard(t, false, aniso)));
      const back = CARD_TYPES.map((t) => track(drawCard(t, true, aniso)));
      const geo = track(new THREE.PlaneGeometry(CARD_W, CARD_H));
      const rng = mulberry32(42);
      const order = Array.from({ length: CARD_COUNT }, (_, i) => i).sort(() => rng() - 0.5);
      const ringCount = Math.ceil(CARD_COUNT / 2);
      for (let i = 0; i < CARD_COUNT; i++) {
        const type = i % CARD_TYPES.length;
        const fm = track(new THREE.MeshBasicMaterial({ map: front[type], transparent: true, alphaTest: 0.02, fog: false }));
        const bm = track(new THREE.MeshBasicMaterial({ map: back[type], transparent: true, alphaTest: 0.02, fog: false }));
        const fMesh = new THREE.Mesh(geo, fm);
        const bMesh = new THREE.Mesh(geo, bm);
        bMesh.rotation.y = Math.PI;
        const group = new THREE.Group();
        group.add(fMesh, bMesh);
        rig.add(group);
        const roof = i >= ringCount;
        const ri = roof ? i - ringCount : i;
        const rn = roof ? CARD_COUNT - ringCount : ringCount;
        cards.push({
          group, fm, bm, roof,
          // ring cards: spread round the lorry on a rounded rectangle
          s0: (ri + 0.15 + rng() * 0.5) / rn,
          d: KEEP_OUT + CARD_R + JITTER + 0.1 + rng() * 0.6,
          // roof cards: hover over the lorry's footprint, above its roof
          ax: (rng() - 0.5) * 1.6, az: (ri + 0.5) / rn * 2 - 1 + (rng() - 0.5) * 0.25,
          y: rng(),
          drift: 0.5 + rng() * 0.6,
          ph: rng() * Math.PI * 2, f1: 0.8 + rng() * 0.9, f2: 1.1 + rng() * 1.2, f3: 0.25 + rng() * 0.3,
          cap: 0.35 + (order[i] / Math.max(1, CARD_COUNT - 1)) * 0.2,
        });
      }
    }

    // Point on a rounded rectangle offset d outside the lorry footprint
    // (u in 0..1 around the perimeter). Its distance to the footprint is d.
    function stadium(u: number, d: number, out: THREE.Vector3) {
      const hx = halfX, hz = halfZ;
      const segs = [2 * hz, (Math.PI / 2) * d, 2 * hx, (Math.PI / 2) * d, 2 * hz, (Math.PI / 2) * d, 2 * hx, (Math.PI / 2) * d];
      const total = segs.reduce((a, b) => a + b, 0);
      let s = (((u % 1) + 1) % 1) * total;
      let i = 0;
      while (s > segs[i] && i < 7) { s -= segs[i]; i++; }
      const f = segs[i] > 0 ? s / segs[i] : 0;
      const arc = (cx: number, cz: number, a0: number) => out.set(cx + d * Math.cos(a0 + f * Math.PI / 2), 0, cz + d * Math.sin(a0 + f * Math.PI / 2));
      switch (i) {
        case 0: return out.set(hx + d, 0, -hz + f * 2 * hz);
        case 1: return arc(hx, hz, 0);
        case 2: return out.set(hx - f * 2 * hx, 0, hz + d);
        case 3: return arc(-hx, hz, Math.PI / 2);
        case 4: return out.set(-hx - d, 0, hz - f * 2 * hz);
        case 5: return arc(-hx, -hz, Math.PI);
        case 6: return out.set(-hx + f * 2 * hx, 0, -hz - d);
        default: return arc(hx, -hz, Math.PI * 1.5);
      }
    }

    // Final safety net (should rarely act): if a card centre is inside the
    // grown lorry box, push it out through the nearest side or the roof
    // (captured cards always go over the roof). Never through the ground.
    function keepOut(pos: THREE.Vector3, r: number, overTheTop: boolean) {
      const g = KEEP_OUT + r + 0.02;
      const ex = halfX + g, ez = halfZ + g, top = lorryH + 0.02 + g;
      if (Math.abs(pos.x) >= ex || Math.abs(pos.z) >= ez || pos.y >= top) return;
      const px = ex - Math.abs(pos.x), pz = ez - Math.abs(pos.z), py = top - pos.y;
      if (overTheTop || (py <= px && py <= pz)) pos.y = top;
      else if (px <= pz) pos.x = Math.sign(pos.x || 1) * ex;
      else pos.z = Math.sign(pos.z || 1) * ez;
    }

    // ── Bloom (desktop only, node only) ─────────────────────────────────────
    let bloomComposer: EffectComposer | null = null;
    let finalComposer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isMobile && !isSafari) {
      bloomComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
      bloomComposer.renderToScreen = false;
      bloomComposer.setPixelRatio(dpr * 0.5);
      bloomComposer.setSize(W, H);
      bloomComposer.addPass(new RenderPass(scene, camera, undefined, new THREE.Color(0x000000), 1));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.4, 0.35, 0);
      bloomComposer.addPass(bloomPass);
      const mix = new ShaderPass(new THREE.ShaderMaterial({
        uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture } },
        vertexShader: MIX_SHADER.vertexShader,
        fragmentShader: MIX_SHADER.fragmentShader,
      }), 'baseTexture');
      mix.needsSwap = true;
      finalComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
      finalComposer.setPixelRatio(dpr);
      finalComposer.setSize(W, H);
      finalComposer.addPass(new RenderPass(scene, camera));
      finalComposer.addPass(mix);
      finalComposer.addPass(new OutputPass());
    }

    // ── Model ───────────────────────────────────────────────────────────────
    const wheels: THREE.Object3D[] = [];
    let wheelRadius = 0.5;
    let modelReady = false;
    let cardsReady = false;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      HERO_V3_MODEL_URL,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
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
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = (Array.isArray(obj.material) ? obj.material : [obj.material]) as THREE.MeshStandardMaterial[];
          if (mats.some((m) => (m.name || '').toLowerCase().includes('inside')) || obj.name.toLowerCase().includes('steer')) {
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
              m.color.set(name.includes('light') ? 0xf2efe9 : 0x23272e);
              m.roughness = 0.12;
              m.metalness = 0.3;
            }
          }
          if (/wheel/i.test(obj.name)) wheelMeshes.push(obj);
        });

        // Wheels: re-parent under a pivot at their own centre so they can roll
        for (const w of wheelMeshes) {
          const parent = w.parent;
          if (!parent) continue;
          w.geometry.computeBoundingBox();
          const bb = w.geometry.boundingBox!;
          const centre = bb.getCenter(new THREE.Vector3()).applyMatrix4(w.matrix);
          const pivot = new THREE.Object3D();
          pivot.position.copy(centre);
          parent.add(pivot);
          w.position.sub(centre);
          pivot.add(w);
          wheels.push(pivot);
        }
        root.updateMatrixWorld(true);
        if (wheelMeshes[0]) {
          const wb = new THREE.Box3().setFromObject(wheelMeshes[0]);
          wheelRadius = Math.max(0.2, wb.getSize(new THREE.Vector3()).y / 2);
        }

        const fb = new THREE.Box3().setFromObject(root);
        const fs = fb.getSize(new THREE.Vector3());
        halfX = fs.x / 2;
        halfZ = fs.z / 2;
        lorryH = fs.y;
        setBBox();

        model.add(root);
        blob.scale.set(fs.x * 1.9, fs.z * 1.18, 1);
        // Node sits above the cab, clear of a full-size card's keep-out
        nodeLocal.set(0, lorryH + KEEP_OUT + CARD_R + 0.6, halfZ * 0.55);
        node.position.copy(nodeLocal);
        streamB.set(halfX + 1.2, lorryH + KEEP_OUT + CARD_R + 1.2, halfZ * 0.2);
        modelReady = true;
        maybeReady();
      },
      undefined,
      () => {
        // Model blocked or failed: stay on the posters (no console error)
        console.warn('[hero] lorry model unavailable, keeping poster');
      },
    );

    const fontsLoaded = Promise.all([
      document.fonts.load('800 40px "Nunito Sans"'),
      document.fonts.load('900 30px "Nunito Sans"'),
      document.fonts.load('600 24px "JetBrains Mono"'),
    ]).catch(() => undefined);
    Promise.race([fontsLoaded, new Promise((r) => setTimeout(r, 2500))]).then(() => {
      if (disposed) return;
      buildCards();
      cardsReady = true;
      maybeReady();
    });

    let readyFrames = -1; // counts frames rendered after everything loaded
    function maybeReady() {
      if (modelReady && cardsReady && readyFrames < 0) { cullTrees(); readyFrames = 0; snap = true; }
    }

    // Remove any tree the camera would pass through or look through on its way
    // along all three shots, so no frame is dominated by foliage. (Keeping the
    // text column clean is done per frame by maskProps, so trees can still
    // slide past on the scene side as the lorry drives.)
    function cullTrees() {
      const path: [THREE.Vector3, THREE.Vector3][] = [];
      for (let p = 0; p <= 1.0001; p += 0.01) {
        layout(p, 0);
        path.push([camera.position.clone(), aimW.clone()]);
      }
      const pos = new THREE.Vector3();
      const line = new THREE.Line3();
      const closest = new THREE.Vector3();
      spots.forEach((m, i) => {
        pos.setFromMatrixPosition(m);
        treeKill[i] = path.some(([c, a]) => {
          if (c.distanceTo(pos) < (isMobile ? 34 : 22)) return true;
          line.set(c, a);
          line.closestPointToPoint(pos, true, closest);
          return closest.distanceTo(pos) < (isMobile ? 9 : 7);
        });
      });
    }

    // ── Debug hook ──────────────────────────────────────────────────────────
    const dbg: HeroV3Debug = { ready: false, p: 0, lorry: { minX: 0, maxX: 0, minY: 0, maxY: 0 }, cards: null, node: null, safe: { ...safeRef.current }, cardsInTextZone: 0, cardsVisible: 0, frames: 0 };
    if (debug || poster) (window as unknown as { __heroV3: HeroV3Debug }).__heroV3 = dbg;

    // Deterministic keep-out proof: sample progress 0..1 at `steps` points and
    // several wobble times; test every card's 4 corners + centre against the
    // lorry box grown by KEEP_OUT. Returns violations and the min clearance.
    dbg.check = (steps: number) => {
      let violations = 0, points = 0, samples = 0, minClearance = Infinity, worst = '';
      const topY = lorryH + 0.012; // includes the idle bounce
      for (let i = 0; i <= steps; i++) {
        const p = i / steps;
        for (const t of [0, 2.3, 7.9, 19.4, 41.7, 88.1]) {
          layout(p, t);
          rig.updateMatrixWorld(true);
          samples++;
          cards.forEach((c, ci) => {
            if (!c.group.visible) return;
            for (const [qx, qy] of QUAD) {
              v.set(qx * CARD_W, qy * CARD_H, 0).applyMatrix4(c.group.matrixWorld);
              rig.worldToLocal(v);
              points++;
              const inside = Math.abs(v.x) < halfX + KEEP_OUT && Math.abs(v.z) < halfZ + KEEP_OUT && v.y < topY + KEEP_OUT && v.y > -KEEP_OUT;
              if (inside) violations++;
              const dx = Math.max(Math.abs(v.x) - halfX, 0), dz = Math.max(Math.abs(v.z) - halfZ, 0), dy = Math.max(-v.y, v.y - topY, 0);
              const cl = Math.hypot(dx, dy, dz);
              if (cl < minClearance) { minClearance = cl; worst = `p=${p.toFixed(3)} t=${t} card=${ci}${c.roof ? ' roof' : ' ring'}${c.group.scale.x < 1 ? ' shrinking' : ''}`; }
            }
          });
        }
      }
      snap = true;
      return { samples, points, violations, minClearance, worst };
    };
    dbg.screenOf = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    dbg.lorryScreen = () => {
      v.set(0, lorryH / 2, 0).applyMatrix4(rig.matrixWorld).project(camera);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    dbg.nearestPost = () => {
      let best: [number, number, number] | null = null, bd = Infinity;
      for (const m of posts) {
        mPos.setFromMatrixPosition(m);
        const d = mPos.distanceTo(rig.position);
        v.copy(mPos).project(camera);
        const sx = (v.x + 1) / 2, sy = (1 - v.y) / 2;
        if (v.z > 1 || sx < safeRef.current.x0 || sx > 1 || sy < 0 || sy > 1) continue;
        if (d < bd) { bd = d; best = [mPos.x, mPos.y, mPos.z]; }
      }
      return best;
    };
    dbg.routeLeft = () => routeLen - startS - driveAt(1);

    // ── Camera solve ────────────────────────────────────────────────────────
    const shot = { ...shots[0] };
    const aimW = new THREE.Vector3();
    const dirW = new THREE.Vector3();
    const v = new THREE.Vector3();
    const box = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

    function projectLorry(): boolean {
      box.minX = box.minY = Infinity;
      box.maxX = box.maxY = -Infinity;
      for (const c of bboxCorners) {
        v.copy(c).applyMatrix4(rig.matrixWorld);
        v.applyMatrix4(camera.matrixWorldInverse);
        if (v.z > -camera.near) return false;
        v.applyMatrix4(camera.projectionMatrix);
        box.minX = Math.min(box.minX, v.x); box.maxX = Math.max(box.maxX, v.x);
        box.minY = Math.min(box.minY, v.y); box.maxY = Math.max(box.maxY, v.y);
      }
      return true;
    }

    // Subject = lorry box + every visible card (as a sphere) + the node.
    // Spheres are stored in rig-local space: [x, y, z, radius].
    const spheres: number[][] = [];
    const ext = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    function projectSubject(): boolean {
      if (!projectLorry()) return false;
      ext.minX = box.minX; ext.maxX = box.maxX; ext.minY = box.minY; ext.maxY = box.maxY;
      const f = 1 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      for (const [x, y, z, r] of spheres) {
        v.set(x, y, z).applyMatrix4(rig.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const depth = -v.z;
        if (depth < camera.near + r) return false;
        const ry = (r * f) / depth;
        const rx = ry / camera.aspect;
        v.applyMatrix4(camera.projectionMatrix);
        ext.minX = Math.min(ext.minX, v.x - rx); ext.maxX = Math.max(ext.maxX, v.x + rx);
        ext.minY = Math.min(ext.minY, v.y - ry); ext.maxY = Math.max(ext.maxY, v.y + ry);
      }
      return true;
    }

    // Camera: direction from the shot, distance = the larger of (a) the shot's
    // lorry size and (b) whatever keeps the whole subject inside the safe
    // region (clear of the text column, inside the frame). Lens shift then
    // places the subject inside that region.
    function placeCamera(p: number) {
      sampleShot(shots, p, shot);
      const safe = safeRef.current;
      const X0 = safe.x0 * 2 - 1, X1 = safe.x1 * 2 - 1;
      const Y0 = 1 - safe.y1 * 2, Y1 = 1 - safe.y0 * 2;
      camera.fov = shot.fov;
      camera.aspect = W / H;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      const yaw = THREE.MathUtils.degToRad(shot.yaw);
      const pitch = THREE.MathUtils.degToRad(shot.pitch);
      aimW.set(0, lorryH * shot.ay, halfZ * shot.az).applyMatrix4(rig.matrixWorld);
      dirW.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(rig.quaternion);
      const put = (d: number) => {
        camera.position.copy(aimW).addScaledVector(dirW, d);
        camera.lookAt(aimW);
        camera.updateMatrixWorld();
      };
      const solve = (tooClose: () => boolean) => {
        let lo = Math.log(4), hi = Math.log(1500);
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          put(Math.exp(mid));
          if (tooClose()) lo = mid; else hi = mid;
        }
        return Math.exp(hi);
      };
      const dSize = solve(() => {
        if (!projectLorry()) return true;
        return ((box.maxX - box.minX) / 2) * (1 - shot.fh) + ((box.maxY - box.minY) / 2) * shot.fh > shot.size;
      });
      const dFit = solve(() => !projectSubject() || ext.maxX - ext.minX > X1 - X0 || ext.maxY - ext.minY > Y1 - Y0);
      put(Math.max(dSize, dFit));
      projectSubject();
      // Lens shift: the shot's preferred anchor, clamped so the subject stays in the region
      const clampShift = (want: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, want)));
      const sx = clampShift(shot.sx, X0 - ext.minX, X1 - ext.maxX);
      const sy = clampShift(shot.sy, Y0 - ext.minY, Y1 - ext.maxY);
      camera.setViewOffset(W, H, (-sx * W) / 2, (sy * H) / 2, W, H);
      camera.updateProjectionMatrix();
      projectSubject();
    }

    // ── Per-frame layout ────────────────────────────────────────────────────
    const chaosPos = new THREE.Vector3();
    const camLocal = new THREE.Vector3();
    const q = new THREE.Vector3();

    function placeRig(p: number) {
      const drive = driveAt(p);
      const u = clamp01((startS + drive) / routeLen);
      route.getPointAt(u, tmpP);
      route.getTangentAt(u, tmpT);
      rig.position.set(tmpP.x, 0, tmpP.z);
      rig.rotation.y = Math.atan2(tmpT.x, tmpT.z);
      rig.updateMatrixWorld(true);
      return { drive, u };
    }

    function layout(p: number, t: number) {
      // Lorry along the route
      const { drive, u } = placeRig(p);
      model.position.y = Math.sin(t * 6.0) * 0.012 * smoothstep(0.3, 0.4, p);
      for (const w of wheels) w.rotation.x = drive / wheelRadius;
      dbg.drive = drive;
      dbg.wheelDeg = THREE.MathUtils.radToDeg(drive / wheelRadius);

      // Agent node: switches on at the start of act 2, off as act 3 begins
      const on = smoothstep(0.33, 0.39, p) * (1 - smoothstep(0.6, 0.655, p));
      let pulse = 0;

      // Cards: positions first (the camera framing depends on them)
      const chaos = 1 - 0.65 * smoothstep(0.34, 0.46, p);
      spheres.length = 0;
      const p1 = new THREE.Vector3();
      for (const c of cards) {
        const k = clamp01((p - c.cap) / CAP_DUR);
        if (k >= 1) { c.group.visible = false; continue; }
        c.group.visible = true;
        const s = k < 0.72 ? 1 : 1 - 0.88 * easeInOut((k - 0.72) / 0.28);
        const jit = JITTER * chaos;
        if (c.roof) {
          // Hover above the roof: clear of the lorry by construction
          const top = lorryH + KEEP_OUT + CARD_R + JITTER + 0.1;
          chaosPos.set(
            c.ax * (halfX + 0.8) + Math.sin(t * c.f3 + c.ph) * c.drift,
            top + c.y * 1.4,
            c.az * halfZ * 0.85 + Math.cos(t * c.f3 * 0.8 + c.ph) * c.drift,
          );
        } else {
          // Drift a little around a rounded rectangle at clearance d
          stadium(c.s0 + (Math.sin(t * c.f3 + c.ph) * c.drift) / 40, c.d, chaosPos);
          chaosPos.y = lorryH * (0.3 + c.y * 0.9);
        }
        chaosPos.x += Math.sin(t * c.f2 + c.ph) * jit;
        chaosPos.y += Math.sin(t * c.f1 + c.ph) * jit;
        chaosPos.z += Math.cos(t * c.f2 * 0.7 + c.ph) * jit;
        if (k <= 0) {
          c.group.position.copy(chaosPos);
        } else {
          // Captured: lift straight up over the roof, then into one stream to the node
          const e = easeInOut(k);
          const a = 1 - e;
          p1.copy(chaosPos);
          p1.y = Math.max(chaosPos.y, lorryH + KEEP_OUT + CARD_R + 0.8);
          c.group.position.set(0, 0, 0)
            .addScaledVector(chaosPos, a * a * a)
            .addScaledVector(p1, 3 * a * a * e)
            .addScaledVector(streamB, 3 * a * e * e)
            .addScaledVector(nodeLocal, e * e * e);
          pulse += Math.exp(-Math.pow((k - 0.97) / 0.05, 2));
        }
        keepOut(c.group.position, CARD_R * s, k > 0);
        c.group.scale.setScalar(s);
        const o = 1 - smoothstep(0.82, 1, k);
        c.fm.opacity = o;
        c.bm.opacity = o;
        if (o > 0.05) spheres.push([c.group.position.x, c.group.position.y, c.group.position.z, CARD_R * s]);
      }
      if (on > 0.05) spheres.push([nodeLocal.x, nodeLocal.y, nodeLocal.z, 2.1 * on]);

      placeCamera(p);
      maskProps();

      // Sun + shadow camera follow the lorry
      sun.target.position.copy(rig.position);
      sun.position.copy(rig.position).add(SUN_OFFSET);
      sun.target.updateMatrixWorld();

      // Orientation: face the camera, wobble while chaotic, flip to DONE in the stream
      camLocal.copy(camera.position);
      rig.worldToLocal(camLocal);
      let inText = 0, vis = 0;
      let cb: ScreenBox | null = null;
      for (const c of cards) {
        if (!c.group.visible) continue;
        const k = clamp01((p - c.cap) / CAP_DUR);
        q.copy(camLocal);
        c.group.lookAt(rig.localToWorld(q));
        const wob = chaos * (1 - k);
        c.group.rotateZ(Math.sin(t * c.f1 + c.ph) * 0.2 * wob);
        c.group.rotateX(Math.cos(t * c.f2 + c.ph) * 0.16 * wob);
        c.group.rotateY(Math.PI * easeInOut(clamp01((k - 0.3) / 0.3)));
        if (debug || poster) {
          c.group.updateMatrixWorld(true);
          vis++;
          let left = Infinity;
          for (const [qx, qy] of QUAD) {
            v.set(qx * CARD_W, qy * CARD_H, 0).applyMatrix4(c.group.matrixWorld).project(camera);
            const sx = (v.x + 1) / 2, sy = (1 - v.y) / 2;
            left = Math.min(left, sx);
            cb = cb ? { minX: Math.min(cb.minX, sx), maxX: Math.max(cb.maxX, sx), minY: Math.min(cb.minY, sy), maxY: Math.max(cb.maxY, sy) } : { minX: sx, maxX: sx, minY: sy, maxY: sy };
          }
          if (left < safeRef.current.x0) inText++;
        }
      }
      dbg.cards = cb;
      if (on > 0.05) {
        v.copy(nodeLocal).applyMatrix4(rig.matrixWorld).project(camera);
        const r = (2.1 * on) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.position.distanceTo(v.copy(nodeLocal).applyMatrix4(rig.matrixWorld));
        v.copy(nodeLocal).applyMatrix4(rig.matrixWorld).project(camera);
        dbg.node = { minX: (v.x - r / camera.aspect + 1) / 2, maxX: (v.x + r / camera.aspect + 1) / 2, minY: (1 - v.y - r) / 2, maxY: (1 - v.y + r) / 2 };
      } else dbg.node = null;
      dbg.safe = { ...safeRef.current };

      const pul = Math.min(1, pulse);
      node.visible = on > 0.002;
      node.scale.setScalar(Math.max(0.001, on * (1 + 0.22 * pul)));
      ring.rotation.set(t * 0.6, t * 0.9, 0);
      ring2.rotation.set(-t * 0.4, t * 0.3, t * 0.5);
      haloMat.opacity = on * (0.75 + 0.25 * pul);
      if (bloomPass) bloomPass.strength = 0.35 + 0.45 * pul;

      dbg.p = p;
      dbg.lorry.minX = (box.minX + 1) / 2;
      dbg.lorry.maxX = (box.maxX + 1) / 2;
      dbg.lorry.minY = (1 - box.maxY) / 2;
      dbg.lorry.maxY = (1 - box.minY) / 2;
      dbg.cardsInTextZone = inText;
      dbg.cardsVisible = vis;

      drawMini(p, u);
      return on;
    }

    // ── Minimap (desktop, acts 2-3) ─────────────────────────────────────────
    const MM_W = 116, MM_H = 64;
    let mmLastU = -1, mmLastO = -1;
    let zMin = Infinity, zMax = -Infinity, xMin = Infinity, xMax = -Infinity;
    routeSamples.forEach((pt) => { zMin = Math.min(zMin, pt.z); zMax = Math.max(zMax, pt.z); xMin = Math.min(xMin, pt.x); xMax = Math.max(xMax, pt.x); });
    const mmX = (z: number) => 8 + ((zMax - z) / (zMax - zMin)) * (MM_W - 16);
    const mmY = (x: number) => MM_H / 2 + ((x - (xMin + xMax) / 2) / (xMax - xMin)) * (MM_H - 24);
    function drawMini(p: number, u: number) {
      const cv = miniRef.current;
      if (!cv || isMobile) return;
      const o = poster ? 0 : smoothstep(0.38, 0.46, p);
      if (Math.abs(o - mmLastO) > 0.01) { cv.style.opacity = o.toFixed(2); mmLastO = o; }
      if (o < 0.01 || Math.abs(u - mmLastU) < 0.0005) return;
      mmLastU = u;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const r = window.devicePixelRatio || 1;
      if (cv.width !== MM_W * r) { cv.width = MM_W * r; cv.height = MM_H * r; }
      ctx.setTransform(r, 0, 0, r, 0, 0);
      ctx.clearRect(0, 0, MM_W, MM_H);
      const upto = Math.round(u * ROUTE_N);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      routeSamples.forEach((pt, i) => (i ? ctx.lineTo(mmX(pt.z), mmY(pt.x)) : ctx.moveTo(mmX(pt.z), mmY(pt.x))));
      ctx.strokeStyle = 'rgba(31,41,55,0.18)';
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= upto; i++) { const pt = routeSamples[i]; if (i) ctx.lineTo(mmX(pt.z), mmY(pt.x)); else ctx.moveTo(mmX(pt.z), mmY(pt.x)); }
      ctx.strokeStyle = '#2D8B8B';
      ctx.stroke();
      const lp = routeSamples[upto];
      ctx.beginPath();
      ctx.arc(mmX(lp.z), mmY(lp.x), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#E8612D';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // ── Resize / visibility ─────────────────────────────────────────────────
    function onResize() {
      if (!mount) return;
      W = mount.clientWidth;
      H = mount.clientHeight;
      renderer.setSize(W, H);
      bloomComposer?.setSize(W, H);
      finalComposer?.setSize(W, H);
    }
    window.addEventListener('resize', onResize);
    let onScreen = true;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
    io.observe(mount);

    // ── Loop ────────────────────────────────────────────────────────────────
    let raf = 0;
    let shown = 0;
    let snap = true;
    let last = performance.now();
    let clock = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!onScreen || readyFrames < 0) return;
      if (!poster) clock += dt;
      const target = progressRef.current;
      if (snap || poster) { shown = target; snap = false; }
      else shown += (target - shown) * (1 - Math.exp(-dt * 11)); // Lenis already smooths; keep this light
      const on = layout(shown, clock);

      if (bloomComposer && finalComposer && on > 0.002) {
        camera.layers.set(BLOOM_LAYER);
        bloomComposer.render();
        camera.layers.set(0);
        finalComposer.render();
      } else {
        renderer.render(scene, camera);
      }

      readyFrames++;
      dbg.frames = readyFrames;
      if (readyFrames === 2) cbRef.current.onReady();
      if (readyFrames === (poster ? 30 : 2)) dbg.ready = true;
    }
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      io.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposables.forEach((d) => d.dispose());
      bloomComposer?.dispose();
      finalComposer?.dispose();
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => {
            Object.values(m).forEach((val) => { if (val instanceof THREE.Texture) val.dispose(); });
            m.dispose();
          });
        }
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [poster, debug, progressRef, safeRef]);

  return (
    <>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0, touchAction: 'pan-y' }} />
      <canvas
        ref={miniRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: 28,
          bottom: 32,
          width: 116,
          height: 64,
          borderRadius: 10,
          background: 'rgba(255,255,255,0.86)',
          border: '1px solid #E5E1DC',
          boxShadow: '0 4px 14px rgba(31,41,55,0.08)',
          opacity: 0,
          pointerEvents: 'none',
          display: 'block',
        }}
      />
    </>
  );
}
