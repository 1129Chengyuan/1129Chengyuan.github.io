import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LatheGeometry, Vector2, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import { Dynamic, Box, BoxInstances, Cyl, prismGeometry, Sign, useClipWalls, useDisposable, useShape, type Pt, type Vec3 } from '../islandHelpers';
import { createGlowTexture, createRunwayTexture, hash } from '../textures';

/*
 * Delta: an airfield on a clean model base, built so the landings are the
 * show. The base is a long chamfered slab laid across the view (white sides,
 * a navy band, a thin red line), and its runway, 27R/9L as at Atlanta, runs
 * straight across the picture, so every jet is seen side-on, in silhouette.
 *
 * At the left end, the approach lights march out to the base's edge, their
 * sequenced strobe (the "rabbit") running in towards the green threshold
 * bar; past the threshold bars and the designator, the aiming-point blocks
 * mark the landing spot, with tyre marks just beyond and the PAPI lights
 * (two red, two white: on the glide path) beside it. Behind the runway, a
 * parallel taxiway with blue edge lights and a high-speed exit; behind that,
 * the apron, a white concourse with jet bridges and three parked jets (a tug
 * and baggage carts loop between them), the control tower, tall and slim
 * with a dark glass cab, a turning radar and a beacon, and, tucked into the
 * back corner among trees, a low glass-and-white headquarters with a small
 * red widget on its roof. A windsock swings at the front.
 *
 * It plays an 18-second loop of two landings, a narrowbody and then a
 * widebody, each in Delta's colours (white over a navy belly, navy engines,
 * the red widget on the tail): it comes in on a steep, readable glide path
 * out of an invisible wall at the base's edge, landing lights on, flares,
 * touches down on the aiming point in a puff of tyre smoke, lowers its nose,
 * rolls out and slows, turns off on the high-speed exit and taxis away
 * through the invisible wall at the far end. Nothing pops in or out of sight.
 */

const NAVY = '#003A70';
const RED = '#E01933';
const RED_DK = '#98002E';

/** The widget: an upper red triangle over a wider crimson base, a thin gap between, pointing up. Height s, facing +z. */
export function Widget({ s, pos, rot }: { s: number; pos: Vec3; rot?: Vec3 }) {
  const W = s * 0.95;
  const cut = 0.42 * s;
  const gap = 0.025 * (s / 0.25);
  const half = (y: number) => (W / 2) * (1 - y / s);
  const top = useShape(
    [
      [-half(cut + gap / 2), cut + gap / 2],
      [half(cut + gap / 2), cut + gap / 2],
      [0, s],
    ],
    0.02,
  );
  const base = useShape(
    [
      [-W / 2, 0],
      [W / 2, 0],
      [half(cut - gap / 2), cut - gap / 2],
      [-half(cut - gap / 2), cut - gap / 2],
    ],
    0.02,
  );
  return (
    <group position={pos} rotation={rot}>
      <mesh geometry={top} castShadow>
        <meshStandardMaterial color={RED} roughness={0.5} />
      </mesh>
      <mesh geometry={base} castShadow>
        <meshStandardMaterial color={RED_DK} roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ---------------- the plan ---------------- */

/*
 * Everything is laid out in the runway's frame, a group turned 45° so its +x
 * runs left to right across the default view and its +z points at the camera.
 */
const BASE = { x0: -1.7, x1: 1.7, z0: -1.3, z1: 0.95, c: 0.32 };
const RWY = { x0: -1.06, x1: 1.6, z: 0.3, w: 0.42 };
const THRESHOLD = RWY.x0 + 0.04;
const TD = RWY.x0 + 0.64; // the touchdown point, on the aiming-point blocks
const TWY = { z: -0.25, w: 0.2 };
const CONNECTOR_X = RWY.x0 + 0.15; // the taxiway link at the threshold
const XE = 0.32; // the high-speed exit leaves the runway here…
const XT = XE + 0.66; // …and joins the taxiway here
const APRON_X0 = -0.22;
const APRON_Z = -0.37;
const GATES = [0.27, 0.8, 1.27]; // the parked jets
const PARKED = 0.72; // their scale
const PARK_Z = -0.8;
const CONCOURSE = { x0: 0.02, x1: 1.38, z0: -1.27, z1: -1.12, h: 0.13 };
const TOWER_AT: Pt = [-0.45, -0.86];

const GRASS = '#9DB38A';
const GRASS_LT = '#A8BD96';

/** a rectangle with its corners cut, as points (x, z) */
function chamferRect(x0: number, x1: number, z0: number, z1: number, c: number): Pt[] {
  return [
    [x0 + c, z0],
    [x1 - c, z0],
    [x1, z0 + c],
    [x1, z1 - c],
    [x1 - c, z1],
    [x0 + c, z1],
    [x0, z1 - c],
    [x0, z0 + c],
  ];
}

/** half the base's length at depth z (shorter near the cut corners) */
const halfLenAt = (z: number) => BASE.x1 - Math.max(0, BASE.c - Math.min(z - BASE.z0, BASE.z1 - z));

/** the exit's S-curve from the runway to the taxiway */
const EXIT_PTS: Pt[] = (() => {
  const P = [
    [XE, RWY.z],
    [XE + (XT - XE) * 0.42, RWY.z],
    [XT - (XT - XE) * 0.42, TWY.z],
    [XT, TWY.z],
  ];
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const a = (1 - t) ** 3;
    const b = 3 * (1 - t) ** 2 * t;
    const c = 3 * (1 - t) * t * t;
    const d = t ** 3;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]] as Pt;
  });
})();

