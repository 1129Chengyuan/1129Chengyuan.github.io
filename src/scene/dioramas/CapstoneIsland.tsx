import { useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh, Object3D, type Group } from 'three';
import { Dynamic, Bench, Box, BoxInstances, Cyl, prismGeometry, useClipWalls as useWalls, useDisposable, type Pt, type Vec3 } from '../islandHelpers';
import { createGlowTexture, createLedTextTexture, hash } from '../textures';
import { Person, PlazaPeople, rigOf, stride, type Rig } from './CapstonePeople';

/*
 * Capstone: 7 World Trade Center (SOM, 2006), where Capstone's office is, on
 * the block it stands on in Lower Manhattan.
 *
 * The tower is built to the real building's measure: its plan is 7 WTC's own
 * parallelogram (49 × 63 m, from the building's OpenStreetMap footprint: the
 * east and west faces follow Greenwich Street, the north and south faces run
 * askew at 70.5°), so its acute corners are knife edges, and the nearer of
 * them, at Greenwich and Vesey, points at the camera. Its height keeps the
 * real proportion (226 m, 52 storeys). Floors 1–10 are the podium over the
 * Con Ed substation, wrapped in a stainless-steel scrim with blue light
 * behind it and transformer radiators at its foot; on Greenwich Street the
 * lobby, with Jenny Holzer's scrolling LED text wall inside, and above it the
 * glowing cable-net glass wall (the "cube of light"). Floors 11–52 are
 * ultra-clear glass with stainless spandrels behind it, so the tower reads as
 * pale, sky-coloured glass with a bright line at every floor. Above the top
 * floor the curtain wall rises on as a screen round the roof plant.
 *
 * Around it, the streets as they run: Greenwich Street (traffic, and a cab
 * drop-off at the lobby) on its right, Vesey Street in front, Barclay behind,
 * Washington to the left, all at the tower's slant, with WTC security
 * bollards along the curbs. Across Greenwich, Silverstein Family Park: a
 * triangle between Greenwich and West Broadway, its round fountain holding
 * Frank Stella's Jasper's Split Star (half colours, half greys, after his
 * painting Jasper's Dilemma), flanked by rows of pear trees. Across Vesey, a
 * corner of the World Trade Center campus's tree-lined plaza. The street is
 * drawn larger than the tower's scale, so its cars and people read.
 *
 * No earth underneath: the block stands on a modern plinth, like an
 * architect's model. Under the road slab, a dark reveal, then a pale concrete
 * band with a long glazed slot in its front: a lit subway tunnel, tiled, with
 * a line stripe and rails, where a train runs through. Below, two smaller
 * stepped tiers, each with a warm LED strip glowing under its overhang.
 *
 * It plays a 16-second loop: cars stream along Greenwich Street, appearing
 * and vanishing through invisible walls at the island's edge (the train does
 * the same at the tunnel's ends); a yellow cab pulls up at the lobby, someone
 * gets out of its side, crosses the sidewalk, the lobby doors slide open, and
 * they go in. People walk the sidewalks and the park (CapstonePeople).
 */

const HALF = 1.85;
const CHAMFER = 0.62;
const CAP_T = 0.3;
const ASPHALT = '#636B77';
const CAP_EDGE = '#545B66';

function Solid({ geo, color, rough = 0.9 }: { geo: BufferGeometry; color: string; rough?: number }) {
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={rough} flatShading />
    </mesh>
  );
}

/** the island's top: a crisp octagon of asphalt (the streets), under the blocks' slabs */
const CAP_TOP = crispOctagon(HALF * 0.985, CHAMFER * 0.985);

function Cap() {
  const top = useDisposable(() => prismGeometry(CAP_TOP, -0.06, 0, 1), []);
  const body = useDisposable(() => prismGeometry(crispOctagon(HALF, CHAMFER), -CAP_T, -0.06, 0.97), []);
  return (
    <group>
      <Solid geo={top} color={ASPHALT} rough={0.95} />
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
      <Dynamic><Subway /></Dynamic>
      {/* the second line, behind the road-side face */}
      <group rotation-y={Math.PI / 2}>
        <Dynamic><Subway offset={4.5} /></Dynamic>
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

/* ---------------- plan geometry ---------------- */

const area = (p: Pt[]) => p.reduce((s, [x, z], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0);
const lerp2 = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

/** a half-plane a·x + b·z + c ≥ 0, with (a, b) a unit normal, so the value is a distance */
type Half = [number, number, number];
const unit = (a: number, b: number, c: number): Half => {
  const l = Math.hypot(a, b);
  return [a / l, b / l, c / l];
};
/** the side of the line through p and q that holds `inside` */
function side(p: Pt, q: Pt, inside: Pt): Half {
  const [a, b, c] = unit(-(q[1] - p[1]), q[0] - p[0], 0);
  const c2 = -(a * p[0] + b * p[1]);
  const s = a * inside[0] + b * inside[1] + c2 >= 0 ? 1 : -1;
  return [a * s, b * s, (c2 + c) * s];
}
/** keeps the part of a convex polygon on a half-plane's side */
function clipHalf(poly: Pt[], [a, b, c]: Half): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] + c;
    const fq = a * q[0] + b * q[1] + c;
    if (fp >= 0) out.push(p);
    if (fp >= 0 !== fq >= 0) out.push(lerp2(p, q, fp / (fp - fq)));
  }
  return out;
}
/** the part of the island's top inside every half-plane */
const region = (halves: Half[]): Pt[] => halves.reduce(clipHalf, CAP_TOP);
const CAP_HALVES = CAP_TOP.map((p, i) => side(p, CAP_TOP[(i + 1) % CAP_TOP.length], [0, 0]));
/** a segment cut to the island's top, `inset` short of its edge */
function clipSeg(p: Pt, q: Pt, inset = 0.03): [Pt, Pt] | null {
  let t0 = 0;
  let t1 = 1;
  for (const [a, b, c] of CAP_HALVES) {
    const fp = a * p[0] + b * p[1] + c - inset;
    const fq = a * q[0] + b * q[1] + c - inset;
    if (fp < 0 && fq < 0) return null;
    if (fp < 0) t0 = Math.max(t0, fp / (fp - fq));
    else if (fq < 0) t1 = Math.min(t1, fp / (fp - fq));
  }
  return t0 < t1 ? [lerp2(p, q, t0), lerp2(p, q, t1)] : null;
}
/** a convex polygon grown (or, with d < 0, shrunk) by d on every side */
function offsetPoly(poly: Pt[], d: number): Pt[] {
  const n = poly.length;
  const cx = poly.reduce((s, p) => s + p[0], 0) / n;
  const cz = poly.reduce((s, p) => s + p[1], 0) / n;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n];
    let nx = q[1] - p[1];
    let nz = -(q[0] - p[0]);
    const l = Math.hypot(nx, nz);
    nx /= l;
    nz /= l;
    if (nx * ((p[0] + q[0]) / 2 - cx) + nz * ((p[1] + q[1]) / 2 - cz) < 0) {
      nx = -nx;
      nz = -nz;
    }
    return { p: [p[0] + nx * d, p[1] + nz * d] as Pt, dir: [q[0] - p[0], q[1] - p[1]] as Pt };
  });
  return poly.map((_, i) => {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const den = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
    const t = ((b.p[0] - a.p[0]) * b.dir[1] - (b.p[1] - a.p[1]) * b.dir[0]) / den;
    return [a.p[0] + t * a.dir[0], a.p[1] + t * a.dir[1]] as Pt;
  });
}
/** a flat box lying from p to q, `w` wide (road paint, slats seen from above) */
function stripe(p: Pt, q: Pt, w: number, y: number, h = 0.003): { pos: Vec3; size: Vec3; rot: Vec3 } {
  const dx = q[0] - p[0];
  const dz = q[1] - p[1];
  return { pos: [(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2], size: [Math.hypot(dx, dz), h, w], rot: [0, Math.atan2(-dz, dx), 0] };
}
const circle = (r: number, n: number, at: Pt = [0, 0]): Pt[] => Array.from({ length: n }, (_, i) => [at[0] + r * Math.sin((i / n) * Math.PI * 2), at[1] + r * Math.cos((i / n) * Math.PI * 2)] as Pt);

/** many copies of one geometry, each placed and scaled */
function Instances({ items, color, children, rough = 0.8, metal = 0, glow = 0, shadow = true }: { items: { pos: Vec3; scale?: Vec3; rot?: Vec3 }[]; color: string; children: ReactNode; rough?: number; metal?: number; glow?: number; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.pos);
      o.rotation.set(...(it.rot ?? [0, 0, 0]));
      o.scale.set(...(it.scale ?? [1, 1, 1]));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={shadow} receiveShadow>
      {children}
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={color} emissiveIntensity={glow} flatShading />
    </instancedMesh>
  );
}

