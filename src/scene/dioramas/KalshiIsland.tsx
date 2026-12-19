import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { Box, BoxInstances, Boulder, Cyl, Deck, FlankRocks, FramedWindow, FRONT, GableRoof, ISLAND, PostLantern, Prism, Sign, TieredPine, rim, type Vec3 } from '../islandHelpers';
import { hash } from '../textures';

/*
 * Kalshi: a data lakehouse on stilts. Sage grass covers the island's back
 * half; the front half is a translucent water cutaway, flush to the edge like
 * an aquarium, with rows of slate and amber partitions on the lakebed. A
 * timber cabin on a slatted deck stands on stilts over the water, stairs run
 * down to a pier with lanterns and ripples. The ETL runs literally: a flume
 * brings mismatched raw cubes from a stone intake into the cabin's back, and
 * uniform amber cubes slide out of its front down into the lake.
 */

const R = ISLAND.R;
const SEED = 5.2;
const BED = -0.6; // lakebed top
const WATER = -0.05; // water surface
const BOTTOM = -ISLAND.cap - ISLAND.skirt;
const TIMBER = '#6B4430';
const W0 = FRONT - Math.PI / 2;
const W1 = FRONT + Math.PI / 2;
/* fraction of the way down the skirt, to taper the lower front skirt to match */
const taperAt = (y: number) => 1 - (1 - ISLAND.taper) * ((-ISLAND.cap - y) / ISLAND.skirt);

function LakeBase() {
  const land = useMemo(() => rim(R + 0.06, SEED, W1, W0 + Math.PI * 2, 11), []);
  const landSkirt = useMemo(() => rim(R, SEED, W1, W0 + Math.PI * 2, 11), []);
  const lowSkirt = useMemo(() => rim(R * taperAt(BED), SEED, W0, W1, 11, 0.14 * taperAt(BED)), []);
  const water = useMemo(() => rim(R + 0.02, SEED, W0, W1, 11), []);
  // partitions: rows of slabs on the lakebed, in the frame facing the front
  const slabs = useMemo(() => {
    const slate: { pos: Vec3; size: Vec3 }[] = [];
    const amber: { pos: Vec3; size: Vec3 }[] = [];
    for (let r = 0; r < 4; r++)
      for (let c = -3; c <= 3; c++) {
        const x = c * 0.3;
        const z = 0.3 + r * 0.3;
        if (Math.hypot(x, z) > 1.35 || z < Math.abs(x) * 0.15 + 0.25) continue;
        (hash(r * 7 + c * 13) < 0.25 ? amber : slate).push({ pos: [x, BED + 0.025, z], size: [0.24, 0.045 + hash(r + c) * 0.03, 0.24] });
      }
    return { slate, amber };
  }, []);
  return (
    <group>
      <Prism outline={land} y0={-ISLAND.cap} y1={0} color="#82A854" />
      <Prism outline={landSkirt} y0={BOTTOM} y1={-ISLAND.cap} bottomScale={ISLAND.taper} color="#5D4232" />
      <Prism outline={lowSkirt} y0={BOTTOM} y1={BED} bottomScale={ISLAND.taper / taperAt(BED)} color="#4E372A" />
      <group rotation={[0, FRONT, 0]}>
        <BoxInstances items={slabs.slate} color="#4E6A80" rough={0.6} />
        <BoxInstances items={slabs.amber} color="#D9993F" glow={0.6} emissive="#FFB347" rough={0.6} />
      </group>
      <Prism outline={water} y0={BED} y1={WATER} color="#3596B8" transparent opacity={0.86} rough={0.12} glow={0.08} />
      <FlankRocks seed={SEED} R={R} skirtH={ISLAND.skirt} n={3} color="#7E7468" from={W1 + 0.3} span={Math.PI - 0.6} />
    </group>
  );
}

/* the cabin and its deck, in a frame turned to face the front */
const DECK = { x: 0, z: 0.35, w: 1.15, d: 0.95, h: 0.32 };
const CABIN = { w: 0.8, d: 0.55, h: 0.42 };

