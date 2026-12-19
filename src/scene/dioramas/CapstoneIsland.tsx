import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial } from 'three';
import { Bench, Box, BoxInstances, Cyl, DeciduousTree, IslandBase, PostLantern, Sign, TieredPine, type Vec3 } from '../islandHelpers';
import { hash } from '../textures';

/*
 * 7 World Trade Center at twilight: a louvered podium with a recessed amber
 * lobby, a blue-silver curtain-wall tower wrapped in extruded aluminium ribs
 * and spandrel bands with amber and cyan panes glowing behind them, a ticker
 * band, a CAPSTONE plaque, and a mechanical crown with antennas and a dish.
 * A sunken corner planter (Silverstein Park) holds a fountain, benches and trees.
 */

const POD = { w: 1.55, h: 0.45, d: 1.35 };
const TOW = { w: 1.3, h: 2.35, d: 1.1 };
const AT: [number, number] = [-0.3, -0.3];
const FLOOR = 0.155;
const MULLION = '#C2CBD4';

function Podium() {
  const { w, h, d } = POD;
  const louvers = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (let y = 0.07; y < h - 0.03; y += 0.045) {
      out.push({ pos: [0, y, d / 2 + 0.012], size: [w + 0.02, 0.014, 0.024] });
      out.push({ pos: [0, y, -d / 2 - 0.012], size: [w + 0.02, 0.014, 0.024] });
      out.push({ pos: [w / 2 + 0.012, y, 0], size: [0.024, 0.014, d + 0.02] });
      out.push({ pos: [-w / 2 - 0.012, y, 0], size: [0.024, 0.014, d + 0.02] });
    }
    return out;
  }, [w, h, d]);
  return (
    <group>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#2D353E" rough={0.6} />
      <BoxInstances items={louvers} color="#47515D" metal={0.4} rough={0.45} />
      {/* recessed amber lobby, framed by columns under a canopy, on the two front faces */}
      {[
        { pos: [0.15, 0, d / 2] as Vec3, rot: 0 },
        { pos: [w / 2, 0, 0.1] as Vec3, rot: Math.PI / 2 },
      ].map(({ pos, rot }, i) => (
        <group key={i} position={pos} rotation={[0, rot, 0]}>
          <Box size={[0.66, 0.32, 0.06]} pos={[0, 0.16, 0.0]} color="#15191E" />
          <Box size={[0.6, 0.28, 0.02]} pos={[0, 0.15, 0.012]} color="#FFC46B" glow={1.35} emissive="#FFB347" rough={0.3} />
          {[-0.26, -0.09, 0.09, 0.26].map((x) => (
            <Box key={x} size={[0.032, 0.32, 0.05]} pos={[x, 0.16, 0.045]} color={MULLION} metal={0.5} rough={0.35} />
          ))}
          <Box size={[0.8, 0.03, 0.16]} pos={[0, 0.34, 0.08]} color={MULLION} metal={0.4} />
        </group>
      ))}
    </group>
  );
}

