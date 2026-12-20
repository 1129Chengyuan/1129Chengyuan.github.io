import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshStandardMaterial } from 'three';
import { Dynamic, Box, Boulder, Cyl, Deck, FramedWindow, GableRoof, prismGeometry, radialJitter, RockUnderside, TieredPine, flowRibbonGeometry, useDisposable, type Pt, type Vec3 } from '../islandHelpers';
import { createGlowTexture, createPulseTexture, hash } from '../textures';

/*
 * SmallDB: not a system diagram but a place. A floating island of grey rock
 * and olive turf, stepped up in terraces, with copper towers standing on the
 * upper ones, dark-capped and threaded with glowing amber seams. At the
 * front of the middle terrace stands the giveaway: a great copper database
 * (the icon's three stacked drums, glowing between them), its seams pulsing
 * one after another, top to bottom, like a flush running down the levels.
 *
 * Amber channels are cut into the terraces. They run from each tower down
 * over the terrace edges and into the database, pulses and glowing blocks of
 * data riding them in; out of its front, another channel carries them down
 * to the lower turf and off the island's edge in a glowing fall that fades
 * as it drops, and a second fall spills off the left. A timber cabin with lit
 * windows sits on the lower terrace by its deck; stairs are cut into the rock;
 * a little islet floats off to the right with a lantern tower, joined to the
 * island by a rope bridge. Pines, bushes and boulders all round; the jagged
 * rock underside hangs in points.
 */

const MID = 0.24;
const UP = 0.48;
const LEVEL = [0, MID, UP];
const TURF = '#7F9A4C';
const TURF_DK = '#6E8A42';
const ROCK = '#7D7F86';
const ROCK_DK = '#6A6C73';
const COPPER = '#B8734A';
const COPPER_DK = '#9A5E3B';
const CAP = '#3A3437';
const AMBER = '#FF9A30';
const FALL = -0.85; // how far the falls drop below the turf

const c45 = Math.SQRT1_2;
/** the island is laid out in a frame turned to face the view (+z toward the camera); this takes a frame point to the world */
const fw = ([x, z]: Pt): Pt => [x * c45 + z * c45, -x * c45 + z * c45];

const ISLE: Pt[] = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2;
  const r = 1.36 + 0.09 * radialJitter(a, 2.4);
  return [Math.sin(a) * r, Math.cos(a) * r];
});
const MID_POLY: Pt[] = [
  [-1.12, -0.5],
  [-0.92, -1.0],
  [-0.35, -1.18],
  [0.3, -1.16],
  [0.82, -0.86],
  [0.95, -0.36],
  [0.86, 0.14],
  [0.48, 0.36],
  [0.08, 0.42],
  [-0.38, 0.42],
  [-0.84, 0.3],
  [-1.08, 0.02],
];
const UP_POLY: Pt[] = [
  [-0.8, -0.48],
  [-0.7, -0.98],
  [-0.22, -1.08],
  [0.3, -1.04],
  [0.62, -0.74],
  [0.6, -0.3],
  [0.26, -0.22],
  [-0.3, -0.24],
  [-0.66, -0.3],
];
const POLYS = [ISLE, MID_POLY, UP_POLY];
const DB: Pt = [-0.08, 0.15];
const DB_R = 0.27;

/** a polygon's edge with small jogs added, so cliffs read as faceted rock */
function jag(poly: Pt[], seed: number, amount = 0.018): Pt[] {
  const out: Pt[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    out.push(p);
    for (const k of [0.33, 0.66]) {
      const n: Pt = [-(q[1] - p[1]), q[0] - p[0]];
      const l = Math.hypot(n[0], n[1]) || 1;
      const j = (hash(seed + i * 3.1 + k * 7) - 0.5) * 2 * amount;
      out.push([p[0] + (q[0] - p[0]) * k + (n[0] / l) * j, p[1] + (q[1] - p[1]) * k + (n[1] / l) * j]);
    }
  });
  return out;
}

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

/**
 * A channel's path in the world: through frame points at terrace levels
 * (-1 meaning off the island), stepping over each terrace's edge where it
 * drops (a little way out from the cliff) and falling `FALL` off the island.
 */
