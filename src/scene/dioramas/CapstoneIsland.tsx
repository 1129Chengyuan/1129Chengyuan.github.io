import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, Plane, Vector3, type Group, type Material } from 'three';
import { Box, BoxInstances, Cyl, prismGeometry, useDisposable, type Pt, type Vec3 } from '../islandHelpers';
import { createGlowTexture, hash } from '../textures';
import { Person, PlazaPeople, rigOf, stride, type Rig } from './CapstonePeople';

/*
 * Capstone: a slate-glass office tower on a chamfered, octagonal island. The
 * tower's front face carries a folded V of faceted panels running from the
 * crown down to the corner; the curtain wall is a dark grid with a few warm
 * lit windows; the roof is a parapeted deck with rooftop plant. Around its
 * foot a pale plaza with grass beds, egg-shaped trees, street lamps and
 * people (CapstonePeople); a slate road runs along the right edge.
 *
 * No earth underneath: the block stands on a modern plinth, like an
 * architect's model. Under the road slab, a dark reveal, then a pale concrete
 * band with a long glazed slot in its front: a lit subway tunnel, tiled, with
 * a line stripe and rails, where a train runs through. Below, two smaller
 * stepped tiers, each with a warm LED strip glowing under its overhang.
 *
 * It plays a 16-second loop: cars stream along the road, appearing and
 * vanishing through invisible walls at its ends (the train does the same at
 * the tunnel's ends); a yellow cab pulls up at the gap in the beds, someone
 * gets out of its side and walks across the plaza, the lobby doors slide
 * open, and they go in.
 */

/* ---------------- the island ---------------- */

/** A square of half-width `h` with corners cut by `c`, as eight points (x, z), lightly jittered. */
function octagon(h: number, c: number, seed: number, jitter = 0.025): Pt[] {
  const raw: Pt[] = [
    [h - c, h],
    [h, h - c],
    [h, -h + c],
    [h - c, -h],
    [-h + c, -h],
    [-h, -h + c],
    [-h, h - c],
    [-h + c, h],
  ];
  // split each side in two so the faceting reads, nudging the midpoints in and out
  const out: Pt[] = [];
  raw.forEach((p, i) => {
    const q = raw[(i + 1) % raw.length];
    out.push(p);
    const k = 1 + (hash(seed + i * 3.1) - 0.5) * jitter * 2;
    out.push([((p[0] + q[0]) / 2) * k, ((p[1] + q[1]) / 2) * k]);
  });
  return out;
}

const scale = (o: Pt[], s: number): Pt[] => o.map(([x, z]) => [x * s, z * s]);

const HALF = 1.85;
const CHAMFER = 0.62;
const CAP_T = 0.3;
const CAP = '#6F7C8F';
const CAP_EDGE = '#5E6A7C';

function Solid({ geo, color, rough = 0.9 }: { geo: BufferGeometry; color: string; rough?: number }) {
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={rough} flatShading />
    </mesh>
  );
}

function Cap() {
  const outline = useMemo(() => octagon(HALF, CHAMFER, 4.2), []);
  const top = useDisposable(() => prismGeometry(scale(outline, 0.985), -0.06, 0, 1), [outline]);
  const body = useDisposable(() => prismGeometry(outline, -CAP_T, -0.06, 0.97), [outline]);
  return (
    <group>
      <Solid geo={top} color={CAP} />
      <Solid geo={body} color={CAP_EDGE} />
    </group>
  );
}

/* ---------------- the plinth ---------------- */

/** a crisp octagon (no jitter: this is cast concrete), optionally with slots cut into its +z and +x sides */
function crispOctagon(h: number, c: number, slot?: { w: number; d: number }): Pt[] {
  if (!slot) return [[h - c, h], [h, h - c], [h, -h + c], [h - c, -h], [-h + c, -h], [-h, -h + c], [-h, h - c], [-h + c, h]];
  const { w, d } = slot;
  return [
    [h - c, h],
    [h, h - c],
    [h, w], // the +x slot
    [h - d, w],
    [h - d, -w],
    [h, -w],
    [h, -h + c],
    [h - c, -h],
    [-h + c, -h],
    [-h, -h + c],
    [-h, h - c],
    [-h + c, h],
    [-w, h], // the +z slot
    [-w, h - d],
    [w, h - d],
    [w, h],
  ];
}

