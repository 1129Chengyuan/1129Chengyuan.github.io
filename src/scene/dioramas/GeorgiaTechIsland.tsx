import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { Bench, Box, Cyl, DeciduousTree, FlankRocks, FramedWindow, FRONT, GableRoof, ISLAND, PostLantern, Prism, TieredPine, rim, useShape, type Vec3 } from '../islandHelpers';
import { createClockTexture } from '../textures';

/*
 * Georgia Tech: a terraced campus mound with a cream stone lip. A red-brick
 * hall with cream eaves, a ribbed slate roof and a four-column portico sits on
 * the upper terrace; a stepped clocktower with four working clock faces rises
 * on its right. Stone paths run down from the portico steps to a sunken
 * octagonal fountain, between grassy mounds, benches, trees and lanterns.
 */

const R = ISLAND.R;
const SEED = 6.6;
const BRICK = '#A94B3B';
const CREAM = '#EFE9DD';
const SLATE = '#2D3846';
const STONE = '#DDD7CB';
const TERRACE = 0.16;

/** `grounded`: no earth skirt or flank rocks, so the campus sits flat on the ground (the scroll dive's landing). */
function CampusBase({ grounded }: { grounded: boolean }) {
  const cap = useMemo(() => rim(R + 0.06, SEED), []);
  const lipOuter = useMemo(() => rim(R + 0.07, SEED, 0, Math.PI * 2, 22), []);
  const lipInner = useMemo(() => rim(R - 0.02, SEED, 0, Math.PI * 2, 22), []);
  const skirt = useMemo(() => rim(R, SEED), []);
  // upper terrace: the back part of the mound, cut along a line across the island
  const terrace = useMemo(() => {
    const pts = rim(R - 0.12, SEED, FRONT + Math.PI / 2 - 0.15, FRONT + Math.PI * 1.5 + 0.15, 11, 0.12);
    pts.pop(); // drop the centre: close straight across instead
    return pts.map(([x, z]) => [x - Math.sin(FRONT) * 0.15, z - Math.cos(FRONT) * 0.15] as [number, number]);
  }, []);
  return (
    <group>
      <Prism outline={cap} y0={-ISLAND.cap} y1={0} color="#6DA04E" />
      <Prism outline={lipOuter} holes={[lipInner]} y0={-0.02} y1={0.05} color={STONE} />
      {!grounded && <Prism outline={skirt} y0={-ISLAND.cap - ISLAND.skirt} y1={-ISLAND.cap} bottomScale={ISLAND.taper} color="#5D4232" />}
      <Prism outline={terrace} y0={-0.01} y1={TERRACE} color="#64974A" />
      {!grounded && <FlankRocks seed={SEED} R={R} skirtH={ISLAND.skirt} n={4} color="#7E7468" />}
    </group>
  );
}

function ClockFace({ pos, rot }: { pos: Vec3; rot: Vec3 }) {
  const hour = useRef<Group>(null);
  const minute = useRef<Group>(null);
  useFrame(() => {
    const d = new Date();
    const m = d.getMinutes() + d.getSeconds() / 60;
    const h = (d.getHours() % 12) + m / 60;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2;
  });
  return (
    <group position={pos} rotation={rot}>
      <Cyl r={0.085} h={0.02} pos={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} color={CREAM} seg={20} />
      <mesh position={[0, 0, 0.0105]}>
        <circleGeometry args={[0.072, 24]} />
        <meshStandardMaterial map={createClockTexture()} emissive="#FFE9B8" emissiveIntensity={0.35} emissiveMap={createClockTexture()} />
      </mesh>
      {/* each hand is offset inside a group so it turns about the dial's centre */}
      <group ref={hour} position={[0, 0, 0.013]}>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[0.01, 0.045, 0.003]} />
          <meshStandardMaterial color={SLATE} />
        </mesh>
      </group>
      <group ref={minute} position={[0, 0, 0.015]}>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.006, 0.065, 0.003]} />
          <meshStandardMaterial color={SLATE} />
        </mesh>
      </group>
    </group>
  );
}

