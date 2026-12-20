import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, InstancedMesh, Object3D, type Group, type Mesh } from 'three';
import { Dynamic, Box, BoxInstances, chamferRect, Cyl, DeciduousTree, Plinth, prismGeometry, Sign, useClipWalls, useDisposable, useShape, type Pt, type Tier, type Vec3 } from '../islandHelpers';
import { createTechSignTexture, hash } from '../textures';
import { Person, rigOf, stride, type Pose, type Rig } from './CapstonePeople';

/*
 * Georgia Tech: Tech Tower (the Lettie Pate Whitehead Evans Administration
 * Building, 1888) on the crest of its hill, and the lawn sloping down in
 * front of it, on a clean model base in the Institute's colours (cream
 * stone, a thin gold line, a navy band).
 *
 * The building is red brick trimmed in granite, 130 by 120 feet: a granite
 * garden level, four floors with granite string courses, rectangular windows
 * except on the third floor, where they are arched, gabled pavilions at the
 * front corners, a dark copper-shingled hipped roof with dormers and brick
 * chimneys. The seven-storey tower stands at the middle of the front: the
 * main entrance is a porch at its foot, up a short flight of steps under a
 * granite arch; above the roof it rises three more floors to the TECH signs,
 * gold letters on all four faces, lit, and then the high-pitched roof and
 * its finial.
 *
 * The lawn falls away toward the front, crossed by paths, shaded by big
 * trees, with benches and acorn lamps. Students walk the paths (in at the
 * tower's porch and later out again), sit on the grass, and two toss a
 * frisbee; along the campus drive at the front, the Ramblin' Wreck putters
 * past now and then, through invisible walls at the base's edges.
 */

const HALF = 1.4;
const CH = 0.42;
const T = 0.14; // the hilltop terrace the building stands on
const ROT = Math.PI / 4 - 0.42; // turned a little, so the tower's right side shows too
const BRICK = '#A44E3A';
const BRICK_DK = '#8E4232';
const GRANITE = '#D8D1C3';
const GRANITE_DK = '#BBB2A2';
const COPPER = '#5F4B40';
const COPPER_LT = '#735B4C';
const GLASS = '#26323F';
const GOLD = '#B3A369';
const NAVY = '#003057';
const PEOPLE = 0.5;

const TIERS: Tier[] = [
  [0.13, 0, '#EDE7DA', false, 1],
  [0.008, 0.01, GOLD, true, 1],
  [0.06, 0.02, NAVY, false, 1],
  [0.12, 0.08, '#18202B', false, 0.94],
];
const outline = (inset: number) => chamferRect(-HALF + inset, HALF - inset, -HALF + inset, HALF - inset, CH - inset * 0.4);

const B = { w: 1.0, d: 0.86, z: -0.72 }; // the main block
const FRONT = B.z + B.d / 2; // its front face
const EAVE = T + 0.52;
const RISE = 0.2; // the hipped roof
const TW = 0.24; // the tower
const T_OUT = 0.06; // how far it stands forward of the front
const T_TOP = T + 0.98;
const DRIVE = { z0: 0.98, z1: 1.13 };

const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** the ground's height: the terrace, easing down the lawn to the drive, with a gentle swell across it */
export function groundH(x: number, z: number) {
  const t = Math.min(1, Math.max(0, (z + 0.12) / 1.0));
  const s = t * t * (3 - 2 * t);
  return 0.003 + T * (1 - s) + 0.02 * Math.sin(t * Math.PI) * (1 - Math.min(1, (x / 1.2) ** 2));
}

/* ---------------- the ground ---------------- */