/* ---------------- the plan ---------------- */

/*
 * The block as it stands, turned so Greenwich Street runs front to back (along
 * z) on the tower's right: x is east, z is south. Vesey (front) and Barclay
 * (back) run parallel to the tower's slanted faces.
 */
const S = 0.9 / 49; // the tower's scale, units per metre
const m = (v: number) => v * S;
const K = 17.1 / 49; // the slant of Vesey and Barclay: dz per dx
const SEC = Math.hypot(1, K);
const HW = m(24.5); // half the tower's width, east to west
const HL = m(31.6); // half the length of its east and west faces
const SK = m(8.55); // half the skew between them
/** 7 WTC's plan, tower-local: SE (the acute corner at Greenwich and Vesey), NE, NW (acute), SW */
const PLAN: Pt[] = [
  [HW, HL + SK],
  [HW, -HL + SK],
  [-HW, -HL - SK],
  [-HW, HL - SK],
];
const T_AT: Pt = [-0.55, -0.35];
const Y0 = 0.05; // the sidewalks and the park
const WALK_W = 0.2;
const ROAD_DZ = 0.45 * SEC; // Vesey and Barclay, measured along z
const XW = T_AT[0] - HW; // the tower's west face
/* the tower block's curbs on Vesey and Barclay, as lines z = z0 + K (x - XW) */
const VESEY0 = T_AT[1] + HL - SK + WALK_W * SEC;
const BARCLAY0 = T_AT[1] - HL - SK - WALK_W * SEC;
const vesey = (x: number) => VESEY0 + K * (x - XW);
const barclay = (x: number) => BARCLAY0 + K * (x - XW);
const GW = { x0: T_AT[0] + HW + WALK_W, x1: T_AT[0] + HW + WALK_W + 0.64 }; // Greenwich Street's curbs
const WASH = { x0: XW - WALK_W - 0.35, x1: XW - WALK_W }; // Washington Street's
/* half-planes */
const xAtLeast = (x: number): Half => [1, 0, -x];
const xAtMost = (x: number): Half => [-1, 0, x];
const zAtLeast = (z0: number): Half => unit(-K, 1, -(z0 - K * XW));
const zAtMost = (z0: number): Half => unit(K, -1, z0 - K * XW);
/* West Broadway: the park's east side, from Barclay to its tip at Vesey */
const PARK_B: Pt = [1.78, barclay(1.78)];
const PARK_C: Pt = [0.84, vesey(0.84)];
const WB = side(PARK_B, PARK_C, [0.9, 0]);
const westOfWB = (d: number): Half => [WB[0], WB[1], WB[2] - d]; // d short of it, on the park's side
const eastOfWB = (d: number): Half => [-WB[0], -WB[1], -WB[2] - d]; // d past it, on the far side
const FOUNTAIN: Pt = [1.17, -0.1];
const FOUNTAIN_R = 0.15;

const WALK = '#C9C1B6';
const PARK_PAVE = '#D8CEC1';
const PLAZA = '#C1BAB0';

/* ---------------- the blocks and the streets ---------------- */

const BLOCKS: { halves: Half[]; color: string }[] = [
  { halves: [xAtLeast(WASH.x1), xAtMost(GW.x0), zAtLeast(BARCLAY0), zAtMost(VESEY0)], color: WALK }, // 7 WTC's
  { halves: [xAtLeast(GW.x1), zAtLeast(BARCLAY0), zAtMost(VESEY0), WB], color: PARK_PAVE }, // Silverstein Family Park
  { halves: [eastOfWB(0.42), zAtLeast(BARCLAY0), zAtMost(VESEY0)], color: WALK }, // across West Broadway
  { halves: [xAtMost(WASH.x0), zAtLeast(BARCLAY0), zAtMost(VESEY0)], color: WALK }, // across Washington
  { halves: [xAtMost(GW.x0), zAtLeast(VESEY0 + ROAD_DZ)], color: PLAZA }, // the WTC campus, across Vesey
  { halves: [xAtLeast(GW.x1), zAtLeast(VESEY0 + ROAD_DZ)], color: PLAZA },
  { halves: [xAtMost(WASH.x0), zAtMost(BARCLAY0 - ROAD_DZ)], color: WALK }, // across Barclay
  { halves: [xAtLeast(WASH.x1), xAtMost(GW.x0), zAtMost(BARCLAY0 - ROAD_DZ)], color: WALK },
  { halves: [xAtLeast(GW.x1), zAtMost(BARCLAY0 - ROAD_DZ)], color: WALK },
];

