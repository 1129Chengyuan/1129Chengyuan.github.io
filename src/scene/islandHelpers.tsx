import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, Object3D, Plane, Shape, ShapeUtils, ExtrudeGeometry, Vector2, Vector3, type Group, type Material, type MeshStandardMaterial, type Texture } from 'three';
import { createGlowTexture, createSignTexture, hash } from './textures';

/*
 * The shared low-poly language every island is built from: irregular faceted
 * mounds (never flat slabs), faceted boulders, tiered pines and blobby
 * deciduous trees, post lanterns with a ground glow, windows recessed inside
 * real trim frames, gable roofs with thick eaves and ribs, slatted decks with
 * railings. Everything is flat shaded. y = 0 is the top of an island's cap;
 * an island's front (toward the default camera) is the +x/+z diagonal.
 */

export type Vec3 = [number, number, number];
export type Pt = [number, number]; // x, z

/** The island's front: angle a where x = sin a, z = cos a points at the camera. */
export const FRONT = Math.PI / 4;

/* ---------------- primitives ---------------- */

export function Box({ size, pos, color, rot, rough = 0.8, metal = 0, glow = 0, emissive, transparent, opacity, shadow = true }: { size: Vec3; pos: Vec3; color: string; rot?: Vec3; rough?: number; metal?: number; glow?: number; emissive?: string; transparent?: boolean; opacity?: number; shadow?: boolean }) {
  return (
    <mesh position={pos} rotation={rot} castShadow={shadow && !transparent} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive ?? color} emissiveIntensity={glow} transparent={transparent} opacity={opacity ?? 1} flatShading />
    </mesh>
  );
}

export function Cyl({ r, rb, h, pos, color, seg = 10, rot, rough = 0.75, metal = 0, glow = 0, emissive, transparent, opacity }: { r: number; rb?: number; h: number; pos: Vec3; color: string; seg?: number; rot?: Vec3; rough?: number; metal?: number; glow?: number; emissive?: string; transparent?: boolean; opacity?: number }) {
  return (
    <mesh position={pos} rotation={rot} castShadow={!transparent} receiveShadow>
      <cylinderGeometry args={[r, rb ?? r, h, seg]} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive ?? color} emissiveIntensity={glow} transparent={transparent} opacity={opacity ?? 1} flatShading />
    </mesh>
  );
}

/** Many identical-material boxes as one instanced mesh (slats, ribs, posts). */
export function BoxInstances({ items, color, rough = 0.8, metal = 0, glow = 0, emissive, shadow = true }: { items: { pos: Vec3; size: Vec3; rot?: Vec3 }[]; color: string; rough?: number; metal?: number; glow?: number; emissive?: string; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.pos);
      o.rotation.set(...(it.rot ?? [0, 0, 0]));
      o.scale.set(...it.size);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={shadow} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive ?? color} emissiveIntensity={glow} flatShading />
    </instancedMesh>
  );
}

/** Dispose a memoised geometry when it is replaced or unmounted. */
export function useDisposable<T extends { dispose: () => void }>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(make, deps);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}

/* ---------------- faceted mounds ---------------- */

/** A smooth, deterministic radial wobble in [-1, 1] for angle a. */
export function radialJitter(a: number, seed: number) {
  return 0.55 * Math.sin(3 * a + seed) + 0.3 * Math.sin(5 * a + seed * 1.7 + 1) + 0.15 * Math.sin(7 * a + seed * 2.3 + 2);
}

/**
 * An island rim: `segs` points per full turn at radius R ± `jitter`. A partial
 * arc (a0..a1) gets the centre point added, making a wedge. Because the wobble
 * depends only on the angle, wedges and full rings of the same seed line up.
 */
export function rim(R: number, seed: number, a0 = 0, a1 = Math.PI * 2, segs = 11, jitter = 0.14): Pt[] {
  const full = a1 - a0 >= Math.PI * 2 - 1e-6;
  const n = full ? segs : Math.max(2, Math.round((segs * (a1 - a0)) / (Math.PI * 2)));
  const pts: Pt[] = [];
  for (let i = 0; i < (full ? n : n + 1); i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const r = R + jitter * radialJitter(a, seed);
    pts.push([r * Math.sin(a), r * Math.cos(a)]);
  }
  if (!full) pts.push([0, 0]);
  return pts;
}

/** Points along an arc only (no centre), for building ring segments. */
export function arc(R: number, seed: number, a0: number, a1: number, n: number, jitter = 0.14): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    const r = R + jitter * radialJitter(a, seed);
    return [r * Math.sin(a), r * Math.cos(a)] as Pt;
  });
}