function ClockTower({ pos }: { pos: Vec3 }) {
  return (
    <group position={pos}>
      <Box size={[0.36, 0.06, 0.36]} pos={[0, 0.03, 0]} color={STONE} />
      <Box size={[0.3, 0.8, 0.3]} pos={[0, 0.46, 0]} color={BRICK} />
      {[0.25, 0.55].map((y) => (
        <FramedWindow key={y} w={0.08} h={0.14} pos={[0, y, 0.15]} frame={CREAM} t={0.018} />
      ))}
      <FramedWindow w={0.08} h={0.14} pos={[0.15, 0.4, 0]} rot={[0, Math.PI / 2, 0]} frame={CREAM} t={0.018} />
      {/* cream corner quoins */}
      {[
        [0.15, 0.15],
        [-0.15, 0.15],
        [0.15, -0.15],
        [-0.15, -0.15],
      ].map(([x, z], i) => (
        <Box key={i} size={[0.04, 0.8, 0.04]} pos={[x, 0.46, z]} color={CREAM} />
      ))}
      <Box size={[0.36, 0.05, 0.36]} pos={[0, 0.885, 0]} color={CREAM} />
      <Box size={[0.26, 0.3, 0.26]} pos={[0, 1.06, 0]} color={BRICK} />
      <ClockFace pos={[0, 1.07, 0.13]} rot={[0, 0, 0]} />
      <ClockFace pos={[0.13, 1.07, 0]} rot={[0, Math.PI / 2, 0]} />
      <ClockFace pos={[0, 1.07, -0.13]} rot={[0, Math.PI, 0]} />
      <ClockFace pos={[-0.13, 1.07, 0]} rot={[0, -Math.PI / 2, 0]} />
      <Box size={[0.32, 0.04, 0.32]} pos={[0, 1.23, 0]} color={CREAM} />
      <mesh position={[0, 1.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.22, 0.32, 4]} />
        <meshStandardMaterial color={SLATE} roughness={0.7} flatShading />
      </mesh>
      <Cyl r={0.007} h={0.12} pos={[0, 1.62, 0]} color="#C9A74A" metal={0.6} seg={6} />
    </group>
  );
}

function Hall() {
  const pediment = useShape(
    [
      [-0.23, 0],
      [0.23, 0],
      [0, 0.1],
    ],
    0.2,
  );
  const w = 1.15;
  const d = 0.55;
  const h = 0.44;
  return (
    <group>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} color={BRICK} />
      <Box size={[w + 0.03, 0.04, d + 0.03]} pos={[0, 0.02, 0]} color={STONE} />
      <Box size={[w + 0.04, 0.035, d + 0.04]} pos={[0, h - 0.017, 0]} color={CREAM} />
      {[-0.44, -0.27, 0.27, 0.44].map((x) =>
        [0.13, 0.31].map((y) => <FramedWindow key={`${x}${y}`} w={0.1} h={0.12} pos={[x, y, d / 2]} frame="#F5F5F0" t={0.018} />),
      )}
      {[-0.12, 0.12].map((z) => (
        <FramedWindow key={z} w={0.1} h={0.12} pos={[w / 2, 0.26, z]} rot={[0, Math.PI / 2, 0]} frame="#F5F5F0" t={0.018} />
      ))}
      <group position={[0, h, 0]}>
        <GableRoof w={w} d={d} rise={0.26} color={SLATE} rib="#232C38" trim={CREAM} gableColor={BRICK} eave={0.12} overhang={0.08} ribs={4} />
      </group>
      {/* portico: four slender columns, entablature and pediment over the door */}
      <group position={[0, 0, d / 2]}>
        <FramedWindow w={0.13} h={0.24} pos={[0, 0.12, 0]} door frame={CREAM} />
        <Box size={[0.42, 0.03, 0.2]} pos={[0, 0.015, 0.1]} color={STONE} />
        {[-0.16, -0.055, 0.055, 0.16].map((x) => (
          <Cyl key={x} r={0.016} h={0.33} pos={[x, 0.195, 0.16]} color="#FAFAF7" seg={8} />
        ))}
        <Box size={[0.42, 0.04, 0.22]} pos={[0, 0.38, 0.1]} color={CREAM} />
        <mesh geometry={pediment} position={[0, 0.4, 0.1]} castShadow>
          <meshStandardMaterial color={CREAM} flatShading />
        </mesh>
      </group>
    </group>
  );
}