/** the turf: a fan of rings out to the base's outline, draped over the hill, and a stone wall down its edge */
function Terrain() {
  const geo = useDisposable(() => {
    const o = outline(0);
    // resample the outline evenly
    const per: number[] = [];
    let L = 0;
    o.forEach((p, i) => {
      const q = o[(i + 1) % o.length];
      per.push(L);
      L += Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const N = 128;
    const rim: Pt[] = Array.from({ length: N }, (_, j) => {
      const d = (j / N) * L;
      let i = 0;
      while (i < o.length - 1 && per[i + 1] <= d) i++;
      const p = o[i];
      const q = o[(i + 1) % o.length];
      const seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = (d - per[i]) / seg;
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    });
    const K = 22;
    const at = (k: number, j: number): Vec3 => {
      const r = k / K;
      const [x, z] = rim[j % N];
      return [x * r, groundH(x * r, z * r), z * r];
    };
    const pos: number[] = [];
    const col: number[] = [];
    const grass = [new Color('#5F9645'), new Color('#62994A'), new Color('#5C9243'), new Color('#669C4B')];
    const stone = new Color('#E6DFD1');
    const tri = (a: Vec3, b: Vec3, c: Vec3, color: Color) => {
      pos.push(...a, ...b, ...c);
      for (let q = 0; q < 3; q++) col.push(color.r, color.g, color.b);
    };
    let f = 0;
    for (let k = 0; k < K; k++)
      for (let j = 0; j < N; j++) {
        const g = grass[Math.floor(hash(f++ * 1.37) * 4)];
        tri(at(k, j), at(k + 1, j), at(k + 1, j + 1), g);
        if (k) tri(at(k, j), at(k + 1, j + 1), at(k, j + 1), grass[Math.floor(hash(f++ * 2.11) * 4)]);
      }
    // the wall down the edge, where the hill meets the base
    for (let j = 0; j < N; j++) {
      const a = at(K, j);
      const b = at(K, j + 1);
      tri(a, [b[0], 0, b[2]], b, stone);
      tri(a, [a[0], 0, a[2]], [b[0], 0, b[2]], stone);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    // make the turf face up (and so the wall face out)
    if (g.getAttribute('normal').getY(N * 3) < 0) {
      for (let i = 0; i < pos.length; i += 9) for (let q = 0; q < 3; q++) [pos[i + 3 + q], pos[i + 6 + q]] = [pos[i + 6 + q], pos[i + 3 + q]];
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
    }
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial vertexColors roughness={0.92} flatShading />
    </mesh>
  );
}

/** a path draped over the hill: a ribbon `w` wide along a polyline */
function drapedRibbon(pts: Pt[], w: number, lift: number): BufferGeometry {
  const dense: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03));
    for (let k = i ? 1 : 0; k <= n; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const pos: number[] = [];
  const edge = dense.map((p, i) => {
    const a = dense[Math.max(0, i - 1)];
    const b = dense[Math.min(dense.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n: Pt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const v = (s: number): Vec3 => {
      const x = p[0] + (n[0] * w * s) / 2;
      const z = p[1] + (n[1] * w * s) / 2;
      return [x, groundH(x, z) + lift, z];
    };
    return [v(1), v(-1)];
  });
  for (let i = 0; i < dense.length - 1; i++) {
    const [l0, r0] = edge[i];
    const [l1, r1] = edge[i + 1];
    pos.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  if (g.getAttribute('normal').getY(0) < 0) {
    for (let i = 0; i < pos.length; i += 9) for (let q = 0; q < 3; q++) [pos[i + 3 + q], pos[i + 6 + q]] = [pos[i + 6 + q], pos[i + 3 + q]];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  return g;
}

/* the walks: nodes on the lawn and terrace, and the paths between them */
const NODES: Pt[] = [
  [0, -0.12], // 0 the foot of the tower's steps
  [0, 0.38], // 1 the middle of the lawn
  [0, 0.92], // 2 the front walk, middle
  [-0.78, 0.92], // 3 front left
  [0.78, 0.92], // 4 front right
  [-0.74, -0.16], // 5 the terrace, left
  [0.74, -0.16], // 6 the terrace, right
  [-0.74, -0.62], // 7 down the west side
  [0.74, -0.62], // 8 down the east side
  [0, FRONT + T_OUT - 0.012], // 9 in at the porch
];
const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [3, 5],
  [4, 6],
  [5, 0],
  [6, 0],
  [5, 7],
  [6, 8],
  [2, 3],
  [2, 4],
  [0, 9],
];
const DOOR_NODE = 9;

function Walks() {
  const geo = useDisposable(() => {
    const list = EDGES.filter(([a, b]) => a !== DOOR_NODE && b !== DOOR_NODE).map(([a, b], i) => drapedRibbon([NODES[a], NODES[b]], b === 1 || a === 1 ? 0.07 : 0.06, 0.004 + i * 0.0004));
    // the terrace walk under the building's front, and the plaza at the steps
    list.push(drapedRibbon([[-0.74, -0.2], [0.74, -0.2]], 0.1, 0.0035));
    const plaza = prismGeometry(
      Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * 0.12, Math.sin((i / 16) * Math.PI * 2) * 0.12 + 0.38] as Pt),
      0,
      0.001,
    );
    plaza.translate(0, groundH(0, 0.38) + 0.0035, 0);
    list.push(plaza);
    return { list, dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  return (
    <group>
      {geo.list.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial color={i === geo.list.length - 1 ? '#D8CDB4' : '#E4DAC4'} roughness={0.9} flatShading />
        </mesh>
      ))}
      {/* a ring of brick round the plaza at the lawn's middle, and a low planter in it */}
      <mesh position={[0, groundH(0, 0.38) + 0.008, 0.38]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.105, 0.12, 24]} />
        <meshStandardMaterial color={BRICK} roughness={0.85} />
      </mesh>
      <Cyl r={0.045} rb={0.05} h={0.02} pos={[0, groundH(0, 0.38) + 0.012, 0.38]} color={GRANITE_DK} seg={12} />
      <mesh position={[0, groundH(0, 0.38) + 0.03, 0.38]} castShadow>
        <icosahedronGeometry args={[0.035, 0]} />
        <meshStandardMaterial color="#D9A13B" roughness={0.8} flatShading />
      </mesh>
    </group>
  );
}

/** the campus drive along the front, with its sidewalk */
function Drive() {
  const g = useDisposable(() => prismGeometry(chamferRect(-1.22, 1.22, DRIVE.z0, DRIVE.z1, 0.001), 0, 0.006), []);
  const s = useDisposable(() => prismGeometry(chamferRect(-1.2, 1.2, DRIVE.z0 - 0.05, DRIVE.z0, 0.001), 0, 0.01), []);
  const dashes = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ pos: [-1.12 + i * 0.15, 0.0072, (DRIVE.z0 + DRIVE.z1) / 2] as Vec3, size: [0.07, 0.002, 0.005] as Vec3 })), []);
  return (
    <group>
      <mesh geometry={g} receiveShadow>
        <meshStandardMaterial color="#555B63" roughness={0.9} flatShading />
      </mesh>
      <mesh geometry={s} receiveShadow>
        <meshStandardMaterial color="#D9D4C8" roughness={0.9} flatShading />
      </mesh>
      <BoxInstances items={dashes} color="#E9E6DC" shadow={false} />
    </group>
  );
}

/* ---------------- Tech Tower ---------------- */