function Lakehouse() {
  const { w, d, h } = CABIN;
  const top = DECK.h + 0.03;
  const stilts: Vec3[] = [];
  for (const x of [-DECK.w / 2 + 0.05, 0, DECK.w / 2 - 0.05]) for (const z of [-DECK.d / 2 + 0.05, DECK.d / 2 - 0.05]) stilts.push([x, 0, z]);
  return (
    <group position={[DECK.x, 0, DECK.z]}>
      {/* tall stilts down to the lakebed */}
      {stilts.map(([x, , z], i) => (
        <Cyl key={i} r={0.03} h={DECK.h - BED} pos={[x, (DECK.h + BED) / 2, z]} color="#5A3E2B" seg={7} />
      ))}
      <Deck w={DECK.w} d={DECK.d} h={DECK.h} rails={['s', 'e', 'w']} gapAt={{ side: 's', from: 0.18, to: 0.42 }} />
      <group position={[0, top, -0.12]}>
        <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#E9DCC0" />
        {/* timber frame: posts, sill, top plate */}
        {[
          [-w / 2, -d / 2],
          [w / 2, -d / 2],
          [-w / 2, d / 2],
          [w / 2, d / 2],
        ].map(([x, z], i) => (
          <Box key={i} size={[0.05, h, 0.05]} pos={[x, h / 2, z]} color={TIMBER} />
        ))}
        <Box size={[w + 0.03, 0.035, d + 0.03]} pos={[0, h - 0.017, 0]} color={TIMBER} />
        <Box size={[w + 0.03, 0.03, d + 0.03]} pos={[0, 0.015, 0]} color={TIMBER} />
        <FramedWindow w={0.18} h={0.18} pos={[-0.2, 0.23, d / 2]} frame={TIMBER} />
        <FramedWindow w={0.14} h={0.3} pos={[0.17, 0.16, d / 2]} door frame={TIMBER} />
        <FramedWindow w={0.18} h={0.18} pos={[w / 2, 0.23, 0]} rot={[0, Math.PI / 2, 0]} frame={TIMBER} />
        <FramedWindow w={0.16} h={0.16} pos={[-w / 2, 0.23, 0]} rot={[0, -Math.PI / 2, 0]} frame={TIMBER} />
        <group position={[0, h, 0]}>
          <GableRoof w={w} d={d} rise={0.3} color="#3C4651" rib="#2F3842" trim={TIMBER} gableColor="#E9DCC0" eave={0.14} overhang={0.12} thick={0.07} ribs={5} />
        </group>
        <Sign text="KALSHI" bg="#1E2A3D" fg="#FFFFFF" w={0.3} h={0.065} pos={[0, h + 0.08, d / 2 + 0.05]} rot={[-0.45, 0, 0]} glow={0.6} />
      </group>
      {/* stairs from the deck gap down to the pier */}
      <Stairs />
    </group>
  );
}

const STAIR = { x: 0.3, steps: 4, run: 0.13 };
const PIER = { z0: DECK.d / 2 + STAIR.steps * STAIR.run, len: 0.5, y: WATER + 0.06 };

