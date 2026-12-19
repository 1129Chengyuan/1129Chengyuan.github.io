import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial, type Group } from 'three';
import { Box, BoxInstances, Cyl, FramedWindow, IslandBase, ISLAND, PostLantern, Prism, Sign, TieredPine, arc, FRONT, type Vec3 } from '../islandHelpers';

/*
 * GFS: a cloud and food-distribution depot on a concrete pad. Off-white walls
 * under a crimson fascia and GFS sign; two recessed loading bays with striped
 * bumpers under a canopy, a delivery truck backed flush to bay 1; a glass
 * server atrium with blinking racks; fans spinning in the roof parapet. A grass
 * berm with pines frames the back; crates, bollards and lanterns in the yard.
 */

const RED = '#C41E3A';
const WALL = '#E5E1D8';
const DEPOT = { w: 1.8, d: 0.8, h: 0.5 };

function Truck({ pos, rot }: { pos: Vec3; rot: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      {[
        [0.13, 0.08],
        [0.13, -0.08],
        [-0.12, 0.08],
        [-0.12, -0.08],
      ].map(([x, z], i) => (
        <Cyl key={i} r={0.03} h={0.03} pos={[x, 0.03, z]} rot={[Math.PI / 2, 0, 0]} color="#1B1D21" seg={8} />
      ))}
      {/* cargo box behind the cab, white with a blue stripe */}
      <Box size={[0.32, 0.2, 0.17]} pos={[-0.06, 0.15, 0]} color="#F7F7F5" />
      <Box size={[0.322, 0.03, 0.172]} pos={[-0.06, 0.1, 0]} color="#2F6FB0" />
      <Box size={[0.11, 0.12, 0.17]} pos={[0.17, 0.1, 0]} color="#F1F2F4" />
      <Box size={[0.05, 0.05, 0.172]} pos={[0.2, 0.13, 0]} color="#2A3340" />
      <Box size={[0.006, 0.02, 0.12]} pos={[0.226, 0.07, 0]} color="#FFF4D6" glow={1.2} />
    </group>
  );
}

function LoadingBays() {
  const { w, d } = DEPOT;
  const bays = [-w / 2 + 0.28, -w / 2 + 0.68];
  return (
    <group>
      {bays.map((x) => (
        <group key={x}>
          {/* recessed door inside a protruding frame */}
          <Box size={[0.3, 0.3, 0.02]} pos={[x, 0.17, d / 2 + 0.002]} color="#2C3138" />
          <BoxInstances items={Array.from({ length: 6 }, (_, i) => ({ pos: [x, 0.05 + i * 0.048, d / 2 + 0.014] as Vec3, size: [0.28, 0.008, 0.006] as Vec3 }))} color="#454B53" shadow={false} />
          <Box size={[0.36, 0.035, 0.06]} pos={[x, 0.335, d / 2 + 0.03]} color="#9EA4AB" />
          <Box size={[0.035, 0.33, 0.06]} pos={[x - 0.168, 0.165, d / 2 + 0.03]} color="#9EA4AB" />
          <Box size={[0.035, 0.33, 0.06]} pos={[x + 0.168, 0.165, d / 2 + 0.03]} color="#9EA4AB" />
          {[-0.12, 0.12].map((dx) => [0, 1, 2].map((k) => <Box key={`${dx}${k}`} size={[0.035, 0.028, 0.035]} pos={[x + dx, 0.03 + k * 0.028, d / 2 + 0.075]} color={k % 2 ? '#1F1F1F' : '#F2C230'} />))}
        </group>
      ))}
      {/* overhang canopy on brackets */}
      <Box size={[0.95, 0.03, 0.26]} pos={[(bays[0] + bays[1]) / 2, 0.4, d / 2 + 0.13]} color="#B3B8BF" metal={0.3} />
      <Box size={[0.95, 0.05, 0.012]} pos={[(bays[0] + bays[1]) / 2, 0.39, d / 2 + 0.26]} color={RED} />
      {[bays[0] - 0.2, bays[1] + 0.2].map((x) => (
        <Box key={x} size={[0.02, 0.02, 0.24]} pos={[x, 0.37, d / 2 + 0.12]} rot={[-0.35, 0, 0]} color="#5E656D" />
      ))}
      {/* dock ramp with bollards */}
      <Box size={[0.95, 0.04, 0.16]} pos={[(bays[0] + bays[1]) / 2, 0.02, d / 2 + 0.08]} color="#B8BCC2" />
    </group>
  );
}