/** instanced copies of one geometry: boxes, or half-discs (arch heads) */
function Instances({ items, kind = 'box', color, rough = 0.8, metal = 0, glow = 0, emissive, shadow = true }: { items: { pos: Vec3; size: Vec3; rot?: number }[]; kind?: 'box' | 'arch'; color: string; rough?: number; metal?: number; glow?: number; emissive?: string; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useDisposable(() => {
    if (kind === 'box') return new BoxGeometry();
    // a half-disc, flat side down, its face toward +z, unit wide and deep
    return new CylinderGeometry(0.5, 0.5, 1, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  }, [kind]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.pos);
      o.rotation.set(0, it.rot ?? 0, 0);
      o.scale.set(...it.size);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.computeBoundingBox();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, items.length]} castShadow={shadow} receiveShadow>
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive ?? color} emissiveIntensity={glow} flatShading />
    </instancedMesh>
  );
}

/* the floors: where each band of windows sits, and how tall its windows are */
const FLOORS = [
  { y: T + 0.022, h: 0.032, arch: false }, // the garden level, in the granite base
  { y: T + 0.098, h: 0.062, arch: false },
  { y: T + 0.206, h: 0.062, arch: false },
  { y: T + 0.312, h: 0.05, arch: true }, // the third floor: arched
  { y: T + 0.418, h: 0.052, arch: false },
];
const COURSES = [T + 0.078, T + 0.188, T + 0.296, T + 0.402];

type Face = { c: Pt; n: Pt; bays: number[] };

/** the faces of the block, each with its bays (offsets along the face from its centre) */
function faces(): Face[] {
  const hw = B.w / 2;
  const hd = B.d / 2;
  const front = [-0.45, -0.37, -0.29, -0.235, -0.18, 0.18, 0.235, 0.29, 0.37, 0.45];
  const along = (n: number, half: number) => Array.from({ length: n }, (_, i) => -half + (i * 2 * half) / (n - 1));
  return [
    { c: [0, FRONT], n: [0, 1], bays: front },
    { c: [0, B.z - hd], n: [0, -1], bays: along(11, 0.45) },
    { c: [hw, B.z], n: [1, 0], bays: along(9, 0.36) },
    { c: [-hw, B.z], n: [-1, 0], bays: along(9, 0.36) },
  ];
}

