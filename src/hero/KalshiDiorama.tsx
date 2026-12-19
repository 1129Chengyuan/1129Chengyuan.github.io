import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, Shape, type BufferGeometry, type MeshStandardMaterial, type PointLight } from 'three';
import { boulder, mound, outline, rng, slab, wobble } from './geo';

/*
 * Kalshi Lakehouse: a chunky floating island with a pond cut into its front
 * corner, a timber-framed pavilion raised on a slatted deck, stairs down to
 * stepping stones and a little pier, pines and boulders hugging the deck, and
 * lanterns glowing along the way. Pure procedural geometry, flat shaded.
 * Units: the island is ~7 across; y = 0 is the top of the grass. +x/+z face the camera.
 */

type Vec3 = [number, number, number];

const C = {
  grass: '#96B85E',
  grassDark: '#7FA14C',
  soil: '#6B4E3B',
  soilDeep: '#7A5842',
  rock: '#6E5443',
  water: '#4DA8C4',
  pondBed: '#2C6E84',
  deck: '#B07A50',
  timber: '#6B4430',
  rail: '#8A5A3B',
  plaster: '#F1E4C8',
  roof: '#A4553A',
  roofRib: '#8C4530',
  stone: '#A9A196',
  stoneDark: '#8F959C',
  amber: '#FFB347',
  pine: '#5E8C4A',
  pineLight: '#7DA354',
  lily: '#6E9E48',
};

function M({ color, glow = 0, emissive, rough = 0.85, transparent, opacity }: { color: string; glow?: number; emissive?: string; rough?: number; transparent?: boolean; opacity?: number }) {
  return (
    <meshStandardMaterial
      color={color}
      roughness={rough}
      flatShading
      emissive={emissive ?? color}
      emissiveIntensity={glow}
      transparent={transparent}
      opacity={opacity ?? 1}
    />
  );
}

function B({ size, pos, color, rot, glow, emissive }: { size: Vec3; pos: Vec3; color: string; rot?: Vec3; glow?: number; emissive?: string }) {
  return (
    <mesh position={pos} rotation={rot} castShadow receiveShadow>
      <boxGeometry args={size} />
      <M color={color} glow={glow} emissive={emissive} />
    </mesh>
  );
}

function Geo({ geometry, color, pos, rot, rough, transparent, opacity, glow }: { geometry: BufferGeometry; color: string; pos?: Vec3; rot?: Vec3; rough?: number; transparent?: boolean; opacity?: number; glow?: number }) {
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={pos} rotation={rot} castShadow={!transparent} receiveShadow>
      <M color={color} rough={rough} transparent={transparent} opacity={opacity} glow={glow} />
    </mesh>
  );
}

/* ---------------- island ---------------- */

const R = 3.4;
const N = 16;
const POND = { x: 1.55, z: 1.4, rx: 1.3, rz: 0.95, rot: -0.75 };

function Island() {
  const geos = useMemo(() => {
    const rim = outline(0, 0, R, R, N);
    const pond = outline(POND.x, POND.z, POND.rx, POND.rz, 14, POND.rot, 1.3);
    const pondInset = outline(POND.x, POND.z, POND.rx * 0.98, POND.rz * 0.98, 14, POND.rot, 1.3);
    return {
      grass: slab(rim, [pond], -0.16, 0.16, 0.05),
      soilTop: slab(outline(0, 0, R * 0.995, R * 0.995, N), [pond], -0.42, 0.27, 0.03),
      soil: mound(R * 0.97, R * 0.9, 0.6, -0.42, N, 0, 0),
      rock: mound(R * 0.88, R * 0.3, 1.7, -1.02, N, 0.16, 0),
      bed: slab(pondInset, [], -0.44, 0.04),
      water: slab(pondInset, [], -0.2, 0.08),
    };
  }, []);
  return (
    <group>
      <Geo geometry={geos.grass} color={C.grass} />
      <Geo geometry={geos.soilTop} color={C.soil} />
      <Geo geometry={geos.soil} color={C.soilDeep} />
      <Geo geometry={geos.rock} color={C.rock} />
      <Geo geometry={geos.bed} color={C.pondBed} />
      <Geo geometry={geos.water} color={C.water} rough={0.12} transparent opacity={0.82} glow={0.08} />
    </group>
  );
}