const area = (p: Pt[]) => p.reduce((s, [x, z], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0);

/**
 * A closed, flat-shaded solid from an outline (with optional holes): top at
 * y1, bottom at y0 shrunk toward the axis by `bottomScale` (a taper).
 */
export function prismGeometry(outline: Pt[], y0: number, y1: number, bottomScale = 1, holes: Pt[][] = []): BufferGeometry {
  const outer = area(outline) > 0 ? outline : [...outline].reverse();
  const hs = holes.map((h) => (area(h) < 0 ? h : [...h].reverse()));
  const pos: number[] = [];
  const tri = (a: Vec3, b: Vec3, c: Vec3) => pos.push(...a, ...b, ...c);
  const top = (p: Pt): Vec3 => [p[0], y1, p[1]];
  const bot = (p: Pt): Vec3 => [p[0] * bottomScale, y0, p[1] * bottomScale];
  // sides (winding chosen so normals face out of the solid)
  for (const loop of [outer, ...hs]) {
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i];
      const q = loop[(i + 1) % loop.length];
      tri(top(p), top(q), bot(q));
      tri(top(p), bot(q), bot(p));
    }
  }
  // caps
  const all = [outer, ...hs].flat();
  const faces = ShapeUtils.triangulateShape(
    outer.map(([x, z]) => new Vector2(x, z)),
    hs.map((h) => h.map(([x, z]) => new Vector2(x, z))),
  );
  for (const [a, b, c] of faces) {
    const [pa, pb, pc] = [all[a], all[b], all[c]];
    // top must face +y: in (x, z) that is a clockwise triangle
    const cross = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
    if (cross > 0) {
      tri(top(pa), top(pc), top(pb));
      tri(bot(pa), bot(pb), bot(pc));
    } else {
      tri(top(pa), top(pb), top(pc));
      tri(bot(pa), bot(pc), bot(pb));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function Prism({ outline, y0, y1, bottomScale = 1, holes, color, rough = 0.9, transparent, opacity, glow = 0, emissive, shadow = true }: { outline: Pt[]; y0: number; y1: number; bottomScale?: number; holes?: Pt[][]; color: string; rough?: number; transparent?: boolean; opacity?: number; glow?: number; emissive?: string; shadow?: boolean }) {
  const g = useDisposable(() => prismGeometry(outline, y0, y1, bottomScale, holes ?? []), [outline, y0, y1, bottomScale, holes]);
  return (
    <mesh geometry={g} castShadow={shadow && !transparent} receiveShadow renderOrder={transparent ? 2 : 0}>
      <meshStandardMaterial color={color} roughness={rough} flatShading transparent={transparent} opacity={opacity ?? 1} depthWrite={!transparent} emissive={emissive ?? color} emissiveIntensity={glow} />
    </mesh>
  );
}

export const ISLAND = { R: 1.95, cap: 0.14, skirt: 0.65, taper: 0.72 };

/**
 * The standard island: an overhanging cap (turf, stone or concrete) on a
 * skirt of earth or rock that tapers toward the bottom, with faceted boulders
 * peeking out of its flank.
 */
export function IslandBase({ seed, skirt, cap, R = ISLAND.R, skirtH = ISLAND.skirt, rocks = 4, rockColor = '#7F8691' }: { seed: number; skirt: string; cap: string; R?: number; skirtH?: number; rocks?: number; rockColor?: string }) {
  const capRim = useMemo(() => rim(R + 0.06, seed), [R, seed]);
  const skirtRim = useMemo(() => rim(R, seed), [R, seed]);
  return (
    <group>
      <Prism outline={capRim} y0={-ISLAND.cap} y1={0} color={cap} />
      <Prism outline={skirtRim} y0={-ISLAND.cap - skirtH} y1={-ISLAND.cap} bottomScale={ISLAND.taper} color={skirt} />
      <FlankRocks seed={seed} R={R} skirtH={skirtH} n={rocks} color={rockColor} />
    </group>
  );
}

/** Boulders embedded in the skirt's flank, spread around the island. */
export function FlankRocks({ seed, R, skirtH, n, color, from = 0, span = Math.PI * 2 }: { seed: number; R: number; skirtH: number; n: number; color: string; from?: number; span?: number }) {
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const a = from + (span * (i + 0.3 + hash(seed + i) * 0.4)) / n;
        const t = 0.35 + hash(seed * 3 + i) * 0.4; // how far down the skirt
        const y = -ISLAND.cap - skirtH * t;
        const r = (R + 0.14 * radialJitter(a, seed)) * (1 - (1 - ISLAND.taper) * t) * 0.97;
        return <Boulder key={i} pos={[Math.sin(a) * r, y, Math.cos(a) * r]} r={0.18 + hash(seed + i * 7) * 0.1} seed={seed * 10 + i} color={color} />;
      })}
    </group>
  );
}

/* ---------------- rocks and plants ---------------- */

export function Boulder({ pos, r, seed, color = '#8F959C', squash = 0.8 }: { pos: Vec3; r: number; seed: number; color?: string; squash?: number }) {
  const g = useDisposable(() => {
    const geo = new IcosahedronGeometry(r, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (hash(seed * 13 + Math.round(p.getX(i) * 97) + Math.round(p.getY(i) * 57) * 3 + Math.round(p.getZ(i) * 31) * 7) - 0.5) * 0.35;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    return geo;
  }, [r, seed, squash]);
  return (
    <mesh geometry={g} position={pos} rotation={[0, seed, 0]} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.9} flatShading />
    </mesh>
  );
}

const PINE_GREENS = ['#5E8C4A', '#709B52', '#4D783D'];