const PL = 0.965; // the plinth's top band, as a share of the cap's half-width
const PL_H = HALF * PL;
const GRAPHITE = '#4C535E';
const LED = '#FFE3B5';
/* the plinth, top down: [height, scale, colour, slotted?, scale at its foot]; 'led' is a glowing line, proud of the face */
const PLINTH: [number, number, string, boolean, number][] = [
  [0.06, PL, GRAPHITE, false, 1],
  [0.26, PL, GRAPHITE, true, 1], // the subway band
  [0.04, PL, GRAPHITE, false, 1],
  [0.014, PL + 0.004, 'led', false, 1],
  [0.2, 0.9, '#434A55', false, 1],
  [0.014, 0.904, 'led', false, 1],
  [0.16, 0.8, '#3A404A', false, 0.88], // tapering to its foot
];
/* the subway slots in the band's two front faces */
const SLOT = { w: 0.95, d: 0.27 };
const TUN_TOP = -CAP_T - 0.06;
const TUN_BOT = TUN_TOP - 0.26;
const TUN_BACK = PL_H - SLOT.d;
const TUN_MID = (TUN_BACK + PL_H) / 2;

function Plinth() {
  const tiers = useDisposable(() => {
    let y = -CAP_T;
    const list: { geo: BufferGeometry; color: string }[] = [];
    for (const [hgt, sc, color, slot, foot] of PLINTH) {
      const outline = crispOctagon(HALF * sc, CHAMFER * sc, slot ? SLOT : undefined);
      list.push({ geo: prismGeometry(outline, y - hgt, y, foot), color: color === 'led' ? LED : color });
      y -= hgt;
    }
    return { list, dispose: () => list.forEach((t) => t.geo.dispose()) };
  }, []);
  return (
    <group>
      {tiers.list.map((t, i) =>
        t.color === LED ? (
          <mesh key={i} geometry={t.geo}>
            <meshStandardMaterial color={LED} emissive={LED} emissiveIntensity={1.4} toneMapped={false} />
          </mesh>
        ) : (
          <Solid key={i} geo={t.geo} color={t.color} rough={0.85} />
        ),
      )}
      <Subway />
      {/* the second line, behind the road-side face */}
      <group rotation-y={Math.PI / 2}>
        <Subway offset={4.5} />
      </group>
    </group>
  );
}

/** the tunnel behind the glazed slot: tiled back wall with a line stripe, ceiling light, rails, and a train */
function Subway({ offset = 0 }: { offset?: number }) {
  const train = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const walls = useWalls('x', SLOT.w);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useLayoutEffect(() => walls.clip(train.current), [walls]);
  const TRAIN_LEN = 3 * 0.38;
  useFrame(({ clock }) => {
    walls.follow(frame.current);
    if (!train.current) return;
    // a train every 9 seconds, alternating direction, gliding through in 3.2
    const T = still ? 1.6 : clock.elapsedTime + 2 + offset;
    const n = Math.floor(T / 9);
    const k = clamp01((T % 9) / 3.2);
    const run = SLOT.w + TRAIN_LEN / 2 + 0.05;
    const x = -run + 2 * run * k;
    train.current.position.x = n % 2 ? -x : x;
  });
  const TILE = '#ECE7DE';
  const BLUE = '#2F6BC4';
  const W = SLOT.w * 2;
  const H = TUN_TOP - TUN_BOT;
  const trackY = TUN_BOT + 0.008;
  return (
    <group ref={frame}>
      {/* back wall, lit a little from within */}
      <Box size={[W, H, 0.01]} pos={[0, (TUN_TOP + TUN_BOT) / 2, TUN_BACK + 0.005]} color={TILE} glow={0.95} emissive="#FFF1DC" shadow={false} />
      <Box size={[W, 0.026, 0.006]} pos={[0, TUN_BOT + 0.13, TUN_BACK + 0.012]} color={BLUE} glow={0.3} shadow={false} />
      {[-0.6, 0, 0.6].map((x) => (
        <Box key={x} size={[0.16, 0.034, 0.006]} pos={[x, TUN_BOT + 0.19, TUN_BACK + 0.012]} color="#1F2633" shadow={false} />
      ))}
      {/* ceiling light strip */}
      <Box size={[W - 0.1, 0.006, 0.03]} pos={[0, TUN_TOP - 0.004, TUN_MID]} color="#FFF6E6" glow={1.2} emissive="#FFF1DA" shadow={false} />
      {/* trackbed and rails */}
      <Box size={[W, 0.008, 0.17]} pos={[0, TUN_BOT + 0.004, TUN_MID]} color="#3E3A36" shadow={false} />
      {[-0.035, 0.035].map((z) => (
        <Box key={z} size={[W, 0.006, 0.006]} pos={[0, trackY + 0.003, TUN_MID + z]} color="#A7ABB2" metal={0.6} rough={0.3} shadow={false} />
      ))}
      {/* the glazing, with slim mullions */}
      <Box size={[W, H, 0.004]} pos={[0, (TUN_TOP + TUN_BOT) / 2, PL_H - 0.006]} color="#CFE0EE" transparent opacity={0.14} rough={0.1} />
      {[-0.95, 0, 0.95].map((x) => (
        <Box key={x} size={[0.012, H, 0.012]} pos={[x, (TUN_TOP + TUN_BOT) / 2, PL_H - 0.006]} color="#2E333B" shadow={false} />
      ))}
      {/* the train: three silver cars with lit windows and a blue stripe */}
      <group ref={train} position={[0, trackY + 0.006, TUN_MID]}>
        {[-0.38, 0, 0.38].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Box size={[0.36, 0.115, 0.13]} pos={[0, 0.0625, 0]} color="#C9CED6" rough={0.35} metal={0.4} />
            <Box size={[0.3, 0.036, 0.132]} pos={[0, 0.082, 0]} color="#FFE7BD" glow={0.7} emissive="#FFE2AE" shadow={false} />
            <Box size={[0.36, 0.012, 0.132]} pos={[0, 0.04, 0]} color={BLUE} shadow={false} />
            <Box size={[0.34, 0.006, 0.12]} pos={[0, 0.123, 0]} color="#9AA1AB" shadow={false} />
          </group>
        ))}
      </group>
    </group>
  );
}

