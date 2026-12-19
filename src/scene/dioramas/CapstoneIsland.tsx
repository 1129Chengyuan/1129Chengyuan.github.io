import { useMemo } from 'react';
import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, TubeGeometry, Vector3 } from 'three';
import { Boulder, Box, BoxInstances, Cyl, prismGeometry, useDisposable, type Pt, type Vec3 } from '../islandHelpers';
import { createGlowTexture, hash } from '../textures';

/*
 * Capstone: a slate-glass office tower on a chamfered, octagonal island. The
 * tower's front face carries a folded V of faceted panels running from the
 * crown down to the corner; the curtain wall is a dark grid with a few warm
 * lit windows; the roof is a parapeted deck with rooftop plant. Around its
 * foot a pale plaza with grass beds, egg-shaped trees, street lamps and a few
 * people; a slate road with one car runs along the right edge. Under the cap,
 * banded earth tapers to a point, studded with stones, roots hanging below.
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

/* earth bands: [depth below the cap, scale at the band's bottom, colour] */
const BANDS: [number, number, string][] = [
  [0.55, 0.97, '#A67B6A'],
  [0.1, 0.95, '#7E5949'],
  [0.6, 0.8, '#986F5F'],
  [0.1, 0.77, '#755141'],
  [0.7, 0.4, '#8B6353'],
  [0.55, 0.05, '#6F4C3E'],
];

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

function Earth() {
  const outline = useMemo(() => scale(octagon(HALF, CHAMFER, 9.7, 0.05), 0.97), []);
  const geos = useDisposable(() => {
    let y = -CAP_T;
    let s = 1;
    const out = BANDS.map(([d, sb]) => {
      const g = prismGeometry(scale(outline, s), y - d, y, sb / s);
      y -= d;
      s = sb;
      return g;
    });
    return { list: out, dispose: () => out.forEach((g) => g.dispose()) };
  }, [outline]);
  return (
    <group>
      {geos.list.map((g, i) => (
        <Solid key={i} geo={g} color={BANDS[i][2]} />
      ))}
      <Stones />
      <Roots />
    </group>
  );
}

/** Depth y (negative) → the earth's half-width scale there. */
function earthScaleAt(y: number) {
  let top = -CAP_T;
  let s = 1;
  for (const [d, sb] of BANDS) {
    if (y >= top - d) return s + ((top - y) / d) * (sb - s);
    top -= d;
    s = sb;
  }
  return 0.04;
}

/* stones sit in two rings, along the dark seams between bands */
function Stones() {
  const stones = useMemo(() => {
    const out: { pos: Vec3; r: number; seed: number }[] = [];
    const rings = [
      { y: -CAP_T - 0.6, n: 12 },
      { y: -CAP_T - 1.3, n: 10 },
    ];
    rings.forEach(({ y, n }, ri) => {
      for (let i = 0; i < n; i++) {
        const seed = ri * 50 + i;
        const a = ((i + hash(seed) * 0.6) / n) * Math.PI * 2;
        // the octagon's radius at angle a (between the half-width and the corner cut)
        const ca = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a));
        const r = (HALF * 0.97 * earthScaleAt(y) * Math.min(1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), (2 * HALF - CHAMFER) / HALF / ca)) * 0.985;
        out.push({ pos: [Math.sin(a) * r, y + (hash(seed * 3) - 0.5) * 0.08, Math.cos(a) * r], r: 0.09 + hash(seed * 7) * 0.05, seed });
      }
    });
    return out;
  }, []);
  return (
    <group>
      {stones.map((s) => (
        <Boulder key={s.seed} pos={s.pos} r={s.r} seed={s.seed + 3} color={s.seed % 3 ? '#B5B1AC' : '#A29E99'} squash={0.65} />
      ))}
    </group>
  );
}

