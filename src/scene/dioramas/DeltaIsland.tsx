import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial } from 'three';
import { Box, Cyl, FramedWindow, IslandBase, PostLantern, Sign, TieredPine, useShape, type Vec3 } from '../islandHelpers';
import { createRunwayTexture } from '../textures';

/*
 * Delta: a green hillside airfield. A raised runway cuts across the front, an
 * ATC tower with a glowing glass cab, spinning radar and blinking beacon
 * stands back-left, a white-and-navy terminal with a jet bridge and a parked
 * jet sits right, and a jet circles high above drifting clouds.
 */

const NAVY = '#003A70';

/** The widget: an upper red triangle over a wider crimson base, a thin gap between, pointing up. Height s. */
export function Widget({ s, pos, rot }: { s: number; pos: Vec3; rot?: Vec3 }) {
  const W = s * 0.95;
  const cut = 0.42 * s;
  const gap = 0.025 * (s / 0.25);
  const half = (y: number) => (W / 2) * (1 - y / s);
  const top = useShape(
    [
      [-half(cut + gap / 2), cut + gap / 2],
      [half(cut + gap / 2), cut + gap / 2],
      [0, s],
    ],
    0.02,
  );
  const base = useShape(
    [
      [-W / 2, 0],
      [W / 2, 0],
      [half(cut - gap / 2), cut - gap / 2],
      [-half(cut - gap / 2), cut - gap / 2],
    ],
    0.02,
  );
  return (
    <group position={pos} rotation={rot}>
      <mesh geometry={top} castShadow>
        <meshStandardMaterial color="#E01933" roughness={0.5} />
      </mesh>
      <mesh geometry={base} castShadow>
        <meshStandardMaterial color="#98002E" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Runway() {
  return (
    <group position={[0.8, 0, 0.8]} rotation={[0, Math.PI / 4, 0]}>
      <Box size={[2.5, 0.06, 0.5]} pos={[0, 0.03, 0]} color="#3A3F48" />
      <mesh position={[0, 0.061, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.46, 0.46]} />
        <meshStandardMaterial map={createRunwayTexture()} roughness={0.85} />
      </mesh>
    </group>
  );
}

function AtcTower({ pos }: { pos: Vec3 }) {
  const radar = useRef<Group>(null);
  const beacon = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }, dt) => {
    if (radar.current) radar.current.rotation.y += dt * 1.5;
    if (beacon.current) beacon.current.emissiveIntensity = Math.sin(clock.elapsedTime * 3) > 0.45 ? 3.5 : 0.2;
  });
  const H = 1.35;
  return (
    <group position={pos}>
      <Cyl r={0.2} rb={0.24} h={0.1} pos={[0, 0.05, 0]} color="#CFCAC0" seg={8} />
      <Cyl r={0.085} rb={0.13} h={H} pos={[0, H / 2, 0]} color="#E8E4DC" seg={8} />
      {[0.35, 0.7, 1.05].map((y) => (
        <FramedWindow key={y} w={0.05} h={0.08} pos={[Math.sin(Math.PI / 4) * 0.115, y, Math.cos(Math.PI / 4) * 0.115]} rot={[0, Math.PI / 4, 0]} mullions={false} t={0.014} />
      ))}
      <Cyl r={0.19} rb={0.1} h={0.08} pos={[0, H + 0.04, 0]} color="#E8E4DC" seg={8} />
      {/* flared glass cab glowing amber inside */}
      <Cyl r={0.25} rb={0.19} h={0.2} pos={[0, H + 0.18, 0]} color="#FFC46B" seg={8} glow={1.2} emissive="#FFB347" rough={0.25} />
      {Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8).map((a) => (
        <Box key={a} size={[0.02, 0.21, 0.02]} pos={[Math.sin(a) * 0.225, H + 0.18, Math.cos(a) * 0.225]} rot={[Math.cos(a) * 0.28, 0, -Math.sin(a) * 0.28]} color="#2D3440" />
      ))}
      <Cyl r={0.28} rb={0.26} h={0.05} pos={[0, H + 0.305, 0]} color="#E8E4DC" seg={8} />
      <Cyl r={0.05} h={0.06} pos={[0, H + 0.36, 0]} color="#BFBAB0" seg={8} />
      <group ref={radar} position={[0, H + 0.41, 0]}>
        <Box size={[0.26, 0.05, 0.025]} pos={[0, 0, 0]} color="#F5F6F7" />
      </group>
      <mesh position={[0, H + 0.47, 0]}>
        <sphereGeometry args={[0.025, 8, 6]} />
        <meshStandardMaterial ref={beacon} color="#E5484D" emissive="#FF2A2A" emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <Box size={[0.17, 0.17, 0.02]} pos={[Math.sin(Math.PI / 4) * 0.13, H - 0.18, Math.cos(Math.PI / 4) * 0.13]} rot={[0, Math.PI / 4, 0]} color="#FFFFFF" />
      <Widget s={0.13} pos={[Math.sin(Math.PI / 4) * 0.145, H - 0.245, Math.cos(Math.PI / 4) * 0.145]} rot={[0, Math.PI / 4, 0]} />
    </group>
  );
}