function TechTower() {
  const signMap = createTechSignTexture();
  const parts = useMemo(() => {
    const glass: { pos: Vec3; size: Vec3; rot?: number }[] = [];
    const trim: typeof glass = [];
    const archGlass: typeof glass = [];
    const archTrim: typeof glass = [];
    const place = (f: Face, s: number, off: number, y: number, size: Vec3, list: typeof glass) => {
      const rot = Math.atan2(f.n[0], f.n[1]);
      const u: Pt = [Math.cos(rot), -Math.sin(rot)];
      list.push({ pos: [f.c[0] + u[0] * s + f.n[0] * off, y, f.c[1] + u[1] * s + f.n[1] * off], size, rot });
    };
    for (const f of faces()) {
      for (const s of f.bays) {
        // the front pavilions stand a little proud of the wall
        const pav = f.n[1] === 1 && Math.abs(s) > 0.33 ? 0.02 : 0;
        FLOORS.forEach((fl, k) => {
          const w = k === 0 ? 0.034 : 0.036;
          place(f, s, pav + 0.002, fl.y + fl.h / 2, [w, fl.h, 0.006], glass);
          if (fl.arch) {
            place(f, s, pav + 0.0015, fl.y + fl.h, [w + 0.016, w + 0.016, 0.007], archTrim);
            place(f, s, pav + 0.0035, fl.y + fl.h, [w, w, 0.006], archGlass);
          } else if (k) place(f, s, pav + 0.004, fl.y + fl.h + 0.006, [w + 0.014, 0.01, 0.01], trim);
          place(f, s, pav + 0.005, fl.y - 0.004, [w + 0.016, 0.006, 0.012], trim);
        });
      }
    }
    // the tower: paired windows up its front and sides, floor by floor
    const towerFloors = [T + 0.21, T + 0.315, T + 0.42, T + 0.56, T + 0.69, T + 0.82];
    const tz = FRONT + T_OUT;
    towerFloors.forEach((y, k) => {
      const tall = k >= 3 ? 0.075 : 0.055;
      const sides: Face[] = [{ c: [0, tz], n: [0, 1], bays: [-0.035, 0.035] }];
      if (k >= 3) sides.push({ c: [TW / 2, tz - TW / 2], n: [1, 0], bays: [-0.035, 0.035] }, { c: [-TW / 2, tz - TW / 2], n: [-1, 0], bays: [-0.035, 0.035] });
      for (const f of sides)
        for (const s of f.bays) {
          place(f, s, 0.002, y + tall / 2, [0.03, tall, 0.006], glass);
          if (k >= 3) {
            place(f, s, 0.0015, y + tall, [0.044, 0.044, 0.007], archTrim);
            place(f, s, 0.0035, y + tall, [0.03, 0.03, 0.006], archGlass);
          } else place(f, s, 0.004, y + tall + 0.006, [0.042, 0.01, 0.01], trim);
          place(f, s, 0.005, y - 0.004, [0.044, 0.006, 0.012], trim);
        }
    });
    return { glass, trim, archGlass, archTrim };
  }, []);
  const courses = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (const y of COURSES) out.push({ pos: [0, y, B.z], size: [B.w + 0.012, 0.012, B.d + 0.012] });
    // the pavilions' courses and corner quoins
    for (const s of [-1, 1]) {
      for (const y of COURSES) out.push({ pos: [s * 0.41, y, FRONT + 0.011], size: [0.19, 0.012, 0.024] });
      for (const x of [s * 0.322, s * (B.w / 2)]) out.push({ pos: [x, (T + EAVE) / 2, FRONT + 0.012], size: [0.016, EAVE - T, 0.026] });
    }
    for (const [x, z] of [
      [-B.w / 2, B.z - B.d / 2],
      [B.w / 2, B.z - B.d / 2],
    ])
      out.push({ pos: [x, (T + EAVE) / 2, z], size: [0.018, EAVE - T, 0.018] });
    // the tower's courses, all the way up
    for (const y of [...COURSES, T + 0.53, T + 0.66, T + 0.79, T + 0.93]) out.push({ pos: [0, y, FRONT + T_OUT - TW / 2], size: [TW + 0.014, 0.012, TW + 0.014] });
    return out;
  }, []);
  const hip = useDisposable(() => {
    // the hipped roof over the block: front and back trapezoids, hipped ends
    const o = 0.025;
    const x0 = -B.w / 2 - o;
    const x1 = B.w / 2 + o;
    const z0 = B.z - B.d / 2 - o;
    const z1 = FRONT + o;
    const r = (B.w - B.d) / 2;
    const y0 = EAVE;
    const y1 = EAVE + RISE;
    const A: Vec3 = [x0, y0, z1];
    const Bv: Vec3 = [x1, y0, z1];
    const C: Vec3 = [x1, y0, z0];
    const D: Vec3 = [x0, y0, z0];
    const L: Vec3 = [-r, y1, B.z];
    const R: Vec3 = [r, y1, B.z];
    const pos = [...A, ...Bv, ...R, ...A, ...R, ...L, ...C, ...D, ...L, ...C, ...L, ...R, ...Bv, ...C, ...R, ...D, ...A, ...L, ...A, ...D, ...C, ...A, ...C, ...Bv];
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const gable = useShape(
    [
      [-0.1, 0],
      [0.1, 0],
      [0, 0.16],
    ],
    0.3,
  );
  const gableFace = useShape(
    [
      [-0.085, 0],
      [0.085, 0],
      [0, 0.136],
    ],
    0.006,
  );
  const tz = FRONT + T_OUT; // the tower's front face
  const tc = tz - TW / 2; // its centre
  const stage = T_TOP + 0.12;
  return (
    <group>
      {/* the block: brick over a granite base, a granite cornice under the eaves */}
      <Box size={[B.w, EAVE - T, B.d]} pos={[0, (T + EAVE) / 2, B.z]} color={BRICK} rough={0.9} />
      <Box size={[B.w + 0.014, 0.075, B.d + 0.014]} pos={[0, T + 0.0375, B.z]} color={GRANITE_DK} rough={0.9} />
      <Box size={[B.w + 0.03, 0.022, B.d + 0.03]} pos={[0, EAVE - 0.011, B.z]} color={GRANITE} />
      {/* the front pavilions */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.18, EAVE - T - 0.075, 0.02]} pos={[s * 0.41, (T + 0.075 + EAVE) / 2, FRONT + 0.01]} color={BRICK} rough={0.9} />
          <Box size={[0.19, 0.075, 0.034]} pos={[s * 0.41, T + 0.0375, FRONT + 0.01]} color={GRANITE_DK} rough={0.9} />
          {/* their gables, rising off the roof, brick faces edged in copper, an arched window in each */}
          <mesh geometry={gable} position={[s * 0.41, EAVE, FRONT - 0.13]} castShadow>
            <meshStandardMaterial color={COPPER} roughness={0.7} flatShading />
          </mesh>
          <mesh geometry={gableFace} position={[s * 0.41, EAVE + 0.004, FRONT + 0.022]}>
            <meshStandardMaterial color={BRICK_DK} roughness={0.9} flatShading />
          </mesh>
          <Box size={[0.03, 0.05, 0.006]} pos={[s * 0.41, EAVE + 0.045, FRONT + 0.026]} color={GLASS} rough={0.3} />
          <mesh position={[s * 0.41, EAVE + 0.07, FRONT + 0.026]} rotation-z={0}>
            <circleGeometry args={[0.015, 10, 0, Math.PI]} />
            <meshStandardMaterial color={GLASS} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <Instances items={parts.glass} color={GLASS} rough={0.25} metal={0.3} glow={0.07} emissive="#FFD9A0" />
      <Instances items={parts.archGlass} kind="arch" color={GLASS} rough={0.25} metal={0.3} glow={0.07} emissive="#FFD9A0" shadow={false} />
      <Instances items={parts.trim} color={GRANITE} shadow={false} />
      <Instances items={parts.archTrim} kind="arch" color={GRANITE} shadow={false} />
      <BoxInstances items={courses} color={GRANITE} shadow={false} />
      {/* the roof: copper shingles, ribbed, with dormers and chimneys */}
      <mesh geometry={hip} castShadow receiveShadow>
        <meshStandardMaterial color={COPPER} roughness={0.7} flatShading />
      </mesh>
      {[-0.32, -0.12, 0.12, 0.32].map((x) => (
        <group key={x} position={[x, EAVE + 0.07, B.z - B.d / 2 + 0.12]} rotation-y={Math.PI}>
          <Box size={[0.06, 0.05, 0.07]} pos={[0, 0.025, 0]} color={COPPER_LT} />
          <Box size={[0.03, 0.03, 0.004]} pos={[0, 0.025, 0.036]} color={GLASS} rough={0.3} />
          <mesh position={[0, 0.055, 0]} rotation-y={Math.PI / 4} castShadow>
            <coneGeometry args={[0.05, 0.03, 4]} />
            <meshStandardMaterial color={COPPER} flatShading />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (B.w / 2 - 0.12), EAVE + 0.07, B.z]} rotation-y={(s * Math.PI) / 2}>
          <Box size={[0.06, 0.05, 0.07]} pos={[0, 0.025, 0]} color={COPPER_LT} />
          <Box size={[0.03, 0.03, 0.004]} pos={[0, 0.025, 0.036]} color={GLASS} rough={0.3} />
          <mesh position={[0, 0.055, 0]} rotation-y={Math.PI / 4} castShadow>
            <coneGeometry args={[0.05, 0.03, 4]} />
            <meshStandardMaterial color={COPPER} flatShading />
          </mesh>
        </group>
      ))}
      {[
        [-0.26, B.z - 0.12],
        [0.26, B.z - 0.12],
        [-0.3, B.z + 0.18],
        [0.3, B.z + 0.18],
      ].map(([x, z], i) => (
        <group key={i}>
          <Box size={[0.045, 0.3, 0.035]} pos={[x, EAVE + 0.1, z]} color={BRICK_DK} />
          <Box size={[0.055, 0.012, 0.045]} pos={[x, EAVE + 0.25, z]} color={GRANITE} />
        </group>
      ))}
      {/* the tower: brick, standing forward of the front, rising past the roof */}
      <Box size={[TW, T_TOP - T, TW]} pos={[0, (T + T_TOP) / 2, tc]} color={BRICK} rough={0.9} />
      <Box size={[TW + 0.016, 0.075, TW + 0.016]} pos={[0, T + 0.0375, tc]} color={GRANITE_DK} rough={0.9} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => <Box key={`${sx}${sz}`} size={[0.018, T_TOP - T - 0.075, 0.018]} pos={[(sx * TW) / 2, (T + 0.075 + T_TOP) / 2, tc + (sz * TW) / 2]} color={GRANITE} shadow={false} />),
      )}
      {/* the porch at its foot: a granite arch over the doors, up a short flight of steps */}
      <Box size={[0.13, 0.16, 0.012]} pos={[0, T + 0.1, tz + 0.006]} color={GRANITE} />
      <mesh position={[0, T + 0.172, tz + 0.006]} rotation-x={-Math.PI / 2}>
        <cylinderGeometry args={[0.065, 0.065, 0.012, 14, 1, false, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color={GRANITE} roughness={0.85} flatShading />
      </mesh>
      <Box size={[0.085, 0.13, 0.008]} pos={[0, T + 0.095, tz + 0.013]} color="#1F1A17" shadow={false} />
      <mesh position={[0, T + 0.16, tz + 0.0135]}>
        <circleGeometry args={[0.0425, 12, 0, Math.PI]} />
        <meshStandardMaterial color="#3A2E26" emissive="#FFD08A" emissiveIntensity={0.25} />
      </mesh>
      <Box size={[0.012, 0.02, 0.016]} pos={[0, T + 0.24, tz + 0.012]} color={GRANITE_DK} />
      {[0, 1, 2, 3].map((k) => (
        <Box key={k} size={[0.16 + k * 0.02, 0.0075, 0.03]} pos={[0, T + 0.0335 - k * 0.0075, tz + 0.025 + k * 0.022]} color={GRANITE} />
      ))}
      {/* the TECH stage: a band of granite, the lit letters on every face */}
      <Box size={[TW + 0.024, 0.016, TW + 0.024]} pos={[0, T_TOP + 0.008, tc]} color={GRANITE} />
      <Box size={[TW + 0.012, stage - T_TOP - 0.016, TW + 0.012]} pos={[0, (T_TOP + stage) / 2, tc]} color={BRICK} rough={0.9} />
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2;
        const r = (TW + 0.012) / 2 + 0.002;
        return (
          <mesh key={i} position={[Math.sin(a) * r, (T_TOP + stage) / 2 + 0.002, tc + Math.cos(a) * r]} rotation-y={a}>
            <planeGeometry args={[0.21, 0.066]} />
            <meshStandardMaterial map={signMap} emissiveMap={signMap} emissive="#FFC94A" emissiveIntensity={1.15} transparent alphaTest={0.4} toneMapped={false} />
          </mesh>
        );
      })}
      <Box size={[TW + 0.036, 0.02, TW + 0.036]} pos={[0, stage + 0.01, tc]} color={GRANITE} />
      {/* the high-pitched roof: copper, with a small dormer on each face, a gilded finial */}
      <mesh position={[0, stage + 0.02 + 0.19, tc]} rotation-y={Math.PI / 4} castShadow>
        <coneGeometry args={[(TW + 0.03) * Math.SQRT1_2, 0.38, 4]} />
        <meshStandardMaterial color={COPPER} roughness={0.7} flatShading />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2;
        return (
          <group key={i} position={[Math.sin(a) * 0.07, stage + 0.1, tc + Math.cos(a) * 0.07]} rotation-y={a}>
            <Box size={[0.032, 0.03, 0.03]} pos={[0, 0, 0]} color={COPPER_LT} />
            <Box size={[0.016, 0.016, 0.004]} pos={[0, -0.002, 0.016]} color={GLASS} rough={0.3} />
            <mesh position={[0, 0.022, 0]} rotation-y={Math.PI / 4}>
              <coneGeometry args={[0.026, 0.018, 4]} />
              <meshStandardMaterial color={COPPER} flatShading />
            </mesh>
          </group>
        );
      })}
      <Cyl r={0.004} h={0.09} pos={[0, stage + 0.43, tc]} color="#C9A24A" metal={0.6} rough={0.35} seg={6} />
      <mesh position={[0, stage + 0.4, tc]}>
        <sphereGeometry args={[0.009, 8, 6]} />
        <meshStandardMaterial color="#D4AF55" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/* ---------------- the lawn's furniture ---------------- */

