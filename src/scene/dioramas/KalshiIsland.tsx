import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, type Group, type Mesh } from 'three';
import { Dynamic, Boulder, Box, Cyl, flowRibbonGeometry, prismGeometry, radialJitter, RockUnderside, TieredPine, useDisposable, type Pt, type Vec3 } from '../islandHelpers';
import { createWaterTexture, hash } from '../textures';
import { Person, rigOf } from './CapstonePeople';

/*
 * Kalshi: the data lakehouse, taken literally and left abstract. A floating
 * island ringed with pines; at its back, on a terrace of rock, a modern glass
 * cabin (timber frame, a slanted roof, a deck) glowing warm inside: the
 * lakehouse. From a spring under its deck, water steps down a turquoise
 * cascade into a faceted pool, the lake, and a stream carries it on, out
 * over the island's front edge in a waterfall that fades as it falls.
 *
 * Small glowing cubes, the data, ride the water: they tumble down the
 * cascade, drift out across the lake and settle into it, and now and then
 * one runs on down the stream and over the falls. The pool's facets shift
 * gently, rings spread where the cascade lands, a rowboat rocks at the
 * little dock, and someone sits at its end with their feet over the water.
 */

const UP = 0.34; // the terrace
const WATER = -0.022;
const TURF = '#86A24F';
const TURF_DK = '#7A9746';
const ROCK = '#868891';
const ROCK_DK = '#74767E';
const TIMBER = '#8A5A36';
const TIMBER_DK = '#5E3D27';
const TEAL = '#3FBFC6';
const FALL = -0.72;

const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* everything is laid out in a frame turned to face the view: x across, +z toward the camera */
const ISLE: Pt[] = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * Math.PI * 2;
  const r = 1.34 + 0.08 * radialJitter(a, 5.3);
  return [Math.sin(a) * r, Math.cos(a) * r];
});
const TERRACE: Pt[] = [
  [-1.06, -0.52],
  [-0.84, -0.98],
  [-0.3, -1.2],
  [0.34, -1.18],
  [0.86, -0.92],
  [1.06, -0.5],
  [0.86, -0.3],
  [0.48, -0.26],
  [0.12, -0.3],
  [-0.4, -0.28],
  [-0.86, -0.32],
];
const POOL_C: Pt = [-0.04, 0.36];
const POOL: Pt[] = Array.from({ length: 11 }, (_, i) => {
  const a = (i / 11) * Math.PI * 2 + 0.2;
  const k = 1 + 0.08 * radialJitter(a, 2.2);
  return [POOL_C[0] + Math.sin(a) * 0.62 * k, POOL_C[1] + Math.cos(a) * 0.42 * k];
});
const CASCADE_X = 0.36;
/* the cascade's tiers: [z front edge, height] */
const TIERS: [number, number][] = [
  [-0.19, 0.25],
  [-0.09, 0.16],
  [0.01, 0.075],
];
const STREAM: Vec3[] = [
  [0.12, WATER + 0.004, 0.74],
  [0.2, 0.006, 0.95],
  [0.3, 0.006, 1.15],
  [0.36, 0.004, 1.33],
  [0.375, -0.004, 1.37],
  [0.375, FALL, 1.37],
];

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

/** the cascade's path: from the spring across the terrace, then down each tier into the pool */
function cascadePath(lift: number): Vec3[] {
  const x = CASCADE_X;
  const pts: Vec3[] = [
    [x, UP + lift, -0.5],
    [x, UP + lift, -0.25],
    [x, UP + lift - 0.004, -0.242],
  ];
  let z = -0.242;
  // each drop falls just in front of the face it pours over
  for (const [edge, h] of TIERS) {
    pts.push([x, h + lift, z], [x, h + lift, edge + 0.006], [x, h + lift - 0.004, edge + 0.014]);
    z = edge + 0.014;
  }
  pts.push([x, WATER + 0.004, z], [x - 0.02, WATER + 0.004, z + 0.08]);
  return pts;
}