/* ---------------- the tower ---------------- */

const TW = 1.3; // footprint (square)
const TH = 3.0; // height to the roof deck
const T_AT: [number, number] = [-0.5, -0.5];
const FLOORS = 12;
const LOBBY = 0.32;
const GLASS = '#5F7088';
const GRID = '#8392A6';
const LIT = '#E3A473';

/** Curtain-wall grid and lit panes on all four faces; the front (+z) face leaves room for the V. */
function CurtainWall() {
  const { grid, lit } = useMemo(() => {
    const grid: { pos: Vec3; size: Vec3 }[] = [];
    const lit: { pos: Vec3; size: Vec3 }[] = [];
    const fh = (TH - LOBBY) / FLOORS;
    const faces = [
      { n: [0, 1] as const, id: 0 },
      { n: [1, 0] as const, id: 1 },
      { n: [0, -1] as const, id: 2 },
      { n: [-1, 0] as const, id: 3 },
    ];
    for (const { n, id } of faces) {
      const at = (t: number, out: number): [number, number] => (n[0] === 0 ? [t, n[1] * (TW / 2 + out)] : [n[0] * (TW / 2 + out), t]);
      const bays = 9;
      const bw = TW / bays;
      for (let b = 0; b <= bays; b++) {
        const [x, z] = at(-TW / 2 + b * bw, 0.008);
        grid.push({ pos: [x, LOBBY + (TH - LOBBY) / 2, z], size: n[0] === 0 ? [0.016, TH - LOBBY, 0.016] : [0.016, TH - LOBBY, 0.016] });
      }
      for (let f = 0; f <= FLOORS; f++) {
        const [x, z] = at(0, 0.01);
        grid.push({ pos: [x, LOBBY + f * fh, z], size: n[0] === 0 ? [TW + 0.02, 0.026, 0.02] : [0.02, 0.026, TW + 0.02] });
      }
      for (let f = 0; f < FLOORS; f++)
        for (let b = 0; b < bays; b++) {
          const v = hash(id * 997 + f * 31 + b * 7);
          if (v > 0.055) continue;
          const [x, z] = at(-TW / 2 + (b + 0.5) * bw, 0.004);
          lit.push({ pos: [x, LOBBY + (f + 0.5) * fh, z], size: n[0] === 0 ? [bw - 0.018, fh - 0.03, 0.004] : [0.004, fh - 0.03, bw - 0.018] });
          // lit windows come in vertical pairs, as in the picture
          if (f + 1 < FLOORS && hash(v * 1000) > 0.4) lit.push({ pos: [x, LOBBY + (f + 1.5) * fh, z], size: lit[lit.length - 1].size });
        }
    }
    return { grid, lit };
  }, []);
  return (
    <group>
      <BoxInstances items={lit} color={LIT} glow={0.55} emissive="#D9894E" shadow={false} />
      <BoxInstances items={grid} color={GRID} rough={0.5} metal={0.2} />
    </group>
  );
}