/* A few rocks breaking out of the island's flanks, and grass tufts on top. */
/* [angle, height, size, seed]: each rock is seated into the island's side at that height. */
const FLANK: [number, number, number, number][] = [
  [0.55, -0.75, 0.32, 1],
  [1.75, -1.25, 0.36, 2],
  [-0.3, -0.6, 0.26, 3],
  [2.75, -0.9, 0.3, 4],
];
/** Radius of the island's side at height y (soil band, then the tapering rock). */
const sideRadius = (y: number) => (y > -1.02 ? R * 0.97 - ((-0.42 - y) / 0.6) * R * 0.07 : R * 0.88 - ((-1.02 - y) / 1.7) * R * 0.58);
const FLANK_ROCKS: [Vec3, number, number][] = FLANK.map(([a, y, r, seed]) => {
  const d = sideRadius(y) * wobble(a) * 0.97;
  return [[Math.cos(a) * d, y, Math.sin(a) * d], r, seed];
});

function Details() {
  const rocks = useMemo(() => FLANK_ROCKS.map(([, r, s]) => boulder(r, s)), []);
  const tufts = useMemo(() => {
    const rand = rng(11);
    const out: Vec3[] = [];
    while (out.length < 26) {
      const a = rand() * Math.PI * 2;
      const r = 0.6 + rand() * (R - 0.9);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const inPond = Math.hypot((x - POND.x) / (POND.rx + 0.2), (z - POND.z) / (POND.rz + 0.2)) < 1;
      const onDeck = x > -2.2 && x < 0.7 && z > -2.1 && z < 0.9;
      if (!inPond && !onDeck) out.push([x, 0, z]);
    }
    return out;
  }, []);
  return (
    <group>
      {FLANK_ROCKS.map(([p], i) => (
        <Geo key={i} geometry={rocks[i]} color={C.stoneDark} pos={p} />
      ))}
      {tufts.map((p, i) => (
        <mesh key={i} position={[p[0], 0.07, p[2]]} rotation={[0, i, 0]} castShadow>
          <coneGeometry args={[0.06, 0.16, 4]} />
          <M color={i % 3 ? C.grassDark : C.pineLight} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- deck ---------------- */

const DECK = { x0: -1.95, x1: 0.35, z0: -1.85, z1: 0.15, y: 0.44, t: 0.05 };
const STAIR = { x0: -0.1, x1: 0.3, steps: 3, run: 0.22 };

function Deck() {
  const { x0, x1, z0, z1, y, t } = DECK;
  const w = x1 - x0;
  const d = z1 - z0;
  const boards: number[] = [];
  for (let z = z0 + 0.075; z < z1; z += 0.155) boards.push(z);
  const posts: Vec3[] = [
    [x0 + 0.06, y / 2, z0 + 0.06],
    [x1 - 0.06, y / 2, z0 + 0.06],
    [x0 + 0.06, y / 2, z1 - 0.06],
    [x1 - 0.06, y / 2, z1 - 0.06],
    [(x0 + x1) / 2, y / 2, z1 - 0.06],
    [x1 - 0.06, y / 2, (z0 + z1) / 2],
  ];
  const railY = y + t;
  // railing runs: front (left of the stair gap) and the right side
  const frontPosts: number[] = [];
  for (let x = x0 + 0.05; x <= STAIR.x0 - 0.04; x += 0.42) frontPosts.push(x);
  frontPosts.push(STAIR.x0 - 0.03);
  const sidePosts: number[] = [];
  for (let z = z0 + 0.05; z <= z1 - 0.04; z += 0.42) sidePosts.push(z);
  sidePosts.push(z1 - 0.04);
  const frontLen = STAIR.x0 - 0.03 - (x0 + 0.05);
  return (
    <group>
      {posts.map((p, i) => (
        <B key={i} size={[0.11, y, 0.11]} pos={p} color={C.timber} />
      ))}
      <B size={[w - 0.1, 0.08, 0.09]} pos={[(x0 + x1) / 2, y - 0.04, z1 - 0.06]} color={C.timber} />
      <B size={[0.09, 0.08, d - 0.1]} pos={[x1 - 0.06, y - 0.04, (z0 + z1) / 2]} color={C.timber} />
      {/* slatted boards with gaps */}
      {boards.map((z) => (
        <B key={z} size={[w, t, 0.13]} pos={[(x0 + x1) / 2, y + t / 2, z]} color={C.deck} />
      ))}
      {/* railings: posts, a top rail and a mid rail */}
      {frontPosts.map((x) => (
        <B key={`f${x}`} size={[0.055, 0.42, 0.055]} pos={[x, railY + 0.21, z1 - 0.035]} color={C.rail} />
      ))}
      <B size={[frontLen + 0.06, 0.05, 0.07]} pos={[x0 + 0.05 + frontLen / 2, railY + 0.42, z1 - 0.035]} color={C.rail} />
      <B size={[frontLen, 0.03, 0.035]} pos={[x0 + 0.05 + frontLen / 2, railY + 0.22, z1 - 0.035]} color={C.rail} />
      {sidePosts.map((z) => (
        <B key={`s${z}`} size={[0.055, 0.42, 0.055]} pos={[x1 - 0.035, railY + 0.21, z]} color={C.rail} />
      ))}
      <B size={[0.07, 0.05, d - 0.03]} pos={[x1 - 0.035, railY + 0.42, (z0 + z1) / 2]} color={C.rail} />
      <B size={[0.035, 0.03, d - 0.08]} pos={[x1 - 0.035, railY + 0.22, (z0 + z1) / 2]} color={C.rail} />
      <Stairs />
    </group>
  );
}

/** Stepped stairs from the deck's front edge down to the grass, with stringers and handrails. */
function Stairs() {
  const { x0, x1, steps, run } = STAIR;
  const top = DECK.y + DECK.t;
  const rise = top / (steps + 1);
  const z0 = DECK.z1;
  const len = run * steps;
  const w = x1 - x0;
  const slope = Math.atan2(top, len + 0.05);
  const hyp = Math.hypot(top, len + 0.05);
  return (
    <group>
      {Array.from({ length: steps }, (_, k) => {
        const ty = top - rise * (k + 1);
        return <B key={k} size={[w, 0.05, run + 0.02]} pos={[(x0 + x1) / 2, ty - 0.025, z0 + run * k + run / 2]} color={C.deck} />;
      })}
      {[x0 - 0.025, x1 + 0.025].map((x) => (
        <group key={x}>
          {/* stringer */}
          <B size={[0.05, 0.1, hyp]} pos={[x, top / 2 - 0.02, z0 + (len + 0.05) / 2]} rot={[slope, 0, 0]} color={C.timber} />
          {/* handrail posts and sloped rail */}
          <B size={[0.05, 0.4, 0.05]} pos={[x, 0.2, z0 + len + 0.02]} color={C.rail} />
          <B size={[0.05, 0.05, hyp]} pos={[x, top / 2 + 0.42, z0 + (len + 0.05) / 2]} rot={[slope, 0, 0]} color={C.rail} />
        </group>
      ))}
    </group>
  );
}

/* ---------------- the lakehouse ---------------- */

const HOUSE = { x: -1.05, z: -1.15, w: 1.6, d: 1.0, h: 0.95, t: 0.07 };
const FLOOR_Y = DECK.y + DECK.t;

interface Opening {
  /** centre along the wall, from its middle */
  c: number;
  w: number;
  y0: number;
  y1: number;
  door?: boolean;
}

/**
 * One wall, built around its openings (so they are real holes), with a timber
 * frame protruding around each opening, mullions on windows, and timber corner
 * posts, sill and top plate. Local: the wall runs along x, outer face at +z.
 */
function Wall({ len, h, t, openings }: { len: number; h: number; t: number; openings: Opening[] }) {
  const cols: { a: number; b: number; o?: Opening }[] = [];
  const sorted = [...openings].sort((p, q) => p.c - q.c);
  let at = -len / 2;
  for (const o of sorted) {
    cols.push({ a: at, b: o.c - o.w / 2 });
    cols.push({ a: o.c - o.w / 2, b: o.c + o.w / 2, o });
    at = o.c + o.w / 2;
  }
  cols.push({ a: at, b: len / 2 });
  const f = 0.045; // frame width
  const out = 0.035; // how far frames stand proud of the wall
  return (
    <group>
      {cols.map(({ a, b, o }, i) => {
        const w = b - a;
        const cx = (a + b) / 2;
        if (w <= 1e-4) return null;
        if (!o) return <B key={i} size={[w, h, t]} pos={[cx, h / 2, -t / 2]} color={C.plaster} />;
        return (
          <group key={i}>
            {o.y0 > 0 && <B size={[w, o.y0, t]} pos={[cx, o.y0 / 2, -t / 2]} color={C.plaster} />}
            <B size={[w, h - o.y1, t]} pos={[cx, (h + o.y1) / 2, -t / 2]} color={C.plaster} />
            {/* protruding frame */}
            <B size={[o.w + f * 2, f, t + out]} pos={[cx, o.y1 + f / 2, -t / 2 + out / 2]} color={C.timber} />
            {!o.door && <B size={[o.w + f * 3, f * 1.3, t + out * 1.6]} pos={[cx, o.y0 - f * 0.65, -t / 2 + out * 0.8]} color={C.timber} />}
            <B size={[f, o.y1 - o.y0, t + out]} pos={[a - f / 2, (o.y0 + o.y1) / 2, -t / 2 + out / 2]} color={C.timber} />
            <B size={[f, o.y1 - o.y0, t + out]} pos={[b + f / 2, (o.y0 + o.y1) / 2, -t / 2 + out / 2]} color={C.timber} />
            {/* mullions set into the opening, a little behind the frame */}
            {!o.door && (
              <>
                <B size={[0.025, o.y1 - o.y0, 0.03]} pos={[cx, (o.y0 + o.y1) / 2, -t * 0.55]} color={C.timber} />
                <B size={[o.w, 0.025, 0.03]} pos={[cx, (o.y0 + o.y1) / 2, -t * 0.55]} color={C.timber} />
              </>
            )}
            {o.door && <B size={[0.02, o.y1 - o.y0, 0.03]} pos={[cx, (o.y0 + o.y1) / 2, -t * 0.7]} color={C.timber} />}
          </group>
        );
      })}
      {/* timber frame on the face: sill, top plate */}
      <B size={[len + 0.04, 0.06, t + 0.03]} pos={[0, 0.03, -t / 2 + 0.015]} color={C.timber} />
      <B size={[len + 0.04, 0.06, t + 0.03]} pos={[0, h - 0.03, -t / 2 + 0.015]} color={C.timber} />
    </group>
  );
}

/** A diagonal timber brace across a solid stretch of wall. */
function Brace({ x0, x1, h }: { x0: number; x1: number; h: number }) {
  const len = Math.hypot(x1 - x0, h - 0.12);
  const ang = Math.atan2(h - 0.12, x1 - x0);
  return <B size={[len, 0.045, 0.025]} pos={[(x0 + x1) / 2, h / 2, 0.012]} rot={[0, 0, ang]} color={C.timber} />;
}

function Roof() {
  const { w, d, h } = HOUSE;
  const rise = 0.58;
  const eave = 0.24;
  const gable = 0.2;
  const run = d / 2 + eave;
  const ang = Math.atan2(rise, d / 2);
  const slopeLen = run / Math.cos(ang);
  const thick = 0.09;
  const ribs = 5;
  const gableGeo = useMemo(() => {
    const s = new Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, rise);
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
    g.translate(0, 0, -0.03);
    return g;
  }, [d]);
  useEffect(() => () => gableGeo.dispose(), [gableGeo]);
  return (
    <group position={[0, h, 0]}>
      {/* gable ends, plaster with a timber king post */}
      {[w / 2 - 0.03, -w / 2 + 0.03].map((x) => (
        <group key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={gableGeo} castShadow receiveShadow>
            <M color={C.plaster} />
          </mesh>
          <B size={[0.045, rise * 0.85, 0.08]} pos={[0, rise * 0.42, 0.01]} color={C.timber} />
          <B size={[d * 0.75, 0.045, 0.08]} pos={[0, 0.16, 0.01]} color={C.timber} />
        </group>
      ))}
      {/* two thick roof planes with overhanging eaves, shingle ribs on top */}
      {[1, -1].map((side) => (
        <group key={side} position={[0, rise, 0]} rotation={[side * ang, 0, 0]}>
          <B size={[w + gable * 2, thick, slopeLen]} pos={[0, thick / 2 - 0.02, (side * slopeLen) / 2]} color={C.roof} />
          {Array.from({ length: ribs }, (_, i) => (
            <B key={i} size={[w + gable * 2 + 0.01, 0.035, 0.05]} pos={[0, thick + 0.0, side * (0.12 + (i * (slopeLen - 0.16)) / (ribs - 1))]} color={C.roofRib} />
          ))}
          {/* fascia board along the eave */}
          <B size={[w + gable * 2 + 0.02, 0.12, 0.05]} pos={[0, 0.0, side * slopeLen]} color={C.timber} />
        </group>
      ))}
      {/* ridge cap beam */}
      <B size={[w + gable * 2 + 0.06, 0.12, 0.12]} pos={[0, rise + 0.06, 0]} rot={[Math.PI / 4, 0, 0]} color={C.timber} />
      {/* stone chimney through the back slope */}
      <B size={[0.22, 0.75, 0.22]} pos={[-w / 2 + 0.38, rise * 0.55, -0.22]} color={C.stone} />
      <B size={[0.28, 0.06, 0.28]} pos={[-w / 2 + 0.38, rise * 0.55 + 0.4, -0.22]} color={C.stoneDark} />
    </group>
  );
}

function Lakehouse() {
  const { x, z, w, d, h, t } = HOUSE;
  return (
    <group position={[x, FLOOR_Y, z]}>
      {/* warm lit interior, seen through every opening */}
      <B size={[w - t * 2 - 0.02, h - 0.02, d - t * 2 - 0.02]} pos={[0, h / 2, 0]} color={C.amber} glow={1.4} />
      {/* front (+z): window and door */}
      <group position={[0, 0, d / 2]}>
        <Wall len={w} h={h} t={t} openings={[{ c: -0.38, w: 0.4, y0: 0.34, y1: 0.74 }, { c: 0.36, w: 0.32, y0: 0, y1: 0.74, door: true }]} />
      </group>
      {/* right (+x): two windows */}
      <group position={[w / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <Wall len={d} h={h} t={t} openings={[{ c: 0, w: 0.42, y0: 0.32, y1: 0.74 }]} />
      </group>
      {/* left (-x): one window */}
      <group position={[-w / 2, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Wall len={d} h={h} t={t} openings={[{ c: 0, w: 0.34, y0: 0.34, y1: 0.7 }]} />
      </group>
      {/* back (-z): solid with a brace */}
      <group position={[0, 0, -d / 2]} rotation={[0, Math.PI, 0]}>
        <Wall len={w} h={h} t={t} openings={[]} />
        <Brace x0={-w / 2 + 0.1} x1={0} h={h} />
      </group>
      {/* timber corner posts */}
      {(
        [
          [w / 2, d / 2],
          [-w / 2, d / 2],
          [w / 2, -d / 2],
          [-w / 2, -d / 2],
        ] as [number, number][]
      ).map(([px, pz], i) => (
        <B key={i} size={[0.09, h, 0.09]} pos={[px - Math.sign(px) * 0.02, h / 2, pz - Math.sign(pz) * 0.02]} color={C.timber} />
      ))}
      {/* a little door step */}
      <B size={[0.42, 0.03, 0.14]} pos={[0.36, 0.015, d / 2 + 0.07]} color={C.timber} />
      <Roof />
    </group>
  );
}

/* ---------------- path, pier, lanterns ---------------- */

const STONES: [number, number, number][] = [
  [0.12, 0.98, 0.17],
  [0.05, 1.38, 0.15],
  [0.2, 1.76, 0.16],
  [0.42, 2.1, 0.14],
];

function SteppingStones() {
  return (
    <group>
      {STONES.map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0.025, z]} rotation={[0, i * 0.7, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r * 1.08, 0.06, 7]} />
          <M color={i % 2 ? C.stone : '#B8B0A3'} />
        </mesh>
      ))}
    </group>
  );
}

/** A short plank pier from the stepping stones out over the pond. */
function Pier() {
  const z = 2.05;
  const planks = [0.68, 0.84, 1.0, 1.16, 1.32];
  return (
    <group>
      {planks.map((x) => (
        <B key={x} size={[0.14, 0.04, 0.42]} pos={[x, 0.02, z]} color={C.deck} />
      ))}
      <B size={[0.82, 0.05, 0.05]} pos={[1.0, -0.02, z - 0.17]} color={C.timber} />
      <B size={[0.82, 0.05, 0.05]} pos={[1.0, -0.02, z + 0.17]} color={C.timber} />
      {[1.38].map((x) =>
        [-0.17, 0.17].map((dz) => <B key={`${x}${dz}`} size={[0.06, 0.34, 0.06]} pos={[x, -0.1, z + dz]} color={C.timber} />),
      )}
    </group>
  );
}

function Lantern({ pos, phase }: { pos: Vec3; phase: number }) {
  const mat = useRef<MeshStandardMaterial>(null);
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = 1 + Math.sin(t * 3.1 + phase) * 0.06 + Math.sin(t * 7.3 + phase * 2) * 0.04;
    if (mat.current) mat.current.emissiveIntensity = 2 * k;
    if (light.current) light.current.intensity = 1.6 * k;
  });
  return (
    <group position={pos}>
      <B size={[0.05, 0.5, 0.05]} pos={[0, 0.25, 0]} color={C.timber} />
      <B size={[0.13, 0.025, 0.13]} pos={[0, 0.51, 0]} color={C.timber} />
      <mesh position={[0, 0.585, 0]}>
        <boxGeometry args={[0.09, 0.12, 0.09]} />
        <meshStandardMaterial ref={mat} color={C.amber} emissive={C.amber} emissiveIntensity={2} flatShading />
      </mesh>
      <mesh position={[0, 0.69, 0]} castShadow>
        <coneGeometry args={[0.1, 0.09, 4]} />
        <M color={C.timber} />
      </mesh>
      <pointLight ref={light} position={[0, 0.6, 0]} color="#FFB347" intensity={1.6} distance={1.6} decay={2} />
    </group>
  );
}

/* ---------------- pines and boulders hugging the deck ---------------- */

function Pine({ pos, s, rot, light }: { pos: Vec3; s: number; rot: number; light?: boolean }) {
  const tiers = [
    { y: 0.42, r: 0.5, h: 0.62 },
    { y: 0.78, r: 0.4, h: 0.55 },
    { y: 1.1, r: 0.29, h: 0.48 },
    { y: 1.38, r: 0.17, h: 0.36 },
  ];
  return (
    <group position={pos} scale={s} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.08, 0.42, 6]} />
        <M color={C.timber} />
      </mesh>
      {tiers.map((t, i) => (
        <mesh key={i} position={[0, t.y + t.h / 2, 0]} rotation={[0, i * 0.4, 0]} castShadow receiveShadow>
          <coneGeometry args={[t.r, t.h, 7]} />
          <M color={(i + (light ? 1 : 0)) % 2 ? C.pineLight : C.pine} />
        </mesh>
      ))}
    </group>
  );
}