/* ---------------- the island ---------------- */

function IslandBody() {
  const geo = useDisposable(() => {
    const isle = jag(ISLE, 4, 0.03);
    const turf = prismGeometry(isle, -0.07, 0, 1, [[...POOL].reverse()]);
    const t = jag(TERRACE, 7);
    const rock = prismGeometry(t, -0.02, UP - 0.028);
    const cx = t.reduce((s, p) => s + p[0], 0) / t.length;
    const cz = t.reduce((s, p) => s + p[1], 0) / t.length;
    const lip = t.map(([x, z]) => {
      const l = Math.hypot(x - cx, z - cz) || 1;
      return [x + ((x - cx) / l) * 0.014, z + ((z - cz) / l) * 0.014] as Pt;
    });
    const top = prismGeometry(lip, UP - 0.03, UP);
    // the pool's stony shore, and its bed
    const shore = prismGeometry(
      POOL.map(([x, z]) => [POOL_C[0] + (x - POOL_C[0]) * 1.06, POOL_C[1] + (z - POOL_C[1]) * 1.09] as Pt),
      -0.03,
      0.008,
      1,
      [[...POOL].reverse()],
    );
    const bed = prismGeometry(POOL, -0.075, -0.06);
    const list = [turf, rock, top, shore, bed];
    return { isle, turf, rock, top, shore, bed, dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  return (
    <group>
      <mesh geometry={geo.turf} castShadow receiveShadow>
        <meshStandardMaterial color={TURF} roughness={0.92} flatShading />
      </mesh>
      <group position={[0, -0.07, 0]}>
        <RockUnderside outline={geo.isle} depth={1.0} seed={6.1} colors={['#7E5537', '#694532', '#77736E', '#615E5B']} hangers={4} />
      </group>
      <mesh geometry={geo.rock} castShadow receiveShadow>
        <meshStandardMaterial color={ROCK} roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={geo.top} castShadow receiveShadow>
        <meshStandardMaterial color={TURF_DK} roughness={0.92} flatShading />
      </mesh>
      <mesh geometry={geo.shore} receiveShadow>
        <meshStandardMaterial color="#B9B2A2" roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={geo.bed}>
        <meshStandardMaterial color="#1F6E78" roughness={0.9} flatShading />
      </mesh>
      {/* the cascade's tiers: blocks of rock stepping down from the terrace to the pool */}
      {TIERS.map(([edge, h], i) => {
        const back = i ? TIERS[i - 1][0] : -0.32;
        return <Box key={i} size={[0.3 - i * 0.02, h + 0.02, edge - back + 0.02]} pos={[CASCADE_X, (h - 0.02) / 2, (edge + back) / 2]} color={i % 2 ? ROCK_DK : ROCK} rough={0.95} />;
      })}
      {/* stone steps up the terrace's face, on the left */}
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <Box key={k} size={[0.12, (UP / 6) * (k + 1), 0.06]} pos={[-0.66, ((UP / 6) * (k + 1)) / 2, -0.04 - k * 0.05]} color={k % 2 ? '#9A9CA2' : '#A6A8AD'} />
      ))}
    </group>
  );
}

/* ---------------- water ---------------- */