function Stairs() {
  const top = DECK.h + 0.03;
  const rise = (top - PIER.y) / (STAIR.steps + 0.5);
  const z0 = DECK.d / 2;
  const len = STAIR.run * STAIR.steps;
  const ang = Math.atan2(top - PIER.y, len);
  const hyp = Math.hypot(top - PIER.y, len);
  return (
    <group>
      {Array.from({ length: STAIR.steps }, (_, k) => (
        <Box key={k} size={[0.22, 0.03, STAIR.run + 0.01]} pos={[STAIR.x, top - rise * (k + 1), z0 + STAIR.run * (k + 0.5)]} color="#B07A50" />
      ))}
      {[STAIR.x - 0.125, STAIR.x + 0.125].map((x) => (
        <group key={x}>
          <Box size={[0.03, 0.06, hyp]} pos={[x, (top + PIER.y) / 2 - 0.03, z0 + len / 2]} rot={[ang, 0, 0]} color={TIMBER} />
          <Box size={[0.025, 0.025, hyp]} pos={[x, (top + PIER.y) / 2 + 0.15, z0 + len / 2]} rot={[ang, 0, 0]} color={TIMBER} />
          <Box size={[0.025, 0.17, 0.025]} pos={[x, PIER.y + 0.085, z0 + len]} color={TIMBER} />
        </group>
      ))}
      {/* pier */}
      <BoxInstances items={Array.from({ length: 5 }, (_, i) => ({ pos: [STAIR.x, PIER.y, PIER.z0 + 0.05 + i * 0.1] as Vec3, size: [0.3, 0.025, 0.085] as Vec3 }))} color="#B07A50" />
      {[-0.13, 0.13].map((dx) => (
        <Cyl key={dx} r={0.022} h={PIER.y - BED + 0.05} pos={[STAIR.x + dx, (PIER.y + BED) / 2 + 0.02, PIER.z0 + PIER.len - 0.04]} color="#5A3E2B" seg={7} />
      ))}
      <PostLantern pos={[STAIR.x - 0.13, PIER.y + 0.012, PIER.z0 + PIER.len - 0.04]} />
      <PostLantern pos={[STAIR.x + 0.13, PIER.y + 0.012, PIER.z0 + 0.06]} />
    </group>
  );
}

/** Rings spreading on the water around stilts and pier posts. */
function Ripples() {
  const spots: [number, number][] = [
    [DECK.x + DECK.w / 2 - 0.05, DECK.z + DECK.d / 2 - 0.05],
    [DECK.x, DECK.z + DECK.d / 2 - 0.05],
    [STAIR.x + 0.13, DECK.z + PIER.z0 + PIER.len - 0.04],
  ];
  const rings = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    rings.current.forEach((m, i) => {
      if (!m) return;
      const k = (clock.elapsedTime * 0.45 + i * 0.37) % 1;
      m.scale.setScalar(0.5 + k * 1.8);
      (m.material as MeshBasicMaterial).opacity = 0.6 * (1 - k);
    });
  });
  return (
    <group>
      {spots.map(([x, z], i) => (
        <mesh key={i} ref={(m) => void (rings.current[i] = m)} position={[x, WATER + 0.004, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <ringGeometry args={[0.05, 0.062, 24]} />
          <meshBasicMaterial color="#E6F6FB" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Cubes riding a path: `uniform` amber, or mismatched raw colours. */
function Conveyor({ points, n, speed, uniform }: { points: Vec3[]; n: number; speed: number; uniform: boolean }) {
  const curve = useMemo(() => new CatmullRomCurve3(points.map((p) => new Vector3(...p))), [points]);
  const cubes = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    cubes.current.forEach((m, i) => {
      if (!m) return;
      const k = (clock.elapsedTime * speed + i / n) % 1;
      m.position.copy(curve.getPointAt(k));
      m.position.y += 0.04;
      m.rotation.y = uniform ? 0 : k * 6 + i;
      m.scale.setScalar(k < 0.05 ? k / 0.05 : k > 0.95 ? (1 - k) / 0.05 : 1);
    });
  });
  const raw = ['#E07A5F', '#7BDFF2', '#C7B8EA', '#8BC34A', '#F2C230'];
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} ref={(m) => void (cubes.current[i] = m)}>
          <boxGeometry args={uniform ? [0.06, 0.06, 0.06] : [0.045 + (i % 3) * 0.012, 0.045 + ((i + 1) % 3) * 0.01, 0.05]} />
          <meshStandardMaterial color={uniform ? '#FFB347' : raw[i % raw.length]} emissive={uniform ? '#FFB347' : raw[i % raw.length]} emissiveIntensity={uniform ? 1.8 : 0.35} toneMapped={!uniform} />
        </mesh>
      ))}
    </group>
  );
}