/** a flat ribbon `w` wide along a polyline, its top at y */
function ribbonGeometry(pts: Pt[], w: number, y: number): BufferGeometry {
  const pos: number[] = [];
  const side = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: Pt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return [
      [p[0] + (n[0] * w) / 2, p[1] + (n[1] * w) / 2],
      [p[0] - (n[0] * w) / 2, p[1] - (n[1] * w) / 2],
    ] as [Pt, Pt];
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const [l0, r0] = side[i];
    const [l1, r1] = side[i + 1];
    // facing up: clockwise in (x, z)
    pos.push(l0[0], y, l0[1], r0[0], y, r0[1], l1[0], y, l1[1]);
    pos.push(r0[0], y, r0[1], r1[0], y, r1[1], l1[0], y, l1[1]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  if (g.getAttribute('normal').getY(0) < 0) {
    // wound the other way: flip each triangle
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  return g;
}

/* ---------------- the base ---------------- */

/* top down: [height, inset, colour, glows?, taper at its foot] */
const TIERS: [number, number, string, boolean, number][] = [
  [0.06, 0, GRASS, false, 1],
  [0.13, 0.014, '#EEEBE4', false, 1],
  [0.008, 0.01, RED, true, 1],
  [0.06, 0.02, NAVY, false, 1],
  [0.12, 0.08, '#1E2733', false, 0.94],
];

function Base() {
  const tiers = useDisposable(() => {
    let y = 0;
    const list = TIERS.map(([h, inset, color, glow, foot]) => {
      const o = chamferRect(BASE.x0 + inset, BASE.x1 - inset, BASE.z0 + inset, BASE.z1 - inset, BASE.c - inset * 0.4);
      const geo = prismGeometry(o, y - h, y, foot);
      y -= h;
      return { geo, color, glow };
    });
    return { list, dispose: () => list.forEach((t) => t.geo.dispose()) };
  }, []);
  // mowing stripes across the grass, along the runway
  const stripes = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (let z = BASE.z0 + 0.04, i = 0; z + 0.13 < BASE.z1; z += 0.13, i++) {
      if (i % 2) continue;
      const half = Math.min(halfLenAt(z), halfLenAt(z + 0.13)) - 0.02;
      out.push({ pos: [0, 0.0012, z + 0.065], size: [half * 2, 0.002, 0.13] });
    }
    return out;
  }, []);
  return (
    <group>
      {tiers.list.map((t, i) => (
        <mesh key={i} geometry={t.geo} castShadow={!t.glow} receiveShadow>
          <meshStandardMaterial color={t.color} roughness={0.85} emissive={t.color} emissiveIntensity={t.glow ? 1.1 : 0} toneMapped={!t.glow} flatShading />
        </mesh>
      ))}
      <BoxInstances items={stripes} color={GRASS_LT} rough={0.9} shadow={false} />
    </group>
  );
}

/* ---------------- the airfield ---------------- */

function Runway() {
  const len = RWY.x1 - RWY.x0;
  const map = createRunwayTexture(len, RWY.w, '27R', '9L');
  return (
    <group>
      {/* paved shoulders, then the runway on them */}
      <Box size={[len + 0.06, 0.01, RWY.w + 0.07]} pos={[(RWY.x0 + RWY.x1) / 2, 0.005, RWY.z]} color="#BDBFB8" rough={0.9} />
      <mesh position={[(RWY.x0 + RWY.x1) / 2, 0.0115, RWY.z]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[len, RWY.w]} />
        <meshStandardMaterial map={map} roughness={0.85} />
      </mesh>
    </group>
  );
}