function route(pts: [number, number, number][], lift = 0.006): Vec3[] {
  const out: Vec3[] = [];
  const add = (p: Pt, y: number) => {
    const [x, z] = fw(p);
    out.push([x, y, z]);
  };
  pts.forEach(([x, z, lv], i) => {
    if (i === 0) return add([x, z], LEVEL[lv] + lift);
    const [px, pz, plv] = pts[i - 1];
    if (lv === plv) return add([x, z], LEVEL[lv] + lift);
    // find where the segment leaves the higher level's polygon
    const poly = POLYS[plv];
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2;
      if (inside([px + (x - px) * m, pz + (z - pz) * m], poly)) lo = m;
      else hi = m;
    }
    const d = Math.hypot(x - px, z - pz);
    const ux = (x - px) / d;
    const uz = (z - pz) / d;
    const e: Pt = [px + (x - px) * lo, pz + (z - pz) * lo];
    const out1: Pt = [e[0] + ux * 0.04, e[1] + uz * 0.04];
    add([e[0] - ux * 0.01, e[1] - uz * 0.01], LEVEL[plv] + lift);
    add(out1, LEVEL[plv] + lift - 0.004);
    if (lv < 0) return add(out1, FALL);
    add([out1[0] + ux * 0.001, out1[1] + uz * 0.001], LEVEL[lv] + lift);
    add([x, z], LEVEL[lv] + lift);
  });
  return out;
}

/* the channels: in from the towers to the database, out of it to the falls */
const CHANNELS_IN: [number, number, number][][] = [
  [
    [-0.45, -0.66, 2],
    [-0.45, -0.12, 1],
    [-0.28, 0.06, 1],
    [-0.2, 0.1, 1],
  ],
  [
    [0.06, -0.72, 2],
    [0.04, -0.1, 1],
    [-0.04, -0.03, 1],
  ],
  [
    [0.36, -0.42, 2],
    [0.36, -0.14, 1],
    [0.16, 0.04, 1],
    [0.1, 0.08, 1],
  ],
  [
    [-0.72, -0.1, 1],
    [-0.44, 0.12, 1],
    [-0.27, 0.15, 1],
  ],
];
const CHANNELS_OUT: [number, number, number][][] = [
  [
    [-0.08, 0.36, 1],
    [-0.08, 0.62, 0],
    [-0.3, 0.86, 0],
    [-0.42, 1.7, -1],
  ],
  [
    [-0.84, 0.12, 1],
    [-1.15, 0.42, 0],
    [-1.6, 0.6, -1],
  ],
  [
    [0.62, 0.05, 1],
    [0.66, 0.5, 0],
    [0.8, 0.6, 0],
  ],
];

/* ---------------- the island ---------------- */

function Terrace({ poly, y0, y1, seed }: { poly: Pt[]; y0: number; y1: number; seed: number }) {
  const geo = useDisposable(() => {
    const j = jag(poly, seed).map(fw);
    const body = prismGeometry(j, y0, y1 - 0.028);
    // the turf: a lip a touch wider than the rock
    const cx = j.reduce((s, p) => s + p[0], 0) / j.length;
    const cz = j.reduce((s, p) => s + p[1], 0) / j.length;
    const lip = j.map(([x, z]) => {
      const l = Math.hypot(x - cx, z - cz) || 1;
      return [x + ((x - cx) / l) * 0.014, z + ((z - cz) / l) * 0.014] as Pt;
    });
    const turf = prismGeometry(lip, y1 - 0.03, y1);
    return { body, turf, dispose: () => (body.dispose(), turf.dispose()) };
  }, [poly, y0, y1, seed]);
  return (
    <group>
      <mesh geometry={geo.body} castShadow receiveShadow>
        <meshStandardMaterial color={seed % 2 ? ROCK : ROCK_DK} roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={geo.turf} castShadow receiveShadow>
        <meshStandardMaterial color={seed % 2 ? TURF : TURF_DK} roughness={0.92} flatShading />
      </mesh>
    </group>
  );
}