/*
 * The folded V: a triangle on the front (+z) face, wide across the top, its
 * point low near the right-hand corner, built of faceted panels whose rows
 * alternate light and dark and whose vertices are pushed in and out.
 */
const V_TOP_L = -0.32;
const V_TOP_R = 0.5;
const V_TIP: [number, number] = [0.43, 0.2]; // x (share of TW), y (share of TH)

function VPanel() {
  const geo = useDisposable(() => {
    const rows = 14;
    const cols = 4;
    const yTop = TH - 0.06;
    const yTip = TH * V_TIP[1];
    const L = (t: number) => V_TOP_L * TW + (V_TIP[0] * TW - V_TOP_L * TW) * t;
    const R = (t: number) => V_TOP_R * TW + (V_TIP[0] * TW - V_TOP_R * TW) * t;
    // vertex grid: row r at t = r / rows (0 = top), col c across
    const vtx = (r: number, c: number): Vec3 => {
      const t = r / rows;
      const y = yTop + (yTip - yTop) * t;
      const x = L(t) + (R(t) - L(t)) * (c / cols);
      const edge = c === 0 || c === cols || r === rows;
      const bulge = edge ? 0.03 : 0.06 + (hash(r * 17 + c * 5) - 0.5) * 0.05 + Math.sin((c / cols) * Math.PI) * 0.03 * (1 - t);
      return [x, y, TW / 2 + bulge];
    };
    const pos: number[] = [];
    const col: number[] = [];
    const tones = ['#93A2B4', '#B3BECB', '#7F8FA3', '#A3B0BF'];
    const tri = (a: Vec3, b: Vec3, c: Vec3, tone: string) => {
      pos.push(...a, ...b, ...c);
      const k = new Color(tone);
      for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
    };
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const band = (r % 2) * 2 + (c % 2);
        const a = vtx(r, c);
        const b = vtx(r, c + 1);
        const d = vtx(r + 1, c);
        const e = vtx(r + 1, c + 1);
        tri(a, d, b, tones[band]);
        tri(b, d, e, tones[(band + 1) % 4]);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  // the raised frame: two long edges and the top
  const yTop = TH - 0.06;
  const yTip = TH * V_TIP[1];
  const edge = (x0: number, x1: number) => {
    const dx = x1 - x0;
    const dy = yTip - yTop;
    const len = Math.hypot(dx, dy);
    return { pos: [(x0 + x1) / 2, (yTop + yTip) / 2, TW / 2 + 0.035] as Vec3, size: [0.045, len, 0.05] as Vec3, rot: [0, 0, Math.atan2(-dx, dy) + Math.PI] as Vec3 };
  };
  const frame = [edge(V_TOP_L * TW, V_TIP[0] * TW), edge(V_TOP_R * TW, V_TIP[0] * TW), { pos: [((V_TOP_L + V_TOP_R) / 2) * TW, yTop, TW / 2 + 0.035] as Vec3, size: [(V_TOP_R - V_TOP_L) * TW + 0.04, 0.045, 0.05] as Vec3 }];
  return (
    <group>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.25} flatShading side={2} />
      </mesh>
      <BoxInstances items={frame} color="#56657A" rough={0.5} metal={0.2} />
    </group>
  );
}

function Lobby() {
  return (
    <group>
      {/* a darker base storey, inset under the curtain wall */}
      <Box size={[TW - 0.04, LOBBY, TW - 0.04]} pos={[0, LOBBY / 2, 0]} color="#3E4A5A" rough={0.5} />
      {/* entrance on the front face, right of centre: warm doors under a slab canopy */}
      <group position={[0.18, 0, TW / 2 - 0.02]}>
        <Box size={[0.42, 0.25, 0.02]} pos={[0, 0.125, 0.0]} color="#C98A57" glow={0.55} emissive="#E39A5C" rough={0.4} />
        {[-0.14, 0, 0.14].map((x) => (
          <Box key={x} size={[0.018, 0.25, 0.03]} pos={[x, 0.125, 0.012]} color="#5A4A3E" shadow={false} />
        ))}
        <Box size={[0.56, 0.035, 0.2]} pos={[0, 0.27, 0.09]} color="#566376" />
      </group>
    </group>
  );
}

function Roof() {
  return (
    <group position={[0, TH, 0]}>
      <Box size={[TW + 0.03, 0.04, TW + 0.03]} pos={[0, 0.02, 0]} color="#5C697B" />
      <Box size={[TW - 0.12, 0.02, TW - 0.12]} pos={[0, 0.045, 0]} color="#C9A497" rough={0.9} />
      {/* parapet */}
      {[
        { pos: [0, 0.08, TW / 2 - 0.02] as Vec3, size: [TW + 0.03, 0.08, 0.05] as Vec3 },
        { pos: [0, 0.08, -TW / 2 + 0.02] as Vec3, size: [TW + 0.03, 0.08, 0.05] as Vec3 },
        { pos: [TW / 2 - 0.02, 0.08, 0] as Vec3, size: [0.05, 0.08, TW + 0.03] as Vec3 },
        { pos: [-TW / 2 + 0.02, 0.08, 0] as Vec3, size: [0.05, 0.08, TW + 0.03] as Vec3 },
      ].map((p, i) => (
        <Box key={i} size={p.size} pos={p.pos} color="#5C697B" />
      ))}
      {/* rooftop plant: two air handlers and a round fan */}
      <Box size={[0.2, 0.09, 0.14]} pos={[-0.28, 0.1, -0.32]} color="#7D8796" />
      <Box size={[0.16, 0.08, 0.14]} pos={[-0.04, 0.1, -0.34]} color="#8A94A3" />
      <Box size={[0.3, 0.07, 0.3]} pos={[0.28, 0.09, 0.22]} color="#7D8796" />
      <Cyl r={0.11} h={0.03} pos={[0.28, 0.14, 0.22]} color="#5A6372" seg={14} />
      <Cyl r={0.08} h={0.012} pos={[0.28, 0.16, 0.22]} color="#A9B1BC" seg={14} metal={0.4} />
    </group>
  );
}

function Tower() {
  return (
    <group position={[T_AT[0], 0.05, T_AT[1]]}>
      <Lobby />
      <Box size={[TW, TH - LOBBY, TW]} pos={[0, LOBBY + (TH - LOBBY) / 2, 0]} color={GLASS} rough={0.3} metal={0.3} />
      <CurtainWall />
      <VPanel />
      <Roof />
    </group>
  );
}

/* ---------------- the plaza ---------------- */

const PAVE = '#CDBEB6';
const GRASS = '#8AA275';
const CURB = '#BFAFA6';
const P = { x0: -1.55, x1: 1.0, z0: -1.55, z1: 1.5, h: 0.05 };

/* grass beds: [x0, x1, z0, z1] */
const BEDS: [number, number, number, number][] = [
  [-1.4, -0.95, 0.3, 1.32], // left, along the tower's front-left
  [-0.62, -0.28, 0.6, 1.32], // left of the walk
  [0.18, 0.85, 0.85, 1.32], // front right of the walk
  [0.42, 0.85, -1.35, 0.55], // along the tower's right face
];

function Plaza() {
  const glow = createGlowTexture();
  const curbs = useMemo(
    () =>
      BEDS.flatMap(([x0, x1, z0, z1]) => [
        { pos: [(x0 + x1) / 2, P.h + 0.02, z0] as Vec3, size: [x1 - x0 + 0.03, 0.04, 0.03] as Vec3 },
        { pos: [(x0 + x1) / 2, P.h + 0.02, z1] as Vec3, size: [x1 - x0 + 0.03, 0.04, 0.03] as Vec3 },
        { pos: [x0, P.h + 0.02, (z0 + z1) / 2] as Vec3, size: [0.03, 0.04, z1 - z0] as Vec3 },
        { pos: [x1, P.h + 0.02, (z0 + z1) / 2] as Vec3, size: [0.03, 0.04, z1 - z0] as Vec3 },
      ]),
    [],
  );
  const seams = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (let x = P.x0 + 0.3; x < P.x1; x += 0.3) out.push({ pos: [x, P.h + 0.001, (P.z0 + P.z1) / 2], size: [0.008, 0.002, P.z1 - P.z0 - 0.02] });
    for (let z = P.z0 + 0.3; z < P.z1; z += 0.3) out.push({ pos: [(P.x0 + P.x1) / 2, P.h + 0.001, z], size: [P.x1 - P.x0 - 0.02, 0.002, 0.008] });
    return out;
  }, []);
  return (
    <group>
      <Box size={[P.x1 - P.x0, P.h, P.z1 - P.z0]} pos={[(P.x0 + P.x1) / 2, P.h / 2, (P.z0 + P.z1) / 2]} color={PAVE} rough={0.95} />
      <BoxInstances items={seams} color="#BCADA5" shadow={false} />
      {BEDS.map(([x0, x1, z0, z1], i) => (
        <Box key={i} size={[x1 - x0, 0.03, z1 - z0]} pos={[(x0 + x1) / 2, P.h + 0.015, (z0 + z1) / 2]} color={GRASS} />
      ))}
      <BoxInstances items={curbs} color={CURB} />
      {TREES.map(([x, z, s], i) => (
        <EggTree key={i} pos={[x, P.h + 0.03, z]} s={s * 1.2} seed={i + 1} />
      ))}
      {LAMPS.map(([x, z], i) => (
        <StreetLamp key={i} pos={[x, P.h, z]} glow={glow} />
      ))}
    </group>
  );
}