/* the raised crossing over Vesey, in line with the Greenwich sidewalk */
const CROSS = { x0: -0.1, x1: 0.06 };

function Blocks() {
  const slabs = useDisposable(() => {
    const list = BLOCKS.map((b) => ({ outline: region(b.halves), color: b.color }))
      .filter((b) => b.outline.length >= 3 && Math.abs(area(b.outline)) > 0.01)
      .map((b) => ({ geo: prismGeometry(b.outline, 0, Y0), color: b.color }));
    const cross = prismGeometry(
      [
        [CROSS.x0, vesey(CROSS.x0)],
        [CROSS.x1, vesey(CROSS.x1)],
        [CROSS.x1, vesey(CROSS.x1) + ROAD_DZ],
        [CROSS.x0, vesey(CROSS.x0) + ROAD_DZ],
      ],
      0,
      Y0,
    );
    list.push({ geo: cross, color: '#B5ADA3' });
    return { list, dispose: () => list.forEach((s) => s.geo.dispose()) };
  }, []);
  return (
    <group>
      {slabs.list.map((s, i) => (
        <Solid key={i} geo={s.geo} color={s.color} rough={0.95} />
      ))}
    </group>
  );
}

function Markings() {
  const { yellow, white } = useMemo(() => {
    const yellow: ReturnType<typeof stripe>[] = [];
    const white: ReturnType<typeof stripe>[] = [];
    const y = 0.002;
    const add = (list: typeof yellow, p: Pt, q: Pt, w: number, yy = y) => {
      const c = clipSeg(p, q);
      if (c) list.push(stripe(c[0], c[1], w, yy));
    };
    // Greenwich: a double yellow line, broken at the crossings
    const gx = (GW.x0 + GW.x1) / 2;
    for (const [z0, z1] of [
      [-2, barclay(gx) - ROAD_DZ],
      [barclay(gx), vesey(gx)],
      [vesey(gx) + ROAD_DZ, 2],
    ])
      for (const dx of [-0.009, 0.009]) add(yellow, [gx + dx, z0], [gx + dx, z1], 0.007);
    // Vesey and Barclay: a double yellow line down the middle, at the slant
    for (const [z0, x0, x1] of [
      [VESEY0 + ROAD_DZ / 2, -2, GW.x0],
      [VESEY0 + ROAD_DZ / 2, GW.x1, 2],
      [BARCLAY0 - ROAD_DZ / 2, -2, WASH.x0],
      [BARCLAY0 - ROAD_DZ / 2, WASH.x1, GW.x0],
      [BARCLAY0 - ROAD_DZ / 2, GW.x1, 2],
    ])
      for (const dz of [-0.009, 0.009]) add(yellow, [x0, z0 + K * (x0 - XW) + dz * SEC], [x1, z0 + K * (x1 - XW) + dz * SEC], 0.007);
    // zebra crossings over Greenwich at Vesey and at Barclay: bars along the traffic
    for (let x = GW.x0 + 0.05; x < GW.x1 - 0.03; x += 0.068) {
      const zv = vesey(x) + 0.09;
      const zb = barclay(x) - 0.09;
      add(white, [x, zv - 0.06], [x, zv + 0.06], 0.032);
      add(white, [x, zb - 0.06], [x, zb + 0.06], 0.032);
    }
    // and over Washington at Vesey
    for (let x = WASH.x0 + 0.04; x < WASH.x1 - 0.02; x += 0.068) {
      const zv = vesey(x) - 0.12;
      add(white, [x, zv - 0.06], [x, zv + 0.06], 0.032);
    }
    // the raised crossing over Vesey: bars along Vesey, on top of it
    for (let k = 0; k < 7; k++) {
      const off = 0.035 + k * 0.067;
      add(white, [CROSS.x0 + 0.012, vesey(CROSS.x0 + 0.012) + off], [CROSS.x1 - 0.012, vesey(CROSS.x1 - 0.012) + off], 0.032, Y0 + 0.002);
    }
    return { yellow, white };
  }, []);
  return (
    <group>
      <BoxInstances items={yellow} color="#E2B23C" rough={0.7} shadow={false} />
      <BoxInstances items={white} color="#EFEDE7" rough={0.7} shadow={false} />
    </group>
  );
}