function IslandBody() {
  const isle = useMemo(() => jag(ISLE, 9, 0.03).map(fw), []);
  const turf = useDisposable(() => prismGeometry(isle, -0.07, 0), [isle]);
  return (
    <group>
      <mesh geometry={turf} castShadow receiveShadow>
        <meshStandardMaterial color={TURF} roughness={0.92} flatShading />
      </mesh>
      <group position={[0, -0.07, 0]}>
        <RockUnderside outline={isle} depth={1.05} seed={3.7} colors={['#7A5136', '#664330', '#73706C', '#5E5C5A']} hangers={4} />
      </group>
      <Terrace poly={MID_POLY} y0={-0.02} y1={MID} seed={1} />
      <Terrace poly={UP_POLY} y0={MID - 0.03} y1={UP} seed={2} />
      {/* steps cut into the rock, from the lower turf up to the middle terrace */}
      {[0, 1, 2, 3, 4].map((k) => {
        const [x, z] = fw([-0.98, 0.6 - k * 0.055]);
        return <Box key={k} size={[0.13, 0.05 * (k + 1), 0.06]} pos={[x, (0.05 * (k + 1)) / 2, z]} rot={[0, Math.PI / 4, 0]} color={k % 2 ? '#8B8D93' : '#95979C'} />;
      })}
    </group>
  );
}

/* ---------------- copper towers ---------------- */

/** a glowing seam up a face: up, a jog across, up again (u across the face from its centre, v up from the foot) */
function seamItems(h: number, u0: number, u1: number, jog: number) {
  return [
    { u: u0, v0: 0, v1: jog },
    { u: (u0 + u1) / 2, v0: jog, v1: jog, across: Math.abs(u1 - u0) },
    { u: u1, v0: jog, v1: h - 0.05 },
  ];
}