/* [x, z, scale] */
const TREES: [number, number, number][] = [
  [-1.22, 0.48, 1.05],
  [-1.15, 0.85, 0.95],
  [-1.25, 1.18, 1.0],
  [-0.45, 0.82, 0.9],
  [-0.45, 1.16, 0.85],
  [0.33, 1.1, 0.95],
  [0.62, 1.12, 0.9],
  [0.64, 0.4, 1.0],
  [0.64, 0.02, 1.05],
  [0.62, -0.4, 0.95],
  [0.66, -0.85, 1.0],
  [0.63, -1.2, 0.9],
];

/* [x, z] */
const LAMPS: [number, number][] = [
  [-1.47, 0.2],
  [-1.47, 1.42],
  [-0.7, 1.42],
  [-0.2, 1.42],
  [0.12, 1.42],
  [0.92, 1.42],
  [0.93, 0.7],
  [0.93, -0.3],
  [0.93, -1.3],
];

/** A stretched, faceted egg on a short trunk. */
function EggTree({ pos, s, seed }: { pos: Vec3; s: number; seed: number }) {
  const tones = ['#8FAB80', '#9BB58A', '#82A174'];
  return (
    <group position={pos} scale={s} rotation={[0, hash(seed * 3) * 6, 0]}>
      <Cyl r={0.012} rb={0.018} h={0.12} pos={[0, 0.06, 0]} color="#6A4B36" seg={5} />
      <mesh position={[0, 0.27, 0]} scale={[1, 1.6, 1]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color={tones[seed % 3]} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function StreetLamp({ pos, glow }: { pos: Vec3; glow: ReturnType<typeof createGlowTexture> }) {
  return (
    <group position={pos}>
      <Cyl r={0.022} h={0.02} pos={[0, 0.01, 0]} color="#3B3633" seg={6} />
      <Cyl r={0.008} h={0.26} pos={[0, 0.14, 0]} color="#3B3633" seg={5} />
      <mesh position={[0, 0.285, 0]}>
        <boxGeometry args={[0.032, 0.04, 0.032]} />
        <meshStandardMaterial color="#FFD08A" emissive="#FFC070" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.315, 0]} castShadow>
        <coneGeometry args={[0.03, 0.025, 4]} />
        <meshStandardMaterial color="#3B3633" flatShading />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[0.36, 0.36]} />
        <meshBasicMaterial map={glow} color="#FFB347" transparent opacity={0.35} blending={2} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------------- the road ---------------- */

function Car({ color = '#E6D4BF' }: { color?: string }) {
  return (
    <group>
      <Box size={[0.13, 0.055, 0.26]} pos={[0, 0.045, 0]} color={color} rough={0.6} />
      <Box size={[0.115, 0.05, 0.14]} pos={[0, 0.097, -0.02]} color={color} rough={0.6} />
      <Box size={[0.12, 0.036, 0.142]} pos={[0, 0.097, -0.02]} color="#4F5866" rough={0.3} shadow={false} />
      <Box size={[0.1, 0.05, 0.004]} pos={[0, 0.097, 0.052]} color="#4F5866" rough={0.3} shadow={false} />
      {[
        [-0.066, 0.08],
        [0.066, 0.08],
        [-0.066, -0.08],
        [0.066, -0.08],
      ].map(([x, z], i) => (
        <Cyl key={i} r={0.024} h={0.018} pos={[x, 0.024, z]} rot={[0, 0, Math.PI / 2]} color="#2B2B2E" seg={8} />
      ))}
    </group>
  );
}

/* ---------------- the loop: traffic and a drop-off ---------------- */

const LOOP = 16; // seconds
const CAR_S = 1.35; // cars are drawn a little larger than life, to read in a small tile
const NEAR_X = 1.22; // the lane by the curb, heading to the front (+z)
const FAR_X = 1.52; // the far lane, heading back (-z)
/* where the invisible walls stand across each lane: cars drive through them and are gone */
const NEAR_END = 1.72;
const FAR_END = 1.42;
const PAST = 0.32; // far enough beyond a wall that a whole car is hidden
const STOP_Z = 0.6; // at the gap between the right-hand beds, just short of the lamp
/* the rider's walk: out of the cab's side (hidden in its body at first), up onto the plaza, to the lobby, and in */
const WALK: Pt[] = [
  [NEAR_X, STOP_Z],
  [0.98, STOP_Z],
  [0.22, 0.7],
  [-0.3, 0.42],
  [-0.32, 0.17],
  [-0.32, -0.16], // inside the lobby: the tower hides them
];
const TO_DOOR = WALK.slice(1, 5).reduce((n, [x, z], i) => n + Math.hypot(x - WALK[i][0], z - WALK[i][1]), 0);
const DOOR: Vec3 = [T_AT[0] + 0.18, 0.05, T_AT[1] + TW / 2 + 0.005];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const k = clamp01(v);
  return k * k * (3 - 2 * k);
};
/**
 * The walls: clipping planes across a lane at z = ±end, kept in world space
 * (the island bobs and turns), applied to every material of the cars in it.
 */
function useWalls(axis: 'x' | 'z', end: number) {
  const gl = useThree((s) => s.gl);
  gl.localClippingEnabled = true;
  const local = useMemo(() => {
    const n = axis === 'x' ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    return [new Plane(n, end), new Plane(n.clone().negate(), end)];
  }, [axis, end]);
  const world = useMemo(() => local.map((p) => p.clone()), [local]);
  const clip = (root: Group | null) => {
    root?.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        m.clippingPlanes = world;
        m.clipShadows = true; // so a hidden car casts no shadow either
        m.side = DoubleSide; // the cut face shows the car's insides, so it reads solid, not hollow
        m.needsUpdate = true;
      });
    });
  };
  const follow = (frame: Group | null) => {
    if (!frame) return;
    local.forEach((p, i) => world[i].copy(p).applyMatrix4(frame.matrixWorld));
  };
  return { clip, follow };
}