/** the lake's surface: a fan of facets whose heights shift slowly */
function Pool() {
  const ref = useRef<Mesh>(null);
  const frozen = useMemo(still, []);
  const geo = useDisposable(() => {
    // rings of points between the centre and the shore
    const rings = 3;
    const verts: Vec3[] = [[POOL_C[0], WATER, POOL_C[1]]];
    for (let r = 1; r <= rings; r++)
      for (let i = 0; i < POOL.length * r; i++) {
        const f = (i / r) % POOL.length;
        const a = POOL[Math.floor(f)];
        const b = POOL[(Math.floor(f) + 1) % POOL.length];
        const k = f - Math.floor(f);
        const s = r / rings;
        verts.push([POOL_C[0] + (a[0] + (b[0] - a[0]) * k - POOL_C[0]) * s, WATER, POOL_C[1] + (a[1] + (b[1] - a[1]) * k - POOL_C[1]) * s]);
      }
    const start = (r: number) => (r === 0 ? 0 : 1 + (POOL.length * (r - 1) * r) / 2);
    const tris: number[] = [];
    for (let r = 0; r < rings; r++) {
      const n0 = r === 0 ? 1 : POOL.length * r;
      const n1 = POOL.length * (r + 1);
      let i = 0;
      let j = 0;
      while (i < n0 || j < n1) {
        const a = start(r) + (i % n0);
        const b = start(r + 1) + (j % n1);
        if (j < n1 && (i >= n0 || j / n1 <= i / n0)) {
          tris.push(a, start(r + 1) + ((j + 1) % n1), b);
          j++;
        } else {
          tris.push(a, start(r) + ((i + 1) % n0), b);
          i++;
        }
      }
    }
    const pos = new Float32Array(tris.length * 3);
    tris.forEach((v, k) => pos.set(verts[v], k * 3));
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.userData = { tris, verts, seeds: verts.map((_, i) => hash(i * 3.7) * 6.28), edge: verts.map((_, i) => i >= start(rings)) };
    g.computeVertexNormals();
    // facing up?
    if (g.getAttribute('normal').getY(0) < 0) {
      for (let k = 0; k < tris.length; k += 3) [tris[k + 1], tris[k + 2]] = [tris[k + 2], tris[k + 1]];
      tris.forEach((v, k) => pos.set(verts[v], k * 3));
      g.getAttribute('position').needsUpdate = true;
      g.computeVertexNormals();
    }
    return g;
  }, []);
  useFrame(({ clock }) => {
    const t = frozen ? 2 : clock.elapsedTime;
    const { tris, verts, seeds, edge } = geo.userData as { tris: number[]; verts: Vec3[]; seeds: number[]; edge: boolean[] };
    const p = geo.getAttribute('position') as Float32BufferAttribute;
    const h = verts.map((_, i) => (edge[i] ? 0 : Math.sin(t * 1.3 + seeds[i]) * 0.009));
    tris.forEach((v, k) => p.setY(k, WATER + h[v]));
    p.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <mesh ref={ref} geometry={geo} receiveShadow>
      <meshStandardMaterial color={TEAL} roughness={0.25} metalness={0.1} emissive="#1A8C96" emissiveIntensity={0.25} flatShading />
    </mesh>
  );
}

/** the cascade and the stream: running water, ribbons with a scrolling texture */
function RunningWater() {
  const tex = useMemo(() => {
    const t = createWaterTexture().clone();
    t.needsUpdate = true;
    return t;
  }, []);
  const geo = useDisposable(() => {
    const cascade = flowRibbonGeometry(cascadePath(0.006), 0.17, 0.3);
    const stream = flowRibbonGeometry(STREAM, 0.13, 0.3, 0.7);
    return { cascade, stream, dispose: () => (cascade.dispose(), stream.dispose()) };
  }, []);
  const frozen = useMemo(still, []);
  useFrame((_, dt) => {
    if (!frozen) tex.offset.x -= dt * 0.7;
  });
  return (
    <group>
      {[geo.cascade, geo.stream].map((g, i) => (
        <mesh key={i} geometry={g} renderOrder={2}>
          <meshStandardMaterial map={tex} vertexColors transparent depthWrite={false} roughness={0.3} emissive="#1A8C96" emissiveIntensity={0.3} side={2} />
        </mesh>
      ))}
      {/* the spring, a dark cleft in the terrace under the deck */}
      <Box size={[0.2, 0.012, 0.06]} pos={[CASCADE_X, UP + 0.004, -0.52]} color="#2E3338" shadow={false} />
      {/* foam where the cascade drops into the pool */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[CASCADE_X - 0.03 + i * 0.03, WATER + 0.01, 0.05 + (i % 2) * 0.03]}>
          <icosahedronGeometry args={[0.025, 0]} />
          <meshStandardMaterial color="#EAF8F8" roughness={0.6} flatShading />
        </mesh>
      ))}
      {/* stones along the stream's banks */}
      {[
        [0.03, 0.82, 0.04],
        [0.26, 0.86, 0.035],
        [0.12, 1.06, 0.04],
        [0.42, 1.12, 0.045],
        [0.22, 1.3, 0.04],
        [0.5, 1.28, 0.035],
      ].map(([x, z, r], i) => (
        <Boulder key={i} pos={[x, 0.005, z]} r={r} seed={i + 40} color="#9EA0A6" />
      ))}
    </group>
  );
}