/** steel security bollards along the curbs, as round the World Trade Center */
function Bollards() {
  const items = useMemo(() => {
    const at: Pt[] = [];
    const clear = (z: number, gaps: number[], r: number) => gaps.every((g) => Math.abs(z - g) > r);
    for (let z = barclay(GW.x0) + 0.06; z < 0.56; z += 0.085) if (clear(z, [DOOR[2], -0.55, 0.3], 0.07)) at.push([GW.x0 - 0.017, z]);
    for (let x = XW - 0.12; x < CROSS.x0 - 0.02; x += 0.085) if (clear(x, [-0.55, -1.05], 0.05)) at.push([x, vesey(x) - 0.017]);
    for (let x = -1.6; x < CROSS.x0 - 0.02; x += 0.085) at.push([x, vesey(x) + ROAD_DZ + 0.017]);
    return at.map(([x, z]) => ({ pos: [x, Y0 + 0.026, z] as Vec3 }));
  }, []);
  return (
    <Instances items={items} color="#9EA4AB" metal={0.6} rough={0.35}>
      <cylinderGeometry args={[0.011, 0.012, 0.052, 8]} />
    </Instances>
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

/* [x, z] */
const LAMPS: Pt[] = [
  [GW.x0 - 0.025, -0.55],
  [GW.x0 - 0.025, 0.3],
  [-0.55, vesey(-0.55) - 0.022],
  [-1.05, vesey(-1.05) - 0.022],
  [0.79, -0.62],
  [0.79, 0.84],
  [-0.6, 1.0],
  [-1.45, 1.3],
];

/** a traffic signal on a mast arm reaching out over Greenwich Street */
function Signal({ at, arm }: { at: Pt; arm: number }) {
  return (
    <group position={[at[0], Y0, at[1]]}>
      <Cyl r={0.008} h={0.35} pos={[0, 0.175, 0]} color="#3B3F45" seg={6} />
      <Box size={[Math.abs(arm), 0.008, 0.008]} pos={[arm / 2, 0.34, 0]} color="#3B3F45" />
      <group position={[arm * 0.8, 0.3, 0]}>
        <Box size={[0.024, 0.066, 0.02]} pos={[0, 0, 0]} color="#2A2D31" />
        {[1, -1].map((s) => (
          <group key={s} position={[0, 0, s * 0.0105]}>
            <Box size={[0.012, 0.012, 0.002]} pos={[0, 0.02, 0]} color="#5A2A26" shadow={false} />
            <Box size={[0.012, 0.012, 0.002]} pos={[0, 0, 0]} color="#5C4A22" shadow={false} />
            <Box size={[0.012, 0.012, 0.002]} pos={[0, -0.02, 0]} color="#5BE08A" glow={1.4} emissive="#3BD872" shadow={false} />
          </group>
        ))}
      </group>
    </group>
  );
}

/** an upright tree on a clear trunk (so people pass under it): a faceted egg or ball */
function Tree({ pos, s = 1, seed, tones, squash = 1.5, trunk = 0.16 }: { pos: Vec3; s?: number; seed: number; tones: string[]; squash?: number; trunk?: number }) {
  return (
    <group position={pos} scale={s} rotation={[0, hash(seed * 3) * 6, 0]}>
      <Cyl r={0.01} rb={0.015} h={trunk + 0.04} pos={[0, (trunk + 0.04) / 2, 0]} color="#6A4B36" seg={5} />
      <mesh position={[0, trunk + 0.1 * squash, 0]} scale={[1, squash, 1]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color={tones[seed % tones.length]} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

const OAK = ['#6F9260', '#7A9C69', '#668A58'];
const PEAR = ['#9CBB78', '#A8C585', '#91B070'];
/* the WTC plaza's oaks across Vesey: [x, z] */
const OAKS: Pt[] = [
  [-0.35, 1.08],
  [-0.85, 1.0],
  [-1.4, 1.05],
  [-1.35, 1.5],
  [-0.27, 1.45],
];

function Cars() {
  // parked: on Vesey's far side, on Barclay, on Washington
  const slant = Math.atan2(1, K);
  return (
    <group>
      <group position={[-0.78, 0, vesey(-0.78) + ROAD_DZ - 0.1]} rotation-y={slant} scale={CAR_S}>
        <Car color="#2F3540" />
      </group>
      <group position={[-0.62, 0, barclay(-0.62) - 0.1]} rotation-y={slant + Math.PI} scale={CAR_S}>
        <Car color="#C9CBCF" />
      </group>
      <group position={[WASH.x0 + 0.1, 0, -0.62]} scale={CAR_S}>
        <Car color="#7A2E2A" />
      </group>
    </group>
  );
}

function Street() {
  const glow = createGlowTexture();
  return (
    <group>
      <Blocks />
      <Markings />
      <Bollards />
      {LAMPS.map(([x, z], i) => (
        <StreetLamp key={i} pos={[x, Y0, z]} glow={glow} />
      ))}
      <Signal at={[GW.x0 - 0.025, vesey(GW.x0) - 0.035]} arm={0.3} />
      <Signal at={[GW.x1 + 0.025, vesey(GW.x1) + ROAD_DZ + 0.035]} arm={-0.3} />
      {OAKS.map(([x, z], i) => (
        <Tree key={i} pos={[x, Y0, z]} seed={i + 2} tones={OAK} squash={1.1} s={1.15} />
      ))}
      <Cars />
    </group>
  );
}

/* ---------------- Silverstein Family Park ---------------- */

/* pear trees: a row along Greenwich, and one along West Broadway */
const PEARS: Pt[] = [
  ...[-0.55, -0.36, -0.17, 0.02, 0.21, 0.4, 0.59, 0.78].map((z) => [0.83, z] as Pt),
  ...[0.1, 0.25, 0.55, 0.7].map((t) => {
    const [x, z] = lerp2(PARK_B, PARK_C, t);
    return [x + WB[0] * 0.1, z + WB[1] * 0.1] as Pt;
  }),
];

/** Frank Stella's Jasper's Split Star: twelve open, angular points round a hub, one half in colours and the other in greys */
function SplitStar() {
  const parts = useDisposable(() => {
    const COLS = ['#D8432F', '#E98A2B', '#F2C833', '#3E9B59', '#2F6BC4', '#7B4DA8'];
    const GREYS = ['#F4F3EF', '#CFCFCB', '#A5A5A1', '#7B7B78', '#525250', '#2B2B2A'];
    const list = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const h = (Math.PI / 12) * 0.92;
      const r0 = 0.028;
      const r1 = i % 2 ? 0.078 : 0.108;
      const tri: Pt[] = [
        [r0 * Math.sin(a - h), r0 * Math.cos(a - h)],
        [r1 * Math.sin(a), r1 * Math.cos(a)],
        [r0 * Math.sin(a + h), r0 * Math.cos(a + h)],
      ];
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
      const cz = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const hole = tri.map(([x, z]) => [cx + (x - cx) * 0.42, cz + (z - cz) * 0.42] as Pt);
      const d = i % 2 ? 0.008 : -0.008;
      return { geo: prismGeometry(tri, d - 0.0045, d + 0.0045, 1, [hole]), color: i < 6 ? COLS[i] : GREYS[i - 6] };
    });
    return { list, dispose: () => list.forEach((p) => p.geo.dispose()) };
  }, []);
  return (
    <group rotation-y={Math.PI / 4}>
      {/* stood up: the outline's z becomes height */}
      <group rotation-x={-Math.PI / 2}>
        {parts.list.map((p, i) => (
          <mesh key={i} geometry={p.geo} castShadow receiveShadow>
            <meshStandardMaterial color={p.color} roughness={0.45} metalness={0.15} flatShading />
          </mesh>
        ))}
        <Cyl r={0.03} h={0.03} pos={[0, 0, 0]} color="#3A3D42" seg={6} metal={0.3} />
      </group>
    </group>
  );
}

function Fountain() {
  const jets = useRef<(Mesh | null)[]>([]);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const rim = useDisposable(() => prismGeometry(circle(FOUNTAIN_R, 18), 0, 0.04, 1, [circle(FOUNTAIN_R - 0.022, 18)]), []);
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime;
    jets.current.forEach((j, i) => {
      if (!j) return;
      const h = 0.7 + 0.3 * Math.sin(t * 2.4 + i * 1.7);
      j.scale.y = h;
      j.position.y = 0.025 + (0.06 * h) / 2;
    });
  });
  const ring = circle(FOUNTAIN_R - 0.05, 10);
  return (
    <group position={[FOUNTAIN[0], Y0, FOUNTAIN[1]]}>
      <Solid geo={rim} color="#D9D3CA" rough={0.8} />
      <Cyl r={FOUNTAIN_R - 0.02} h={0.012} pos={[0, 0.024, 0]} color="#8FC1D8" rough={0.12} metal={0.15} glow={0.18} emissive="#A6D6EC" seg={18} />
      {ring.map(([x, z], i) => (
        <mesh key={i} ref={(m) => void (jets.current[i] = m)} position={[x, 0.055, z]}>
          <cylinderGeometry args={[0.004, 0.007, 0.06, 5]} />
          <meshStandardMaterial color="#EAF6FC" transparent opacity={0.7} roughness={0.1} emissive="#DDF1FA" emissiveIntensity={0.3} />
        </mesh>
      ))}
      {/* the star stands on a slim post, above the water */}
      <Cyl r={0.01} h={0.1} pos={[0, 0.07, 0]} color="#8E949B" metal={0.5} seg={6} />
      <group position={[0, 0.23, 0]}>
        <SplitStar />
      </group>
    </group>
  );
}

function Park() {
  const strips = useDisposable(() => {
    const west = region([xAtLeast(GW.x1 + 0.005), xAtMost(0.9), zAtLeast(BARCLAY0 + 0.03), zAtMost(VESEY0 - 0.04), westOfWB(0.02)]);
    const east = region([zAtLeast(BARCLAY0 + 0.03), zAtMost(VESEY0 - 0.04), westOfWB(0.01), eastOfWB(-0.17), xAtLeast(0.92)]);
    const list = [west, east].filter((p) => p.length >= 3).map((p) => prismGeometry(p, Y0, Y0 + 0.006));
    return { list, dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  const shrubs = useMemo(() => {
    const box: { pos: Vec3; scale: Vec3; rot: Vec3 }[] = [];
    const azalea: typeof box = [];
    const put = (x: number, z: number, i: number) => {
      const s = 0.8 + hash(i * 3.3) * 0.5;
      (hash(i * 7.7) > 0.62 ? azalea : box).push({ pos: [x, Y0 + 0.018, z], scale: [s, 0.65 * s, s], rot: [0, hash(i) * 6, 0] });
    };
    [-0.455, -0.265, -0.075, 0.305, 0.495, 0.685].forEach((z, i) => put(0.795, z, i));
    [0.03, 0.18, 0.33, 0.47, 0.62, 0.78].forEach((t, i) => {
      const [x, z] = lerp2(PARK_B, PARK_C, t);
      put(x + WB[0] * 0.05, z + WB[1] * 0.05, 20 + i);
    });
    return { box, azalea };
  }, []);
  return (
    <group>
      {strips.list.map((g, i) => (
        <Solid key={i} geo={g} color="#BCB09D" />
      ))}
      <Instances items={shrubs.box} color="#55774A" rough={0.9}>
        <icosahedronGeometry args={[0.03, 0]} />
      </Instances>
      <Instances items={shrubs.azalea} color="#D688A6" rough={0.9}>
        <icosahedronGeometry args={[0.03, 0]} />
      </Instances>
      {PEARS.map(([x, z], i) => (
        <Tree key={i} pos={[x, Y0 + 0.006, z]} seed={i} tones={PEAR} />
      ))}
      <Bench pos={[0.88, Y0, 0.115]} rot={Math.PI / 2} />
      <Dynamic><Fountain /></Dynamic>
    </group>
  );
}

/* ---------------- the tower: 7 World Trade Center ---------------- */

const Y_POD = Y0 + m(24.4); // the podium: floors 1–10, the substation
const Y11 = Y_POD + 0.008; // a thin dark reveal, then the office floors
/*
 * The office shaft is compressed (the plan, podium and crown keep their real
 * size): at full height the tower made the camera back off so far that the
 * street block shrank to a fraction of its tile. Fewer floors keep each
 * floor's panels as near-square as the real ones.
 */
const SHAFT = 0.56;
const Y_TOP = Y11 + (m(211.45) - m(24.4) - 0.008) * SHAFT; // the top of floor 52
const Y_ROOF = Y_TOP + m(226 - 211.45); // the top of the curtain wall's screen
const FLOORS = 24; // floors 11–52
const FH = (Y_TOP - Y11) / FLOORS;
const SPAN = 0.021; // the stainless spandrel at the foot of each floor
const BAY = m(4.57); // three 5-ft panels
const LOBBY_TOP = Y0 + 0.26;
const LZ: [number, number] = [-0.15, 0.465]; // the lobby along the east face, tower-local z
const L_GLASS = HW - 0.03; // the lobby's glass wall, under the podium's overhang
const L_BACK = HW - 0.12; // its back wall
const DOOR_LZ = 0.3;
const RAD_H = 0.13; // the transformer radiators at the podium's foot

/** each face of an outline: its ends, direction, outward normal and length */
function faces(outline: Pt[]) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  const cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  return outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    let n: Pt = [u[1], -u[0]];
    if (n[0] * ((p[0] + q[0]) / 2 - cx) + n[1] * ((p[1] + q[1]) / 2 - cz) < 0) n = [-n[0], -n[1]];
    return { p, q, u, n, len, rot: Math.atan2(-u[1], u[0]) };
  });
}
/** PLAN's faces: 0 east (Greenwich), 1 north (Barclay), 2 west (Washington), 3 south (Vesey) */
const FACES = faces(PLAN);

/**
 * Vertical quads round a closed outline, facing out: one row per band
 * [y0, y1], each face split into bays about `bay` wide, each quad coloured by
 * `tone`.
 */
function wallGeometry(outline: Pt[], bands: [number, number][], bay: number, tone: (face: number, b: number, band: number, y: number) => Color): BufferGeometry {
  const loop = area(outline) > 0 ? outline : [...outline].reverse();
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (a: Pt, c: Pt, y0: number, y1: number, k: Color) => {
    pos.push(a[0], y1, a[1], c[0], y1, c[1], c[0], y0, c[1], a[0], y1, a[1], c[0], y0, c[1], a[0], y0, a[1]);
    for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b);
  };
  loop.forEach((p, f) => {
    const q = loop[(f + 1) % loop.length];
    const nb = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / bay));
    bands.forEach(([y0, y1], j) => {
      for (let b = 0; b < nb; b++) quad(lerp2(p, q, b / nb), lerp2(p, q, (b + 1) / nb), y0, y1, tone(f, b, j, (y0 + y1) / 2));
    });
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/* the glass: pale, sky-coloured, a little bluer low down and paler towards the top, each bay a shade apart */
const GLASS_LO = new Color('#7F9BBA');
const GLASS_HI = new Color('#B2C6DA');
function glassTone(f: number, b: number, j: number, y: number) {
  const t = Math.min(1, Math.max(0, (y - Y11) / (Y_ROOF - Y11)));
  const c = GLASS_LO.clone().lerp(GLASS_HI, t);
  // a drifting reflection of cloud, and a slight shimmer per pane
  const cloud = Math.sin(b * 0.55 + y * 2.2 + f * 1.7) * Math.sin(b * 0.21 - y * 1.3 + f) * 0.035;
  c.offsetHSL(0, 0, cloud + (hash(f * 131 + b * 17 + j * 7.3) - 0.5) * 0.045);
  return c;
}

function Podium() {
  const geo = useDisposable(() => {
    // the floors under the lobby's top are notched for the lobby
    const notched: Pt[] = [PLAN[0], [HW, LZ[1]], [L_BACK, LZ[1]], [L_BACK, LZ[0]], [HW, LZ[0]], PLAN[1], PLAN[2], PLAN[3]];
    const list = [prismGeometry(notched, Y0, LOBBY_TOP), prismGeometry(PLAN, LOBBY_TOP, Y_POD)];
    const reveal = prismGeometry(offsetPoly(PLAN, -0.012), Y_POD, Y11 + 0.002);
    return { list, reveal, dispose: () => [...list, reveal].forEach((g) => g.dispose()) };
  }, []);
  const { slats, seams, blades, backs, posts } = useMemo(() => {
    const slats: { pos: Vec3; size: Vec3; rot: Vec3 }[] = [];
    const seams: typeof slats = [];
    const blades: typeof slats = [];
    const backs: typeof slats = [];
    const posts: typeof slats = [];
    FACES.forEach(({ p, q, u, n, len, rot }, f) => {
      // the stretches of this face the scrim covers: the east face leaves the lobby and its cube of light open
      const spans: [number, number][] = [[0, len]];
      if (f === 0) {
        const s0 = (LZ[1] + 0.006 - p[1]) / (q[1] - p[1]);
        const s1 = (LZ[0] - 0.006 - p[1]) / (q[1] - p[1]);
        spans.splice(0, 1, [0, s0 * len], [s1 * len, len]);
      }
      const radiators = f === 1 || f === 2;
      const at = (s: number, out: number): [number, number] => [p[0] + u[0] * s + n[0] * out, p[1] + u[1] * s + n[1] * out];
      for (const [a, b] of spans) {
        for (let y = Y0 + 0.02; y < Y_POD - 0.008; y += 0.022) {
          if (radiators && y < Y0 + RAD_H + 0.02) continue;
          const [x, z] = at((a + b) / 2, 0.004);
          slats.push({ pos: [x, y, z], size: [b - a, 0.016, 0.007], rot: [0, rot, 0] });
        }
        for (let s = a + 0.06; s < b - 0.03; s += 0.1) {
          const [x, z] = at(s, 0.008);
          const y0 = radiators ? Y0 + RAD_H + 0.012 : Y0;
          seams.push({ pos: [x, (y0 + Y_POD) / 2, z], size: [0.005, Y_POD - y0, 0.004], rot: [0, rot, 0] });
        }
      }
      if (radiators) {
        // the transformers' radiators: vertical cooling blades facing the street, on a dark back
        const [bx, bz] = at(len / 2, 0.002);
        backs.push({ pos: [bx, Y0 + RAD_H / 2, bz], size: [len - 0.06, RAD_H, 0.004], rot: [0, rot, 0] });
        for (let s = 0.04; s < len - 0.035; s += 0.02) {
          const [x, z] = at(s, 0.012);
          blades.push({ pos: [x, Y0 + RAD_H / 2, z], size: [0.004, RAD_H - 0.01, 0.02], rot: [0, rot, 0] });
        }
      }
      posts.push({ pos: [p[0], (Y0 + Y_POD) / 2, p[1]], size: [0.014, Y_POD - Y0, 0.014], rot: [0, rot, 0] });
    });
    return { slats, seams, blades, backs, posts };
  }, []);
  const lz = (LZ[0] + LZ[1]) / 2;
  const lw = LZ[1] - LZ[0];
  return (
    <group>
      {/* the substation's skin behind the scrim: a deep blue, lit a little from within */}
      {geo.list.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color="#47566C" emissive="#3D6FC4" emissiveIntensity={0.16} roughness={0.6} flatShading />
        </mesh>
      ))}
      <Solid geo={geo.reveal} color="#2B3038" />
      <BoxInstances items={slats} color="#C6CCD3" metal={0.6} rough={0.32} />
      <BoxInstances items={seams} color="#D9DEE3" metal={0.6} rough={0.3} />
      <BoxInstances items={posts} color="#D3D8DE" metal={0.6} rough={0.3} />
      <BoxInstances items={backs} color="#3A3F46" rough={0.7} />
      <BoxInstances items={blades} color="#8A9098" metal={0.4} rough={0.45} />
      <Dynamic><Lobby /></Dynamic>
      {/* the cube of light: a cable-net glass wall over the lobby, glowing white-blue */}
      <group position={[HW + 0.003, (LOBBY_TOP + Y_POD) / 2, lz]}>
        <Box size={[0.006, Y_POD - LOBBY_TOP - 0.008, lw - 0.006]} pos={[0, 0, 0]} color="#D6E8FB" glow={0.8} emissive="#A8CEFF" rough={0.2} shadow={false} />
        <BoxInstances
          items={[
            ...Array.from({ length: 5 }, (_, i) => ({ pos: [0.004, -0.08 + i * 0.04, 0] as Vec3, size: [0.003, 0.003, lw - 0.01] as Vec3 })),
            ...Array.from({ length: 12 }, (_, i) => ({ pos: [0.004, 0, -lw / 2 + (i + 0.5) * (lw / 12)] as Vec3, size: [0.003, Y_POD - LOBBY_TOP - 0.01, 0.003] as Vec3 })),
          ]}
          color="#F3F8FD"
          glow={0.4}
          shadow={false}
        />
      </group>
    </group>
  );
}