const WALK_LEN = WALK.slice(1).reduce((n, [x, z], i) => n + Math.hypot(x - WALK[i][0], z - WALK[i][1]), 0);
/** the point `d` along the walk, and the heading there */
function along(d: number): [number, number, number] {
  let left = d;
  for (let i = 1; i < WALK.length; i++) {
    const [x0, z0] = WALK[i - 1];
    const [x1, z1] = WALK[i];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (left <= len || i === WALK.length - 1) {
      const k = clamp01(left / len);
      return [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, Math.atan2(x1 - x0, z1 - z0)];
    }
    left -= len;
  }
  return [WALK[0][0], WALK[0][1], 0];
}

/* the cab's day, in seconds into the loop */
const CAB = { arrive: 0, stop: 2.4, leave: 5.2, gone: 7.4 };
const RIDER = { walk: 2.9, speed: 0.36 };
const RIDER_IN = RIDER.walk + TO_DOOR / RIDER.speed; // reaches the doors
const RIDER_GONE = RIDER.walk + WALK_LEN / RIDER.speed; // well inside
const PASSER = { from: 9.2, to: 12.6 };

function Traffic({ door }: { door: MutableRefObject<number> }) {
  const cab = useRef<Group>(null);
  const passer = useRef<Group>(null);
  const far = [useRef<Group>(null), useRef<Group>(null), useRef<Group>(null)];
  const rider = useRef<Group>(null);
  const riderRig = useRef<Rig | null>(null);
  const open = useRef(0);
  const doorL = useRef<Group>(null);
  const doorR = useRef<Group>(null);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const frame = useRef<Group>(null);
  const nearLane = useRef<Group>(null);
  const farLane = useRef<Group>(null);
  const nearWalls = useWalls('z', NEAR_END);
  const farWalls = useWalls('z', FAR_END);
  useLayoutEffect(() => {
    nearWalls.clip(nearLane.current);
    farWalls.clip(farLane.current);
  }, [nearWalls, farWalls]);

  useFrame(({ clock }, delta) => {
    nearWalls.follow(frame.current);
    farWalls.follow(frame.current);
    // with reduced motion, hold one frame: the cab stopped, its rider on the way in
    const T = still ? 4.6 : clock.elapsedTime;
    const t = T % LOOP;

    // the cab: rolls in, slows to the curb, waits, pulls away
    if (cab.current) {
      const start = -NEAR_END - PAST;
      const exit = NEAR_END + PAST;
      let z: number;
      if (t < CAB.stop) {
        const k = t / CAB.stop;
        z = start + (STOP_Z - start) * (1 - (1 - k) * (1 - k));
      } else if (t < CAB.leave) z = STOP_Z;
      else if (t < CAB.gone) {
        const k = (t - CAB.leave) / (CAB.gone - CAB.leave);
        z = STOP_Z + (exit - STOP_Z) * k * k;
      } else z = exit;
      cab.current.position.set(NEAR_X, 0, z);
    }

    // a car passing by the curb between drop-offs
    if (passer.current) {
      const k = (t - PASSER.from) / (PASSER.to - PASSER.from);
      const run = NEAR_END + PAST;
      const z = k <= 0 ? -run : k >= 1 ? run : -run + 2 * run * k;
      passer.current.position.set(NEAR_X, 0, z);
    }

    // the far lane streams the other way, never stopping
    far.forEach((r, i) => {
      if (!r.current) return;
      const k = (T / 5.2 + i / 3) % 1;
      const run = FAR_END + PAST;
      r.current.position.set(FAR_X, 0, run - 2 * run * k);
    });

    // the rider: gets out of the cab's side, steps up onto the plaza, walks to the lobby and in.
    // Before and after, they're inside the cab or the tower, which hide them.
    if (rider.current) {
      const shown = t > RIDER.walk - 0.2 && t < RIDER_GONE + 0.3;
      rider.current.visible = shown;
      if (shown) {
        const d = Math.max(0, (t - RIDER.walk) * RIDER.speed);
        const [x, z, heading] = along(Math.min(d, WALK_LEN));
        const walking = t > RIDER.walk && t < RIDER_GONE;
        riderRig.current ??= rigOf(rider.current.children[0] as Group);
        const bob = stride(riderRig.current, (t - RIDER.walk) * 14, walking ? 1 : 0);
        const kerb = smooth((P.x1 + 0.04 - x) / 0.06) * P.h; // the step up from the road
        rider.current.position.set(x, kerb + bob, z);
        rider.current.rotation.y = t < RIDER.walk ? -Math.PI / 2 : heading;
      }
    }

    // the lobby doors slide open for anyone coming or going, and close behind them
    const riderNear = t > RIDER_IN - 1.1 && t < RIDER_IN + 0.9;
    const want = riderNear || door.current > 0 ? 1 : 0;
    open.current += (want - open.current) * (1 - Math.exp(-6 * Math.min(delta, 0.1)));
    if (doorL.current) doorL.current.position.x = -0.07 - open.current * 0.11;
    if (doorR.current) doorR.current.position.x = 0.07 + open.current * 0.11;
  });

  return (
    <group ref={frame}>
      <group ref={nearLane}>
        <group ref={cab} scale={CAR_S}>
          <Car color="#E9B949" />
          {/* the roof light */}
          <Box size={[0.05, 0.02, 0.025]} pos={[0, 0.132, -0.02]} color="#FFF3D6" glow={0.6} emissive="#FFE2A0" shadow={false} />
        </group>
        <group ref={passer} scale={CAR_S}>
          <Car color="#E6D4BF" />
        </group>
      </group>
      <group ref={farLane}>
        {['#5C6F8A', '#B5523F', '#D9D4CB'].map((c, i) => (
          <group key={c} ref={far[i]} rotation-y={Math.PI} scale={CAR_S}>
            <Car color={c} />
          </group>
        ))}
      </group>
      <group ref={rider}>
        <Person seed={3} coat="#8A3B36" />
      </group>
      {/* two glass panels over the lit doorway, which slide apart */}
      <group position={DOOR}>
        <group ref={doorL}>
          <Box size={[0.14, 0.25, 0.012]} pos={[0, 0.125, 0]} color="#3B4656" rough={0.25} metal={0.3} shadow={false} />
        </group>
        <group ref={doorR}>
          <Box size={[0.14, 0.25, 0.012]} pos={[0, 0.125, 0]} color="#3B4656" rough={0.25} metal={0.3} shadow={false} />
        </group>
      </group>
    </group>
  );
}

function Road({ door }: { door: MutableRefObject<number> }) {
  return (
    <group>
      {/* a curb lip where the plaza meets the road */}
      <Box size={[0.04, 0.055, P.z1 - P.z0]} pos={[P.x1 + 0.02, 0.0275, (P.z0 + P.z1) / 2]} color={CURB} />
      <Traffic door={door} />
    </group>
  );
}

export function CapstoneIsland() {
  // set by the walkers when one wants the lobby doors open
  const door = useRef(0);
  return (
    <group>
      <Cap />
      <Plinth />
      <Plaza />
      <PlazaPeople door={door} />
      <Road door={door} />
      <Tower />
    </group>
  );
}