function AcornLamp({ x, z }: { x: number; z: number }) {
  const y = groundH(x, z);
  return (
    <group position={[x, y, z]}>
      <Cyl r={0.003} rb={0.005} h={0.09} pos={[0, 0.045, 0]} color="#1E2226" seg={6} />
      <mesh position={[0, 0.1, 0]}>
        <sphereGeometry args={[0.011, 8, 6]} />
        <meshStandardMaterial color="#FFF3D6" emissive="#FFE6B0" emissiveIntensity={0.9} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.113, 0]}>
        <coneGeometry args={[0.009, 0.01, 6]} />
        <meshStandardMaterial color="#1E2226" flatShading />
      </mesh>
    </group>
  );
}

function LawnBench({ x, z, rot }: { x: number; z: number; rot: number }) {
  return (
    <group position={[x, groundH(x, z), z]} rotation-y={rot} scale={0.45}>
      <Box size={[0.2, 0.016, 0.06]} pos={[0, 0.05, 0]} color="#6A4A33" />
      <Box size={[0.2, 0.05, 0.014]} pos={[0, 0.085, -0.03]} color="#6A4A33" />
      <Box size={[0.014, 0.05, 0.05]} pos={[-0.085, 0.025, 0]} color="#1E2226" />
      <Box size={[0.014, 0.05, 0.05]} pos={[0.085, 0.025, 0]} color="#1E2226" />
    </group>
  );
}