/** Raw sluice from the stone intake into the cabin's back, and the amber chute out of its front into the lake. */
function Pipeline() {
  const intake: Vec3 = [0, 0, -1.25];
  const backIn: Vec3 = [-0.2, DECK.h + 0.25, DECK.z - 0.42];
  const flume: Vec3[] = [
    [intake[0], 0.42, intake[2] + 0.12],
    [-0.1, 0.5, -0.7],
    [-0.18, 0.55, -0.3],
    backIn,
  ];
  const chute: Vec3[] = [
    [-0.45, DECK.h + 0.1, DECK.z + 0.3],
    [-0.7, 0.1, DECK.z + 0.55],
    [-0.75, -0.25, DECK.z + 0.75],
    [-0.55, BED + 0.12, 1.15],
  ];
  return (
    <group>
      {/* stone intake box behind the pines */}
      <Box size={[0.34, 0.36, 0.3]} pos={[intake[0], 0.18, intake[2]]} color="#8C8579" />
      <Box size={[0.38, 0.04, 0.34]} pos={[intake[0], 0.38, intake[2]]} color="#6F695F" />
      {/* the flume: wooden trough segments with copper lips, on posts */}
      {flume.slice(0, -1).map((p, i) => {
        const q = flume[i + 1];
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const dz = q[2] - p[2];
        const len = Math.hypot(dx, dy, dz);
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.asin(dy / len);
        return (
          <group key={i} position={[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]} rotation={[pitch, yaw, 0, 'YXZ']}>
            <Box size={[0.09, 0.02, len]} pos={[0, 0, 0]} color="#8A5A3B" />
            <Box size={[0.012, 0.05, len]} pos={[0.045, 0.02, 0]} color="#C07A45" metal={0.5} />
            <Box size={[0.012, 0.05, len]} pos={[-0.045, 0.02, 0]} color="#C07A45" metal={0.5} />
          </group>
        );
      })}
      {flume.slice(1, -1).map((p, i) => (
        <Box key={i} size={[0.035, p[1], 0.035]} pos={[p[0], p[1] / 2, p[2]]} color={TIMBER} />
      ))}
      <Conveyor points={flume} n={6} speed={0.16} uniform={false} />
      {/* the outgoing chute: a copper channel down into the partitions */}
      {chute.slice(0, -1).map((p, i) => {
        const q = chute[i + 1];
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const dz = q[2] - p[2];
        const len = Math.hypot(dx, dy, dz);
        return (
          <group key={i} position={[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]} rotation={[-Math.asin(dy / len), Math.atan2(dx, dz), 0, 'YXZ']}>
            <Box size={[0.08, 0.016, len]} pos={[0, 0, 0]} color="#C07A45" metal={0.55} rough={0.35} />
            <Box size={[0.01, 0.035, len]} pos={[0.04, 0.015, 0]} color="#A8653A" metal={0.5} />
            <Box size={[0.01, 0.035, len]} pos={[-0.04, 0.015, 0]} color="#A8653A" metal={0.5} />
          </group>
        );
      })}
      <Conveyor points={chute} n={5} speed={0.2} uniform />
    </group>
  );
}

export function KalshiIsland() {
  return (
    <group>
      <LakeBase />
      <group rotation={[0, FRONT, 0]}>
        <Lakehouse />
        <Ripples />
        <Pipeline />
        <TieredPine pos={[-0.7, 0, -1.1]} s={1.35} seed={31} />
        <TieredPine pos={[0.45, 0, -1.25]} s={1.2} seed={32} />
        <TieredPine pos={[-0.3, 0, -1.55]} s={1.05} seed={33} />
        <TieredPine pos={[-1.25, 0, -0.55]} s={1.15} seed={34} />
        <TieredPine pos={[1.0, 0, -0.85]} s={0.95} seed={35} />
        <Boulder pos={[-1.0, 0.08, -0.95]} r={0.2} seed={4} color="#8F959C" />
        <Boulder pos={[0.8, 0.07, -1.25]} r={0.16} seed={5} color="#8F959C" />
        <Boulder pos={[-1.35, 0.06, -0.1]} r={0.15} seed={6} color="#8F959C" />
      </group>
    </group>
  );
}