function Taxiways() {
  const geo = useDisposable(() => {
    const exit = ribbonGeometry(EXIT_PTS, TWY.w * 0.9, 0.009);
    const exitLine = ribbonGeometry(EXIT_PTS, 0.008, 0.0102);
    // the apron: from the taxiway's edge back to the base's corner
    const apron = prismGeometry(
      [
        [APRON_X0, APRON_Z],
        [BASE.x1, APRON_Z],
        [BASE.x1, BASE.z0 + BASE.c],
        [BASE.x1 - BASE.c, BASE.z0],
        [APRON_X0, BASE.z0],
      ],
      0,
      0.007,
    );
    const list = [exit, exitLine, apron];
    return { exit, exitLine, apron, dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  const { yellow, holdDash } = useMemo(() => {
    const yellow: { pos: Vec3; size: Vec3 }[] = [];
    const holdDash: typeof yellow = [];
    const tx0 = RWY.x0;
    const tx1 = BASE.x1 - 0.01;
    yellow.push({ pos: [(tx0 + tx1) / 2, 0.0102, TWY.z], size: [tx1 - tx0, 0.002, 0.008] });
    // the connector's centreline, and its hold-short line: two solid bars, two dashed
    yellow.push({ pos: [CONNECTOR_X, 0.0102, (TWY.z + RWY.z) / 2 - 0.04], size: [0.008, 0.002, RWY.z - TWY.z - 0.2] });
    yellow.push({ pos: [CONNECTOR_X, 0.0104, 0.0], size: [0.15, 0.002, 0.006] }, { pos: [CONNECTOR_X, 0.0104, 0.012], size: [0.15, 0.002, 0.006] });
    for (let k = 0; k < 5; k++) for (const z of [0.026, 0.038]) holdDash.push({ pos: [CONNECTOR_X - 0.06 + k * 0.03, 0.0104, z], size: [0.018, 0.002, 0.006] });
    // the apron's edge, and a lead-in line to each gate
    yellow.push({ pos: [(APRON_X0 + BASE.x1) / 2, 0.0082, APRON_Z - 0.012], size: [BASE.x1 - APRON_X0 - 0.02, 0.002, 0.006] });
    for (const x of GATES) {
      yellow.push({ pos: [x, 0.0082, (APRON_Z + PARK_Z - 0.2) / 2 - 0.01], size: [0.006, 0.002, PARK_Z - 0.2 - APRON_Z] });
      yellow.push({ pos: [x, 0.0082, PARK_Z - 0.24], size: [0.06, 0.002, 0.008] }); // the stop bar
    }
    return { yellow, holdDash: [...holdDash] };
  }, []);
  return (
    <group>
      {/* the parallel taxiway and its link at the threshold */}
      <Box size={[BASE.x1 - RWY.x0, 0.009, TWY.w]} pos={[(BASE.x1 + RWY.x0) / 2, 0.0045, TWY.z]} color="#4B5058" rough={0.9} />
      <Box size={[0.16, 0.009, RWY.z - TWY.z]} pos={[CONNECTOR_X, 0.0045, (RWY.z + TWY.z) / 2]} color="#4B5058" rough={0.9} />
      <mesh geometry={geo.exit} receiveShadow>
        <meshStandardMaterial color="#4B5058" roughness={0.9} flatShading />
      </mesh>
      <mesh geometry={geo.exitLine}>
        <meshStandardMaterial color="#E6B83C" roughness={0.7} flatShading />
      </mesh>
      <mesh geometry={geo.apron} receiveShadow>
        <meshStandardMaterial color="#CBC8C1" roughness={0.9} flatShading />
      </mesh>
      <BoxInstances items={yellow} color="#E6B83C" rough={0.7} shadow={false} />
      <BoxInstances items={holdDash} color="#E6B83C" rough={0.7} shadow={false} />
      {/* the location sign at the hold line */}
      <Sign text="27R-9L" bg="#C8102E" fg="#FFFFFF" w={0.11} h={0.032} pos={[CONNECTOR_X + 0.13, 0.04, 0.0]} glow={0.5} />
      <Box size={[0.006, 0.03, 0.006]} pos={[CONNECTOR_X + 0.13, 0.015, -0.005]} color="#2E3238" />
    </group>
  );
}

/** the airfield's lights: runway edges, the threshold and end bars, taxiway edges, and the PAPI */
function FieldLights() {
  const L = useMemo(() => {
    const white: { pos: Vec3; size: Vec3 }[] = [];
    const green: typeof white = [];
    const red: typeof white = [];
    const blue: typeof white = [];
    const s: Vec3 = [0.012, 0.012, 0.012];
    for (let x = THRESHOLD + 0.02; x < RWY.x1 - 0.02; x += 0.2) for (const dz of [-1, 1]) white.push({ pos: [x, 0.016, RWY.z + dz * (RWY.w / 2 + 0.018)], size: s });
    for (let i = 0; i < 9; i++) {
      const z = RWY.z - RWY.w / 2 + 0.03 + i * ((RWY.w - 0.06) / 8);
      green.push({ pos: [THRESHOLD - 0.025, 0.016, z], size: s });
      red.push({ pos: [RWY.x1 + 0.012, 0.016, z], size: s });
    }
    const skip = (x: number, z: number) => (z > TWY.z && ((x > XE - 0.05 && x < XT + 0.05) || Math.abs(x - CONNECTOR_X) < 0.12)) || (z < TWY.z && x > APRON_X0 - 0.05);
    for (let x = RWY.x0 + 0.02; x < BASE.x1 - 0.04; x += 0.2) for (const dz of [-1, 1]) if (!skip(x, TWY.z + dz)) blue.push({ pos: [x, 0.016, TWY.z + dz * (TWY.w / 2 + 0.014)], size: s });
    // PAPI, on the left of the landing jet, abeam the aiming point: the two nearer the runway red, the outer two white
    const papi = [0, 1, 2, 3].map((i) => ({ pos: [TD + 0.04, 0.018, RWY.z - RWY.w / 2 - 0.06 - i * 0.034] as Vec3, red: i < 2 }));
    return { white, green, red, blue, papi };
  }, []);
  return (
    <group>
      <BoxInstances items={L.white} color="#FFF8E6" glow={1.1} shadow={false} />
      <BoxInstances items={L.green} color="#4BE08A" glow={1.4} emissive="#2FD873" shadow={false} />
      <BoxInstances items={L.red} color="#FF5A4E" glow={1.4} emissive="#FF3B30" shadow={false} />
      <BoxInstances items={L.blue} color="#5C8BFF" glow={1.4} emissive="#3D74FF" shadow={false} />
      {L.papi.map((p, i) => (
        <group key={i} position={p.pos}>
          <Box size={[0.03, 0.022, 0.026]} pos={[0, 0, 0]} color="#EDEAE3" />
          <Box size={[0.004, 0.012, 0.016]} pos={[-0.0155, 0.002, 0]} color={p.red ? '#FF4A3D' : '#FFFFFF'} glow={1.8} emissive={p.red ? '#FF3B30' : '#FFFFFF'} shadow={false} />
        </group>
      ))}
    </group>
  );
}

/** the approach lights: crossbars on posts out to the base's edge, red side rows by the threshold, and the sequenced strobe running in */
const APPROACH = Array.from({ length: 9 }, (_, k) => RWY.x0 - 0.06 - k * 0.068);

function ApproachLights() {
  const strobes = useRef<(MeshStandardMaterial | null)[]>([]);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const { posts, bars, lamps, reds } = useMemo(() => {
    const posts: { pos: Vec3; size: Vec3 }[] = [];
    const bars: typeof posts = [];
    const lamps: typeof posts = [];
    const reds: typeof posts = [];
    APPROACH.forEach((x, k) => {
      const h = 0.028 + k * 0.002;
      posts.push({ pos: [x, h / 2, RWY.z], size: [0.006, h, 0.006] });
      const w = k === 4 ? 0.22 : 0.075;
      bars.push({ pos: [x, h, RWY.z], size: [0.008, 0.005, w] });
      const n = k === 4 ? 9 : 5;
      for (let i = 0; i < n; i++) lamps.push({ pos: [x, h + 0.006, RWY.z - w / 2 + 0.006 + (i * (w - 0.012)) / (n - 1)], size: [0.009, 0.008, 0.009] });
      if (k === 4) for (const dz of [-0.08, 0.08]) posts.push({ pos: [x, h / 2, RWY.z + dz], size: [0.005, h, 0.005] });
      if (k < 3)
        for (const side of [-1, 1]) {
          posts.push({ pos: [x, h / 2, RWY.z + side * 0.09], size: [0.005, h, 0.005] });
          for (let i = 0; i < 3; i++) reds.push({ pos: [x, h + 0.005, RWY.z + side * (0.075 + i * 0.014)], size: [0.009, 0.008, 0.009] });
        }
    });
    return { posts, bars, lamps, reds };
  }, []);
  useFrame(({ clock }) => {
    // twice a second the strobe runs from the outermost post in to the threshold
    const f = still ? -1 : (clock.elapsedTime * 2) % 1;
    const at = Math.floor((1 - f) * (APPROACH.length + 2));
    strobes.current.forEach((m, k) => {
      if (m) m.emissiveIntensity = k === at ? 5 : 0.15;
    });
  });
  return (
    <group>
      <BoxInstances items={posts} color="#55595F" metal={0.3} />
      <BoxInstances items={bars} color="#3E434A" metal={0.3} />
      <BoxInstances items={lamps} color="#FFF4D8" glow={1.25} shadow={false} />
      <BoxInstances items={reds} color="#FF5A4E" glow={1.3} emissive="#FF3B30" shadow={false} />
      {APPROACH.map((x, k) => (
        <mesh key={k} position={[x - 0.008, 0.03 + k * 0.002 + 0.006, RWY.z]}>
          <boxGeometry args={[0.008, 0.012, 0.014]} />
          <meshStandardMaterial ref={(m) => void (strobes.current[k] = m)} color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.15} toneMapped={false} />
        </mesh>
      ))}
      {/* a pool of light under the threshold bar */}
      <ThresholdGlow />
    </group>
  );
}

function ThresholdGlow() {
  const glow = createGlowTexture();
  return (
    <mesh position={[THRESHOLD - 0.03, 0.013, RWY.z]} rotation-x={-Math.PI / 2} renderOrder={3}>
      <planeGeometry args={[0.22, RWY.w + 0.2]} />
      <meshBasicMaterial map={glow} color="#7CF0A8" transparent opacity={0.28} blending={2} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Windsock({ pos }: { pos: Vec3 }) {
  const sock = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!sock.current) return;
    sock.current.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.25 + Math.sin(t * 2.3) * 0.05;
    sock.current.rotation.z = -0.12 + Math.sin(t * 1.9) * 0.06;
  });
  return (
    <group position={pos}>
      <Cyl r={0.004} rb={0.006} h={0.12} pos={[0, 0.06, 0]} color="#E8E6E0" seg={6} />
      <group ref={sock} position={[0, 0.115, 0]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0.012 + i * 0.019, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.013 - i * 0.0018, 0.0148 - i * 0.0018, 0.019, 8, 1, true]} />
            <meshStandardMaterial color={i % 2 ? '#F4F2EC' : '#F07A2A'} roughness={0.7} side={DoubleSide} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ---------------- the buildings ---------------- */

/** the control tower: a slim tapered shaft, a sub-cab, a flared cab of dark glass, a white roof with a turning radar and a beacon */
function ControlTower() {
  const radar = useRef<Group>(null);
  const beacon = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }, dt) => {
    if (radar.current) radar.current.rotation.y += dt * 1.4;
    if (beacon.current) beacon.current.emissiveIntensity = Math.sin(clock.elapsedTime * 3) > 0.6 ? 4 : 0.25;
  });
  const H = 1.02;
  const y0 = 0.075;
  const cab = y0 + H + 0.05;
  return (
    <group position={[TOWER_AT[0], 0, TOWER_AT[1]]}>
      {/* the base building */}
      <Box size={[0.26, y0, 0.16]} pos={[0, y0 / 2, 0]} color="#E9E7E2" />
      <Box size={[0.2, 0.028, 0.004]} pos={[0, 0.04, 0.081]} color="#5F7896" metal={0.3} rough={0.25} />
      <Box size={[0.27, 0.008, 0.17]} pos={[0, y0 + 0.004, 0]} color={NAVY} />
      {/* the shaft, with a slit of windows up its face */}
      <Cyl r={0.05} rb={0.066} h={H} pos={[0, y0 + H / 2, 0]} color="#F2F1ED" seg={8} />
      <Box size={[0.012, H * 0.8, 0.004]} pos={[0, y0 + H * 0.5, 0.0575]} rot={[-0.012, 0, 0]} color="#4E6582" rough={0.3} />
      {/* sub-cab and catwalk */}
      <Cyl r={0.088} rb={0.06} h={0.05} pos={[0, y0 + H + 0.025, 0]} color="#E8E6E1" seg={8} />
      <Cyl r={0.098} h={0.008} pos={[0, cab, 0]} color="#BFC3C8" seg={8} />
      {/* the cab: dark glass leaning out, with mullions */}
      <Cyl r={0.118} rb={0.09} h={0.1} pos={[0, cab + 0.054, 0]} color="#243A52" seg={8} rough={0.12} metal={0.5} glow={0.25} emissive="#3A6A9C" />
      {Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * Math.PI * 2).map((a) => (
        <Box key={a} size={[0.007, 0.104, 0.007]} pos={[Math.sin(a) * 0.104, cab + 0.054, Math.cos(a) * 0.104]} rot={[Math.cos(a) * 0.27, 0, -Math.sin(a) * 0.27]} color="#E9EBEE" />
      ))}
      <Cyl r={0.135} rb={0.122} h={0.022} pos={[0, cab + 0.115, 0]} color="#F4F3F0" seg={8} />
      <Cyl r={0.05} rb={0.07} h={0.03} pos={[0, cab + 0.141, 0]} color="#DCDDDF" seg={8} />
      <Cyl r={0.006} h={0.09} pos={[0.03, cab + 0.2, 0.02]} color="#9AA0A8" seg={5} />
      <group ref={radar} position={[0, cab + 0.172, 0]}>
        <Box size={[0.13, 0.026, 0.012]} pos={[0, 0.006, 0]} color="#F6F7F8" />
        <Box size={[0.012, 0.02, 0.012]} pos={[0, -0.01, 0]} color="#8D939B" />
      </group>
      <mesh position={[0.03, cab + 0.25, 0.02]}>
        <sphereGeometry args={[0.011, 8, 6]} />
        <meshStandardMaterial ref={beacon} color="#E5484D" emissive="#FF2A2A" emissiveIntensity={2} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Concourse() {
  const { x0, x1, z0, z1, h } = CONCOURSE;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return (
    <group>
      <Box size={[w, h, d]} pos={[cx, h / 2, cz]} color="#F2F3F4" />
      {/* a long band of glass on the airside face, and a navy roof edge */}
      <Box size={[w - 0.04, 0.055, 0.004]} pos={[cx, 0.075, z1 + 0.002]} color="#4F6E8F" metal={0.35} rough={0.2} />
      {Array.from({ length: 16 }, (_, i) => x0 + 0.04 + ((i + 0.5) * (w - 0.08)) / 16).map((x) => (
        <Box key={x} size={[0.004, 0.055, 0.006]} pos={[x, 0.075, z1 + 0.003]} color="#E9ECEF" shadow={false} />
      ))}
      <Box size={[w + 0.02, 0.012, d + 0.02]} pos={[cx, h + 0.006, cz]} color={NAVY} />
      <Box size={[w * 0.4, 0.03, d * 0.5]} pos={[cx + 0.2, h + 0.027, cz - 0.01]} color="#DDE0E4" />
      <Widget s={0.05} pos={[x1 - 0.06, h + 0.012, z1 + 0.012]} />
      {/* jet bridges out to the parked jets' front doors, on wheeled legs */}
      {GATES.map((gx) => {
        const from: Pt = [gx - 0.13, z1];
        const to: Pt = [gx - 0.042, PARK_Z - 0.21 * PARKED];
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const a = Math.atan2(to[0] - from[0], to[1] - from[1]);
        return (
          <group key={gx}>
            <Cyl r={0.022} h={0.075} pos={[from[0], 0.045, from[1] + 0.02]} color="#D9DCE0" seg={8} />
            <Box size={[0.028, 0.028, len]} pos={[(from[0] + to[0]) / 2, 0.066, (from[1] + to[1]) / 2]} rot={[0, a, 0]} color="#D6DADF" />
            <Box size={[0.03, 0.034, 0.03]} pos={[to[0], 0.066, to[1]]} rot={[0, a, 0]} color="#C4C9CF" />
            <Cyl r={0.004} h={0.05} pos={[to[0] - Math.sin(a) * 0.04, 0.026, to[1] - Math.cos(a) * 0.04]} color="#5E656D" seg={5} />
          </group>
        );
      })}
    </group>
  );
}