function Grounds() {
  const trees: [number, number, number][] = [
    [-1.05, 0.25, 0.9],
    [-0.9, 0.62, 0.8],
    [-1.12, -0.3, 0.85],
    [-0.98, -0.95, 0.8],
    [1.05, 0.22, 0.9],
    [0.95, 0.6, 0.75],
    [1.1, -0.35, 0.85],
    [0.95, -1.0, 0.8],
    [-0.42, 0.66, 0.7],
    [0.5, 0.15, 0.65],
    [-0.62, -1.18, 0.7],
    [0.6, -1.18, 0.7],
  ];
  const hedges = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) out.push({ pos: [s * (0.2 + k * 0.07), T + 0.015, -0.272], size: [0.06, 0.024, 0.026] });
    return out;
  }, []);
  return (
    <group>
      {trees.map(([x, z, s], i) => (
        <DeciduousTree key={i} pos={[x, groundH(x, z) - 0.005, z]} s={s * 0.75} seed={i * 3 + 5} />
      ))}
      <BoxInstances items={hedges} color="#4F7D3B" rough={0.9} />
      {[
        [-0.5, -0.2],
        [0.5, -0.2],
        [-0.3, 0.38],
        [0.3, 0.38],
        [-0.55, 0.92],
        [0.55, 0.92],
      ].map(([x, z], i) => (
        <AcornLamp key={i} x={x} z={z + 0.05} />
      ))}
      <LawnBench x={-0.6} z={-0.262} rot={0} />
      <LawnBench x={0.6} z={-0.262} rot={0} />
      <LawnBench x={-0.16} z={0.47} rot={Math.PI} />
      {/* the Institute's sign at the corner of the lawn */}
      <group position={[0.92, groundH(0.92, 0.8), 0.8]} rotation-y={-0.5}>
        <Box size={[0.3, 0.03, 0.06]} pos={[0, 0.015, 0]} color={BRICK_DK} />
        <Box size={[0.27, 0.06, 0.03]} pos={[0, 0.055, 0]} color={BRICK} />
        <Sign text="GEORGIA TECH" bg={NAVY} fg="#D9C27A" w={0.22} h={0.038} pos={[0, 0.056, 0.016]} glow={0.35} />
      </group>
    </group>
  );
}

/* ---------------- students ---------------- */

const PACKS = ['#003057', '#B3A369', '#54585A', '#7A2E2A', '#2E5E4E', '#1E2228'];
const TOPS = ['#003057', '#B3A369', '#F2EEE4', '#6E7F96', '#8C3B2E', '#3D5A45', '#D9C27A', '#54585A', '#E8E1D0', '#2A4A6B'];

function Student({ seed, pose = 'stand', pack = true }: { seed: number; pose?: Pose; pack?: boolean }) {
  return (
    <group>
      <Person seed={seed} pose={pose} coat={TOPS[seed % TOPS.length]} />
      {pack && pose !== 'sit' && <Box size={[0.032, 0.042, 0.016]} pos={[0, 0.088, -0.022]} color={PACKS[seed % PACKS.length]} />}
    </group>
  );
}

interface Walker {
  from: number;
  to: number;
  k: number;
  speed: number;
  pause: number;
  inside: number;
  phase: number;
  look: number;
  seed: number;
}