/** the lobby on Greenwich Street: a glass wall under the podium, and inside, Holzer's text running along the back wall */
function Lobby() {
  const led = createLedTextTexture();
  useFrame(({ clock }) => {
    led.offset.x = (clock.elapsedTime * 0.035) % 1;
  });
  const lz = (LZ[0] + LZ[1]) / 2;
  const lw = LZ[1] - LZ[0];
  const lh = LOBBY_TOP - Y0;
  const depth = HW - L_BACK;
  const holz: [number, number] = [-0.12, 0.22];
  const glassParts: [number, number][] = [
    [LZ[0], DOOR_LZ - 0.14],
    [DOOR_LZ + 0.14, LZ[1]],
  ];
  const mullions = [LZ[0] + 0.003, -0.03, 0.09, DOOR_LZ - 0.14, DOOR_LZ + 0.14, LZ[1] - 0.003];
  return (
    <group>
      {/* stone floor, pale walls and a lit ceiling */}
      <Box size={[depth, 0.004, lw]} pos={[L_BACK + depth / 2, Y0 + 0.002, lz]} color="#E7E1D7" rough={0.5} shadow={false} />
      <Box size={[0.004, lh, lw]} pos={[L_BACK + 0.002, Y0 + lh / 2, lz]} color="#ECE7DF" shadow={false} />
      {[LZ[0] + 0.002, LZ[1] - 0.002].map((z) => (
        <Box key={z} size={[depth, lh, 0.004]} pos={[L_BACK + depth / 2, Y0 + lh / 2, z]} color="#E4DED5" shadow={false} />
      ))}
      <Box size={[depth, 0.004, lw]} pos={[L_BACK + depth / 2, LOBBY_TOP - 0.003, lz]} color="#FFF4E2" glow={0.7} emissive="#FFEBD0" shadow={false} />
      {/* Jenny Holzer's LED wall: lines of text scrolling across it */}
      <Box size={[0.004, 0.084, holz[1] - holz[0] + 0.014]} pos={[L_BACK + 0.005, Y0 + 0.155, (holz[0] + holz[1]) / 2]} color="#16191E" shadow={false} />
      <mesh position={[L_BACK + 0.0075, Y0 + 0.155, (holz[0] + holz[1]) / 2]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[holz[1] - holz[0], 0.07]} />
        <meshBasicMaterial map={led} toneMapped={false} />
      </mesh>
      {/* the way through to the lifts */}
      <Box size={[0.004, 0.2, 0.1]} pos={[L_BACK + 0.005, Y0 + 0.1, DOOR_LZ]} color="#2E333A" shadow={false} />
      {/* the glass wall, with the sliding doors (in Traffic) in its gap */}
      {glassParts.map(([a, b]) => (
        <Box key={a} size={[0.004, lh, b - a]} pos={[L_GLASS, Y0 + lh / 2, (a + b) / 2]} color="#D3E4F1" transparent opacity={0.16} rough={0.1} />
      ))}
      <Box size={[0.004, lh - 0.225, 0.28]} pos={[L_GLASS, Y0 + 0.225 + (lh - 0.225) / 2, DOOR_LZ]} color="#D3E4F1" transparent opacity={0.16} rough={0.1} />
      <BoxInstances
        items={[
          ...mullions.map((z) => ({ pos: [L_GLASS, Y0 + lh / 2, z] as Vec3, size: [0.008, lh, 0.006] as Vec3 })),
          { pos: [L_GLASS, Y0 + 0.225, DOOR_LZ] as Vec3, size: [0.008, 0.008, 0.28] as Vec3 },
        ]}
        color="#9DA6B0"
        metal={0.5}
        rough={0.35}
      />
    </group>
  );
}