/** Three stacked, slightly twisted cone tiers on a sturdy trunk. */
export function TieredPine({ pos, s = 1, seed = 1 }: { pos: Vec3; s?: number; seed?: number }) {
  const tiers = [
    { y: 0.16, r: 0.24, h: 0.32 },
    { y: 0.36, r: 0.18, h: 0.28 },
    { y: 0.54, r: 0.11, h: 0.24 },
  ];
  const tone = Math.floor(hash(seed) * 3);
  return (
    <group position={pos} scale={s} rotation={[0, hash(seed * 2) * 6, 0]}>
      <Cyl r={0.03} rb={0.045} h={0.2} pos={[0, 0.1, 0]} color="#5A3E2B" seg={6} />
      {tiers.map((t, i) => (
        <mesh key={i} position={[0, t.y + t.h / 2, 0]} rotation={[0, i * 0.45, 0]} castShadow receiveShadow>
          <coneGeometry args={[t.r, t.h, 7]} />
          <meshStandardMaterial color={PINE_GREENS[(tone + i) % 3]} roughness={0.85} flatShading />
        </mesh>
      ))}
    </group>
  );
}

const LEAF = ['#6E9E48', '#7DAF55', '#5C8F3F', '#86B35C'];

/** Three or four overlapping faceted blobs on a slightly leaning trunk. */
export function DeciduousTree({ pos, s = 1, seed = 1 }: { pos: Vec3; s?: number; seed?: number }) {
  const blobs = useMemo(() => {
    const n = 3 + Math.floor(hash(seed * 5) * 2);
    return Array.from({ length: n }, (_, i) => ({
      x: (hash(seed + i * 3) - 0.5) * 0.16,
      z: (hash(seed + i * 5) - 0.5) * 0.16,
      y: 0.32 + (hash(seed + i * 7) - 0.3) * 0.12,
      r: 0.12 + hash(seed + i * 11) * 0.05,
    }));
  }, [seed]);
  const lean = (hash(seed * 9) - 0.5) * 0.25;
  return (
    <group position={pos} scale={s} rotation={[0, hash(seed) * 6, 0]}>
      <group rotation={[0, 0, lean]}>
        <Cyl r={0.022} rb={0.035} h={0.3} pos={[0, 0.15, 0]} color="#5A3E2B" seg={6} />
        {blobs.map((b, i) => (
          <mesh key={i} position={[b.x, b.y, b.z]} rotation={[i, i * 0.7, 0]} castShadow receiveShadow>
            <icosahedronGeometry args={[b.r, 0]} />
            <meshStandardMaterial color={LEAF[(i + Math.floor(hash(seed) * 4)) % 4]} roughness={0.85} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Wood post with a glowing amber lantern cap and a soft additive glow on the ground. */
export function PostLantern({ pos }: { pos: Vec3 }) {
  const glow = createGlowTexture();
  return (
    <group position={pos}>
      <Cyl r={0.018} rb={0.026} h={0.42} pos={[0, 0.21, 0]} color="#4A3426" seg={6} />
      <Box size={[0.07, 0.012, 0.07]} pos={[0, 0.426, 0]} color="#2E2A28" />
      <mesh position={[0, 0.47, 0]}>
        <boxGeometry args={[0.055, 0.07, 0.055]} />
        <meshStandardMaterial color="#FFD166" emissive="#FFD166" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.528, 0]} castShadow>
        <coneGeometry args={[0.055, 0.05, 4]} />
        <meshStandardMaterial color="#2E2A28" flatShading />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[0.7, 0.7]} />
        <meshBasicMaterial map={glow} color="#FFB347" transparent opacity={0.5} blending={2} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------------- architecture ---------------- */

/**
 * A window or door recessed inside a protruding trim frame: lintel, sill,
 * jambs, cross mullions, and a glowing pane set back behind them. Local +z is
 * out of the wall; `pos` is the centre of the opening on the wall face.
 */
export function FramedWindow({ w, h, pos, rot, frame = '#F5F1E8', pane = '#FFB347', glow = 1.35, door = false, mullions = true, t = 0.028 }: { w: number; h: number; pos: Vec3; rot?: Vec3; frame?: string; pane?: string; glow?: number; door?: boolean; mullions?: boolean; t?: number }) {
  const out = 0.03;
  return (
    <group position={pos} rotation={rot}>
      {/* dark reveal, then the glowing pane set back inside it */}
      <Box size={[w, h, 0.006]} pos={[0, 0, 0.003]} color="#1C1A1F" shadow={false} />
      <mesh position={[0, 0, 0.008]}>
        <planeGeometry args={[w * 0.94, h * 0.94]} />
        <meshStandardMaterial color={pane} emissive={pane} emissiveIntensity={glow} roughness={0.4} />
      </mesh>
      <Box size={[w + t * 2.4, t * 1.2, out]} pos={[0, h / 2 + t * 0.6, out / 2]} color={frame} />
      {!door && <Box size={[w + t * 3.2, t, out * 1.6]} pos={[0, -h / 2 - t / 2, out * 0.8]} color={frame} />}
      <Box size={[t, h, out]} pos={[-w / 2 - t / 2, 0, out / 2]} color={frame} />
      <Box size={[t, h, out]} pos={[w / 2 + t / 2, 0, out / 2]} color={frame} />
      {mullions && !door && (
        <>
          <Box size={[t * 0.55, h, out * 0.6]} pos={[0, 0, out * 0.3]} color={frame} shadow={false} />
          <Box size={[w, t * 0.55, out * 0.6]} pos={[0, h * 0.08, out * 0.3]} color={frame} shadow={false} />
        </>
      )}
      {door && <Box size={[t * 0.5, h, out * 0.5]} pos={[0, 0, out * 0.25]} color={frame} shadow={false} />}
    </group>
  );
}

/** Extruded flat polygon in the xy plane, centred on z, `depth` thick. */
export function useShape(points: [number, number][], depth: number) {
  return useDisposable(() => {
    const s = new Shape();
    points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return g;
  }, [JSON.stringify(points), depth]);
}

/**
 * A gable roof with its ridge along x, sitting on a w × d wall top at y = 0:
 * gable infill, thick overhanging roof planes with shingle ribs, fascia, and
 * a ridge cap beam.
 */
export function GableRoof({ w, d, rise, color, rib, trim, gableColor, eave = 0.12, overhang = 0.1, thick = 0.06, ribs = 4 }: { w: number; d: number; rise: number; color: string; rib: string; trim: string; gableColor: string; eave?: number; overhang?: number; thick?: number; ribs?: number }) {
  const gable = useShape(
    [
      [-d / 2, 0],
      [d / 2, 0],
      [0, rise],
    ],
    w,
  );
  const ang = Math.atan2(rise, d / 2);
  const slope = Math.hypot(rise, d / 2) + eave;
  const L = w + overhang * 2;
  return (
    <group>
      <mesh geometry={gable} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={gableColor} roughness={0.85} flatShading />
      </mesh>
      {[1, -1].map((side) => (
        <group key={side} position={[0, rise, 0]} rotation={[side * ang, 0, 0]}>
          <Box size={[L, thick, slope]} pos={[0, thick / 2 - 0.01, (side * slope) / 2]} color={color} rough={0.75} />
          {Array.from({ length: ribs }, (_, i) => (
            <Box key={i} size={[L + 0.006, thick * 0.4, 0.028]} pos={[0, thick + 0.002, side * (0.06 + (i * (slope - 0.1)) / Math.max(1, ribs - 1))]} color={rib} shadow={false} />
          ))}
          <Box size={[L + 0.01, thick * 1.5, 0.03]} pos={[0, thick * 0.2, side * slope]} color={trim} />
        </group>
      ))}
      <Box size={[L + 0.04, 0.07, 0.07]} pos={[0, rise + thick * 0.5, 0]} rot={[Math.PI / 4, 0, 0]} color={trim} />
    </group>
  );
}

/**
 * A slatted deck (boards along x) at height `h`, with corner posts to y = 0
 * and railings on the requested sides ('n' = -z, 's' = +z, 'e' = +x, 'w' = -x).
 */
export function Deck({ w, d, h, rails = ['s', 'e'], wood = '#B07A50', post = '#6B4430', gapAt }: { w: number; d: number; h: number; rails?: ('n' | 's' | 'e' | 'w')[]; wood?: string; post?: string; gapAt?: { side: 's' | 'e'; from: number; to: number } }) {
  const slats = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    const n = Math.max(2, Math.round(d / 0.085));
    const pitch = d / n;
    for (let i = 0; i < n; i++) out.push({ pos: [0, h + 0.015, -d / 2 + pitch * (i + 0.5)], size: [w, 0.03, pitch - 0.014] });
    return out;
  }, [w, d, h]);
  const rail = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    const y = h + 0.03;
    const side = (s: 'n' | 's' | 'e' | 'w') => {
      const alongX = s === 'n' || s === 's';
      const len = alongX ? w : d;
      const c = s === 'n' ? -d / 2 : s === 's' ? d / 2 : s === 'e' ? w / 2 : -w / 2;
      const segs: [number, number][] = [];
      if (gapAt && gapAt.side === s) segs.push([-len / 2, gapAt.from], [gapAt.to, len / 2]);
      else segs.push([-len / 2, len / 2]);
      for (const [a, b] of segs) {
        if (b - a < 0.02) continue;
        const n = Math.max(1, Math.round((b - a) / 0.12));
        for (let k = 0; k <= n; k++) {
          const t = a + ((b - a) * k) / n;
          out.push({ pos: alongX ? [t, y + 0.07, c] : [c, y + 0.07, t], size: [0.022, 0.14, 0.022] });
        }
        const m = (a + b) / 2;
        for (const [yy, th] of [
          [y + 0.145, 0.022],
          [y + 0.075, 0.014],
        ] as [number, number][])
          out.push({ pos: alongX ? [m, yy, c] : [c, yy, m], size: alongX ? [b - a + 0.02, th, 0.026] : [0.026, th, b - a + 0.02] });
      }
    };
    rails.forEach(side);
    return out;
  }, [w, d, h, rails, gapAt]);
  return (
    <group>
      {[
        [-w / 2 + 0.03, -d / 2 + 0.03],
        [w / 2 - 0.03, -d / 2 + 0.03],
        [-w / 2 + 0.03, d / 2 - 0.03],
        [w / 2 - 0.03, d / 2 - 0.03],
      ].map(([x, z], i) => (
        <Box key={i} size={[0.05, h, 0.05]} pos={[x, h / 2, z]} color={post} />
      ))}
      <BoxInstances items={slats} color={wood} />
      <BoxInstances items={rail} color={post} />
    </group>
  );
}

