import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, TubeGeometry, Vector3, type Mesh } from 'three';
import { Box, BoxInstances, Cyl, Deck, FlankRocks, FramedWindow, FRONT, GableRoof, ISLAND, PostLantern, Prism, Sign, TieredPine, rim, useDisposable, type Vec3 } from '../islandHelpers';

/*
 * SmallDB: an LSM-tree storage engine as a rock island with a vault carved
 * into its front. The cutaway cavity holds four framed shelves, one per tree
 * level (MemTable amber on top, then L0 slate blue, L1 teal, L2 steel, each
 * fuller than the last). A brick-and-steel intake house sits on the deck
 * above; copper WAL pipes descend from it into the vault, carrying glowing
 * write blocks onto the MemTable; three steel silos flank the right.
 */

const R = ISLAND.R;
const SKIRT = 1.0;
const CUT = 0.9; // half-angle of the cutaway
const BOTTOM = -ISLAND.cap - SKIRT;
const COPPER = '#C07A45';
const STEEL = '#363D48';
const LEVELS = [
  { color: '#F59E0B', n: 2, glow: 1.2 },
  { color: '#5B9BD5', n: 3, glow: 0.45 },
  { color: '#2E8B99', n: 4, glow: 0.4 },
  { color: '#3D4856', n: 6, glow: 0.25 },
];
const TIER_Y = (i: number) => -0.36 - i * 0.2;

/** Island with the front wedge of its skirt cut away, a floor in the cavity, and a lit back wall. */
function VaultBase() {
  const seed = 4.4;
  const cap = useMemo(() => rim(R + 0.06, seed), []);
  const skirt = useMemo(() => rim(R, seed, FRONT + CUT, FRONT - CUT + Math.PI * 2, 11), []);
  const floor = useMemo(() => rim(R * ISLAND.taper + 0.32, seed, FRONT - CUT, FRONT + CUT, 4), []);
  return (
    <group>
      <Prism outline={cap} y0={-ISLAND.cap} y1={0} color="#636B78" />
      <Prism outline={skirt} y0={BOTTOM} y1={-ISLAND.cap} bottomScale={ISLAND.taper} color="#4A515E" />
      <Prism outline={floor} y0={BOTTOM} y1={BOTTOM + 0.08} color="#3A404B" />
      <FlankRocks seed={seed} R={R} skirtH={SKIRT} n={4} color="#6B7380" from={FRONT + CUT + 0.3} span={Math.PI * 2 - CUT * 2 - 0.6} />
    </group>
  );
}

/** The four LSM shelves in the cavity, in a frame facing out along the front bisector. */
function Shelves() {
  // set out toward the cavity mouth so the shelves show under the deck's overhang
  const w = 1.0;
  const d = 0.42;
  const zc = 1.48;
  const blocks = useMemo(
    () =>
      LEVELS.map((lv, i) => {
        const bw = (w - 0.08) / lv.n;
        return Array.from({ length: lv.n }, (_, k) => ({ pos: [-w / 2 + 0.04 + bw * (k + 0.5) + 0.12, TIER_Y(i) + 0.075, zc] as Vec3, size: [bw - 0.025, 0.11, d - 0.1] as Vec3 }));
      }),
    [],
  );
  const frame = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (const x of [-w / 2 + 0.12, w / 2 + 0.12]) for (const z of [zc - d / 2, zc + d / 2]) out.push({ pos: [x, (BOTTOM + 0.08 - ISLAND.cap) / 2, z], size: [0.035, -ISLAND.cap - BOTTOM - 0.08, 0.035] });
    LEVELS.forEach((_, i) => {
      out.push({ pos: [0.12, TIER_Y(i), zc], size: [w, 0.025, d] });
      out.push({ pos: [0.12, TIER_Y(i) + 0.005, zc + d / 2], size: [w + 0.04, 0.03, 0.025] });
    });
    return out;
  }, []);
  return (
    <group rotation={[0, FRONT, 0]}>
      <BoxInstances items={frame} color={STEEL} metal={0.4} rough={0.5} />
      {LEVELS.map((lv, i) => (
        <BoxInstances key={i} items={blocks[i]} color={lv.color} glow={lv.glow} rough={0.5} />
      ))}
      {/* stairs down the cavity's left side, from the mouth to the vault floor */}
      <BoxInstances
        items={Array.from({ length: 8 }, (_, k) => ({ pos: [-0.62, -0.25 - k * 0.11, 1.62 - k * 0.075] as Vec3, size: [0.2, 0.03, 0.1] as Vec3 }))}
        color="#A9744F"
      />
      <Box size={[0.025, 0.025, 0.95]} pos={[-0.73, -0.5, 1.36]} rot={[-0.97, 0, 0]} color="#6B4430" />
      {/* warm wash on the cavity floor, and one soft light filling the vault */}
      <PostLantern pos={[0.85, BOTTOM + 0.08, 1.55]} />
      <pointLight position={[0.1, -0.4, 2.0]} color="#FFC27A" intensity={2.2} distance={1.8} decay={2} />
    </group>
  );
}