/** Curtain wall: dark glass core, glowing panes behind it, aluminium ribs and spandrels standing proud. */
function Tower() {
  const { w, h, d } = TOW;
  const floors = Math.floor((h - 0.25) / FLOOR);
  const { ribs, bands, amber, cyan } = useMemo(() => {
    const ribs: { pos: Vec3; size: Vec3 }[] = [];
    const bands: { pos: Vec3; size: Vec3 }[] = [];
    const amber: { pos: Vec3; size: Vec3 }[] = [];
    const cyan: { pos: Vec3; size: Vec3 }[] = [];
    const faces = [
      { n: [0, 1] as const, len: w, off: d / 2 },
      { n: [0, -1] as const, len: w, off: d / 2 },
      { n: [1, 0] as const, len: d, off: w / 2 },
      { n: [-1, 0] as const, len: d, off: w / 2 },
    ];
    faces.forEach(({ n, len, off }, fi) => {
      const along = (t: number, out: number): [number, number] => (n[0] === 0 ? [t, n[1] * (off + out)] : [n[0] * (off + out), t]);
      const bays = Math.round(len / 0.13);
      const bw = len / bays;
      for (let b = 0; b <= bays; b++) {
        const [x, z] = along(-len / 2 + b * bw, 0.014);
        ribs.push({ pos: [x, h / 2, z], size: n[0] === 0 ? [0.018, h, 0.028] : [0.028, h, 0.018] });
      }
      for (let f = 0; f <= floors; f++) {
        const [x, z] = along(0, 0.01);
        bands.push({ pos: [x, 0.06 + f * FLOOR, z], size: n[0] === 0 ? [len + 0.01, 0.03, 0.02] : [0.02, 0.03, len + 0.01] });
      }
      for (let f = 0; f < floors; f++)
        for (let b = 0; b < bays; b++) {
          const v = hash(fi * 1000 + f * 37 + b * 11);
          if (v > 0.42 || (f > 3 && f < 5)) continue;
          const [x, z] = along(-len / 2 + (b + 0.5) * bw, 0.003);
          const cell = { pos: [x, 0.06 + (f + 0.5) * FLOOR + 0.008, z] as Vec3, size: (n[0] === 0 ? [bw - 0.02, FLOOR - 0.04, 0.004] : [0.004, FLOOR - 0.04, bw - 0.02]) as Vec3 };
          (v < 0.12 ? cyan : amber).push(cell);
        }
    });
    return { ribs, bands, amber, cyan };
  }, [w, h, d, floors]);
  return (
    <group position={[0, POD.h, 0]}>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#5F84A3" rough={0.25} metal={0.35} />
      <BoxInstances items={amber} color="#FFD166" glow={1.35} shadow={false} />
      <BoxInstances items={cyan} color="#7BDFF2" glow={1.2} shadow={false} />
      <BoxInstances items={ribs} color={MULLION} metal={0.6} rough={0.35} />
      <BoxInstances items={bands} color="#AEB8C2" metal={0.5} rough={0.4} shadow={false} />
      <Ticker y={0.06 + 4 * FLOOR} />
      <Sign text="CAPSTONE" bg="#1E242B" fg="#FFFFFF" w={0.46} h={0.11} pos={[0, h - 0.22, d / 2 + 0.035]} glow={0.6} />
      <Crown />
    </group>
  );
}

/** A recessed band around floor 4 of pulsing micro-bars. */
function Ticker({ y }: { y: number }) {
  const colors = ['#FFD166', '#4EA8DE', '#E07A5F'];
  const mats = useMemo(() => colors.map((c) => new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1, toneMapped: false })), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => mats.forEach((m, i) => (m.emissiveIntensity = 0.7 + 0.9 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.4 + i * 2.1)))));
  const { w, d } = TOW;
  const bars: { pos: Vec3; size: Vec3; m: number }[] = [];
  const n = 20;
  for (let i = 0; i < n; i++) bars.push({ pos: [-w / 2 + (i + 0.5) * (w / n), y, d / 2 + 0.03], size: [w / n - 0.014, 0.05, 0.008], m: (i * 7) % 3 });
  for (let i = 0; i < 16; i++) bars.push({ pos: [w / 2 + 0.03, y, -d / 2 + (i + 0.5) * (d / 16)], size: [0.008, 0.05, d / 16 - 0.014], m: (i * 5 + 1) % 3 });
  return (
    <group>
      <Box size={[w + 0.05, FLOOR - 0.02, d + 0.05]} pos={[0, y, 0]} color="#1A1F26" />
      {bars.map((b, i) => (
        <mesh key={i} position={b.pos} material={mats[b.m]}>
          <boxGeometry args={b.size} />
        </mesh>
      ))}
    </group>
  );
}