const PINES: { pos: Vec3; s: number; rot: number; light?: boolean }[] = [
  { pos: [-2.45, 0, -1.05], s: 1.2, rot: 0.3 },
  { pos: [-1.95, 0, -2.3], s: 1.45, rot: 1.1, light: true },
  { pos: [-0.75, 0, -2.55], s: 1.05, rot: 2.0 },
  { pos: [0.4, 0, -2.25], s: 1.3, rot: 0.7, light: true },
  { pos: [-2.6, 0, 0.35], s: 0.85, rot: 2.6 },
];

const BOULDERS: { pos: Vec3; r: number; seed: number }[] = [
  { pos: [0.75, 0.12, -0.95], r: 0.3, seed: 5 },
  { pos: [0.95, 0.08, -0.55], r: 0.18, seed: 6 },
  { pos: [-2.25, 0.1, -0.4], r: 0.26, seed: 7 },
  { pos: [-0.2, 0.09, -2.05], r: 0.22, seed: 8 },
];

function Woods() {
  const rocks = useMemo(() => BOULDERS.map((b) => boulder(b.r, b.seed)), []);
  return (
    <group>
      {PINES.map((p, i) => (
        <Pine key={i} {...p} />
      ))}
      {BOULDERS.map((b, i) => (
        <Geo key={i} geometry={rocks[i]} color={C.stoneDark} pos={b.pos} />
      ))}
    </group>
  );
}

/** Lily pads drifting very slowly on the pond. */
function Lilies() {
  const ref = useRef<import('three').Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.15) * 0.25;
  });
  return (
    <group ref={ref} position={[POND.x + 0.25, -0.115, POND.z - 0.05]}>
      {(
        [
          [0, 0, 0.12],
          [0.28, 0.2, 0.09],
          [-0.12, 0.32, 0.075],
        ] as Vec3[]
      ).map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0, z]} receiveShadow>
          <cylinderGeometry args={[r, r, 0.015, 9, 1, false, 0.3, Math.PI * 1.8]} />
          <M color={C.lily} />
        </mesh>
      ))}
    </group>
  );
}

export function KalshiDiorama() {
  return (
    <group>
      <Island />
      <Details />
      <Deck />
      <Lakehouse />
      <SteppingStones />
      <Pier />
      <Lantern pos={[-0.32, 0, 0.82]} phase={0} />
      <Lantern pos={[1.44, 0, 2.27]} phase={2} />
      <Woods />
      <Lilies />
    </group>
  );
}