function Walkers() {
  const roots = useRef<(Group | null)[]>([]);
  const rigs = useRef<Rig[]>([]);
  const frozen = useMemo(still, []);
  const walkers = useMemo<Walker[]>(
    () =>
      [
        [1, 3, 0.3],
        [3, 5, 0.6],
        [2, 1, 0.5],
        [6, 0, 0.2],
        [4, 2, 0.7],
        [0, 1, 0.8],
        [8, 6, 0.4],
        [5, 7, 0.5],
        [1, 4, 0.1],
      ].map(([from, to, k], i) => ({ from, to, k, speed: 0.065 + hash(i * 3.3) * 0.03, pause: 0, inside: 0, phase: hash(i) * 6, look: 0, seed: 101 + i * 7 })),
    [],
  );
  const seq = useRef(1);
  const rand = () => hash(seq.current++ * 0.917 + 0.31);
  const next = (at: number, from: number) => {
    const opts = EDGES.filter(([a, b]) => a === at || b === at).map(([a, b]) => (a === at ? b : a));
    const fwd = opts.filter((o) => o !== from);
    const pool = fwd.length ? fwd : opts;
    return pool[Math.floor(rand() * pool.length)];
  };
  useFrame(({ clock }, delta) => {
    if (rigs.current.length !== walkers.length) rigs.current = roots.current.map((g) => rigOf(g!));
    const dt = frozen ? 0 : Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    walkers.forEach((w, i) => {
      const r = rigs.current[i];
      if (w.inside > 0) {
        // inside Tech Tower; when the time is up, walk back out of the porch
        w.inside -= dt;
        r.root.visible = false;
        if (w.inside <= 0) {
          w.from = DOOR_NODE;
          w.to = 0;
          w.k = 0;
        }
        return;
      }
      r.root.visible = true;
      const [x0, z0] = NODES[w.from];
      const [x1, z1] = NODES[w.to];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (w.pause > 0) w.pause -= dt;
      else {
        w.k += (w.speed * dt) / len;
        w.phase += dt * 13 * (w.speed / 0.08);
        if (w.k >= 1) {
          const at = w.to;
          w.k = 0;
          if (at === DOOR_NODE) {
            w.inside = 4 + rand() * 8;
            return;
          }
          if (rand() < 0.3) {
            w.pause = 1 + rand() * 3;
            w.look = (rand() - 0.5) * 2;
          }
          w.to = next(at, w.from);
          w.from = at;
        }
      }
      const fx = NODES[w.from][0] + (NODES[w.to][0] - NODES[w.from][0]) * w.k;
      const fz = NODES[w.from][1] + (NODES[w.to][1] - NODES[w.from][1]) * w.k;
      const walking = w.pause <= 0;
      const bob = stride(r, w.phase, walking ? 1 : 0);
      // up the porch steps at the very end
      const onSteps = Math.max(0, Math.min(1, (fz - (FRONT + T_OUT + 0.09)) / -0.09));
      r.root.position.set(fx, groundH(fx, fz) + bob * PEOPLE + onSteps * 0.03, fz);
      const heading = Math.atan2(NODES[w.to][0] - NODES[w.from][0], NODES[w.to][1] - NODES[w.from][1]);
      r.root.rotation.y = walking ? heading : heading + w.look + Math.sin(t * 0.8 + i) * 0.3;
      if (!walking) r.head.rotation.y = Math.sin(t * 1.1 + i * 2) * 0.5;
    });
  });
  return (
    <group>
      {walkers.map((w, i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)} scale={PEOPLE}>
          <Student seed={w.seed} />
        </group>
      ))}
    </group>
  );
}

/** students sitting on the grass and standing about */
function Loungers() {
  const roots = useRef<(Group | null)[]>([]);
  const rigs = useRef<Rig[]>([]);
  const spots: [number, number, number, Pose][] = [
    [0.42, 0.55, -0.4, 'sit'],
    [0.5, 0.6, -1.4, 'sit'],
    [-0.62, 0.3, 0.6, 'sit'],
    [0.62, -0.16, -1.2, 'phone'],
    [0.32, -0.3, 2.6, 'stand'],
    [0.39, -0.28, -2.1, 'stand'],
  ];
  useFrame(({ clock }) => {
    if (rigs.current.length !== spots.length) rigs.current = roots.current.map((g) => rigOf(g!));
    const t = clock.elapsedTime;
    rigs.current.forEach((r, i) => {
      r.head.rotation.y = Math.sin(t * 0.7 + i * 1.9) * 0.45;
      if (spots[i][3] === 'stand') r.armR.rotation.x = Math.sin(t * 2.2 + i) * 0.35 - 0.3;
    });
  });
  return (
    <group>
      {spots.map(([x, z, f, pose], i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)} position={[x, groundH(x, z) - (pose === 'sit' ? 0.016 : 0), z]} rotation-y={f} scale={PEOPLE}>
          <Student seed={61 + i * 5} pose={pose} pack={pose !== 'sit'} />
        </group>
      ))}
      {/* books and a bag on the grass by the sitters */}
      <Box size={[0.02, 0.006, 0.026]} pos={[0.46, groundH(0.46, 0.5) + 0.003, 0.5]} rot={[0, 0.4, 0]} color="#2E5E8E" shadow={false} />
      <Box size={[0.018, 0.02, 0.012]} pos={[-0.58, groundH(-0.58, 0.27) + 0.01, 0.27]} rot={[0, 0.8, 0]} color="#003057" />
    </group>
  );
}

/** two students tossing a frisbee across the lawn */
function Frisbee() {
  const a = useRef<Group>(null);
  const b = useRef<Group>(null);
  const disc = useRef<Mesh>(null);
  const rigs = useRef<Rig[]>([]);
  const frozen = useMemo(still, []);
  const P: [Pt, Pt] = [
    [-0.66, 0.6],
    [-0.28, 0.82],
  ];
  const hand = (p: Pt): Vec3 => [p[0], groundH(p[0], p[1]) + 0.06 * PEOPLE * 1.3, p[1]];
  useFrame(({ clock }) => {
    if (!rigs.current.length && a.current && b.current) rigs.current = [rigOf(a.current), rigOf(b.current)];
    const t = frozen ? 0.7 : clock.elapsedTime;
    const cycle = 3.6; // there and back
    const u = (t % cycle) / cycle;
    const leg = u < 0.5 ? 0 : 1; // who threw
    const k = (u % 0.5) / 0.5;
    const fly = Math.min(1, k / 0.62); // in the air for the first part, then held
    const from = hand(P[leg]);
    const to = hand(P[1 - leg]);
    if (disc.current) {
      const s = fly * fly * (3 - 2 * fly) * 0.3 + fly * 0.7;
      disc.current.position.set(from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s + Math.sin(fly * Math.PI) * 0.09, from[2] + (to[2] - from[2]) * s);
      disc.current.rotation.set(0.2 * Math.sin(fly * Math.PI), t * 14, 0.15);
    }
    // the thrower's arm swings through, the catcher reaches
    rigs.current.forEach((r, i) => {
      stride(r, 0, 0);
      const throwing = i === leg;
      r.armR.rotation.x = throwing ? -Math.max(0, Math.sin(Math.min(1, k / 0.15) * Math.PI)) * 1.4 : fly > 0.75 && fly < 1 ? -1.2 : -0.2;
      r.armR.rotation.z = throwing ? 0.4 : 0;
    });
  });
  const face = (p: Pt, q: Pt) => Math.atan2(q[0] - p[0], q[1] - p[1]);
  return (
    <group>
      <group ref={a} position={[P[0][0], groundH(...P[0]), P[0][1]]} rotation-y={face(P[0], P[1])} scale={PEOPLE}>
        <Student seed={88} pack={false} />
      </group>
      <group ref={b} position={[P[1][0], groundH(...P[1]), P[1][1]]} rotation-y={face(P[1], P[0])} scale={PEOPLE}>
        <Student seed={93} pack={false} />
      </group>
      <mesh ref={disc} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.003, 12]} />
        <meshStandardMaterial color="#F2C230" roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ---------------- the Ramblin' Wreck ---------------- */