function ServerAtrium() {
  const leds = useMemo(() => ['#22C55E', '#F59E0B', '#22C55E'].map((c) => new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1, toneMapped: false })), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    leds.forEach((m, i) => (m.emissiveIntensity = Math.sin(t * (2.6 + i * 1.7) + i) > 0 ? 2.4 : 0.3));
  });
  const { w, d } = DEPOT;
  return (
    <group position={[w / 2 - 0.42, 0, d / 2]}>
      {/* recessed panoramic glass frame */}
      <Box size={[0.68, 0.36, 0.04]} pos={[0, 0.22, -0.02]} color="#14181D" />
      {[-0.22, -0.075, 0.075, 0.22].map((x, i) => (
        <group key={x} position={[x, 0.05, 0.03]}>
          <Box size={[0.1, 0.32, 0.1]} pos={[0, 0.16, -0.04]} color="#1E232A" />
          {[0.07, 0.13, 0.19, 0.25].map((y, k) => (
            <mesh key={y} position={[0, y, 0.012]} material={leds[(i + k) % 3]}>
              <boxGeometry args={[0.07, 0.009, 0.004]} />
            </mesh>
          ))}
        </group>
      ))}
      <Box size={[0.68, 0.36, 0.008]} pos={[0, 0.22, 0.09]} color="#9FD3EA" transparent opacity={0.25} rough={0.05} />
      <Box size={[0.76, 0.04, 0.12]} pos={[0, 0.42, 0.05]} color="#B3B8BF" />
      <Box size={[0.76, 0.04, 0.12]} pos={[0, 0.02, 0.05]} color="#B3B8BF" />
      {[-0.36, -0.12, 0.12, 0.36].map((x) => (
        <Box key={x} size={[0.03, 0.4, 0.1]} pos={[x, 0.22, 0.05]} color="#B3B8BF" />
      ))}
    </group>
  );
}