function Terminal() {
  const w = 1.15;
  const d = 0.5;
  const h = 0.34;
  return (
    <group position={[0.65, 0, -0.45]} rotation={[0, 0, 0]}>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} color="#F4F5F7" />
      <Box size={[w + 0.08, 0.06, d + 0.1]} pos={[0, h + 0.03, 0.02]} color={NAVY} />
      <Box size={[w * 0.45, 0.12, d * 0.5]} pos={[-0.2, h + 0.12, -0.05]} color="#E2E5EA" />
      {[-0.42, -0.24, -0.06, 0.12].map((x) => (
        <FramedWindow key={x} w={0.12} h={0.17} pos={[x, 0.17, d / 2]} frame="#F5F5F0" />
      ))}
      <FramedWindow w={0.14} h={0.22} pos={[0.34, 0.11, d / 2]} door frame={NAVY} />
      {[-0.3, 0, 0.3].map((z) => (
        <FramedWindow key={z} w={0.1} h={0.15} pos={[w / 2, 0.17, z * 0.6]} rot={[0, Math.PI / 2, 0]} frame="#F5F5F0" />
      ))}
      <Sign text="DELTA" bg={NAVY} fg="#FFFFFF" w={0.36} h={0.09} pos={[0.05, h + 0.12, d / 2 + 0.06]} glow={0.6} />
      <Widget s={0.11} pos={[0.36, h + 0.065, d / 2 + 0.06]} />
      {/* articulated jet bridge: two boxed sections on a support */}
      <Box size={[0.09, 0.09, 0.26]} pos={[-0.25, 0.2, d / 2 + 0.13]} color="#D8DCE1" />
      <Box size={[0.09, 0.09, 0.24]} pos={[-0.18, 0.2, d / 2 + 0.36]} rot={[0, -0.5, 0]} color="#D8DCE1" />
      <Cyl r={0.018} h={0.16} pos={[-0.14, 0.08, d / 2 + 0.44]} color="#5E656D" seg={6} />
    </group>
  );
}

/** A jet pointing along +x. */
export function Jet({ s = 1 }: { s?: number }) {
  const fin = useShape(
    [
      [0, 0],
      [0.1, 0],
      [0.02, 0.11],
      [-0.035, 0.11],
    ],
    0.014,
  );
  return (
    <group scale={s}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[0.036, 0.4, 4, 10]} />
        <meshStandardMaterial color="#F7F8FA" roughness={0.4} />
      </mesh>
      <Box size={[0.03, 0.014, 0.05]} pos={[0.22, 0.016, 0]} color="#1E2A3D" />
      <Box size={[0.12, 0.012, 0.52]} pos={[0, -0.012, 0]} color="#E8EAEE" />
      <Box size={[0.06, 0.01, 0.2]} pos={[-0.2, 0.012, 0]} color="#E8EAEE" />
      <Cyl r={0.02} h={0.07} pos={[0.03, -0.04, 0.13]} rot={[0, 0, Math.PI / 2]} color="#BCC3CB" seg={8} />
      <Cyl r={0.02} h={0.07} pos={[0.03, -0.04, -0.13]} rot={[0, 0, Math.PI / 2]} color="#BCC3CB" seg={8} />
      <mesh geometry={fin} position={[-0.28, 0.025, 0]} castShadow>
        <meshStandardMaterial color={NAVY} />
      </mesh>
      <Widget s={0.05} pos={[-0.23, 0.06, 0.009]} />
      <Box size={[0.4, 0.01, 0.074]} pos={[0, -0.008, 0]} color={NAVY} shadow={false} />
    </group>
  );
}

function Cloud({ pos, s }: { pos: Vec3; s: number }) {
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 0.15],
    [0.15, -0.03, 0.02, 0.11],
    [-0.15, -0.04, -0.01, 0.1],
    [0.05, 0.06, -0.05, 0.1],
  ];
  return (
    <group position={pos} scale={s}>
      {puffs.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]}>
          <icosahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color="#F4F6FA" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Sky() {
  const jet = useRef<Group>(null);
  const clouds = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (jet.current) {
      const a = t * 0.35;
      jet.current.position.set(Math.cos(a) * 1.75, 2.0 + Math.sin(t * 0.7) * 0.04, Math.sin(a) * 1.75);
      jet.current.rotation.set(0, -a - Math.PI / 2, 0);
      jet.current.rotateX(-0.35);
    }
    if (clouds.current) clouds.current.rotation.y = t * 0.03;
  });
  return (
    <group>
      <group ref={jet}>
        <Jet s={0.8} />
      </group>
      <group ref={clouds}>
        <Cloud pos={[-1.3, 1.55, 0.6]} s={1} />
        <Cloud pos={[1.2, 1.7, -0.9]} s={0.85} />
        <Cloud pos={[0.4, 1.45, 1.35]} s={0.7} />
      </group>
    </group>
  );
}

export function DeltaIsland() {
  const hill = useMemo(() => [-0.75, -0.08, -0.85] as Vec3, []);
  return (
    <group>
      <IslandBase seed={2.1} skirt="#5D4232" cap="#6D9450" rockColor="#7E7468" />
      {/* the grassy back ridge */}
      <mesh position={hill} scale={[1.05, 0.32, 0.75]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#5F8A45" roughness={0.9} flatShading />
      </mesh>
      {/* concrete apron by the terminal */}
      <Box size={[1.3, 0.02, 0.7]} pos={[0.5, 0.01, 0.1]} rot={[0, Math.PI / 4, 0]} color="#A9AEB5" />
      <Runway />
      <AtcTower pos={[-0.55, 0.12, -0.55]} />
      <Terminal />
      <group position={[0.85, 0.085, 0.25]} rotation={[0, Math.PI * 0.75, 0]}>
        <Jet s={1} />
      </group>
      <TieredPine pos={[-1.2, 0.05, -0.75]} s={1.15} seed={1} />
      <TieredPine pos={[-0.85, 0.15, -1.25]} s={1.3} seed={2} />
      <TieredPine pos={[-0.15, 0.05, -1.35]} s={1.0} seed={3} />
      <PostLantern pos={[0.05, 0, 0.35]} />
      <Sky />
    </group>
  );
}