function CurtainWall() {
  const geo = useDisposable(() => {
    const vision: [number, number][] = [];
    const span: [number, number][] = [];
    for (let f = 0; f < FLOORS; f++) {
      const y = Y11 + f * FH;
      span.push([y, y + SPAN]);
      vision.push([y + SPAN, y + FH]);
    }
    const white = new Color('#FFFFFF');
    const glass = wallGeometry(PLAN, vision, BAY, glassTone);
    const spandrels = wallGeometry(PLAN, span, 9, () => white);
    // above the top floor the wall rises on as a screen round the roof plant: a spandrel line, then taller panes
    const crown = wallGeometry(PLAN, [[Y_TOP + SPAN, Y_ROOF - 0.004]], BAY, (f, b) => glassTone(f, b, 99, Y_ROOF).offsetHSL(0, 0, -0.03));
    const crownLine = wallGeometry(PLAN, [[Y_TOP, Y_TOP + SPAN]], 9, () => white);
    const core = prismGeometry(offsetPoly(PLAN, -0.004), Y11, Y_TOP);
    const deck = prismGeometry(offsetPoly(PLAN, -0.004), Y_TOP, Y_TOP + 0.006);
    const coping = prismGeometry(offsetPoly(PLAN, 0.002), Y_ROOF - 0.004, Y_ROOF + 0.005, 1, [offsetPoly(PLAN, -0.014)]);
    const all = [glass, spandrels, crown, crownLine, core, deck, coping];
    return { glass, spandrels, crown, crownLine, core, deck, coping, dispose: () => all.forEach((g) => g.dispose()) };
  }, []);
  // slim vertical mullions every three panels, and a bright edge down each corner
  const { mullions, corners } = useMemo(() => {
    const mullions: { pos: Vec3; size: Vec3 }[] = [];
    const corners: { pos: Vec3; size: Vec3 }[] = [];
    FACES.forEach(({ p, u, n, len }) => {
      const nb = Math.round(len / BAY);
      for (let b = 1; b < nb; b++) {
        const s = (b / nb) * len;
        mullions.push({ pos: [p[0] + u[0] * s + n[0] * 0.0015, (Y11 + Y_ROOF) / 2, p[1] + u[1] * s + n[1] * 0.0015], size: [0.0035, Y_ROOF - Y11, 0.0035] });
      }
      corners.push({ pos: [p[0], (Y11 + Y_ROOF) / 2, p[1]], size: [0.006, Y_ROOF - Y11, 0.006] });
    });
    return { mullions, corners };
  }, []);
  return (
    <group>
      <mesh geometry={geo.core}>
        <meshStandardMaterial color="#44546A" roughness={0.4} flatShading />
      </mesh>
      <mesh geometry={geo.glass} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.16} metalness={0.45} flatShading />
      </mesh>
      <mesh geometry={geo.spandrels} castShadow receiveShadow>
        <meshStandardMaterial color="#D6DCE3" roughness={0.3} metalness={0.7} flatShading />
      </mesh>
      <mesh geometry={geo.crownLine} castShadow>
        <meshStandardMaterial color="#D6DCE3" roughness={0.3} metalness={0.7} flatShading />
      </mesh>
      {/* the screen is seen from inside too, looking down onto the roof */}
      <mesh geometry={geo.crown} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.16} metalness={0.4} flatShading side={DoubleSide} />
      </mesh>
      <BoxInstances items={mullions} color="#C7D0DA" metal={0.5} rough={0.3} shadow={false} />
      <BoxInstances items={corners} color="#DDE3EA" metal={0.6} rough={0.3} shadow={false} />
      <Solid geo={geo.deck} color="#D8D5D0" />
      <mesh geometry={geo.coping} castShadow>
        <meshStandardMaterial color="#D3D9E0" roughness={0.3} metalness={0.6} flatShading />
      </mesh>
      <RoofPlant />
    </group>
  );
}