/** One wandering root: a tapered tube from a point on the earth down into the air, with a side branch. */
function Root({ from, seed, len }: { from: Vec3; seed: number; len: number }) {
  const geo = useDisposable(() => {
    const pts: Vector3[] = [];
    const out = new Vector3(from[0], 0, from[2]).normalize();
    let p = new Vector3(...from);
    for (let i = 0; i <= 5; i++) {
      pts.push(p.clone());
      p = p.clone().add(new Vector3(out.x * 0.04 + (hash(seed + i * 1.7) - 0.5) * 0.12, -len / 5, out.z * 0.04 + (hash(seed + i * 2.3) - 0.5) * 0.12));
    }
    const main = new TubeGeometry(new CatmullRomCurve3(pts), 24, 0.024, 5, false);
    taper(main, 24, 5);
    const b0 = pts[2];
    const bpts = [b0, b0.clone().add(new Vector3(0.1 * Math.sign(hash(seed) - 0.5), -0.12, 0.05)), b0.clone().add(new Vector3(0.15 * Math.sign(hash(seed) - 0.5), -0.3, 0.1))];
    const branch = new TubeGeometry(new CatmullRomCurve3(bpts), 10, 0.013, 4, false);
    taper(branch, 10, 4);
    return { main, branch, dispose: () => (main.dispose(), branch.dispose()) };
  }, [from, seed, len]);
  return (
    <group>
      {[geo.main, geo.branch].map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial color="#5A3B2C" roughness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/** Shrink a tube's rings toward its tip. */
function taper(g: TubeGeometry, segs: number, radial: number) {
  const p = g.attributes.position;
  const path = g.parameters.path;
  const c = new Vector3();
  for (let i = 0; i <= segs; i++) {
    path.getPointAt(i / segs, c);
    const k = 1 - (i / segs) * 0.85;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      p.setXYZ(idx, c.x + (p.getX(idx) - c.x) * k, c.y + (p.getY(idx) - c.y) * k, c.z + (p.getZ(idx) - c.z) * k);
    }
  }
  g.computeVertexNormals();
}

function Roots() {
  const roots = useMemo(() => {
    const out: { from: Vec3; seed: number; len: number }[] = [];
    const y = -CAP_T - 1.7;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 + (hash(i * 5.3) - 0.5) * 0.5) / n) * Math.PI * 2;
      const yy = y + (hash(i * 2.1) - 0.3) * 0.3;
      const r = HALF * 0.9 * earthScaleAt(yy);
      out.push({ from: [Math.sin(a) * r, yy, Math.cos(a) * r], seed: i * 13 + 1, len: 0.6 + hash(i * 7.7) * 0.5 });
    }
    return out;
  }, []);
  return (
    <group>
      {roots.map((r) => (
        <Root key={r.seed} {...r} />
      ))}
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
      {PEOPLE.map(([x, z, r], i) => (
        <Person key={i} pos={[x, P.h, z]} rot={r} seed={i} />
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

/* [x, z, facing] */
const PEOPLE: [number, number, number][] = [
  [-0.05, 0.4, 0.3],
  [-0.12, 0.62, 2.8],
  [0.0, 1.0, 0.1],
  [-0.78, 1.05, 1.4],
  [-0.15, 1.28, -0.4],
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

function Person({ pos, rot, seed }: { pos: Vec3; rot: number; seed: number }) {
  const coats = ['#3A4150', '#5B4A42', '#2F3A48', '#6B6F78'];
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Box size={[0.014, 0.04, 0.012]} pos={[-0.007, 0.02, 0]} color="#2A2A2E" shadow={false} />
      <Box size={[0.014, 0.04, 0.012]} pos={[0.007, 0.02, 0]} color="#2A2A2E" shadow={false} />
      <Box size={[0.032, 0.05, 0.02]} pos={[0, 0.065, 0]} color={coats[seed % 4]} />
      <mesh position={[0, 0.102, 0]} castShadow>
        <sphereGeometry args={[0.012, 6, 5]} />
        <meshStandardMaterial color="#D9B79C" roughness={0.8} flatShading />
      </mesh>
    </group>
  );
}

/* ---------------- the road ---------------- */

function Car({ pos, rot }: { pos: Vec3; rot: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Box size={[0.13, 0.055, 0.26]} pos={[0, 0.045, 0]} color="#E6D4BF" rough={0.6} />
      <Box size={[0.115, 0.05, 0.14]} pos={[0, 0.097, -0.02]} color="#E6D4BF" rough={0.6} />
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

function Road() {
  return (
    <group>
      {/* a curb lip where the plaza meets the road */}
      <Box size={[0.04, 0.055, P.z1 - P.z0]} pos={[P.x1 + 0.02, 0.0275, (P.z0 + P.z1) / 2]} color={CURB} />
      <group scale={1.35}>
        <Car pos={[0.92, 0, 0.55]} rot={0.15} />
      </group>
    </group>
  );
}

export function CapstoneIsland() {
  return (
    <group>
      <Cap />
      <Earth />
      <Plaza />
      <Road />
      <Tower />
    </group>
  );
}