function RoofFans({ y }: { y: number }) {
  const fans = useRef<(Group | null)[]>([]);
  useFrame((_, dt) => fans.current.forEach((f, i) => f && (f.rotation.y += dt * (6 + i * 1.4))));
  const { w, d } = DEPOT;
  return (
    <group position={[0, y, 0]}>
      {/* parapet */}
      <Box size={[w, 0.06, 0.03]} pos={[0, 0.03, d / 2 - 0.015]} color={RED} />
      <Box size={[w, 0.06, 0.03]} pos={[0, 0.03, -d / 2 + 0.015]} color={RED} />
      <Box size={[0.03, 0.06, d]} pos={[w / 2 - 0.015, 0.03, 0]} color={RED} />
      <Box size={[0.03, 0.06, d]} pos={[-w / 2 + 0.015, 0.03, 0]} color={RED} />
      <Box size={[0.75, 0.1, 0.4]} pos={[-0.2, 0.05, -0.1]} color="#CFCAC0" />
      {[-0.42, 0.02].map((x, i) => (
        <group key={x} position={[x, 0.1, -0.1]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.1, 14, 1, true]} />
            <meshStandardMaterial color="#AEB5BD" side={2} metalness={0.3} roughness={0.5} flatShading />
          </mesh>
          <Cyl r={0.125} h={0.01} pos={[0, -0.03, 0]} color="#252A31" seg={14} />
          <group ref={(g) => void (fans.current[i] = g)}>
            {[0, 1, 2].map((k) => (
              <Box key={k} size={[0.22, 0.008, 0.045]} pos={[0, 0, 0]} rot={[0.3, (k * Math.PI) / 3, 0]} color="#8C939B" shadow={false} />
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}

function Crates({ pos }: { pos: Vec3 }) {
  const tones = ['#B4824F', '#C8955C', '#A8774A'];
  const items: { p: Vec3; c: string }[] = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) items.push({ p: [i * 0.13, 0.085, j * 0.13], c: tones[(i + j) % 3] });
  items.push({ p: [0.065, 0.18, 0.065], c: tones[2] });
  return (
    <group position={pos}>
      <Box size={[0.3, 0.035, 0.3]} pos={[0.065, 0.018, 0.065]} color="#8A6A45" />
      {items.map(({ p, c }, i) => (
        <group key={i}>
          <Box size={[0.115, 0.095, 0.115]} pos={p} color={c} />
          <Box size={[0.12, 0.012, 0.12]} pos={[p[0], p[1] + 0.02, p[2]]} color="#7D5A38" shadow={false} />
        </group>
      ))}
    </group>
  );
}

export function GfsIsland() {
  const { w, d, h } = DEPOT;
  const back = FRONT + Math.PI;
  const berm = useMemo(() => [...arc(ISLAND.R + 0.04, 3.7, back - 1.3, back + 1.3, 8), ...arc(ISLAND.R - 0.42, 3.7, back + 1.3, back - 1.3, 8, 0.05)], [back]);
  return (
    <group>
      <IslandBase seed={3.7} skirt="#5D4232" cap="#9BA0A8" rockColor="#7E7468" />
      <Prism outline={berm} y0={-0.01} y1={0.13} bottomScale={1} color="#6D9450" />
      <group position={[0.1, 0, 0.05]} rotation={[0, FRONT, 0]}>
        <group position={[0, 0, -0.2]}>
          <Box size={[w, h, d]} pos={[0, h / 2, 0]} color={WALL} />
          <BoxInstances items={Array.from({ length: 12 }, (_, i) => ({ pos: [-w / 2 + 0.08 + i * 0.149, (h - 0.12) / 2, -d / 2 - 0.005] as Vec3, size: [0.012, h - 0.12, 0.01] as Vec3 }))} color="#D2CDC3" shadow={false} />
          <Box size={[w + 0.03, 0.11, d + 0.03]} pos={[0, h - 0.055, 0]} color={RED} />
          <Box size={[w - 0.02, 0.02, d - 0.02]} pos={[0, h + 0.002, 0]} color="#BDB8AF" />
          <Sign text="GFS" bg={RED} fg="#FFFFFF" w={0.3} h={0.08} pos={[0.05, h - 0.055, d / 2 + 0.024]} glow={0.6} />
          {[-0.2, 0.2].map((z) => (
            <FramedWindow key={z} w={0.12} h={0.14} pos={[w / 2, 0.24, z]} rot={[0, Math.PI / 2, 0]} />
          ))}
          <FramedWindow w={0.12} h={0.22} pos={[0.12, 0.11, d / 2]} door frame="#9EA4AB" />
          <LoadingBays />
          <ServerAtrium />
          <RoofFans y={h} />
        </group>
        <Truck pos={[-w / 2 + 0.28, 0, 0.62]} rot={-Math.PI / 2} />
        <Crates pos={[-0.28, 0, 0.45]} />
        {[-0.98, -0.45].map((x) => (
          <Cyl key={x} r={0.016} h={0.1} pos={[x, 0.05, 0.38]} color="#F2C230" seg={8} />
        ))}
        {/* painted bay lines */}
        {[-0.95, -0.55, -0.15].map((x) => (
          <Box key={x} size={[0.02, 0.004, 0.55]} pos={[x, 0.002, 0.55]} color="#F3F5F8" shadow={false} />
        ))}
        <PostLantern pos={[0.55, 0, 0.55]} />
        <PostLantern pos={[-1.2, 0, 0.3]} />
      </group>
      <TieredPine pos={[-1.15, 0.13, -1.15]} s={1.2} seed={11} />
      <TieredPine pos={[-0.55, 0.13, -1.55]} s={1.05} seed={12} />
      <TieredPine pos={[-1.55, 0.13, -0.5]} s={1.0} seed={13} />
      <TieredPine pos={[-0.95, 0.13, -1.5]} s={0.85} seed={14} />
    </group>
  );
}