function Fountain({ pos }: { pos: Vec3 }) {
  const jet = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (jet.current) jet.current.scale.y = 1 + Math.sin(clock.elapsedTime * 3) * 0.18;
  });
  return (
    <group position={pos}>
      {/* sunken: a stone rim around water set below the lawn */}
      <mesh position={[0, 0.02, 0]} rotation={[0, Math.PI / 8, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.32, 0.05, 8, 1, true]} />
        <meshStandardMaterial color={STONE} side={2} flatShading />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]}>
        <ringGeometry args={[0.27, 0.33, 8]} />
        <meshStandardMaterial color={STONE} flatShading />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]}>
        <circleGeometry args={[0.28, 8]} />
        <meshStandardMaterial color="#4BA3C7" roughness={0.12} emissive="#4BA3C7" emissiveIntensity={0.15} />
      </mesh>
      <Cyl r={0.05} h={0.1} pos={[0, 0.03, 0]} color={STONE} seg={8} />
      <mesh ref={jet} position={[0, 0.13, 0]}>
        <coneGeometry args={[0.035, 0.14, 8]} />
        <meshStandardMaterial color="#BFE6F5" transparent opacity={0.8} roughness={0.1} />
      </mesh>
    </group>
  );
}

function Path({ from, to }: { from: [number, number]; to: [number, number] }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  return <Box size={[0.13, 0.012, len]} pos={[(from[0] + to[0]) / 2, 0.006, (from[1] + to[1]) / 2]} rot={[0, Math.atan2(dx, dz), 0]} color="#E8DFC9" shadow={false} />;
}

export function GeorgiaTechIsland({ grounded = false }: { grounded?: boolean }) {
  return (
    <group>
      <CampusBase grounded={grounded} />
      <group rotation={[0, FRONT, 0]}>
        <group position={[-0.15, TERRACE, -0.55]}>
          <Hall />
        </group>
        <ClockTower pos={[0.72, TERRACE, -0.6]} />
        {/* portico steps down from the terrace */}
        {[0, 1, 2].map((k) => (
          <Box key={k} size={[0.42, 0.055, 0.08]} pos={[-0.15, TERRACE - 0.03 - k * 0.05, 0.13 + k * 0.07]} color={STONE} />
        ))}
        <Path from={[-0.15, 0.32]} to={[0, 0.75]} />
        <Path from={[-0.75, 1.3]} to={[0, 0.75]} />
        <Path from={[0.75, 1.3]} to={[0, 0.75]} />
        <Path from={[-1.2, 0.25]} to={[-0.28, 0.65]} />
        <Path from={[1.2, 0.25]} to={[0.28, 0.65]} />
        <Fountain pos={[0, 0, 0.78]} />
        <mesh position={[-1.0, -0.06, 0.85]} scale={[0.38, 0.2, 0.32]} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#5F9A45" roughness={0.9} flatShading />
        </mesh>
        <mesh position={[1.0, -0.06, 0.85]} scale={[0.34, 0.18, 0.36]} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#5F9A45" roughness={0.9} flatShading />
        </mesh>
        <Bench pos={[-0.42, 0, 0.98]} rot={Math.PI * 0.78} />
        <Bench pos={[0.42, 0, 0.98]} rot={-Math.PI * 0.78} />
        <DeciduousTree pos={[-1.1, TERRACE, -0.55]} s={1.1} seed={41} />
        <DeciduousTree pos={[-0.75, TERRACE, -1.15]} s={1.0} seed={42} />
        <TieredPine pos={[0.2, TERRACE, -1.25]} s={1.1} seed={43} />
        <DeciduousTree pos={[1.15, TERRACE, -0.85]} s={0.95} seed={44} />
        <TieredPine pos={[1.3, 0, 0.1]} s={0.95} seed={45} />
        <DeciduousTree pos={[-1.35, 0, 0.15]} s={0.9} seed={46} />
        <PostLantern pos={[-0.45, 0, 0.45]} />
        <PostLantern pos={[0.45, 0, 0.45]} />
      </group>
    </group>
  );
}