/** A textured plaque on a thin plate, facing +z. */
export function Sign({ text, bg, fg, w, h, pos, rot, glow = 0.35 }: { text: string; bg: string; fg: string; w: number; h: number; pos: Vec3; rot?: Vec3; glow?: number }) {
  const map: Texture = createSignTexture(text, bg, fg);
  return (
    <group position={pos} rotation={rot}>
      <Box size={[w + 0.02, h + 0.02, 0.014]} pos={[0, 0, 0]} color={bg} />
      <mesh position={[0, 0, 0.0075]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={map} emissiveMap={map} emissive="#FFFFFF" emissiveIntensity={glow} roughness={0.5} />
      </mesh>
    </group>
  );
}

/** A small wooden bench facing +z. */
export function Bench({ pos, rot = 0 }: { pos: Vec3; rot?: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Box size={[0.2, 0.016, 0.06]} pos={[0, 0.05, 0]} color="#8A5A3B" />
      <Box size={[0.2, 0.05, 0.014]} pos={[0, 0.085, -0.03]} color="#8A5A3B" />
      <Box size={[0.014, 0.05, 0.05]} pos={[-0.085, 0.025, 0]} color="#3A3530" />
      <Box size={[0.014, 0.05, 0.05]} pos={[0.085, 0.025, 0]} color="#3A3530" />
    </group>
  );
}

/* ---------------- invisible walls ---------------- */

/**
 * Invisible walls: two clipping planes across an axis at ±end of a frame
 * group, kept in world space (the island bobs and turns), applied to every
 * material under a root. Whatever moves through them (cars, trains, planes)
 * is cut off cleanly at the wall instead of popping in or out of sight. Call
 * `clip(root)` once it mounts and `follow(frame)` every frame.
 */
export function useClipWalls(axis: 'x' | 'z', end: number) {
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
      mats.forEach((mt) => {
        mt.clippingPlanes = world;
        mt.clipShadows = true; // so a hidden car casts no shadow either
        mt.side = DoubleSide; // the cut face shows the car's insides, so it reads solid, not hollow
        mt.needsUpdate = true;
      });
    });
  };
  const follow = (frame: Group | null) => {
    if (!frame) return;
    local.forEach((p, i) => world[i].copy(p).applyMatrix4(frame.matrixWorld));
  };
  return { clip, follow };
}

