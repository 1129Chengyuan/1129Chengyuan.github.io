import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { Boulder, Cyl, DeciduousTree, FRONT, IslandBase, Prism, TieredPine, type Pt, type Vec3 } from '../islandHelpers';

/*
 * The Pokémon game: a grassy route island. A low-poly capture ball lies at the
 * end of a dirt path, shut and tipped a little, as if it had rolled there.
 * Tall-grass patches, pines, a round tree, flowers and boulders around it.
 */

const SEED = 8.3;
const BALL_R = 0.62;
const SEGS = 12; // facets round the ball: low-poly
const RED = '#D8402F';
const WHITE = '#F3EFE6';
const BAND = '#22252B';

/** a hemisphere: `top` for the upper half, with its half of the black band */
function Half({ top, color }: { top: boolean; color: string }) {
  return (
    <group>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[BALL_R, SEGS, SEGS / 2, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color={color} roughness={0.45} flatShading />
      </mesh>
      {/* the black band along the rim */}
      <mesh position={[0, top ? 0.035 : -0.035, 0]} castShadow>
        <cylinderGeometry args={[BALL_R * 1.015, BALL_R * 1.015, 0.07, SEGS, 1, true]} />
        <meshStandardMaterial color={BAND} roughness={0.6} flatShading side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** the ball, shut, tipped over a little as if it had rolled to a stop */
function Ball() {
  return (
    <group position={[0.05, BALL_R * 0.94, -0.05]} rotation-y={FRONT}>
      <group rotation={[-0.3, 0, 0.22]}>
        <Half top={false} color={WHITE} />
        <Half top color={RED} />
        {/* the button, on the front of the band */}
        <group position={[0, 0, BALL_R * 1.0]} rotation-x={Math.PI / 2}>
          <Cyl r={0.15} h={0.06} pos={[0, 0, 0]} color={BAND} seg={SEGS} />
          <Cyl r={0.1} h={0.08} pos={[0, 0.01, 0]} color={WHITE} seg={SEGS} rough={0.35} />
        </group>
      </group>
    </group>
  );
}

/** a clump of tall grass: a few faceted blades leaning out */
function TallGrass({ pos, n = 7, seed = 1 }: { pos: Vec3; n?: number; seed?: number }) {
  const blades = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const a = i * 2.39 + seed;
        const r = 0.05 + ((i * 37 + seed * 11) % 7) * 0.018;
        const h = 0.2 + ((i * 13 + seed * 5) % 5) * 0.035;
        return { x: Math.sin(a) * r, z: Math.cos(a) * r, h, lean: [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25] as Vec3, dark: i % 2 === 0 };
      }),
    [n, seed],
  );
  return (
    <group position={pos}>
      {blades.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation={b.lean}>
          <Cyl r={0} rb={0.045} h={b.h} pos={[0, b.h / 2, 0]} color={b.dark ? '#3F7F35' : '#5A9A42'} seg={4} />
        </group>
      ))}
    </group>
  );
}

function Flower({ pos, color }: { pos: Vec3; color: string }) {
  return (
    <group position={pos}>
      <Cyl r={0.008} h={0.1} pos={[0, 0.05, 0]} color="#4E8A3C" seg={4} />
      <mesh position={[0, 0.11, 0]} castShadow>
        <icosahedronGeometry args={[0.035, 0]} />
        <meshStandardMaterial color={color} roughness={0.6} flatShading />
      </mesh>
    </group>
  );
}

/** the dirt path from the front edge up to the ball */
function Path() {
  const outline = useMemo<Pt[]>(() => {
    const along = (t: number, side: number): Pt => {
      const d = 1.95 - t * 1.45; // from the rim inwards
      const w = 0.26 - t * 0.06 + Math.sin(t * 9) * 0.02;
      const bend = Math.sin(t * 3.2) * 0.18;
      const a = FRONT + bend / d;
      const nx = Math.cos(a), nz = -Math.sin(a);
      return [Math.sin(a) * d + nx * w * side, Math.cos(a) * d + nz * w * side];
    };
    const ts = [0, 0.2, 0.4, 0.6, 0.8, 1];
    return [...ts.map((t) => along(t, 1)), ...ts.reverse().map((t) => along(t, -1))];
  }, []);
  return <Prism outline={outline} y0={-0.01} y1={0.012} color="#C9A878" />;
}

export function PokeballIsland() {
  return (
    <group>
      <IslandBase seed={SEED} cap="#79B356" skirt="#5E4330" rocks={4} rockColor="#80786C" />
      <Path />
      <Ball />
      <TieredPine pos={[-1.15, 0, -0.55]} s={1.15} seed={3} />
      <TieredPine pos={[-0.75, 0, -1.25]} s={0.95} seed={5} />
      <TieredPine pos={[-1.45, 0, 0.2]} s={0.8} seed={7} />
      <DeciduousTree pos={[0.95, 0, -1.05]} s={0.95} seed={4} />
      <TallGrass pos={[1.15, 0, 0.1]} n={9} seed={1} />
      <TallGrass pos={[0.85, 0, 0.55]} n={7} seed={2} />
      <TallGrass pos={[-0.35, 0, 1.15]} n={8} seed={3} />
      <TallGrass pos={[-0.85, 0, 0.75]} n={6} seed={4} />
      <TallGrass pos={[0.3, 0, -1.3]} n={7} seed={5} />
      <TallGrass pos={[1.4, 0, -0.45]} n={6} seed={6} />
      <Flower pos={[0.55, 0, 1.1]} color="#F4D35E" />
      <Flower pos={[0.68, 0, 1.0]} color="#F7F3EA" />
      <Flower pos={[-0.6, 0, 0.35]} color="#E86A92" />
      <Flower pos={[-0.5, 0, 0.48]} color="#F4D35E" />
      <Flower pos={[1.05, 0, 0.85]} color="#E86A92" />
      <Boulder pos={[-0.25, 0.02, -0.95]} r={0.16} seed={21} color="#8A8F94" />
      <Boulder pos={[1.25, 0.02, 0.85]} r={0.12} seed={22} color="#8A8F94" />
    </group>
  );
}
