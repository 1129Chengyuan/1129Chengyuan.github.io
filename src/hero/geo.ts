import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Path, Shape, Vector2 } from 'three';

/* Small geometry helpers for the hand-made diorama: seeded noise, organic outlines, jittered solids. */

export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A deterministic 0..1 hash of a position, so shared vertices jitter identically and faces stay closed. */
function hash3(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Organic radius multiplier around a closed outline, as a function of angle. */
export const wobble = (a: number, seed = 0) => 1 + 0.05 * Math.sin(3 * a + 0.7 + seed) + 0.035 * Math.sin(5 * a + 2.1 + seed) + 0.02 * Math.sin(7 * a + 4 + seed);

/** Points of an organic closed outline in world XZ. */
export function outline(cx: number, cz: number, rx: number, rz: number, n: number, rot = 0, seed = 0): Vector2[] {
  const pts: Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = wobble(a, seed);
    const x = Math.cos(a) * rx * w;
    const z = Math.sin(a) * rz * w;
    pts.push(new Vector2(cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)));
  }
  return pts;
}

/**
 * Extrudes a world-XZ outline (optionally with holes) upward from y0 by `depth`.
 * A small bevel gives the chunky faceted edge of a hand-cut model.
 */
export function slab(outer: Vector2[], holes: Vector2[][], y0: number, depth: number, bevel = 0): ExtrudeGeometry {
  // shape lives in XY; rotating -90° about X maps shape y to world -z, so feed (x, -z)
  const shape = new Shape(outer.map((p) => new Vector2(p.x, -p.y)));
  for (const h of holes) shape.holes.push(new Path(h.map((p) => new Vector2(p.x, -p.y)).reverse()));
  const g = new ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 1,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  return g;
}

/**
 * A tapered island layer: a cylinder whose rim follows `wobble`, with optional
 * extra per-vertex roughness below the top ring (for the rocky underside).
 */
export function mound(rTop: number, rBottom: number, height: number, yTop: number, segments: number, rough: number, seed = 0): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBottom, height, segments, 3);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(z, x);
    let k = wobble(a, seed);
    const isTop = y > height / 2 - 1e-6;
    if (!isTop && rough > 0) k *= 1 + (hash3(x, y, z) - 0.5) * rough;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    if (!isTop && rough > 0) pos.setY(i, y + (hash3(z, x, y) - 0.5) * rough * 0.6);
  }
  g.translate(0, yTop - height / 2, 0);
  g.computeVertexNormals();
  return g;
}

/** A faceted boulder: an icosahedron with every corner nudged. */
export function boulder(r: number, seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(r, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 0.8 + hash3(x + seed, y, z) * 0.4;
    pos.setXYZ(i, x * k, y * k * 0.8, z * k);
  }
  g.computeVertexNormals();
  return g;
}