function Crown() {
  const { w, h, d } = TOW;
  const beacon = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.emissiveIntensity = Math.sin(clock.elapsedTime * 2.6) > 0.55 ? 3.5 : 0.25;
  });
  return (
    <group position={[0, h, 0]}>
      <Box size={[w + 0.03, 0.05, d + 0.03]} pos={[0, 0.025, 0]} color={MULLION} metal={0.4} />
      <Box size={[w * 0.74, 0.2, d * 0.7]} pos={[0, 0.15, 0]} color="#3B4550" />
      {Array.from({ length: 9 }, (_, i) => -w * 0.37 + (i * w * 0.74) / 8).map((x) => (
        <Box key={x} size={[0.012, 0.2, 0.012]} pos={[x, 0.15, d * 0.35 + 0.008]} color={MULLION} shadow={false} />
      ))}
      <Box size={[w * 0.78, 0.025, d * 0.74]} pos={[0, 0.262, 0]} color={MULLION} />
      <Cyl r={0.011} rb={0.016} h={0.6} pos={[0.22, 0.57, -0.14]} color="#DDE2E7" seg={6} metal={0.4} />
      <mesh position={[0.22, 0.88, -0.14]}>
        <sphereGeometry args={[0.022, 8, 6]} />
        <meshStandardMaterial ref={beacon} color="#E5484D" emissive="#FF2A2A" emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <Cyl r={0.008} rb={0.012} h={0.42} pos={[0.36, 0.48, 0.06]} color="#DDE2E7" seg={6} metal={0.4} />
      <Cyl r={0.012} h={0.08} pos={[-0.18, 0.31, 0.12]} color="#AEB5BD" seg={6} />
      <group position={[-0.18, 0.37, 0.12]} rotation={[-0.6, 0.7, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.08, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3]} />
          <meshStandardMaterial color="#F5F6F7" side={2} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/** Silverstein Park: a sunken corner planter with a translucent fountain, benches, trees. */
function Park() {
  return (
    <group position={[0.9, 0, 0.9]} rotation={[0, Math.PI / 4, 0]}>
      {/* planter rim around a recessed bed */}
      <Box size={[0.95, 0.07, 0.06]} pos={[0, 0.035, 0.42]} color="#B9BEC6" />
      <Box size={[0.95, 0.07, 0.06]} pos={[0, 0.035, -0.42]} color="#B9BEC6" />
      <Box size={[0.06, 0.07, 0.78]} pos={[0.445, 0.035, 0]} color="#B9BEC6" />
      <Box size={[0.06, 0.07, 0.78]} pos={[-0.445, 0.035, 0]} color="#B9BEC6" />
      <Box size={[0.83, 0.03, 0.78]} pos={[0, 0.005, 0]} color="#6FA352" />
      <Cyl r={0.15} h={0.06} pos={[0, 0.04, 0.05]} color="#C9CED4" seg={16} />
      <Cyl r={0.125} h={0.03} pos={[0, 0.06, 0.05]} color="#4BA3C7" seg={16} rough={0.1} transparent opacity={0.8} />
      <Cyl r={0.018} rb={0.03} h={0.1} pos={[0, 0.1, 0.05]} color="#BFE6F5" seg={8} transparent opacity={0.85} />
      <Bench pos={[-0.25, 0.02, 0.27]} rot={Math.PI * 0.85} />
      <Bench pos={[0.25, 0.02, 0.27]} rot={-Math.PI * 0.85} />
      <DeciduousTree pos={[-0.28, 0.02, -0.22]} s={0.9} seed={3} />
      <DeciduousTree pos={[0.3, 0.02, -0.2]} s={0.75} seed={7} />
      <TieredPine pos={[0.02, 0.02, -0.28]} s={0.8} seed={5} />
    </group>
  );
}

/* plaza seams, each cut to the chord of a circle safely inside the island's rim */
const SEAMS = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].flatMap((c) => {
  const half = Math.sqrt(Math.max(0, 1.75 ** 2 - c * c));
  return [
    { pos: [c, 0.002, 0] as Vec3, size: [0.012, 0.004, half * 2] as Vec3 },
    { pos: [0, 0.002, c] as Vec3, size: [half * 2, 0.004, 0.012] as Vec3 },
  ];
});

export function CapstoneIsland() {
  return (
    <group>
      <IslandBase seed={1.3} skirt="#454C59" cap="#7D8490" rockColor="#6E7683" />
      {/* plaza paving seams */}
      <BoxInstances
        items={SEAMS}
        color="#6C727D"
        shadow={false}
      />
      <group position={[AT[0], 0, AT[1]]}>
        <Podium />
        <Tower />
      </group>
      <Park />
      <PostLantern pos={[0.75, 0, -0.95]} />
      <PostLantern pos={[-1.0, 0, 0.7]} />
    </group>
  );
}