/** rings spreading where the cascade lands */
function Ripples() {
  const rings = useRef<(Mesh | null)[]>([]);
  const frozen = useMemo(still, []);
  useFrame(({ clock }) => {
    const t = frozen ? 1 : clock.elapsedTime;
    rings.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.45 + i / 3) % 1;
      m.scale.setScalar(0.4 + k * 2.2);
      (m.material as { opacity: number }).opacity = 0.55 * (1 - k);
    });
  });
  return (
    <group position={[CASCADE_X - 0.03, WATER + 0.009, 0.1]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => void (rings.current[i] = m)} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.05, 0.058, 20]} />
          <meshBasicMaterial color="#E6FAFA" transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** the data: glowing cubes riding the cascade into the lake, settling there, now and then going on over the falls */
function Data() {
  const N = 9;
  const cubes = useRef<(Mesh | null)[]>([]);
  const frozen = useMemo(still, []);
  const path = useMemo(() => {
    const pts = cascadePath(0.03);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const fall = STREAM.map(([x, y, z]) => [x, y + 0.025, z] as Vec3);
    const flen = [0];
    for (let i = 1; i < fall.length; i++) flen.push(flen[i - 1] + Math.hypot(fall[i][0] - fall[i - 1][0], fall[i][1] - fall[i - 1][1], fall[i][2] - fall[i - 1][2]));
    return { pts, len, total: len[len.length - 1], fall, flen, ftotal: flen[flen.length - 1] };
  }, []);
  const along = (pts: Vec3[], len: number[], d: number, out: Vec3) => {
    let k = 1;
    while (k < len.length - 1 && len[k] < d) k++;
    const f = Math.min(1, Math.max(0, (d - len[k - 1]) / (len[k] - len[k - 1] || 1)));
    const a = pts[k - 1];
    const b = pts[k];
    out[0] = a[0] + (b[0] - a[0]) * f;
    out[1] = a[1] + (b[1] - a[1]) * f;
    out[2] = a[2] + (b[2] - a[2]) * f;
  };
  const tmp: Vec3 = [0, 0, 0];
  useFrame(({ clock }) => {
    const t = frozen ? 3 : clock.elapsedTime;
    const CYCLE = 9;
    cubes.current.forEach((m, i) => {
      if (!m) return;
      const u = (t + (i * CYCLE) / N) % CYCLE;
      const run = path.total / 0.22; // seconds down the cascade
      const over = i % 3 === 0; // this one goes on, over the falls
      let s = 1;
      if (u < run) {
        along(path.pts, path.len, u * 0.22, tmp);
        s = Math.min(1, u / 0.4);
      } else if (!over) {
        // out across the lake, sinking in as it goes
        const k = Math.min(1, (u - run) / (CYCLE - run));
        const end = path.pts[path.pts.length - 1];
        const a = 2.2 + hash(i * 3.1) * 1.6;
        const r = k * (0.25 + hash(i * 1.7) * 0.15);
        tmp[0] = end[0] - Math.sin(a) * r * 1.2;
        tmp[2] = end[2] + Math.abs(Math.cos(a)) * r;
        tmp[1] = WATER + 0.02 - k * 0.04;
        s = 1 - k * 0.6;
        if (k > 0.85) s *= (1 - k) / 0.15;
      } else {
        // across the lake to the stream, down it and over
        const k = (u - run) / (CYCLE - run);
        const end = path.pts[path.pts.length - 1];
        if (k < 0.45) {
          const q = k / 0.45;
          tmp[0] = end[0] + (STREAM[0][0] - end[0]) * q;
          tmp[2] = end[2] + (STREAM[0][2] - end[2]) * q;
          tmp[1] = WATER + 0.02;
        } else {
          along(path.fall, path.flen, ((k - 0.45) / 0.55) * path.ftotal, tmp);
          s = Math.min(1, (path.ftotal - ((k - 0.45) / 0.55) * path.ftotal) / 0.4);
        }
      }
      m.position.set(tmp[0], tmp[1], tmp[2]);
      m.scale.setScalar(Math.max(0.001, s));
      m.rotation.set(t * 0.9 + i, t * 1.3 + i * 2, 0);
    });
  });
  return (
    <group>
      {Array.from({ length: N }, (_, i) => (
        <mesh key={i} ref={(m) => void (cubes.current[i] = m)}>
          <boxGeometry args={[0.026, 0.026, 0.026]} />
          <meshStandardMaterial color="#E9FFFF" emissive="#7FF2F2" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- the lakehouse ---------------- */

function Lakehouse() {
  const W = 0.64;
  const D = 0.36;
  const HB = 0.27; // back wall
  const HF = 0.37; // front: the roof slants up toward the view
  const posts = [-W / 2, -W / 6, W / 6, W / 2];
  const slope = Math.atan2(HF - HB, D);
  return (
    <group position={[-0.18, UP, -0.78]}>
      {/* the floor, raised a step on timber */}
      <Box size={[W + 0.04, 0.04, D + 0.04]} pos={[0, 0.02, 0]} color={TIMBER_DK} />
      {/* inside: the warm back wall, a sofa, a table, a lamp, shelves */}
      <Box size={[W - 0.02, HB - 0.02, 0.02]} pos={[0, 0.04 + (HB - 0.02) / 2, -D / 2 + 0.02]} color="#F6D7A2" glow={0.9} emissive="#FFC677" />
      <Box size={[0.02, HB, D - 0.04]} pos={[-W / 2 + 0.02, 0.04 + HB / 2, 0]} color="#F3D09A" glow={0.7} emissive="#FFC677" />
      <Box size={[0.2, 0.05, 0.08]} pos={[-0.12, 0.065, -D / 2 + 0.08]} color="#4E5A66" />
      <Box size={[0.2, 0.05, 0.02]} pos={[-0.12, 0.1, -D / 2 + 0.045]} color="#4E5A66" />
      <Box size={[0.09, 0.03, 0.06]} pos={[-0.1, 0.06, 0.0]} color={TIMBER} />
      <Cyl r={0.004} h={0.16} pos={[0.04, 0.12, -D / 2 + 0.07]} color="#2A2A2E" seg={5} />
      <mesh position={[0.04, 0.2, -D / 2 + 0.07]}>
        <coneGeometry args={[0.025, 0.03, 8, 1, true]} />
        <meshStandardMaterial color="#FFE2A8" emissive="#FFD27A" emissiveIntensity={1.4} side={2} />
      </mesh>
      {[0.09, 0.15, 0.21].map((y) => (
        <Box key={y} size={[0.14, 0.008, 0.04]} pos={[0.2, y, -D / 2 + 0.045]} color={TIMBER} />
      ))}
      {/* outside, the back is clad in timber */}
      <Box size={[W, HB + 0.02, 0.012]} pos={[0, 0.04 + (HB + 0.02) / 2, -D / 2 + 0.004]} color={TIMBER} />
      {/* a solid end of timber cladding on the right */}
      <Box size={[0.025, HB + 0.04, D]} pos={[W / 2 - 0.0125, 0.04 + (HB + 0.04) / 2, 0]} color={TIMBER} />
      {/* the glass: front and left, with timber posts and a transom */}
      <mesh position={[0, 0.04 + (HF - 0.04) / 2, D / 2]}>
        <boxGeometry args={[W, HF - 0.04, 0.006]} />
        <meshStandardMaterial color="#CFE6EE" transparent opacity={0.22} roughness={0.05} metalness={0.2} depthWrite={false} />
      </mesh>
      <mesh position={[-W / 2, 0.04 + (HB + HF) / 4, 0]}>
        <boxGeometry args={[0.006, (HB + HF) / 2 - 0.04, D]} />
        <meshStandardMaterial color="#CFE6EE" transparent opacity={0.22} roughness={0.05} metalness={0.2} depthWrite={false} />
      </mesh>
      {posts.map((x) => (
        <Box key={x} size={[0.026, HF, 0.026]} pos={[x, HF / 2 + 0.02, D / 2]} color={TIMBER_DK} />
      ))}
      <Box size={[0.026, HB, 0.026]} pos={[-W / 2, HB / 2 + 0.02, -D / 2]} color={TIMBER_DK} />
      <Box size={[W, 0.02, 0.026]} pos={[0, 0.27, D / 2]} color={TIMBER_DK} />
      {/* the slanted roof: a thick slab, dark, with a timber fascia, overhanging the front */}
      <group position={[0, (HB + HF) / 2 + 0.035, 0.02]} rotation-x={-slope}>
        <Box size={[W + 0.14, 0.035, D + 0.2]} pos={[0, 0, 0]} color="#3A3E44" />
        <Box size={[W + 0.15, 0.022, 0.02]} pos={[0, -0.002, (D + 0.2) / 2]} color={TIMBER} />
        <Box size={[0.02, 0.022, D + 0.2]} pos={[(W + 0.15) / 2, -0.002, 0]} color={TIMBER} />
      </group>
      {/* the stove pipe */}
      <Cyl r={0.014} h={0.16} pos={[0.18, HB + 0.1, -0.08]} color="#26292D" seg={8} metal={0.4} />
      {/* the deck, out to the terrace's edge, its rail on the open sides */}
      <group position={[0.02, 0, D / 2 + 0.13]}>
        <Box size={[W + 0.18, 0.03, 0.26]} pos={[0, 0.015, 0]} color="#B07A50" />
        {Array.from({ length: 7 }, (_, i) => (
          <Box key={i} size={[0.006, 0.002, 0.26]} pos={[-(W + 0.18) / 2 + 0.06 + i * 0.12, 0.031, 0]} color="#8E5F3C" shadow={false} />
        ))}
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[0.012, 0.08, 0.012]} pos={[s * ((W + 0.18) / 2 - 0.006), 0.07, 0.124]} color={TIMBER_DK} />
            <Box size={[0.012, 0.08, 0.012]} pos={[s * ((W + 0.18) / 2 - 0.006), 0.07, -0.1]} color={TIMBER_DK} />
            <Box size={[0.012, 0.012, 0.236]} pos={[s * ((W + 0.18) / 2 - 0.006), 0.11, 0.012]} color={TIMBER} />
          </group>
        ))}
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.28, 0.012, 0.012]} pos={[s * 0.27, 0.11, 0.124]} color={TIMBER} />
        ))}
        {[-0.4, -0.27, -0.14, 0.14, 0.27, 0.4].map((x) => (
          <Box key={x} size={[0.01, 0.08, 0.01]} pos={[x, 0.07, 0.124]} color={TIMBER_DK} />
        ))}
        {/* two chairs and a planter */}
        {[-0.3, -0.18].map((x) => (
          <group key={x} position={[x, 0.03, 0.02]}>
            <Box size={[0.06, 0.02, 0.06]} pos={[0, 0.03, 0]} color="#E8E0D0" />
            <Box size={[0.06, 0.05, 0.012]} pos={[0, 0.06, -0.028]} rot={[-0.25, 0, 0]} color="#E8E0D0" />
          </group>
        ))}
        <Box size={[0.07, 0.05, 0.07]} pos={[0.33, 0.055, -0.06]} color="#3C4248" />
        <mesh position={[0.33, 0.1, -0.06]} castShadow>
          <icosahedronGeometry args={[0.045, 0]} />
          <meshStandardMaterial color="#5C7F3A" flatShading />
        </mesh>
      </group>
      {/* the light falling out through the glass onto the deck */}
      <mesh position={[0, 0.034, D / 2 + 0.12]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[W - 0.06, 0.2]} />
        <meshBasicMaterial color="#FFD9A0" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ---------------- the dock ---------------- */