/** Copper pipe from the house, over the cap edge and down into the vault; write blocks travel along it. */
function WalPipe() {
  const curve = useMemo(() => {
    const out = (r: number, y: number, side = 0.08) => {
      const a = FRONT + side;
      return new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    };
    return new CatmullRomCurve3([new Vector3(-0.3, 0.62, -0.3), new Vector3(0.2, 0.7, 0.2), out(1.5, 0.45), out(2.08, 0.15), out(2.12, -0.12), out(1.7, -0.19), out(1.2, -0.19)], false, 'catmullrom', 0.3);
  }, []);
  const tube = useDisposable(() => new TubeGeometry(curve, 64, 0.03, 8, false), [curve]);
  const second = useDisposable(
    () => new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.1, 0.5, -0.45), new Vector3(0.6, 0.62, -0.5), new Vector3(1.05, 0.75, -0.55), new Vector3(1.1, 0.9, -0.25)]), 40, 0.022, 8, false),
    [],
  );
  const blocks = useRef<(Mesh | null)[]>([]);
  const n = 5;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    blocks.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.14 + i / n) % 1;
      m.position.copy(curve.getPointAt(k));
      m.scale.setScalar(k > 0.94 ? Math.max(0.01, (1 - k) / 0.06) : 1);
    });
  });
  return (
    <group>
      <mesh geometry={tube} castShadow>
        <meshStandardMaterial color={COPPER} metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh geometry={second} castShadow>
        <meshStandardMaterial color="#B08D57" metalness={0.55} roughness={0.35} />
      </mesh>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} ref={(m) => void (blocks.current[i] = m)}>
          <boxGeometry args={[0.07, 0.07, 0.07]} />
          <meshStandardMaterial color="#FFB347" emissive="#FFB347" emissiveIntensity={2} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function IntakeHouse() {
  const w = 0.9;
  const d = 0.62;
  const h = 0.5;
  return (
    <group position={[-0.4, 0, -0.4]} rotation={[0, FRONT, 0]}>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#9A503E" />
      {/* brick courses */}
      <BoxInstances items={Array.from({ length: 9 }, (_, i) => ({ pos: [0, 0.05 + i * 0.05, 0] as Vec3, size: [w + 0.006, 0.006, d + 0.006] as Vec3 }))} color="#7E3F31" shadow={false} />
      {[
        [-w / 2, d / 2],
        [w / 2, d / 2],
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
      ].map(([x, z], i) => (
        <Box key={i} size={[0.05, h, 0.05]} pos={[x, h / 2, z]} color={STEEL} metal={0.3} />
      ))}
      <Box size={[w + 0.06, 0.045, d + 0.06]} pos={[0, h, 0]} color={STEEL} />
      <FramedWindow w={0.14} h={0.17} pos={[-0.25, 0.27, d / 2]} frame="#D8DCE1" />
      <FramedWindow w={0.16} h={0.28} pos={[0.05, 0.14, d / 2]} door frame={STEEL} />
      <FramedWindow w={0.14} h={0.17} pos={[0.3, 0.27, d / 2]} frame="#D8DCE1" />
      <FramedWindow w={0.14} h={0.17} pos={[w / 2, 0.27, 0]} rot={[0, Math.PI / 2, 0]} frame="#D8DCE1" />
      <group position={[0, h + 0.02, 0]}>
        <GableRoof w={w} d={d} rise={0.24} color="#3A414C" rib="#2C323B" trim={STEEL} gableColor="#9A503E" />
      </group>
      <Sign text="SMALLDB" bg={STEEL} fg="#FFB347" w={0.4} h={0.085} pos={[0, h + 0.1, d / 2 + 0.03]} glow={0.7} />
    </group>
  );
}

function Silo({ pos, h }: { pos: Vec3; h: number }) {
  return (
    <group position={pos}>
      <Cyl r={0.15} h={h} pos={[0, h / 2 + 0.05, 0]} color="#AEB5BD" metal={0.5} rough={0.35} seg={12} />
      <mesh position={[0, h + 0.1, 0]} castShadow>
        <coneGeometry args={[0.15, 0.1, 12]} />
        <meshStandardMaterial color="#959DA6" metalness={0.5} roughness={0.35} flatShading />
      </mesh>
      {[0.25, 0.5, 0.75].filter((y) => y < h).map((y) => (
        <Cyl key={y} r={0.155} h={0.015} pos={[0, y, 0]} color="#7D858F" seg={12} />
      ))}
      {[0, 1, 2, 3].map((k) => (
        <Box key={k} size={[0.025, 0.06, 0.025]} pos={[Math.cos((k * Math.PI) / 2) * 0.12, 0.03, Math.sin((k * Math.PI) / 2) * 0.12]} color={STEEL} />
      ))}
    </group>
  );
}

export function SmallDbIsland() {
  return (
    <group>
      <VaultBase />
      <Shelves />
      <IntakeHouse />
      <Silo pos={[1.15, 0, -0.3]} h={0.85} />
      <Silo pos={[0.95, 0, -0.8]} h={0.7} />
      <Silo pos={[1.4, 0, 0.2]} h={0.6} />
      <WalPipe />
      <group rotation={[0, FRONT, 0]} position={[0, 0, 0]}>
        <group position={[-0.35, 0, 1.2]}>
          <Deck w={0.7} d={0.5} h={0.08} rails={['s', 'w']} />
        </group>
      </group>
      <TieredPine pos={[0.6, 0, -1.4]} s={1.15} seed={21} />
      <TieredPine pos={[1.15, 0, -1.2]} s={0.95} seed={22} />
      <PostLantern pos={[Math.sin(FRONT - 0.5) * 1.7, 0, Math.cos(FRONT - 0.5) * 1.7]} />
    </group>
  );
}