function RoundTree({ pos, s = 1, seed }: { pos: Vec3; s?: number; seed: number }) {
  const tones = ['#7FA06A', '#8BAA74', '#749660'];
  return (
    <group position={pos} scale={s}>
      <Cyl r={0.006} rb={0.009} h={0.05} pos={[0, 0.025, 0]} color="#6A4B36" seg={5} />
      <mesh position={[0, 0.075, 0]} rotation={[seed, seed * 2, 0]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.042, 0]} />
        <meshStandardMaterial color={tones[seed % 3]} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

/** Delta's headquarters, kept small and quiet in the back corner: a low white building banded with glass, a lobby under a navy canopy, trees and a car park */
function Headquarters() {
  const X = -1.17;
  const Z = -1.135;
  const w = 0.5;
  const d = 0.16;
  const h = 0.2;
  const front = Z + d / 2;
  const cars = ['#D8DADD', '#2F3540', '#7A2E2A', '#C9CBCF', '#4C5A6E'];
  return (
    <group>
      <Box size={[w, h, d]} pos={[X, h / 2, Z]} color="#F1F1EE" />
      {[0.035, 0.095, 0.155].map((y) => (
        <Box key={y} size={[w - 0.04, 0.04, 0.004]} pos={[X, y, front + 0.002]} color="#6C8AA8" metal={0.35} rough={0.2} />
      ))}
      {Array.from({ length: 8 }, (_, i) => X - w / 2 + 0.05 + i * ((w - 0.1) / 7)).map((x) => (
        <Box key={x} size={[0.005, h - 0.02, 0.008]} pos={[x, h / 2, front + 0.003]} color="#F7F7F5" shadow={false} />
      ))}
      <Box size={[w + 0.012, 0.012, d + 0.012]} pos={[X, h + 0.006, Z]} color="#DADCDF" />
      <Box size={[0.16, 0.03, 0.08]} pos={[X - 0.1, h + 0.027, Z - 0.02]} color="#E2E4E7" />
      {/* the lobby, stepped forward under a navy canopy */}
      <Box size={[0.14, 0.058, 0.05]} pos={[X + 0.06, 0.029, front + 0.025]} color="#BFD2E2" metal={0.3} rough={0.15} />
      <Box size={[0.18, 0.008, 0.08]} pos={[X + 0.06, 0.062, front + 0.04]} color={NAVY} />
      <Widget s={0.045} pos={[X + 0.19, h + 0.012, front - 0.004]} />
      {/* trees along its front, and the car park to its side */}
      {[-0.2, -0.08, 0.19].map((dx, i) => (
        <RoundTree key={dx} pos={[X + dx, 0, front + 0.07]} seed={i + 1} s={1.1} />
      ))}
      {[
        [-1.52, -0.9],
        [-0.68, -0.84],
        [-0.64, -1.2],
      ].map(([x, z], i) => (
        <RoundTree key={i} pos={[x, 0, z]} seed={i + 4} s={1.2} />
      ))}
      <Box size={[0.2, 0.004, 0.2]} pos={[-0.8, 0.002, -1.1]} color="#575C64" />
      {cars.map((c, i) => (
        <group key={i} position={[-0.86 + (i % 3) * 0.06, 0.004, i < 3 ? -1.16 : -1.04]}>
          <Box size={[0.032, 0.016, 0.055]} pos={[0, 0.008, 0]} color={c} rough={0.5} />
          <Box size={[0.028, 0.012, 0.03]} pos={[0, 0.021, -0.004]} color="#3C4552" rough={0.3} shadow={false} />
        </group>
      ))}
    </group>
  );
}

/* ---------------- the airliners ---------------- */

const WHITE = '#F6F7F9';
const WING = '#D8DCE1';
const GEAR_H = 0.05; // the fuselage's axis above the wheels' contact

/** the fuselage: a lathe of a rounded nose, a long cabin and a tapered tail cone, white above a navy belly */
function fuselageGeometry(): BufferGeometry {
  const prof: [number, number][] = [
    [0.0, -0.25],
    [0.004, -0.247],
    [0.011, -0.235],
    [0.02, -0.205],
    [0.027, -0.165],
    [0.03, -0.12],
    [0.03, 0.19],
    [0.028, 0.212],
    [0.023, 0.229],
    [0.015, 0.241],
    [0.006, 0.248],
    [0.0, 0.25],
  ];
  const g = new LatheGeometry(
    prof.map(([r, y]) => new Vector2(r, y)),
    12,
  ).toNonIndexed();
  g.rotateZ(-Math.PI / 2); // its axis along +x, the nose forward
  const pos = g.getAttribute('position');
  const col: number[] = [];
  const white = new Color(WHITE);
  const navy = new Color(NAVY);
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const k = y < -0.012 ? navy : white;
    for (let j = 0; j < 3; j++) col.push(k.r, k.g, k.b);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.translate(0, GEAR_H, 0);
  g.computeVertexNormals();
  return g;
}

/**
 * An airliner in Delta's colours, pointing along +x, its origin on the
 * ground under the main gear (so it pitches about its wheels). `lights` is a
 * ref of landing-light brightness, set by whoever flies it.
 */
function Airliner({ beacon = true, landing }: { beacon?: boolean; landing?: { current: number } }) {
  const geo = useDisposable(() => {
    const fus = fuselageGeometry();
    const wy = GEAR_H - 0.02;
    const wing = (sgn: number) =>
      prismGeometry(
        [
          [0.068, sgn * 0.024],
          [-0.056, sgn * 0.024],
          [-0.078, sgn * 0.2],
          [-0.04, sgn * 0.2],
        ],
        wy - 0.004,
        wy + 0.004,
      );
    const stab = (sgn: number) =>
      prismGeometry(
        [
          [-0.18, sgn * 0.012],
          [-0.232, sgn * 0.012],
          [-0.255, sgn * 0.088],
          [-0.235, sgn * 0.088],
        ],
        GEAR_H + 0.008,
        GEAR_H + 0.013,
      );
    const list = [fus, wing(1), wing(-1), stab(1), stab(-1)];
    return { list, dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  // the tail: the widget's two reds split by a white line, on a swept fin
  const finY = GEAR_H + 0.024;
  const A: [number, number] = [-0.25, finY];
  const B: [number, number] = [-0.165, finY];
  const C: [number, number] = [-0.246, finY + 0.092];
  const D: [number, number] = [-0.279, finY + 0.092];
  const lerp = (p: [number, number], q: [number, number], t: number): [number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const P0 = lerp(B, C, 0.32);
  const Q0 = lerp(A, D, 0.62);
  const P1 = lerp(B, C, 0.38);
  const Q1 = lerp(A, D, 0.68);
  const finLow = useShape([A, B, P0, Q0], 0.007);
  const finGap = useShape([Q0, P0, P1, Q1], 0.0065);
  const finTop = useShape([Q1, P1, C, D], 0.007);
  const lights = useRef<(MeshStandardMaterial | null)[]>([]);
  const blink = useRef<MeshStandardMaterial | null>(null);
  const strobes = useRef<(MeshStandardMaterial | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const on = landing ? landing.current : 0;
    lights.current.forEach((m) => m && (m.emissiveIntensity = 0.2 + on * 3));
    if (blink.current) blink.current.emissiveIntensity = beacon && Math.sin(t * 4.2) > 0.75 ? 4 : 0.2;
    const flash = beacon && (t * 1.1) % 1 < 0.06 ? 5 : 0.1;
    strobes.current.forEach((m) => m && (m.emissiveIntensity = flash));
  });
  const wy = GEAR_H - 0.02;
  return (
    <group>
      <mesh geometry={geo.list[0]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.1} flatShading side={DoubleSide} />
      </mesh>
      {/* cockpit windows and the line of cabin windows */}
      <Box size={[0.016, 0.007, 0.03]} pos={[0.224, GEAR_H + 0.012, 0]} rot={[0, 0, -0.5]} color="#1C2633" rough={0.2} shadow={false} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.33, 0.0045, 0.002]} pos={[0.0, GEAR_H + 0.009, s * 0.0288]} color="#2A3442" rough={0.3} shadow={false} />
      ))}
      {geo.list.slice(1, 3).map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color={WING} roughness={0.45} metalness={0.2} flatShading />
        </mesh>
      ))}
      {geo.list.slice(3).map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial color={WING} roughness={0.45} metalness={0.2} flatShading />
        </mesh>
      ))}
      <mesh geometry={finLow} castShadow>
        <meshStandardMaterial color={RED_DK} roughness={0.45} flatShading />
      </mesh>
      <mesh geometry={finGap}>
        <meshStandardMaterial color={WHITE} roughness={0.45} flatShading />
      </mesh>
      <mesh geometry={finTop} castShadow>
        <meshStandardMaterial color={RED} roughness={0.45} flatShading />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* winglet */}
          <Box size={[0.018, 0.024, 0.003]} pos={[-0.068, wy + 0.013, s * 0.201]} rot={[s * -0.2, 0, 0.45]} color={NAVY} />
          {/* engine: a navy nacelle on a pylon, a bright lip and a dark intake */}
          <Box size={[0.04, 0.014, 0.005]} pos={[0.035, wy - 0.009, s * 0.083]} color={WING} shadow={false} />
          <Cyl r={0.0165} rb={0.014} h={0.07} pos={[0.04, wy - 0.022, s * 0.083]} rot={[0, 0, -Math.PI / 2]} color={NAVY} seg={10} rough={0.4} metal={0.2} />
          <Cyl r={0.0172} h={0.006} pos={[0.076, wy - 0.022, s * 0.083]} rot={[0, 0, -Math.PI / 2]} color="#C9CED4" seg={10} metal={0.6} rough={0.3} />
          <Cyl r={0.013} h={0.002} pos={[0.0795, wy - 0.022, s * 0.083]} rot={[0, 0, -Math.PI / 2]} color="#20262E" seg={10} />
          {/* main gear: a strut and two wheels */}
          <Box size={[0.004, GEAR_H - 0.028, 0.004]} pos={[-0.004, 0.009 + (GEAR_H - 0.028) / 2, s * 0.034]} color="#9097A0" shadow={false} />
          {[-0.009, 0.009].map((dx) => (
            <Cyl key={dx} r={0.0085} h={0.008} pos={[-0.004 + dx, 0.0085, s * 0.034]} rot={[Math.PI / 2, 0, 0]} color="#22252A" seg={8} />
          ))}
          {/* landing light at the wing root, nav light at the tip (red left, green right), and a strobe */}
          <mesh position={[0.066, wy - 0.002, s * 0.04]}>
            <boxGeometry args={[0.006, 0.006, 0.01]} />
            <meshStandardMaterial ref={(m) => void (lights.current[s > 0 ? 1 : 0] = m)} color="#FFFFFF" emissive="#FFF6DD" emissiveIntensity={0.2} toneMapped={false} />
          </mesh>
          <mesh position={[-0.045, wy + 0.002, s * 0.203]}>
            <boxGeometry args={[0.007, 0.006, 0.006]} />
            <meshStandardMaterial color={s > 0 ? '#3BE07A' : '#FF3B30'} emissive={s > 0 ? '#2FD873' : '#FF2A1F'} emissiveIntensity={2} toneMapped={false} />
          </mesh>
          <mesh position={[-0.055, wy + 0.002, s * 0.203]}>
            <boxGeometry args={[0.005, 0.005, 0.005]} />
            <meshStandardMaterial ref={(m) => void (strobes.current[s > 0 ? 1 : 0] = m)} color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.1} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* nose gear */}
      <Box size={[0.004, GEAR_H - 0.03, 0.004]} pos={[0.18, 0.008 + (GEAR_H - 0.03) / 2, 0]} color="#9097A0" shadow={false} />
      <Cyl r={0.0075} h={0.01} pos={[0.18, 0.0075, 0]} rot={[Math.PI / 2, 0, 0]} color="#22252A" seg={8} />
      {/* the red beacon on the crown */}
      <mesh position={[0.02, GEAR_H + 0.031, 0]}>
        <boxGeometry args={[0.008, 0.005, 0.006]} />
        <meshStandardMaterial ref={blink} color="#FF3B30" emissive="#FF2A1F" emissiveIntensity={0.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------------- the loop: two landings ---------------- */

const LOOP = 18; // seconds
const V_APP = 0.42; // approach speed, units a second
const V_TAXI = 0.22;
const SLOPE = Math.tan((12 * Math.PI) / 180); // the glide path, steeper than life so it reads
const FLARE = 0.36; // the flare begins this far short of touchdown
const WALL = BASE.x1; // the invisible walls stand at the base's ends
const X_START = -WALL - 0.5;
const X_END = WALL + 0.5;
const T_TD = (TD - X_START) / V_APP;
const DECEL = (V_APP * V_APP - V_TAXI * V_TAXI) / (2 * (XE - TD));
const T_ROLL = (V_APP - V_TAXI) / DECEL;
const EXIT_LEN: number[] = EXIT_PTS.reduce<number[]>((acc, p, i) => {
  acc.push(i ? acc[i - 1] + Math.hypot(p[0] - EXIT_PTS[i - 1][0], p[1] - EXIT_PTS[i - 1][1]) : 0);
  return acc;
}, []);
const T_EXIT = EXIT_LEN[EXIT_LEN.length - 1] / V_TAXI;
const T_GONE = T_TD + T_ROLL + T_EXIT + (X_END - XT) / V_TAXI;

/** where a landing jet is `t` seconds into its run: position, heading, pitch, and its landing lights */
function flight(t: number) {
  if (t < T_TD) {
    // on the glide path, then the flare: the sink eases to nothing at touchdown
    const x = X_START + V_APP * t;
    const d = TD - x;
    const y = d > FLARE ? SLOPE * (d - FLARE / 2) : (SLOPE / (2 * FLARE)) * d * d;
    const flare = Math.max(0, 1 - d / FLARE);
    return { x, y, z: RWY.z, heading: 0, pitch: 0.04 + flare * 0.07, light: 1 };
  }
  let s = t - T_TD;
  if (s < T_ROLL) {
    // the rollout: braking, the nose coming down onto its wheel
    const x = TD + V_APP * s - (DECEL * s * s) / 2;
    return { x, y: 0, z: RWY.z, heading: 0, pitch: 0.11 * Math.max(0, 1 - s / 0.8) ** 2, light: s < 2.5 ? 1 : Math.max(0, 1 - (s - 2.5)) };
  }
  s -= T_ROLL;
  if (s < T_EXIT) {
    // the high-speed exit, an S onto the taxiway
    const d = s * V_TAXI;
    let i = 1;
    while (i < EXIT_LEN.length - 1 && EXIT_LEN[i] < d) i++;
    const k = (d - EXIT_LEN[i - 1]) / (EXIT_LEN[i] - EXIT_LEN[i - 1]);
    const [x0, z0] = EXIT_PTS[i - 1];
    const [x1, z1] = EXIT_PTS[i];
    return { x: x0 + (x1 - x0) * k, y: 0, z: z0 + (z1 - z0) * k, heading: Math.atan2(-(z1 - z0), x1 - x0), pitch: 0, light: 0 };
  }
  s -= T_EXIT;
  return { x: XT + s * V_TAXI, y: 0, z: TWY.z, heading: 0, pitch: 0, light: 0 };
}

/** puffs of tyre smoke, left on the runway where the mains touch down */
const PUFFS = Array.from({ length: 10 }, (_, i) => ({ dx: (hash(i * 3.1) - 0.5) * 0.06, dz: (i % 2 ? 1 : -1) * (0.034 + hash(i * 5.3) * 0.012), r: 0.016 + hash(i * 7.7) * 0.012 }));

function LandingJet({ phase, s }: { phase: number; s: number }) {
  const jet = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const puffs = useRef<(Mesh | null)[]>([]);
  const landing = useRef(1);
  const walls = useClipWalls('x', WALL);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useLayoutEffect(() => walls.clip(jet.current), [walls]);
  useFrame(({ clock }) => {
    walls.follow(frame.current);
    // with reduced motion, hold the moment just before touchdown (the second jet out of sight)
    const t = still ? (phase ? T_GONE + 0.5 : T_TD - 0.15) : (clock.elapsedTime + LOOP - phase) % LOOP;
    const f = t < T_GONE ? flight(t) : { x: X_END + 1, y: 0, z: TWY.z, heading: 0, pitch: 0, light: 0 };
    if (jet.current) {
      jet.current.position.set(f.x, f.y, f.z);
      jet.current.rotation.set(0, f.heading, f.pitch);
    }
    landing.current = f.light;
    const age = t - T_TD;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const p = PUFFS[i];
      const a = age - i * 0.03;
      m.visible = a > 0 && a < 1.6;
      if (!m.visible) return;
      const k = a / 1.6;
      // left where the wheels met the runway, drifting back and up as it spreads
      m.position.set(TD - 0.004 * s + p.dx - 0.05 * k, 0.012 + p.r * s + k * 0.035, RWY.z + p.dz * s * (1 + k * 0.5));
      m.scale.setScalar(s * (0.8 + Math.sqrt(k) * 1.8));
      (m.material as MeshStandardMaterial).opacity = 0.75 * (1 - k) ** 1.6;
    });
  });
  return (
    <group ref={frame}>
      <group ref={jet}>
        <group scale={s}>
          <Airliner landing={landing} />
        </group>
      </group>
      {PUFFS.map((p, i) => (
        <mesh key={i} ref={(m) => void (puffs.current[i] = m)} visible={false}>
          <icosahedronGeometry args={[p.r, 0]} />
          <meshStandardMaterial color="#E9E7E2" roughness={1} transparent opacity={0.5} depthWrite={false} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/** a tug pulling three baggage carts round a loop between the first two gates */
function BaggageTrain() {
  const parts = useRef<(Group | null)[]>([]);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const path = useMemo(() => {
    // a rounded rectangle, walked anticlockwise from above
    const [x0, x1, z0, z1, r] = [0.36, 0.6, -1.08, -0.87, 0.06];
    const pts: Pt[] = [];
    const corner = (cx: number, cz: number, a0: number) => {
      for (let i = 0; i <= 6; i++) {
        const a = a0 + (i / 6) * (Math.PI / 2);
        pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    };
    corner(x1 - r, z1 - r, 0);
    corner(x0 + r, z1 - r, Math.PI / 2);
    corner(x0 + r, z0 + r, Math.PI);
    corner(x1 - r, z0 + r, Math.PI * 1.5);
    pts.push(pts[0]);
    const len = pts.reduce<number[]>((acc, p, i) => {
      acc.push(i ? acc[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0);
      return acc;
    }, []);
    return { pts, len, total: len[len.length - 1] };
  }, []);
  const at = (d: number): [number, number, number] => {
    const { pts, len, total } = path;
    const dd = ((d % total) + total) % total;
    let i = 1;
    while (i < len.length - 1 && len[i] < dd) i++;
    const k = (dd - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const [x0, z0] = pts[i - 1];
    const [x1, z1] = pts[i];
    return [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, Math.atan2(-(z1 - z0), x1 - x0)];
  };
  useFrame(({ clock }) => {
    const d = (still ? 0.4 : clock.elapsedTime) * 0.08;
    parts.current.forEach((g, i) => {
      if (!g) return;
      const [x, z, h] = at(d - i * 0.048);
      g.position.set(x, 0.007, z);
      g.rotation.y = h;
    });
  });
  const bags = ['#3E6A9E', '#B5523F', '#D9B44A', '#2F3540'];
  return (
    <group>
      <group ref={(g) => void (parts.current[0] = g)}>
        <Box size={[0.036, 0.016, 0.024]} pos={[0, 0.012, 0]} color="#F2C230" rough={0.5} />
        <Box size={[0.014, 0.014, 0.022]} pos={[-0.006, 0.027, 0]} color="#2B3038" rough={0.3} />
      </group>
      {[1, 2, 3].map((i) => (
        <group key={i} ref={(g) => void (parts.current[i] = g)}>
          <Box size={[0.036, 0.006, 0.024]} pos={[0, 0.008, 0]} color="#8E949B" metal={0.3} />
          <Box size={[0.026, 0.014, 0.018]} pos={[0, 0.018, 0]} color={bags[(i * 3) % 4]} rough={0.7} />
        </group>
      ))}
    </group>
  );
}

function Apron() {
  return (
    <group>
      <Concourse />
      {GATES.map((x, i) => (
        <group key={x} position={[x, 0.007, PARK_Z]} rotation-y={Math.PI / 2}>
          <group scale={PARKED}>
            <Dynamic><Airliner beacon={i === 1} /></Dynamic>
          </group>
        </group>
      ))}
      {/* a fuel truck beside the last jet */}
      <group position={[1.5, 0.007, -0.62]} rotation-y={0.2}>
        <Box size={[0.03, 0.028, 0.03]} pos={[0, 0.016, 0.05]} color="#F4F3EF" />
        <Box size={[0.028, 0.026, 0.07]} pos={[0, 0.019, -0.005]} color="#C9CDD2" metal={0.5} rough={0.3} />
        <Box size={[0.031, 0.006, 0.11]} pos={[0, 0.004, 0.01]} color="#2B3038" />
      </group>
      <Dynamic><BaggageTrain /></Dynamic>
    </group>
  );
}

export function DeltaIsland() {
  return (
    <group rotation-y={Math.PI / 4}>
      <Base />
      <Runway />
      <Taxiways />
      <FieldLights />
      <Dynamic><ApproachLights /></Dynamic>
      <Dynamic><Windsock pos={[0.0, 0, 0.66]} /></Dynamic>
      <Dynamic><ControlTower /></Dynamic>
      <Headquarters />
      <Apron />
      <Dynamic><LandingJet phase={0} s={1.2} /></Dynamic>
      <Dynamic><LandingJet phase={LOOP / 2} s={1.42} /></Dynamic>
    </group>
  );
}