function Tower({ at, y, w, h, seed }: { at: Pt; y: number; w: number; h: number; seed: number }) {
  const [x, z] = fw(at);
  const seams = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    // on the two faces toward the view (+x and +z)
    for (const face of ['x', 'z'] as const) {
      const n = 1 + Math.floor(hash(seed * 3 + (face === 'x' ? 1 : 2)) * 2);
      for (let s = 0; s < n; s++) {
        const u0 = (-0.3 + s * 0.42 + hash(seed + s) * 0.1) * w;
        const u1 = u0 + (hash(seed * 7 + s) > 0.5 ? 1 : -1) * 0.12 * w;
        const jog = h * (0.3 + hash(seed * 5 + s) * 0.35);
        for (const sg of seamItems(h, u0, u1, jog)) {
          const len = sg.across ? sg.across + 0.008 : sg.v1 - sg.v0;
          const cy = sg.across ? sg.v0 : (sg.v0 + sg.v1) / 2;
          const off = w / 2 + 0.002;
          if (face === 'x') out.push({ pos: [off, cy, -sg.u], size: [0.006, sg.across ? 0.008 : len, sg.across ? len : 0.008] });
          else out.push({ pos: [sg.u, cy, off], size: [sg.across ? len : 0.008, sg.across ? 0.008 : len, 0.006] });
        }
      }
    }
    return out;
  }, [w, h, seed]);
  return (
    <group position={[x, y, z]}>
      <Box size={[w, h, w]} pos={[0, h / 2, 0]} color={seed % 2 ? COPPER : COPPER_DK} rough={0.45} metal={0.35} />
      {/* the dark cap, with a rim and a recessed top */}
      <Box size={[w + 0.02, 0.04, w + 0.02]} pos={[0, h + 0.02, 0]} color={CAP} rough={0.6} />
      <Box size={[w - 0.03, 0.01, w - 0.03]} pos={[0, h + 0.042, 0]} color="#2C272A" rough={0.6} />
      <Box size={[w + 0.03, 0.02, w + 0.03]} pos={[0, 0.01, 0]} color={CAP} rough={0.6} />
      {seams.map((s, i) => (
        <mesh key={i} position={s.pos}>
          <boxGeometry args={s.size} />
          <meshStandardMaterial color={AMBER} emissive={AMBER} emissiveIntensity={1.5} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- the database ---------------- */

function Database() {
  const bands = useRef<(MeshStandardMaterial | null)[]>([]);
  const top = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    // a flush: the glow runs down the seams, top to bottom, every few seconds
    const t = clock.elapsedTime % 4;
    bands.current.forEach((m, i) => {
      if (!m) return;
      const d = t - 0.4 - i * 0.35;
      m.emissiveIntensity = 1.1 + 2.4 * Math.exp(-(d * d) / 0.03);
    });
    if (top.current) top.current.emissiveIntensity = 1.0 + 2.0 * Math.exp(-((t - 0.15) ** 2) / 0.03);
  });
  const [x, z] = fw(DB);
  const drum = 0.15;
  const gap = 0.022;
  return (
    <group position={[x, MID, z]}>
      {/* a plinth of dark stone */}
      <Cyl r={DB_R + 0.05} rb={DB_R + 0.07} h={0.04} pos={[0, 0.02, 0]} color="#4A4649" seg={16} rough={0.8} />
      {[0, 1, 2].map((i) => {
        const y = 0.04 + i * (drum + gap);
        return (
          <group key={i}>
            <Cyl r={DB_R} h={drum} pos={[0, y + drum / 2, 0]} color={i % 2 ? COPPER_DK : COPPER} seg={20} rough={0.4} metal={0.4} />
            {/* the rounded lip of each drum */}
            <Cyl r={DB_R + 0.008} rb={DB_R} h={0.016} pos={[0, y + drum - 0.008, 0]} color={COPPER} seg={20} rough={0.4} metal={0.4} />
            {i < 2 && (
              <mesh position={[0, y + drum + gap / 2, 0]}>
                <cylinderGeometry args={[DB_R - 0.006, DB_R - 0.006, gap, 20]} />
                <meshStandardMaterial ref={(m) => void (bands.current[1 - i] = m)} color={AMBER} emissive={AMBER} emissiveIntensity={1.6} toneMapped={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* the top: the icon's ellipse, a glowing ring inside a dark lid */}
      <Cyl r={DB_R - 0.01} h={0.012} pos={[0, 0.04 + 3 * drum + 2 * gap + 0.006, 0]} color={CAP} seg={20} />
      <mesh position={[0, 0.04 + 3 * drum + 2 * gap + 0.0125, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[DB_R * 0.55, DB_R * 0.68, 28]} />
        <meshStandardMaterial ref={top} color={AMBER} emissive={AMBER} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      {/* the bottom band, glowing into the plinth */}
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[DB_R + 0.003, DB_R + 0.003, 0.006, 20]} />
        <meshStandardMaterial ref={(m) => void (bands.current[2] = m)} color={AMBER} emissive={AMBER} emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------------- the channels and the data in them ---------------- */

function Channels() {
  const pulse = useMemo(() => createPulseTexture().clone(), []);
  const geos = useDisposable(() => {
    const ins = CHANNELS_IN.map((c) => flowRibbonGeometry(route(c), 0.04, 0.3));
    const outs = CHANNELS_OUT.map((c, i) => flowRibbonGeometry(route(c), i === 0 ? 0.09 : 0.06, 0.3, c[c.length - 1][2] < 0 ? 0.8 : 0));
    const list = [...ins, ...outs];
    // the dark-copper beds they run in, a touch wider, on the turf only
    const beds = [...CHANNELS_IN.map((c) => flowRibbonGeometry(route(c, 0.003), 0.062, 0.3)), ...CHANNELS_OUT.map((c, i) => flowRibbonGeometry(route(c, 0.003).filter((p) => p[1] > -0.01), i === 0 ? 0.115 : 0.084, 0.3))];
    return { list, beds, dispose: () => [...list, ...beds].forEach((g) => g.dispose()) };
  }, []);
  useFrame((_, dt) => {
    pulse.offset.x -= dt * 0.9;
  });
  return (
    <group>
      {geos.beds.map((g, i) => (
        <mesh key={`b${i}`} geometry={g} receiveShadow>
          <meshStandardMaterial color="#4A3226" roughness={0.6} metalness={0.3} side={2} />
        </mesh>
      ))}
      {geos.list.map((g, i) => (
        <mesh key={i} geometry={g} renderOrder={2}>
          <meshStandardMaterial color="#3A1E08" vertexColors emissive={AMBER} emissiveMap={pulse} emissiveIntensity={3} transparent depthWrite={false} toneMapped={false} side={2} />
        </mesh>
      ))}
    </group>
  );
}

/** glowing blocks riding the channels: into the database from the towers, and out of it over the falls */
function Packets() {
  const paths = useMemo(() => {
    const build = (pts: Vec3[]) => {
      const len = [0];
      for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
      return { pts, len, total: len[len.length - 1] };
    };
    return [...CHANNELS_IN.map((c) => build(route(c, 0.02))), build(route(CHANNELS_OUT[0], 0.02)), build(route(CHANNELS_OUT[1], 0.02))];
  }, []);
  const cubes = useRef<(Mesh | null)[]>([]);
  const per = 2;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    cubes.current.forEach((m, i) => {
      if (!m) return;
      const p = paths[Math.floor(i / per)];
      const speed = 0.14;
      const d = ((t * speed + (i % per) / per + Math.floor(i / per) * 0.37) % 1) * p.total;
      let k = 1;
      while (k < p.len.length - 1 && p.len[k] < d) k++;
      const f = (d - p.len[k - 1]) / (p.len[k] - p.len[k - 1] || 1);
      const a = p.pts[k - 1];
      const b = p.pts[k];
      m.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      // they grow out of the tower's foot, and shrink away down the falls
      const grow = Math.min(1, d / 0.08);
      const shrink = Math.min(1, (p.total - d) / 0.5);
      m.scale.setScalar(Math.max(0.001, Math.min(grow, shrink)));
      m.rotation.y = t * 0.8 + i;
    });
  });
  return (
    <group>
      {Array.from({ length: paths.length * per }, (_, i) => (
        <mesh key={i} ref={(m) => void (cubes.current[i] = m)}>
          <boxGeometry args={[0.026, 0.026, 0.026]} />
          <meshStandardMaterial color="#FFD08A" emissive={AMBER} emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- the cabin, the islet ---------------- */

function Cabin() {
  const [x, z] = fw([0.98, 0.42]);
  const w = 0.72;
  const d = 0.5;
  const h = 0.38;
  const TIMBER = '#6B4430';
  return (
    <group position={[x, 0, z]} scale={0.56}>
      <Deck w={1.0} d={0.34} h={0.06} rails={['s', 'e']} gapAt={{ side: 's', from: -0.12, to: 0.12 }} />
      <group position={[0, 0.06, -0.38]}>
        <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#E9DCC0" />
        {[
          [-w / 2, -d / 2],
          [w / 2, -d / 2],
          [-w / 2, d / 2],
          [w / 2, d / 2],
          [0, d / 2],
        ].map(([px, pz], i) => (
          <Box key={i} size={[0.05, h, 0.05]} pos={[px, h / 2, pz]} color={TIMBER} />
        ))}
        <Box size={[w + 0.03, 0.035, d + 0.03]} pos={[0, h - 0.017, 0]} color={TIMBER} />
        <Box size={[w + 0.03, 0.03, d + 0.03]} pos={[0, 0.015, 0]} color={TIMBER} />
        {/* half-timbered braces, and big lit windows */}
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.03, 0.3, 0.03]} pos={[s * 0.27, h / 2, d / 2 + 0.01]} rot={[0, 0, s * 0.5]} color={TIMBER} />
        ))}
        <FramedWindow w={0.2} h={0.2} pos={[-0.17, 0.2, d / 2]} frame={TIMBER} glow={1.6} />
        <FramedWindow w={0.13} h={0.28} pos={[0.17, 0.15, d / 2]} door frame={TIMBER} glow={1.4} />
        <FramedWindow w={0.24} h={0.2} pos={[w / 2, 0.2, 0]} rot={[0, Math.PI / 2, 0]} frame={TIMBER} glow={1.6} />
        <group position={[0, h, 0]}>
          <GableRoof w={w} d={d} rise={0.3} color="#3C4651" rib="#2F3842" trim={TIMBER} gableColor="#E9DCC0" eave={0.14} overhang={0.12} thick={0.07} ribs={5} />
        </group>
        {/* a lit window in the gable */}
        <mesh position={[w / 2 + 0.002, h + 0.11, 0]} rotation-y={Math.PI / 2}>
          <circleGeometry args={[0.07, 3]} />
          <meshStandardMaterial color={AMBER} emissive={AMBER} emissiveIntensity={1.5} />
        </mesh>
      </group>
      {/* a bench and barrels on the deck */}
      <Box size={[0.26, 0.025, 0.07]} pos={[-0.28, 0.12, 0.02]} color="#8A5A3B" />
      {[-0.39, -0.17].map((bx) => (
        <Box key={bx} size={[0.02, 0.05, 0.06]} pos={[bx, 0.09, 0.02]} color="#4A3426" />
      ))}
      {[0.32, 0.4].map((bx, i) => (
        <Cyl key={bx} r={0.04} h={0.09} pos={[bx, 0.105, -0.06 + i * 0.06]} color="#7A4E32" seg={8} />
      ))}
    </group>
  );
}

const ISLET_AT: Pt = [1.98, 0.72];
const ISLET: Pt[] = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2;
  const r = 0.33 + 0.05 * radialJitter(a, 7.7);
  return [ISLET_AT[0] + Math.sin(a) * r, ISLET_AT[1] + Math.cos(a) * r];
});

function Islet() {
  const out = useMemo(() => ISLET.map(fw), []);
  const turf = useDisposable(() => prismGeometry(out, -0.06, 0), [out]);
  const lamp = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (lamp.current) lamp.current.emissiveIntensity = 2.2 + Math.sin(clock.elapsedTime * 7) * 0.15 + Math.sin(clock.elapsedTime * 13) * 0.1;
  });
  const glow = createGlowTexture();
  const [cx, cz] = fw(ISLET_AT);
  const [lx, lz] = fw([ISLET_AT[0] - 0.02, ISLET_AT[1] - 0.05]);
  return (
    <group>
      <mesh geometry={turf} castShadow receiveShadow>
        <meshStandardMaterial color={TURF} roughness={0.92} flatShading />
      </mesh>
      <group position={[0, -0.06, 0]}>
        <RockUnderside outline={out.map(([x, z]) => [x - cx, z - cz] as Pt).map(([x, z]) => [x + cx, z + cz] as Pt)} depth={0.55} seed={8.1} colors={['#7A5136', '#664330', '#73706C', '#5E5C5A']} hangers={1} />
      </group>
      {/* the lantern tower: four splayed legs, a platform, a glowing lantern under a little roof */}
      <group position={[lx, 0, lz]}>
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], i) => (
          <Box key={i} size={[0.018, 0.34, 0.018]} pos={[sx * 0.05, 0.17, sz * 0.05]} rot={[sz * 0.12, 0, -sx * 0.12]} color="#5A3E2B" />
        ))}
        <Box size={[0.12, 0.016, 0.12]} pos={[0, 0.34, 0]} color="#6B4430" />
        <Box size={[0.08, 0.008, 0.08]} pos={[0, 0.2, 0]} color="#6B4430" />
        <mesh position={[0, 0.385, 0]}>
          <boxGeometry args={[0.06, 0.07, 0.06]} />
          <meshStandardMaterial ref={lamp} color="#FFD08A" emissive={AMBER} emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.44, 0]} rotation-y={Math.PI / 4} castShadow>
          <coneGeometry args={[0.065, 0.05, 4]} />
          <meshStandardMaterial color={CAP} flatShading />
        </mesh>
        <mesh position={[0, 0.385, 0]} renderOrder={4}>
          <planeGeometry args={[0.5, 0.5]} />
          <meshBasicMaterial map={glow} color={AMBER} transparent opacity={0.35} blending={2} depthWrite={false} toneMapped={false} />
        </mesh>
        <Boulder pos={[0.08, 0.02, 0.06]} r={0.06} seed={21} color="#8F959C" />
      </group>
      <TieredPine pos={[cx + 0.12, 0, cz - 0.14]} s={0.5} seed={61} />
      <TieredPine pos={[cx - 0.16, 0, cz - 0.08]} s={0.42} seed={62} />
    </group>
  );
}