/* ---------------- clean model bases ---------------- */

/** a rectangle with its corners cut, as points (x, z) */
export function chamferRect(x0: number, x1: number, z0: number, z1: number, c: number): Pt[] {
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

/** one band of a plinth, top down: height, inset from the outline, colour, whether it glows, taper at its foot */
export type Tier = [number, number, string, boolean, number];

/**
 * A clean model base: bands stacked downward from y = 0, each a prism of
 * `outline(inset)`: a turf or paving top, painted sides, a glowing accent
 * line, a dark foot.
 */
export function Plinth({ outline, tiers }: { outline: (inset: number) => Pt[]; tiers: Tier[] }) {
  const list = useDisposable(() => {
    let y = 0;
    const out = tiers.map(([h, inset, color, glow, foot]) => {
      const geo = prismGeometry(outline(inset), y - h, y, foot);
      y -= h;
      return { geo, color, glow };
    });
    return { out, dispose: () => out.forEach((t) => t.geo.dispose()) };
  }, [outline, tiers]);
  return (
    <group>
      {list.out.map((t, i) => (
        <mesh key={i} geometry={t.geo} castShadow={!t.glow} receiveShadow>
          <meshStandardMaterial color={t.color} roughness={0.85} emissive={t.color} emissiveIntensity={t.glow ? 1.1 : 0} toneMapped={!t.glow} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- floating islands ---------------- */

/**
 * The underside of a floating island: from `outline` at y = 0, rings of
 * jagged rock step down and in to a few hanging points, faceted and coloured
 * in bands (earth just under the turf, then darker earth, then grey rock).
 * `depth` is how far the main point hangs.
 */
export function rockUndersideGeometry(outline: Pt[], depth: number, seed: number, colors = ['#8A5A3C', '#6E4630', '#7C7F86', '#61656D']): BufferGeometry {
  const rings = 7;
  const n = outline.length;
  const cx = outline.reduce((s, p) => s + p[0], 0) / n;
  const cz = outline.reduce((s, p) => s + p[1], 0) / n;
  // each ring: points shrunk toward the centre with jitter, and lower
  const ring: Vec3[][] = [];
  for (let k = 0; k <= rings; k++) {
    const t = k / rings;
    const row: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = outline[i];
      const j = hash(seed * 7.3 + i * 3.1 + k * 11.7) - 0.5;
      const shrink = k === 0 ? 1 : Math.max(0.04, (1 - t) ** 1.25 * (1 + j * 0.35));
      const y = k === 0 ? 0 : -depth * (0.12 + 0.88 * t ** 0.85) * (1 + (hash(seed + i * 5.7 + k * 2.3) - 0.5) * 0.3);
      row.push([cx + (x - cx) * shrink, y, cz + (z - cz) * shrink]);
    }
    ring.push(row);
  }
  const tip: Vec3 = [cx + (hash(seed * 2.1) - 0.5) * 0.2, -depth * 1.12, cz + (hash(seed * 3.3) - 0.5) * 0.2];
  const pos: number[] = [];
  const col: number[] = [];
  const cols = colors.map((c) => new Color(c));
  const shade = (y: number, i: number) => {
    const t = -y / depth;
    const c = cols[t < 0.14 ? 0 : t < 0.38 ? 1 : t < 0.7 ? 2 : 3].clone();
    return c.multiplyScalar(0.92 + hash(seed + i * 1.7) * 0.16);
  };
  let face = 0;
  const tri = (a: Vec3, b: Vec3, c: Vec3) => {
    pos.push(...a, ...b, ...c);
    const k = shade((a[1] + b[1] + c[1]) / 3, face++);
    for (let q = 0; q < 3; q++) col.push(k.r, k.g, k.b);
  };
  for (let k = 0; k < rings; k++)
    for (let i = 0; i < n; i++) {
      const a = ring[k][i];
      const b = ring[k][(i + 1) % n];
      const c = ring[k + 1][(i + 1) % n];
      const d = ring[k + 1][i];
      tri(a, b, c);
      tri(a, c, d);
    }
  for (let i = 0; i < n; i++) tri(ring[rings][i], ring[rings][(i + 1) % n], tip);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  // wound either way depending on the outline: make every face point outward (down and out)
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  let out = 0;
  for (let i = 0; i < nrm.count; i += 3) out += nrm.getY(i);
  if (out > 0) {
    for (let i = 0; i < pos.length; i += 9) for (let q = 0; q < 3; q++) [pos[i + 3 + q], pos[i + 6 + q]] = [pos[i + 6 + q], pos[i + 3 + q]];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  return g;
}

/** a jagged rock underside, with a few stalactite points hanging from it */
export function RockUnderside({ outline, depth, seed, colors, hangers = 3 }: { outline: Pt[]; depth: number; seed: number; colors?: string[]; hangers?: number }) {
  const g = useDisposable(() => rockUndersideGeometry(outline, depth, seed, colors), [outline, depth, seed, colors]);
  const drops = useMemo(() => {
    const n = outline.length;
    const cx = outline.reduce((s, p) => s + p[0], 0) / n;
    const cz = outline.reduce((s, p) => s + p[1], 0) / n;
    return Array.from({ length: hangers }, (_, i) => {
      const [x, z] = outline[Math.floor(hash(seed * 4.7 + i * 9.1) * n)];
      const k = 0.45 + hash(seed + i * 3.9) * 0.2;
      return { x: cx + (x - cx) * k, z: cz + (z - cz) * k, h: depth * (0.35 + hash(seed * 1.3 + i) * 0.3), r: 0.1 + hash(seed + i * 7.3) * 0.08, y: -depth * (0.42 + hash(seed * 5.1 + i) * 0.15) };
    });
  }, [outline, depth, seed, hangers]);
  return (
    <group>
      <mesh geometry={g} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} flatShading />
      </mesh>
      {drops.map((d, i) => (
        <mesh key={i} position={[d.x, d.y - d.h / 2, d.z]} rotation={[Math.PI, i * 1.3, 0]} castShadow>
          <coneGeometry args={[d.r, d.h, 5]} />
          <meshStandardMaterial color={i % 2 ? '#686C74' : '#5B5F67'} roughness={0.95} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- flowing ribbons ---------------- */

/**
 * A ribbon `width` wide along a 3D polyline: flat on the ground where the
 * line runs level, folding over edges and down cliff faces where it drops
 * (its width keeps the last level direction's side). u runs along the length
 * (in units / `uLen`), v across, so a scrolling texture runs along it. With
 * `fade`, an RGBA colour attribute fades it out over its last `fade` units.
 */
export function flowRibbonGeometry(points: Vec3[], width: number, uLen = 0.35, fade = 0): BufferGeometry {
  const dense: Vec3[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.02));
    for (let k = i ? 1 : 0; k <= n; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
  }
  const len: number[] = [0];
  for (let i = 1; i < dense.length; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1], dense[i][2] - dense[i - 1][2]));
  const total = len[len.length - 1];
  let side: Vec3 = [1, 0, 0];
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const rows = dense.map((p, i) => {
    const a = dense[Math.max(0, i - 1)];
    const b = dense[Math.min(dense.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const tz = b[2] - a[2];
    const h = Math.hypot(tx, tz);
    const t3 = Math.hypot(tx, b[1] - a[1], tz) || 1;
    if (h / t3 > 0.35) side = [-tz / h, 0, tx / h];
    const w = width / 2;
    return [
      [p[0] + side[0] * w, p[1], p[2] + side[2] * w],
      [p[0] - side[0] * w, p[1], p[2] - side[2] * w],
    ] as [Vec3, Vec3];
  });
  for (let i = 0; i < dense.length - 1; i++) {
    const [l0, r0] = rows[i];
    const [l1, r1] = rows[i + 1];
    const u0 = len[i] / uLen;
    const u1 = len[i + 1] / uLen;
    pos.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1);
    uv.push(u0, 1, u0, 0, u1, 1, u0, 0, u1, 0, u1, 1);
    const a0 = fade ? Math.min(1, Math.max(0, (total - len[i]) / fade)) : 1;
    const a1 = fade ? Math.min(1, Math.max(0, (total - len[i + 1]) / fade)) : 1;
    for (const a of [a0, a0, a1, a0, a1, a1]) col.push(1, 1, 1, a);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.computeVertexNormals();
  return g;
}


/* ---------------- static merging ---------------- */

/* the material settings that must match for meshes to share one draw */
const MAT_KEYS = ['color', 'emissive', 'emissiveIntensity', 'roughness', 'metalness', 'map', 'emissiveMap', 'alphaMap', 'opacity', 'side', 'flatShading', 'vertexColors', 'toneMapped', 'depthWrite', 'depthTest', 'alphaTest', 'blending', 'envMapIntensity', 'wireframe', 'clippingPlanes'] as const;

const ids = new WeakMap<object, number>();
let nextId = 1;
const idOf = (o: object) => {
  if (!ids.has(o)) ids.set(o, nextId++);
  return ids.get(o)!;
};

function matKey(m: Material): string {
  const r = m as unknown as Record<string, unknown>;
  return (
    m.type +
    MAT_KEYS.map((k) => {
      const v = r[k];
      if (v === undefined || v === null) return '';
      if (v instanceof Color) return v.getHexString();
      if (typeof v === 'object') return 'uuid' in (v as object) ? (v as { uuid: string }).uuid : idOf(v as object);
      return String(v);
    }).join('|')
  );
}

/* layer 31: a merged mesh's sources stay in the scene, but no camera (shadow cameras included) draws them */
const HIDDEN = 31;

/** a mesh's geometry made ready to merge: unindexed, only the attributes its material uses, carried by `m` */
function mergeable(mesh: Mesh, m: Matrix4): { key: string; geo: BufferGeometry } | null {
  if (!mesh.isMesh || (mesh as InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return null;
  const mat = mesh.material as Material;
  const geo = mesh.geometry;
  if (mat.transparent || !geo.getAttribute('position') || Object.keys(geo.morphAttributes).length) return null;
  const r = mat as unknown as Record<string, unknown>;
  const needUv = !!(r.map || r.emissiveMap || r.alphaMap);
  if (needUv && !geo.getAttribute('uv')) return null;
  const color = geo.getAttribute('color');
  const vc = !!mat.vertexColors && !!color;
  const key = `${matKey(mat)}#${mesh.castShadow}${mesh.receiveShadow}${mesh.renderOrder}#${needUv}#${vc ? color.itemSize : 0}`;
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (!(name === 'position' || name === 'normal' || (name === 'uv' && needUv) || (name === 'color' && vc))) g.deleteAttribute(name);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.clearGroups();
  g.applyMatrix4(m);
  // a mirrored mesh: flip its triangles back, as three does when drawing it
  if (m.determinant() < 0)
    for (const a of Object.values(g.attributes) as BufferAttribute[]) {
      const n = a.itemSize;
      const arr = a.array as Float32Array;
      for (let t = 0; t + 3 * n <= arr.length; t += 3 * n)
        for (let c = 0; c < n; c++) [arr[t + n + c], arr[t + 2 * n + c]] = [arr[t + 2 * n + c], arr[t + n + c]];
    }
  return { key, geo: g };
}

interface Bucket {
  parent: Object3D;
  sources: Mesh[];
  masks: number[];
  merged: Mesh;
}

function bake(parent: Object3D, sources: Mesh[], geos: BufferGeometry[]): Bucket | null {
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) geos.forEach((g) => g.dispose());
  if (!merged) return null;
  const first = sources[0];
  const mat = (first.material as Material).clone();
  // keep following the invisible walls' planes, which move every frame
  mat.clippingPlanes = (first.material as Material).clippingPlanes;
  const out = new Mesh(merged, mat);
  out.castShadow = first.castShadow;
  out.receiveShadow = first.receiveShadow;
  out.renderOrder = first.renderOrder;
  out.userData.merged = true;
  parent.add(out);
  const masks = sources.map((s) => s.layers.mask);
  sources.forEach((s) => s.layers.set(HIDDEN));
  return { parent, sources, masks, merged: out };
}

function unbake(b: Bucket) {
  b.parent.remove(b.merged);
  b.merged.geometry.dispose();
  (b.merged.material as Material).dispose();
  b.sources.forEach((s, i) => (s.layers.mask = b.masks[i]));
}

/** buckets meshes by key and bakes every bucket of two or more into `parent` */
function bakeAll(parent: Object3D, list: { mesh: Mesh; m: Matrix4 }[]): Bucket[] {
  const groups = new Map<string, { sources: Mesh[]; geos: BufferGeometry[] }>();
  for (const { mesh, m } of list) {
    const r = mergeable(mesh, m);
    if (!r) continue;
    let b = groups.get(r.key);
    if (!b) groups.set(r.key, (b = { sources: [], geos: [] }));
    b.sources.push(mesh);
    b.geos.push(r.geo);
  }
  const out: Bucket[] = [];
  for (const b of groups.values()) {
    if (b.sources.length < 2) {
      b.geos.forEach((g) => g.dispose());
      continue;
    }
    const k = bake(parent, b.sources, b.geos);
    if (k) out.push(k);
  }
  return out;
}

/* a node's pose and visibility, and a mesh's look: what must not change under a merge */
function snapOf(o: Object3D): number[] {
  const out = [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.visible ? 1 : 0];
  const m = (o as Mesh).isMesh ? ((o as Mesh).material as MeshStandardMaterial) : null;
  if (m) out.push(m.color?.getHex() ?? 0, m.emissive?.getHex() ?? 0, m.emissiveIntensity ?? 0, m.opacity);
  return out;
}

/**
 * A merge inside a Dynamic: `deep`, every mesh under `node` baked in its
 * space (a whole car, moved by its group); or not, only its own leaf meshes.
 * It watches every node between `node` and the meshes it baked.
 */
interface Unit {
  node: Object3D;
  deep: boolean;
  buckets: Bucket[];
  watch: Object3D[];
  parents: Object3D[];
  snap: number[][];
}

function makeUnit(node: Object3D, deep: boolean): Unit | null {
  const list: { mesh: Mesh; m: Matrix4 }[] = [];
  const watch = new Set<Object3D>();
  const visit = (o: Object3D, m: Matrix4, path: Object3D[]) => {
    for (const c of o.children) {
      if (!c.visible || c.userData.merged) continue;
      c.updateMatrix();
      const cm = new Matrix4().multiplyMatrices(m, c.matrix);
      if ((c as Mesh).isMesh && (deep || !c.children.length)) {
        list.push({ mesh: c as Mesh, m: cm });
        path.forEach((p) => watch.add(p));
        watch.add(c);
      }
      if (deep && c.children.length) visit(c, cm, [...path, c]);
    }
  };
  visit(node, new Matrix4(), []);
  const buckets = bakeAll(node, list);
  if (!buckets.length) return null;
  // watch only what leads to a mesh that was baked
  const baked = new Set(buckets.flatMap((b) => b.sources));
  const keep = [...watch].filter((w) => baked.has(w as Mesh) || [...baked].some((b) => isAncestor(w, b)));
  return { node, deep, buckets, watch: keep, parents: keep.map((w) => w.parent!), snap: keep.map(snapOf) };
}

function isAncestor(a: Object3D, b: Object3D) {
  for (let p = b.parent; p; p = p.parent) if (p === a) return true;
  return false;
}

/**
 * Marks a subtree that moves (anything a useFrame touches, or that one
 * reaches through a ref). `Static` merges it only part by part, and checks
 * that what it merged stays put.
 */
export function Dynamic({ children }: { children: ReactNode }) {
  return <group userData={{ dynamic: true }}>{children}</group>;
}

/**
 * Cuts the draw calls an island costs. Everything outside a `Dynamic` is
 * baked into a few meshes, one per distinct material (and shadow setting):
 * hundreds of little boxes become a handful of draws, in the shadow pass
 * too. Inside a `Dynamic`, the leaf meshes under each parent are merged in
 * that parent's own space, so a car or a plane, moved by its group, still
 * moves as one; and if anything ever moves, hides or recolours one of those
 * merged meshes itself, that merge is undone on the spot. Instanced and
 * transparent meshes are left as they are. The originals stay in the scene
 * (so React still owns them), only on a layer no camera draws, and come
 * back if this unmounts.
 */
export function Static({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null);
  const live = useRef<Bucket[]>([]);
  const units_ = useRef<Unit[]>([]);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.updateWorldMatrix(true, true);
    const inv = new Matrix4().copy(root.matrixWorld).invert();
    const m = new Matrix4();
    const all: Bucket[] = [];
    // outside Dynamic: one bucket per key across the whole subtree, in the root's space
    const global = new Map<string, { sources: Mesh[]; geos: BufferGeometry[] }>();
    const dynamicRoots: Object3D[] = [];
    const walk = (o: Object3D) => {
      if (!o.visible) return;
      if (o.userData.dynamic) return void dynamicRoots.push(o);
      const r = mergeable(o as Mesh, m.multiplyMatrices(inv, o.matrixWorld));
      if (r) {
        let b = global.get(r.key);
        if (!b) global.set(r.key, (b = { sources: [], geos: [] }));
        b.sources.push(o as Mesh);
        b.geos.push(r.geo);
      }
      o.children.forEach(walk);
    };
    root.children.forEach(walk);
    for (const b of global.values()) {
      const k = bake(root, b.sources, b.geos);
      if (k) all.push(k);
    }
    // inside: as big a rigid piece as holds still, found by trying the whole and splitting what moves
    const units: Unit[] = [];
    dynamicRoots.forEach((d) => {
      const u = makeUnit(d, true);
      if (u) units.push(u);
    });
    live.current = all;
    units_.current = units;
    return () => {
      live.current.forEach(unbake);
      units_.current.forEach((u) => u.buckets.forEach(unbake));
      live.current = [];
      units_.current = [];
    };
  }, []);
  // watch the merged moving parts: a piece that moved inside splits into smaller ones
  useFrame(() => {
    const units = units_.current;
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      let changed = false;
      for (let j = 0; j < u.watch.length && !changed; j++) {
        const w = u.watch[j];
        if (w.parent !== u.parents[j]) {
          changed = true;
          break;
        }
        const now = snapOf(w);
        const was = u.snap[j];
        for (let k = 0; k < now.length; k++)
          if (now[k] !== was[k]) {
            changed = true;
            break;
          }
      }
      if (!changed) continue;
      u.buckets.forEach(unbake);
      units.splice(i, 1);
      if (!u.deep) continue;
      const leaf = makeUnit(u.node, false);
      if (leaf) units.push(leaf);
      for (const c of u.node.children)
        if (c.children.length && !c.userData.merged) {
          const d = makeUnit(c, true);
          if (d) units.push(d);
        }
    }
  });
  return <group ref={ref}>{children}</group>;
}