/** inside the screen: cooling towers with their fans, air handlers, and the stair and lift bulkhead, all kept below its top */
function RoofPlant() {
  const deck = Y_TOP + 0.006;
  const bulk = Y_ROOF - 0.03 - deck;
  return (
    <group>
      <Box size={[0.31, bulk, 0.2]} pos={[-0.05, deck + bulk / 2, -0.24]} color="#CBC8C3" />
      <Box size={[0.26, 0.2, 0.2]} pos={[0.16, deck + 0.1, 0.2]} color="#B5BBC2" />
      {[0.1, 0.22].map((x) => (
        <Cyl key={x} r={0.048} h={0.02} pos={[x, deck + 0.21, 0.2]} color="#4A5059" seg={10} />
      ))}
      <Box size={[0.18, 0.12, 0.16]} pos={[-0.2, deck + 0.06, 0.15]} color="#A9AFB7" />
      <Box size={[0.12, 0.08, 0.1]} pos={[0.2, deck + 0.04, -0.2]} color="#B9BEC5" />
    </group>
  );
}

function Tower() {
  return (
    <group position={[T_AT[0], 0, T_AT[1]]}>
      <Podium />
      <CurtainWall />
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

/* ---------------- the loop: Greenwich Street traffic, and a drop-off at the lobby ---------------- */

const LOOP = 16; // seconds
const CAR_S = 1.35; // cars are drawn a little larger than life, to read in a small tile
const NEAR_X = GW.x0 + 0.16; // the lane by the tower's curb, heading to the front (+z)
const FAR_X = GW.x1 - 0.16; // the far lane, heading back (-z)
/* where the invisible walls stand across the street, just short of the island's edge: cars drive through them and are gone */
const END = HALF * 0.985 - 0.04;
const PAST = 0.32; // far enough beyond a wall that a whole car is hidden
/* the lobby doors, in the world */
const DOOR: Vec3 = [T_AT[0] + L_GLASS, Y0, T_AT[1] + DOOR_LZ];
const STOP_Z = DOOR[2]; // the cab pulls up level with the doors
/* the rider's walk: out of the cab's side (hidden in its body at first), up onto the sidewalk, through the doors, and on to the lifts */
const WALK_PATH: Pt[] = [
  [NEAR_X, STOP_Z],
  [GW.x0 - 0.04, STOP_Z],
  [DOOR[0], DOOR[2]],
  [T_AT[0] + L_BACK + 0.02, DOOR[2]],
  [T_AT[0] + L_BACK - 0.12, DOOR[2]], // through the back wall: the tower hides them
];
const segLen = (i: number) => Math.hypot(WALK_PATH[i + 1][0] - WALK_PATH[i][0], WALK_PATH[i + 1][1] - WALK_PATH[i][1]);
const TO_DOOR = segLen(0) + segLen(1);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const k = clamp01(v);
  return k * k * (3 - 2 * k);
};
const WALK_LEN = WALK_PATH.slice(1).reduce((n, _, i) => n + segLen(i), 0);
/** the point `d` along the walk, and the heading there */
function along(d: number): [number, number, number] {
  let left = d;
  for (let i = 1; i < WALK_PATH.length; i++) {
    const [x0, z0] = WALK_PATH[i - 1];
    const [x1, z1] = WALK_PATH[i];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (left <= len || i === WALK_PATH.length - 1) {
      const k = clamp01(left / len);
      return [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, Math.atan2(x1 - x0, z1 - z0)];
    }
    left -= len;
  }
  return [WALK_PATH[0][0], WALK_PATH[0][1], 0];
}

/* the cab's day, in seconds into the loop */
const CAB = { arrive: 0, stop: 2.4, leave: 5.2, gone: 7.4 };
const RIDER = { walk: 2.9, speed: 0.3 };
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
  const nearWalls = useWalls('z', END);
  const farWalls = useWalls('z', END);
  useLayoutEffect(() => {
    nearWalls.clip(nearLane.current);
    farWalls.clip(farLane.current);
  }, [nearWalls, farWalls]);

  useFrame(({ clock }, delta) => {
    nearWalls.follow(frame.current);
    farWalls.follow(frame.current);
    // with reduced motion, hold one frame: the cab stopped, its rider on the way in
    const T = still ? 4.2 : clock.elapsedTime;
    const t = T % LOOP;

    // the cab: rolls in, slows to the curb, waits, pulls away
    if (cab.current) {
      const start = -END - PAST;
      const exit = END + PAST;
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
      const run = END + PAST;
      const z = k <= 0 ? -run : k >= 1 ? run : -run + 2 * run * k;
      passer.current.position.set(NEAR_X, 0, z);
    }

    // the far lane streams the other way, never stopping
    far.forEach((r, i) => {
      if (!r.current) return;
      const k = (T / 5.2 + i / 3) % 1;
      const run = END + PAST;
      r.current.position.set(FAR_X, 0, run - 2 * run * k);
    });

    // the rider: gets out of the cab's side, steps up onto the sidewalk, walks in through the doors and on.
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
        const kerb = smooth((GW.x0 + 0.04 - x) / 0.06) * Y0; // the step up from the road
        rider.current.position.set(x, kerb + bob, z);
        rider.current.rotation.y = t < RIDER.walk ? -Math.PI / 2 : heading;
      }
    }

    // the lobby doors slide open for anyone coming or going, and close behind them
    const riderNear = t > RIDER_IN - 1.0 && t < RIDER_IN + 0.8;
    const want = riderNear || door.current > 0 ? 1 : 0;
    open.current += (want - open.current) * (1 - Math.exp(-6 * Math.min(delta, 0.1)));
    if (doorL.current) doorL.current.position.z = -0.07 - open.current * 0.11;
    if (doorR.current) doorR.current.position.z = 0.07 + open.current * 0.11;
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
      {/* two glass panels in the lobby's doorway, which slide apart */}
      <group position={DOOR}>
        {[doorL, doorR].map((r, i) => (
          <group key={i} ref={r}>
            <Box size={[0.006, 0.218, 0.136]} pos={[0, 0.111, 0]} color="#CFE2F0" transparent opacity={0.28} rough={0.1} />
            <Box size={[0.01, 0.222, 0.006]} pos={[0, 0.111, -0.067]} color="#8E98A3" metal={0.5} rough={0.35} shadow={false} />
            <Box size={[0.01, 0.222, 0.006]} pos={[0, 0.111, 0.067]} color="#8E98A3" metal={0.5} rough={0.35} shadow={false} />
            <Box size={[0.01, 0.008, 0.14]} pos={[0, 0.004, 0]} color="#8E98A3" metal={0.5} rough={0.35} shadow={false} />
          </group>
        ))}
      </group>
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
      <Street />
      <Park />
      <Dynamic><PlazaPeople door={door} /></Dynamic>
      <Dynamic><Traffic door={door} /></Dynamic>
      <Tower />
    </group>
  );
}