/** a sagging rope bridge from the island to the islet */
function Bridge() {
  const a = fw([1.3, 0.52]);
  const b = fw([1.7, 0.66]);
  const n = 12;
  const planks = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n;
        return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: -0.004 - Math.sin(t * Math.PI) * 0.06 };
      }),
    [a, b],
  );
  const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  const side: Pt = [Math.cos(yaw) * 0.045, -Math.sin(yaw) * 0.045];
  return (
    <group>
      {planks.map((p, i) => (
        <Box key={i} size={[0.085, 0.01, 0.024]} pos={[p.x, p.y, p.z]} rot={[0, yaw, 0]} color={i % 3 ? '#8A5A3B' : '#7A4E32'} />
      ))}
      {[-1, 1].map((s) =>
        planks.slice(0, -1).map((p, i) => {
          const q = planks[i + 1];
          const len = Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y);
          return <Box key={`${s}${i}`} size={[0.004, 0.004, len]} pos={[(p.x + q.x) / 2 + side[0] * s, (p.y + q.y) / 2 + 0.06, (p.z + q.z) / 2 + side[1] * s]} rot={[-(q.y - p.y) / len, yaw, 0]} color="#C9B38A" shadow={false} />;
        }),
      )}
      {[a, b].map(([x, z], k) =>
        [-1, 1].map((s) => <Cyl key={`${k}${s}`} r={0.008} h={0.1} pos={[x + side[0] * s, 0.04, z + side[1] * s]} color="#5A3E2B" seg={6} />),
      )}
    </group>
  );
}