/** a 1930 Ford Model A sport coupe in old gold and white, black fenders and spoked wheels, a pennant on its fender; facing +x */
function Wreck() {
  const wheels = useRef<(Group | null)[]>([]);
  useFrame((_, dt) => wheels.current.forEach((w) => w && (w.rotation.z -= dt * 9)));
  const GOLD_CAR = '#D2AE48';
  return (
    <group>
      {/* fenders and running boards */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.13, 0.006, 0.014]} pos={[0.0, 0.022, s * 0.034]} color="#141518" />
          <Box size={[0.036, 0.014, 0.016]} pos={[0.058, 0.03, s * 0.033]} rot={[0, 0, -0.3]} color="#141518" />
          <Box size={[0.036, 0.014, 0.016]} pos={[-0.05, 0.03, s * 0.033]} rot={[0, 0, 0.3]} color="#141518" />
        </group>
      ))}
      {/* hood and radiator, body, the white top, a rumble-seat deck */}
      <Box size={[0.05, 0.03, 0.044]} pos={[0.045, 0.04, 0]} color={GOLD_CAR} rough={0.35} metal={0.3} />
      <Box size={[0.008, 0.038, 0.04]} pos={[0.072, 0.043, 0]} color="#D8DCE0" metal={0.8} rough={0.25} />
      <Box size={[0.07, 0.036, 0.052]} pos={[-0.01, 0.045, 0]} color={GOLD_CAR} rough={0.35} metal={0.3} />
      <Box size={[0.046, 0.026, 0.05]} pos={[-0.004, 0.076, 0]} color="#F2EEE2" rough={0.6} />
      <Box size={[0.004, 0.022, 0.044]} pos={[0.02, 0.074, 0]} rot={[0, 0, -0.15]} color="#2A3644" rough={0.2} metal={0.3} />
      <Box size={[0.03, 0.022, 0.048]} pos={[-0.055, 0.04, 0]} color={GOLD_CAR} rough={0.35} metal={0.3} />
      {/* round headlamps, the spare at the back, the pennant */}
      {[-0.018, 0.018].map((z) => (
        <mesh key={z} position={[0.074, 0.06, z]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.007, 0.007, 0.006, 8]} />
          <meshStandardMaterial color="#FFF6DC" emissive="#FFF0C8" emissiveIntensity={0.8} />
        </mesh>
      ))}
      <mesh position={[-0.074, 0.045, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.016, 0.016, 0.006, 12]} />
        <meshStandardMaterial color="#141518" flatShading />
      </mesh>
      <Cyl r={0.0015} h={0.04} pos={[0.06, 0.058, 0.03]} color="#C9CED4" seg={4} />
      <mesh position={[0.05, 0.072, 0.03]}>
        <planeGeometry args={[0.022, 0.014]} />
        <meshStandardMaterial color={GOLD} side={2} />
      </mesh>
      {/* white-wall wheels with gold spokes */}
      {[0.055, -0.048].map((x) =>
        [-0.034, 0.034].map((z) => (
          <group key={`${x}${z}`} position={[x, 0.016, z]} ref={(g) => void (wheels.current[(x > 0 ? 0 : 2) + (z > 0 ? 1 : 0)] = g)}>
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.016, 0.016, 0.008, 12]} />
              <meshStandardMaterial color="#F4F1E8" roughness={0.6} flatShading />
            </mesh>
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.011, 0.011, 0.009, 8]} />
              <meshStandardMaterial color={GOLD_CAR} metalness={0.4} roughness={0.4} flatShading />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

function WreckDrive() {
  const car = useRef<Group>(null);
  const root = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const walls = useClipWalls('x', 1.2);
  const frozen = useMemo(still, []);
  useLayoutEffect(() => walls.clip(root.current), [walls]);
  useFrame(({ clock }) => {
    walls.follow(frame.current);
    const cycle = 26;
    const u = ((frozen ? 15 : clock.elapsedTime) + 6) % cycle;
    const x = -1.45 + u * 0.2;
    if (car.current) {
      car.current.visible = x < 1.45;
      car.current.position.set(x, 0.006, (DRIVE.z0 + DRIVE.z1) / 2 + 0.02);
      car.current.position.y = 0.006 + Math.abs(Math.sin(u * 9)) * 0.0015;
    }
  });
  return (
    <group ref={frame}>
      <group ref={root}>
        <group ref={car} scale={0.78}>
          <Wreck />
        </group>
      </group>
    </group>
  );
}

export function GeorgiaTechIsland() {
  return (
    <group rotation-y={ROT}>
      <Plinth outline={outline} tiers={TIERS} />
      <Terrain />
      <Walks />
      <Drive />
      <TechTower />
      <Grounds />
      <Dynamic><Walkers /></Dynamic>
      <Dynamic><Loungers /></Dynamic>
      <Dynamic><Frisbee /></Dynamic>
      <Dynamic><WreckDrive /></Dynamic>
    </group>
  );
}