const DOCK = { x0: -0.72, x1: -0.34, z: 0.5, y: 0.018 };

function Dock() {
  const boat = useRef<Group>(null);
  const sitter = useRef<Group>(null);
  const frozen = useMemo(still, []);
  useFrame(({ clock }) => {
    const t = frozen ? 1 : clock.elapsedTime;
    if (boat.current) {
      boat.current.rotation.z = Math.sin(t * 1.1) * 0.06;
      boat.current.rotation.x = Math.sin(t * 0.8 + 1) * 0.04;
      boat.current.position.y = WATER + 0.008 + Math.sin(t * 1.3) * 0.004;
      boat.current.rotation.y = 0.35 + Math.sin(t * 0.3) * 0.08;
    }
    if (sitter.current) {
      const r = sitter.current.userData.rig ?? (sitter.current.userData.rig = rigOf(sitter.current));
      // looking out across the water
      r.head.rotation.y = Math.sin(t * 0.4) * 0.5;
    }
  });
  const len = DOCK.x1 - DOCK.x0;
  return (
    <group>
      <Box size={[len, 0.016, 0.11]} pos={[(DOCK.x0 + DOCK.x1) / 2, DOCK.y, DOCK.z]} color="#B07A50" />
      {Array.from({ length: 6 }, (_, i) => (
        <Box key={i} size={[0.004, 0.002, 0.11]} pos={[DOCK.x0 + 0.04 + i * 0.06, DOCK.y + 0.009, DOCK.z]} color="#8E5F3C" shadow={false} />
      ))}
      {[DOCK.x0 + 0.12, DOCK.x1 - 0.01].map((x) =>
        [-1, 1].map((s) => <Cyl key={`${x}${s}`} r={0.008} h={0.1} pos={[x, -0.02, DOCK.z + s * 0.05]} color={TIMBER_DK} seg={6} />),
      )}
      {/* the rowboat, tied up alongside */}
      <group ref={boat} position={[-0.42, WATER, 0.66]}>
        <mesh scale={[1, 0.45, 0.42]} castShadow>
          <sphereGeometry args={[0.1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshStandardMaterial color="#F1ECE2" roughness={0.6} flatShading side={2} />
        </mesh>
        <Box size={[0.018, 0.006, 0.07]} pos={[0.02, -0.004, 0]} color="#8E5F3C" />
        <mesh position={[0, 0.002, 0]} rotation-x={-Math.PI / 2} scale={[1, 0.42, 1]}>
          <ringGeometry args={[0.088, 0.1, 18]} />
          <meshStandardMaterial color="#C8553D" side={2} />
        </mesh>
      </group>
      {/* someone at the end of the dock */}
      <group ref={sitter} position={[DOCK.x1 - 0.03, DOCK.y + 0.008 - 0.035 * 0.7, DOCK.z]} rotation-y={Math.PI / 2} scale={0.7}>
        <Person seed={17} pose="sit" coat="#2F4A5E" />
      </group>
    </group>
  );
}

/* ---------------- plants ---------------- */

function Plants() {
  const pines = useMemo(() => {
    const out: { pos: Vec3; s: number }[] = [];
    // a ring round the edge, leaving the front open where the stream runs out
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + hash(i) * 0.12;
      const gap = Math.abs(Math.atan2(Math.sin(a - 0.28), Math.cos(a - 0.28)));
      if (gap < 0.42) continue;
      const r = 1.13 + hash(i * 3.3) * 0.1;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      const up = z < -0.4 && Math.abs(x) < 0.9;
      if (Math.abs(x + 0.66) < 0.12 && z > -0.4 && z < 0.1) continue; // the steps
      out.push({ pos: [x, up ? UP : 0, z], s: 0.42 + hash(i * 1.9) * 0.24 });
    }
    // and a few on the terrace, framing the cabin
    out.push({ pos: [-0.72, UP, -0.66], s: 0.55 }, { pos: [0.6, UP, -0.7], s: 0.6 }, { pos: [0.74, UP, -0.46], s: 0.45 }, { pos: [-0.5, UP, -1.0], s: 0.5 });
    return out;
  }, []);
  return (
    <group>
      {pines.map((p, i) => (
        <TieredPine key={i} pos={p.pos} s={p.s} seed={i * 7 + 3} />
      ))}
      {[
        [-0.95, 0.25, 0.07],
        [0.86, 0.12, 0.08],
        [0.62, 0.74, 0.06],
        [-0.48, 0.92, 0.07],
        [0.55, -0.42, 0.05],
      ].map(([x, z, r], i) => (
        <Boulder key={i} pos={[x, 0.02, z]} r={r} seed={i + 10} color="#9A9CA2" />
      ))}
      {[
        [-0.82, -0.1],
        [0.72, -0.1],
        [-0.3, 0.9],
        [0.74, 0.42],
        [0.52, -0.08],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[(hash(i * 3 + k) - 0.5) * 0.07, 0.025, (hash(i * 5 + k) - 0.5) * 0.07]} castShadow>
              <icosahedronGeometry args={[0.032 + hash(i + k) * 0.014, 0]} />
              <meshStandardMaterial color={k % 2 ? '#62833B' : '#729445'} roughness={0.9} flatShading />
            </mesh>
          ))}
        </group>
      ))}
      {/* reeds at the pool's edge */}
      {Array.from({ length: 9 }, (_, i) => {
        const x = -0.62 + (i % 3) * 0.03 + hash(i) * 0.02;
        const z = 0.12 + Math.floor(i / 3) * 0.04;
        return <Cyl key={i} r={0.003} h={0.06 + hash(i * 2) * 0.04} pos={[x, 0.03, z]} color="#7C8A3E" seg={4} />;
      })}
    </group>
  );
}

/** lanterns: by the steps and at the dock */
function Lanterns() {
  const spots: Vec3[] = [
    [-0.56, 0, 0.02],
    [-0.74, 0, 0.44],
    [-0.5, UP, -0.4],
  ];
  return (
    <group>
      {spots.map((p, i) => (
        <group key={i} position={p}>
          <Box size={[0.012, 0.1, 0.012]} pos={[0, 0.05, 0]} color={TIMBER_DK} />
          <Box size={[0.026, 0.03, 0.026]} pos={[0, 0.112, 0]} color="#FFE2A8" glow={1.6} emissive="#FFC677" shadow={false} />
          <Box size={[0.034, 0.008, 0.034]} pos={[0, 0.13, 0]} color="#2E3135" />
        </group>
      ))}
    </group>
  );
}

export function KalshiIsland() {
  return (
    <group rotation-y={Math.PI / 4}>
      <IslandBody />
      <Dynamic><Pool /></Dynamic>
      <Dynamic><RunningWater /></Dynamic>
      <Dynamic><Ripples /></Dynamic>
      <Dynamic><Data /></Dynamic>
      <Lakehouse />
      <Dynamic><Dock /></Dynamic>
      <Plants />
      <Lanterns />
    </group>
  );
}