function Plants() {
  const pines: [number, number, number, number][] = [
    // [frame x, z, level, size]
    [-1.15, -0.15, 0, 0.7],
    [-1.05, -0.75, 0, 0.62],
    [-0.75, 0.72, 0, 0.55],
    [-1.18, 0.35, 0, 0.5],
    [0.95, -0.85, 0, 0.6],
    [1.12, -0.25, 0, 0.66],
    [0.55, 0.85, 0, 0.5],
    [0.22, 1.05, 0, 0.42],
    [-0.9, -0.62, 1, 0.5],
    [0.72, -0.62, 1, 0.48],
    [-0.62, -0.85, 2, 0.42],
    [0.5, -0.92, 2, 0.4],
  ];
  const bushes: [number, number, number][] = [
    [-0.55, 0.92, 0],
    [0.1, 0.72, 0],
    [0.45, 0.62, 0],
    [-0.62, 0.3, 1],
    [0.35, 0.3, 1],
    [-0.2, -0.3, 2],
    [0.4, -0.3, 2],
    [-1.1, 0.0, 0],
  ];
  return (
    <group>
      {pines.map(([x, z, lv, s], i) => {
        const [wx, wz] = fw([x, z]);
        return <TieredPine key={i} pos={[wx, LEVEL[lv], wz]} s={s} seed={i * 5 + 2} />;
      })}
      {bushes.map(([x, z, lv], i) => {
        const [wx, wz] = fw([x, z]);
        return (
          <group key={i} position={[wx, LEVEL[lv], wz]}>
            {[0, 1, 2].map((k) => (
              <mesh key={k} position={[(hash(i * 3 + k) - 0.5) * 0.07, 0.025, (hash(i * 5 + k) - 0.5) * 0.07]} castShadow>
                <icosahedronGeometry args={[0.035 + hash(i + k) * 0.015, 0]} />
                <meshStandardMaterial color={k % 2 ? '#5F7F3A' : '#6E8F43'} roughness={0.9} flatShading />
              </mesh>
            ))}
          </group>
        );
      })}
      {[
        [-0.7, 0.98, 0.09],
        [0.85, 0.82, 0.07],
        [-1.05, 0.62, 0.08],
        [0.92, -0.2, 0.07],
      ].map(([x, z, r], i) => {
        const [wx, wz] = fw([x, z]);
        return <Boulder key={i} pos={[wx, 0.02, wz]} r={r} seed={i + 30} color="#8F959C" />;
      })}
    </group>
  );
}

export function SmallDbIsland() {
  return (
    <group>
      <IslandBody />
      <Tower at={[-0.45, -0.78]} y={UP} w={0.22} h={0.58} seed={1} />
      <Tower at={[0.06, -0.86]} y={UP} w={0.24} h={0.74} seed={2} />
      <Tower at={[0.36, -0.52]} y={UP} w={0.2} h={0.52} seed={3} />
      <Tower at={[-0.78, -0.2]} y={MID} w={0.18} h={0.4} seed={4} />
      <Tower at={[0.62, -0.12]} y={MID} w={0.18} h={0.34} seed={5} />
      <Dynamic><Database /></Dynamic>
      <Dynamic><Channels /></Dynamic>
      <Dynamic><Packets /></Dynamic>
      <Cabin />
      <Bridge />
      <Dynamic><Islet /></Dynamic>
      <Plants />
    </group>
  );
}
