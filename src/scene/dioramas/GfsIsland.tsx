import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, DoubleSide, Mesh, Plane, PlaneGeometry, SRGBColorSpace, Vector3, type Group, type Material, type MeshStandardMaterial } from 'three';
import { Dynamic, Box, BoxInstances, chamferRect, Cyl, DeciduousTree, Plinth, prismGeometry, Sign, TieredPine, useClipWalls, useDisposable, type Pt, type Tier, type Vec3 } from '../islandHelpers';
import { createGlowTexture, createPanelWallTexture, createTrailerTexture, hash } from '../textures';
import { Person, rigOf, stride, type Rig } from './CapstonePeople';
import { AXLE_TO_REAR, DOCK_Z, FIELDS, HITCH_TO_AXLE, LANE_IN, LANE_OUT, LOOP_DOCKS, planTrucks, poseAt } from './gfsTrucks';

/*
 * Gordon Food Service: its headquarters and a distribution centre, on a
 * clean square model base (cut corners, cream sides, a grey band and a thin
 * red line), laid square to the view.
 *
 * At the back stands the refrigerated distribution centre: pale tilt-up
 * panels under a red band and the Gordon Food Service name, five dock doors
 * with black seals, bumpers and red/green dock lights, condensers turning on
 * its roof. In front of it, the truck court: two trailers sit at the outer
 * docks loading, and three semis (red tractors, white reefer trailers in the
 * company's red and grey) take turns at the other three. Every period one
 * pulls out (its dock door rolls down first, its light turns green), drives
 * out onto the road and away; then the next drives in off the road, turns
 * into the court, pulls past its dock and backs in, trailer first, the
 * tractor squaring up behind it; the door rolls up and the light turns red
 * (the paths are worked out in gfsTrucks.ts). By the right-hand door a
 * forklift shuttles pallets into a box truck.
 *
 * To the right of the court stands the headquarters as it is in Wyoming,
 * Michigan: three storeys of tan precast with long bands of glass, a glass
 * entry pavilion under the company name, a canopy, and three flags waving on
 * their poles out front, with people about the entrance. Along the front
 * runs the road, with cars and Gordon box trucks passing between the
 * trucks' turns; beyond it a pond with a fountain, the monument sign, trees,
 * and the visitor car park. Vehicles leave and arrive through invisible walls
 * at the base's edges, and the forklift drives into the building through
 * one, so nothing pops in or out of sight.
 */

const RED = '#C8102E';
const GREY = '#4A4F57';
const HALF = 1.45;
const CH = 0.45;
const GRASS = '#A3B88E';
const ASPHALT = '#545A62';
const CONCRETE = '#CFCCC4';

const DC = { x0: -1.05, x1: 1.05, z0: -1.3, z1: DOCK_Z, h: 0.3 };
const DOCKS = [-0.95, -0.7, ...[...LOOP_DOCKS].reverse()]; // left to right; the outer two hold parked trailers
const PARKED_DOCKS = [-0.95, -0.7];
const DOOR = { w: 0.09, y0: 0.04, y1: 0.138 };
const COURT = { x0: -1.22, x1: 0.3, z0: DC.z1, z1: 0.32 };
const ROAD = { z0: 0.32, z1: 0.52 };
const HQ = { x0: 0.42, x1: 1.27, z0: -0.42, z1: -0.14, h: 0.32 };
const ENTRY_X = (HQ.x0 + HQ.x1) / 2;
const SIDE_DOOR_X = 0.3; // the forklift's ground-level door
const POND: Pt = [-0.6, 0.93];
const PEOPLE = 0.45; // the plaza people are drawn for Capstone's scale; here they stand beside trucks

const TIERS: Tier[] = [
  [0.05, 0, GRASS, false, 1],
  [0.13, 0.014, '#EEEBE4', false, 1],
  [0.008, 0.01, RED, true, 1],
  [0.06, 0.02, GREY, false, 1],
  [0.12, 0.08, '#1E2228', false, 0.94],
];
const outline = (inset: number) => chamferRect(-HALF + inset, HALF - inset, -HALF + inset, HALF - inset, CH - inset * 0.4);

const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- the ground ---------------- */

function Slab({ pts, y0, y1, color, rough = 0.9 }: { pts: Pt[]; y0: number; y1: number; color: string; rough?: number }) {
  const g = useDisposable(() => prismGeometry(pts, y0, y1), [JSON.stringify(pts), y0, y1]);
  return (
    <mesh geometry={g} receiveShadow>
      <meshStandardMaterial color={color} roughness={rough} flatShading />
    </mesh>
  );
}

const rect = (x0: number, x1: number, z0: number, z1: number): Pt[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

function Ground() {
  const lines = useMemo(() => {
    const white: { pos: Vec3; size: Vec3 }[] = [];
    const yellow: typeof white = [];
    // the road: a double yellow centre line, white edge lines
    yellow.push({ pos: [0, 0.0102, (ROAD.z0 + ROAD.z1) / 2 - 0.004], size: [HALF * 2, 0.002, 0.004] }, { pos: [0, 0.0102, (ROAD.z0 + ROAD.z1) / 2 + 0.004], size: [HALF * 2, 0.002, 0.004] });
    white.push({ pos: [0, 0.0102, ROAD.z0 + 0.012], size: [HALF * 2, 0.002, 0.004] }, { pos: [0, 0.0102, ROAD.z1 - 0.012], size: [HALF * 2, 0.002, 0.004] });
    // the court: a stall line either side of every dock, and a yellow line along the pull-through lane
    for (let i = 0; i <= DOCKS.length; i++) {
      const x = i < DOCKS.length ? DOCKS[i] - 0.125 : DOCKS[DOCKS.length - 1] + 0.125;
      white.push({ pos: [x, 0.0102, DC.z1 + 0.2], size: [0.005, 0.002, 0.38] });
    }
    yellow.push({ pos: [(COURT.x0 + COURT.x1) / 2 + 0.05, 0.0102, -0.02], size: [COURT.x1 - COURT.x0 - 0.25, 0.002, 0.005] });
    // the car park: stalls either side of an aisle
    for (let x = 0.3; x <= 1.21; x += 0.07) for (const [z, d] of [[0.665, 0.09], [0.935, 0.09]] as const) white.push({ pos: [x, 0.0102, z], size: [0.004, 0.002, d] });
    // a zebra across the road to the headquarters' walk
    for (let k = 0; k < 7; k++) white.push({ pos: [ENTRY_X - 0.045 + k * 0.015, 0.0104, (ROAD.z0 + ROAD.z1) / 2], size: [0.008, 0.002, ROAD.z1 - ROAD.z0 - 0.03] });
    return { white, yellow };
  }, []);
  const pondRim = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    const r = 1 + Math.sin(a * 3 + 1) * 0.08;
    return [POND[0] + Math.cos(a) * 0.36 * r, POND[1] + Math.sin(a) * 0.2 * r] as Pt;
  }), []);
  const pondWater = useMemo(() => pondRim.map(([x, z]) => [POND[0] + (x - POND[0]) * 0.9, POND[1] + (z - POND[1]) * 0.86] as Pt), [pondRim]);
  return (
    <group>
      {/* the court, with a heavy concrete apron along the docks */}
      <Slab pts={rect(COURT.x0, COURT.x1, COURT.z0, COURT.z1)} y0={-0.01} y1={0.006} color={ASPHALT} />
      <Slab pts={rect(COURT.x0, COURT.x1 + 0.1, DC.z1, DC.z1 + 0.13)} y0={-0.01} y1={0.0075} color="#C4C1B9" />
      {/* the road and its sidewalks */}
      <Slab pts={rect(-HALF, HALF, ROAD.z0, ROAD.z1)} y0={-0.01} y1={0.008} color="#4A5058" />
      <Slab pts={rect(-HALF + 0.02, HALF - 0.02, ROAD.z1, ROAD.z1 + 0.05)} y0={-0.01} y1={0.012} color={CONCRETE} />
      <Slab pts={rect(COURT.x1, HALF - 0.02, ROAD.z0 - 0.04, ROAD.z0)} y0={-0.01} y1={0.012} color={CONCRETE} />
      <Slab pts={rect(COURT.x0 + 0.02, -0.62, ROAD.z0 - 0.04, ROAD.z0)} y0={-0.01} y1={0.012} color={CONCRETE} />
      {/* the headquarters: its forecourt and the walk out to the road */}
      <Slab pts={rect(HQ.x0 - 0.03, HQ.x1 + 0.03, HQ.z1, HQ.z1 + 0.1)} y0={-0.01} y1={0.011} color="#D9D3C6" />
      <Slab pts={rect(ENTRY_X - 0.035, ENTRY_X + 0.035, HQ.z1 + 0.1, ROAD.z0 - 0.04)} y0={-0.01} y1={0.011} color="#D9D3C6" />
      <Slab pts={Array.from({ length: 12 }, (_, i) => [ENTRY_X + Math.cos((i / 12) * Math.PI * 2) * 0.1, 0.13 + Math.sin((i / 12) * Math.PI * 2) * 0.07] as Pt)} y0={-0.01} y1={0.0115} color="#D9D3C6" />
      {/* the visitor car park and its entrance */}
      <Slab pts={rect(0.27, 1.24, 0.6, 0.99)} y0={-0.01} y1={0.007} color={ASPHALT} />
      <Slab pts={rect(1.08, 1.18, ROAD.z1, 0.6)} y0={-0.01} y1={0.0072} color={ASPHALT} />
      <BoxInstances items={lines.white} color="#F2F2EE" rough={0.7} shadow={false} />
      <BoxInstances items={lines.yellow} color="#E4B73E" rough={0.7} shadow={false} />
      {/* the pond: a stone edge, water set into the lawn */}
      <Slab pts={pondRim} y0={-0.01} y1={0.009} color="#BDB6A6" />
      <Dynamic><Pond water={pondWater} /></Dynamic>
    </group>
  );
}

/** the pond's water, a fountain at its middle, and rings spreading from it */
function Pond({ water }: { water: Pt[] }) {
  const jet = useRef<Group>(null);
  const rings = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (jet.current) jet.current.scale.y = 1 + Math.sin(t * 2.6) * 0.12 + Math.sin(t * 7.1) * 0.04;
    rings.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.35 + i / 3) % 1;
      m.scale.set(0.5 + k * 2.2, 0.5 + k * 1.3, 1);
      (m.material as MeshStandardMaterial).opacity = 0.55 * (1 - k);
    });
  });
  return (
    <group>
      <Slab pts={water} y0={-0.01} y1={0.0105} color="#5D9DB4" rough={0.15} />
      <group position={[POND[0], 0.011, POND[1]]}>
        <group ref={jet}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh key={i} position={[Math.cos(i) * 0.012, 0.045, Math.sin(i) * 0.012]} rotation={[Math.sin(i) * 0.25, 0, Math.cos(i) * 0.25]}>
              <cylinderGeometry args={[0.002, 0.006, 0.09, 5]} />
              <meshStandardMaterial color="#E8F6FB" transparent opacity={0.75} roughness={0.1} />
            </mesh>
          ))}
          <mesh position={[0, 0.1, 0]}>
            <icosahedronGeometry args={[0.014, 0]} />
            <meshStandardMaterial color="#F2FAFD" transparent opacity={0.7} flatShading />
          </mesh>
        </group>
        {[0, 1, 2].map((i) => (
          <mesh key={i} ref={(m) => void (rings.current[i] = m)} position={[0, 0.0012, 0]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.03, 0.036, 24]} />
            <meshStandardMaterial color="#EAF6FA" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ---------------- the distribution centre ---------------- */

/** a dock door: the dark opening, a lit interior, the roll-up door (raised by `open`), seal, bumpers, and a dock light */
function DockDoor({ x, openRef, lightRef }: { x: number; openRef: (g: Group | null) => void; lightRef: (m: MeshStandardMaterial | null) => void }) {
  const h = DOOR.y1 - DOOR.y0;
  const glow = createGlowTexture();
  return (
    <group position={[x, 0, DC.z1 + 0.0012]}>
      {/* the opening, lit warm inside */}
      <Box size={[DOOR.w, h, 0.002]} pos={[0, DOOR.y0 + h / 2, 0.001]} color="#2A2622" shadow={false} />
      <mesh position={[0, DOOR.y0 + h / 2, 0.0025]}>
        <planeGeometry args={[DOOR.w * 0.9, h * 0.9]} />
        <meshStandardMaterial color="#8A7458" emissive="#FFC98A" emissiveIntensity={0.45} />
      </mesh>
      {/* the roll-up door: a ribbed panel hanging from its housing, rolling up into it (scaled by how open it is) */}
      <group ref={openRef} position={[0, DOOR.y1, 0.005]}>
        <Box size={[DOOR.w, h, 0.004]} pos={[0, -h / 2, 0]} color="#D9DCDF" rough={0.5} metal={0.2} />
        {[0.2, 0.4, 0.6, 0.8].map((k) => (
          <Box key={k} size={[DOOR.w, 0.003, 0.005]} pos={[0, -h * k, 0.0005]} color="#B9BDC2" shadow={false} />
        ))}
      </group>
      <Box size={[DOOR.w + 0.01, 0.018, 0.016]} pos={[0, DOOR.y1 + 0.012, 0.008]} color="#A9ADB2" />
      {/* the black seal round the opening, and the bumpers below */}
      <Box size={[DOOR.w + 0.022, 0.012, 0.02]} pos={[0, DOOR.y1 + 0.002, 0.01]} color="#1C1D20" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.011, h + 0.01, 0.02]} pos={[s * (DOOR.w / 2 + 0.005), DOOR.y0 + h / 2, 0.01]} color="#1C1D20" />
          <Box size={[0.016, 0.022, 0.018]} pos={[s * 0.03, 0.026, 0.009]} color="#141518" />
        </group>
      ))}
      {/* the dock light: red while a trailer is in, green when clear */}
      <Box size={[0.012, 0.022, 0.006]} pos={[DOOR.w / 2 + 0.028, DOOR.y0 + 0.07, 0.004]} color="#2C2F34" />
      <mesh position={[DOOR.w / 2 + 0.028, DOOR.y0 + 0.07, 0.0075]}>
        <boxGeometry args={[0.007, 0.007, 0.002]} />
        <meshStandardMaterial ref={lightRef} color="#FF3B30" emissive="#FF3B30" emissiveIntensity={2} toneMapped={false} />
      </mesh>
      {/* a lamp above, washing the apron */}
      <Box size={[0.012, 0.008, 0.02]} pos={[0, DOOR.y1 + 0.05, 0.01]} color="#3A3E44" />
      <mesh position={[0, 0.0085, 0.08]} rotation-x={-Math.PI / 2} renderOrder={3}>
        <planeGeometry args={[0.16, 0.16]} />
        <meshBasicMaterial map={glow} color="#FFE2B0" transparent opacity={0.22} blending={2} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Condenser({ pos, phase }: { pos: Vec3; phase: number }) {
  const fans = useRef<(Group | null)[]>([]);
  useFrame((_, dt) => fans.current.forEach((f) => f && (f.rotation.y += dt * 9)));
  return (
    <group position={pos}>
      <Box size={[0.16, 0.035, 0.07]} pos={[0, 0.0175, 0]} color="#C9CDD1" metal={0.3} rough={0.5} />
      {[-0.04, 0.04].map((x, i) => (
        <group key={x} position={[x, 0.036, 0]}>
          <Cyl r={0.026} h={0.004} pos={[0, 0, 0]} color="#2D3136" seg={12} />
          <group ref={(g) => void (fans.current[i] = g)} rotation-y={phase + i}>
            <Box size={[0.044, 0.002, 0.008]} pos={[0, 0.003, 0]} color="#9AA1A8" shadow={false} />
            <Box size={[0.008, 0.002, 0.044]} pos={[0, 0.003, 0]} color="#9AA1A8" shadow={false} />
          </group>
        </group>
      ))}
    </group>
  );
}

function DistributionCentre({ doors, lights }: { doors: MutableRefObject<(Group | null)[]>; lights: MutableRefObject<(MeshStandardMaterial | null)[]> }) {
  const { x0, x1, z0, z1, h } = DC;
  const w = x1 - x0;
  const d = z1 - z0;
  const front = createPanelWallTexture(26);
  const side = createPanelWallTexture(8);
  const skylights = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.22) for (let z = z0 + 0.12; z < z1 - 0.12; z += 0.16) out.push({ pos: [x, h + 0.004, z], size: [0.07, 0.006, 0.04] });
    return out;
  }, [x0, x1, z0, z1, h]);
  return (
    <group>
      {/* the box, its panelled front and sides, and the roof */}
      <Box size={[w, h, d]} pos={[(x0 + x1) / 2, h / 2, (z0 + z1) / 2]} color="#E1E0DC" />
      <mesh position={[(x0 + x1) / 2, h / 2, z1 + 0.0008]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={front} roughness={0.85} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s > 0 ? x1 + 0.0008 : x0 - 0.0008, h / 2, (z0 + z1) / 2]} rotation-y={(s * Math.PI) / 2}>
          <planeGeometry args={[d, h]} />
          <meshStandardMaterial map={side} roughness={0.85} />
        </mesh>
      ))}
      <Box size={[w - 0.02, 0.004, d - 0.02]} pos={[(x0 + x1) / 2, h + 0.002, (z0 + z1) / 2]} color="#D3D3CF" />
      {/* parapet coping, the red band and the company's name over the docks */}
      <Box size={[w + 0.008, 0.012, d + 0.008]} pos={[(x0 + x1) / 2, h - 0.004, (z0 + z1) / 2]} color="#F0EFEC" />
      <Box size={[w + 0.004, 0.018, 0.004]} pos={[(x0 + x1) / 2, h - 0.026, z1 + 0.002]} color={RED} />
      <Box size={[0.004, 0.018, d + 0.004]} pos={[x1 + 0.002, h - 0.026, (z0 + z1) / 2]} color={RED} />
      <Box size={[0.004, 0.018, d + 0.004]} pos={[x0 - 0.002, h - 0.026, (z0 + z1) / 2]} color={RED} />
      <Sign text="Gordon Food Service" bg="#FFFFFF" fg={RED} w={0.5} h={0.07} pos={[-0.45, h - 0.095, z1 + 0.008]} glow={0.25} />
      {/* the dock doors, and a ground-level door for the forklift */}
      {DOCKS.map((x, i) => (
        <Dynamic key={x}>
          <DockDoor x={x} openRef={(g) => void (doors.current[i] = g)} lightRef={(m) => void (lights.current[i] = m)} />
        </Dynamic>
      ))}
      <group position={[SIDE_DOOR_X, 0, z1 + 0.0012]}>
        <Box size={[0.07, 0.085, 0.002]} pos={[0, 0.0425, 0.001]} color="#1B1815" shadow={false} />
        <mesh position={[0, 0.0425, 0.0025]}>
          <planeGeometry args={[0.064, 0.08]} />
          <meshStandardMaterial color="#5A4A38" emissive="#FFCF8A" emissiveIntensity={0.35} />
        </mesh>
        <Box size={[0.08, 0.008, 0.012]} pos={[0, 0.089, 0.006]} color="#A9ADB2" />
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.008, 0.06, 0.008]} pos={[s * 0.045, 0.03, 0.01]} color="#E3B83C" />
        ))}
      </group>
      {/* office windows at the right of the front, behind the headquarters */}
      {[0.48, 0.62, 0.76, 0.9].map((x) => (
        <Box key={x} size={[0.09, 0.05, 0.004]} pos={[x, 0.17, z1 + 0.002]} color="#56718C" rough={0.25} metal={0.3} />
      ))}
      {/* on the roof: skylights, condensers, units */}
      <BoxInstances items={skylights} color="#C6DCEB" rough={0.3} shadow={false} />
      {[-0.75, -0.35, 0.05, 0.45].map((x, i) => (
        <Dynamic key={x}>
          <Condenser pos={[x, h, z0 + 0.12]} phase={i} />
        </Dynamic>
      ))}
      <Box size={[0.12, 0.05, 0.09]} pos={[0.72, h + 0.025, z0 + 0.3]} color="#BFC3C7" />
      <Box size={[0.08, 0.04, 0.07]} pos={[-0.95, h + 0.02, z0 + 0.32]} color="#BFC3C7" />
    </group>
  );
}

/* ---------------- the headquarters ---------------- */

function Headquarters() {
  const { x0, x1, z0, z1, h } = HQ;
  const w = x1 - x0;
  const d = z1 - z0;
  const TAN = '#CDB894';
  const TAN_DK = '#B59F7C';
  const floors = [0.012, 0.115, 0.215];
  const fh = 0.068;
  const mullions = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (const y of floors)
      for (let x = x0 + 0.06; x < x1 - 0.05; x += 0.034) {
        if (Math.abs(x - ENTRY_X) < 0.11) continue;
        out.push({ pos: [x, y + 0.03 + fh / 2, z1 + 0.004], size: [0.005, fh, 0.006] });
      }
    return out;
  }, [x0, x1, z1]);
  const glass = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (const y of floors)
      for (const [a, b] of [
        [x0 + 0.05, ENTRY_X - 0.11],
        [ENTRY_X + 0.11, x1 - 0.05],
      ])
        out.push({ pos: [(a + b) / 2, y + 0.03 + fh / 2, z1 + 0.001], size: [b - a, fh, 0.004] });
    // and the ends
    for (const y of floors) for (const x of [x0 - 0.001, x1 + 0.001]) out.push({ pos: [x, y + 0.03 + fh / 2, (z0 + z1) / 2], size: [0.004, fh, d - 0.08] });
    return out;
  }, [x0, x1, z0, z1, d]);
  const curtain = useMemo(() => {
    const out: { pos: Vec3; size: Vec3 }[] = [];
    for (let x = ENTRY_X - 0.09; x <= ENTRY_X + 0.091; x += 0.03) out.push({ pos: [x, 0.19, z1 + 0.052], size: [0.005, 0.37, 0.006] });
    for (let y = 0.06; y < 0.37; y += 0.075) out.push({ pos: [ENTRY_X, y, z1 + 0.052], size: [0.19, 0.005, 0.006] });
    return out;
  }, [z1]);
  return (
    <group>
      {/* the precast block, a darker base course, spandrel bands, cornice */}
      <Box size={[w, h, d]} pos={[(x0 + x1) / 2, h / 2, (z0 + z1) / 2]} color={TAN} />
      <Box size={[w + 0.01, 0.03, d + 0.01]} pos={[(x0 + x1) / 2, 0.015, (z0 + z1) / 2]} color={TAN_DK} />
      <Box size={[w + 0.012, 0.016, d + 0.012]} pos={[(x0 + x1) / 2, h - 0.008, (z0 + z1) / 2]} color="#E3D6BC" />
      <Box size={[w * 0.4, 0.04, d * 0.5]} pos={[(x0 + x1) / 2 + 0.15, h + 0.02, (z0 + z1) / 2 - 0.02]} color="#C2B596" />
      <BoxInstances items={glass} color="#3F5A72" rough={0.2} metal={0.3} glow={0.12} emissive="#7FA6C8" />
      <BoxInstances items={mullions} color="#E9E2D2" shadow={false} />
      {/* end bays, stepped forward with tall slots of glass */}
      {[x0 + 0.05, x1 - 0.05].map((x) => (
        <group key={x}>
          <Box size={[0.1, h + 0.01, 0.018]} pos={[x, (h + 0.01) / 2, z1 + 0.009]} color={TAN} />
          <Box size={[0.03, h - 0.08, 0.004]} pos={[x, h / 2, z1 + 0.019]} color="#3F5A72" rough={0.2} metal={0.3} glow={0.12} emissive="#7FA6C8" />
        </group>
      ))}
      {/* the entry pavilion: a glass box rising past the roof, the company's name across its top */}
      <Box size={[0.2, 0.38, 0.05]} pos={[ENTRY_X, 0.19, z1 + 0.025]} color="#5D7B95" rough={0.15} metal={0.4} glow={0.22} emissive="#9CC3E2" />
      <BoxInstances items={curtain} color="#EEF1F3" shadow={false} />
      <Box size={[0.22, 0.025, 0.065]} pos={[ENTRY_X, 0.392, z1 + 0.025]} color="#F2EEE6" />
      <Sign text="Gordon Food Service" bg="#FFFFFF" fg={RED} w={0.17} h={0.026} pos={[ENTRY_X, 0.392, z1 + 0.059]} glow={0.3} />
      {/* the canopy over the doors, on two posts */}
      <Box size={[0.24, 0.012, 0.09]} pos={[ENTRY_X, 0.09, z1 + 0.09]} color="#F2EEE6" />
      {[-0.1, 0.1].map((dx) => (
        <Cyl key={dx} r={0.005} h={0.085} pos={[ENTRY_X + dx, 0.045, z1 + 0.125]} color="#D8D4CC" seg={6} />
      ))}
      <Box size={[0.06, 0.07, 0.004]} pos={[ENTRY_X, 0.035, z1 + 0.0525]} color="#2B3A48" rough={0.2} glow={0.3} emissive="#FFE2B0" />
    </group>
  );
}

/** the three flags out front, waving: the US, Michigan and the company's */
function makeFlag(kind: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const x = c.getContext('2d')!;
  if (kind === 0) {
    for (let i = 0; i < 13; i++) {
      x.fillStyle = i % 2 ? '#FFFFFF' : '#B22234';
      x.fillRect(0, (i * 80) / 13, 128, 80 / 13 + 0.5);
    }
    x.fillStyle = '#3C3B6E';
    x.fillRect(0, 0, 56, 43);
    x.fillStyle = '#FFFFFF';
    for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) x.fillRect(4 + k * 9, 4 + r * 8, 2, 2);
  } else if (kind === 1) {
    x.fillStyle = '#1B3A7A';
    x.fillRect(0, 0, 128, 80);
    x.fillStyle = '#E8D9A6';
    x.beginPath();
    x.ellipse(64, 40, 18, 24, 0, 0, Math.PI * 2);
    x.fill();
  } else {
    x.fillStyle = '#FFFFFF';
    x.fillRect(0, 0, 128, 80);
    x.fillStyle = RED;
    x.font = 'italic 800 30px "Helvetica Neue", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('Gordon', 64, 36);
    x.fillRect(16, 56, 96, 5);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function Flags() {
  const maps = useMemo(() => [0, 1, 2].map(makeFlag), []);
  const geos = useDisposable(() => {
    const list = [0, 1, 2].map(() => {
      const g = new PlaneGeometry(0.11, 0.068, 8, 1);
      g.translate(0.055, 0, 0);
      return g;
    });
    return { list, base: list[0].getAttribute('position').array.slice(), dispose: () => list.forEach((g) => g.dispose()) };
  }, []);
  const frozen = useMemo(still, []);
  useFrame(({ clock }) => {
    const t = frozen ? 1.3 : clock.elapsedTime;
    geos.list.forEach((g, f) => {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = geos.base[i * 3];
        const k = x / 0.11;
        p.setZ(i, Math.sin(x * 50 - t * 5.5 - f * 0.9) * 0.012 * k);
        p.setY(i, geos.base[i * 3 + 1] - k * k * 0.006);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
  });
  return (
    <group>
      {[-0.075, 0, 0.075].map((dx, i) => (
        <group key={i} position={[ENTRY_X + dx, 0.011, 0.13]}>
          <Cyl r={0.004} rb={0.006} h={0.4} pos={[0, 0.2, 0]} color="#E4E6E8" metal={0.5} rough={0.3} seg={6} />
          <mesh position={[0, 0.405, 0]}>
            <sphereGeometry args={[0.007, 6, 5]} />
            <meshStandardMaterial color="#D8B65A" metalness={0.6} />
          </mesh>
          <mesh geometry={geos.list[i]} position={[0.004, 0.355, 0]} rotation-y={0.5}>
            <meshStandardMaterial map={maps[i]} side={DoubleSide} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------------- vehicles ---------------- */

function Wheel({ pos, r = 0.016, w = 0.012 }: { pos: Vec3; r?: number; w?: number }) {
  return (
    <mesh position={pos} rotation-x={Math.PI / 2} castShadow>
      <cylinderGeometry args={[r, r, w, 10]} />
      <meshStandardMaterial color="#1A1B1E" roughness={0.8} flatShading />
    </mesh>
  );
}

/** a conventional tractor, red, facing +x from its fifth wheel */
function Tractor() {
  return (
    <group>
      <Box size={[0.24, 0.014, 0.05]} pos={[0.07, 0.028, 0]} color="#22252A" />
      <Box size={[0.03, 0.006, 0.046]} pos={[0, 0.038, 0]} color="#2E3238" />
      {[-0.035, 0.035].map((z) => (
        <group key={z}>
          <Wheel pos={[0.012, 0.016, z]} />
          <Wheel pos={[-0.022, 0.016, z]} />
          <Wheel pos={[0.15, 0.016, z]} />
        </group>
      ))}
      {/* sleeper and cab, the hood and grille, the windscreen */}
      <Box size={[0.075, 0.082, 0.07]} pos={[0.095, 0.077, 0]} color={RED} rough={0.45} metal={0.15} />
      <Box size={[0.07, 0.014, 0.068]} pos={[0.093, 0.124, 0]} color={RED} rough={0.45} />
      <Box size={[0.032, 0.05, 0.072]} pos={[0.148, 0.072, 0]} color={RED} rough={0.45} metal={0.15} />
      <Box size={[0.004, 0.026, 0.06]} pos={[0.165, 0.098, 0]} rot={[0, 0, -0.25]} color="#1C2733" rough={0.15} metal={0.4} />
      <Box size={[0.06, 0.04, 0.062]} pos={[0.19, 0.06, 0]} rot={[0, 0, -0.08]} color={RED} rough={0.45} metal={0.15} />
      <Box size={[0.006, 0.034, 0.044]} pos={[0.221, 0.056, 0]} color="#D9DDE1" metal={0.8} rough={0.25} />
      <Box size={[0.01, 0.01, 0.072]} pos={[0.224, 0.034, 0]} color="#C7CCD1" metal={0.8} rough={0.3} />
      {[-0.026, 0.026].map((z) => (
        <mesh key={z} position={[0.226, 0.05, z]}>
          <boxGeometry args={[0.003, 0.008, 0.012]} />
          <meshStandardMaterial color="#FFF8E6" emissive="#FFF4D6" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      ))}
      {/* a white stripe down each side, chrome tanks and stacks, mirrors */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.13, 0.008, 0.002]} pos={[0.13, 0.06, s * 0.0365]} color="#F4F4F2" shadow={false} />
          <Cyl r={0.012} h={0.04} pos={[0.1, 0.033, s * 0.034]} rot={[0, 0, Math.PI / 2]} color="#CBD0D5" metal={0.8} rough={0.25} seg={8} />
          <Cyl r={0.0035} h={0.09} pos={[0.054, 0.1, s * 0.03]} color="#CBD0D5" metal={0.8} rough={0.25} seg={6} />
          <Box size={[0.004, 0.016, 0.004]} pos={[0.16, 0.1, s * 0.044]} color="#2B2E33" shadow={false} />
        </group>
      ))}
    </group>
  );
}

/** a white refrigerated trailer in the company's colours, from its kingpin back along -x */
function Trailer({ legs = false }: { legs?: boolean }) {
  const len = HITCH_TO_AXLE + AXLE_TO_REAR + 0.03;
  const cx = 0.03 - len / 2;
  const right = createTrailerTexture(true);
  const left = createTrailerTexture(false);
  const H0 = 0.045;
  const H1 = 0.13;
  return (
    <group>
      <Box size={[len, H1 - H0, 0.074]} pos={[cx, (H0 + H1) / 2, 0]} color="#F7F7F5" rough={0.5} />
      <mesh position={[cx, (H0 + H1) / 2, 0.0372]}>
        <planeGeometry args={[len, H1 - H0]} />
        <meshStandardMaterial map={right} roughness={0.5} />
      </mesh>
      <mesh position={[cx, (H0 + H1) / 2, -0.0372]} rotation-y={Math.PI}>
        <planeGeometry args={[len, H1 - H0]} />
        <meshStandardMaterial map={left} roughness={0.5} />
      </mesh>
      {/* the reefer unit on its nose, the rear doors, markers */}
      <Box size={[0.022, 0.05, 0.06]} pos={[0.041, 0.1, 0]} color="#E5E7E9" rough={0.5} />
      <Box size={[0.003, 0.03, 0.045]} pos={[0.053, 0.1, 0]} color="#3A3F45" shadow={false} />
      <Box size={[0.003, H1 - H0 - 0.006, 0.07]} pos={[0.03 - len - 0.001, (H0 + H1) / 2, 0]} color="#E2E3E3" />
      <Box size={[0.004, H1 - H0 - 0.01, 0.002]} pos={[0.03 - len - 0.003, (H0 + H1) / 2, 0]} color="#A6AAAE" shadow={false} />
      {[-0.03, 0.03].map((z) => (
        <mesh key={z} position={[0.03 - len - 0.003, H1 - 0.006, z]}>
          <boxGeometry args={[0.002, 0.004, 0.006]} />
          <meshStandardMaterial color="#FF3B30" emissive="#FF2A1F" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      ))}
      {/* tandem, underride guard, landing gear */}
      {[-0.034, 0.034].map((z) => (
        <group key={z}>
          <Wheel pos={[-HITCH_TO_AXLE + 0.018, 0.016, z]} />
          <Wheel pos={[-HITCH_TO_AXLE - 0.018, 0.016, z]} />
        </group>
      ))}
      <Box size={[0.07, 0.01, 0.05]} pos={[-HITCH_TO_AXLE, 0.036, 0]} color="#2A2D32" />
      <Box size={[0.005, 0.008, 0.07]} pos={[0.03 - len + 0.008, 0.03, 0]} color="#2A2D32" />
      {[-0.026, 0.026].map((z) => (
        <Box key={z} size={[0.006, legs ? 0.045 : 0.02, 0.006]} pos={[-0.04, legs ? 0.0225 : 0.035, z]} color="#3A3E44" />
      ))}
    </group>
  );
}

/** the three semis, each posed from its table every frame; their dock doors and lights follow them */
function Semis({ plan, doors, lights }: { plan: ReturnType<typeof planTrucks>; doors: MutableRefObject<(Group | null)[]>; lights: MutableRefObject<(MeshStandardMaterial | null)[]> }) {
  const tractors = useRef<(Group | null)[]>([]);
  const trailers = useRef<(Group | null)[]>([]);
  const root = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const walls = useClipWalls('x', HALF);
  const pose = useMemo(() => new Float32Array(FIELDS), []);
  const frozen = useMemo(still, []);
  useLayoutEffect(() => walls.clip(root.current), [walls]);
  useFrame(({ clock }) => {
    walls.follow(frame.current);
    // with reduced motion, hold the moment the second truck backs into its dock
    const t = frozen ? plan.tables[1].offset + plan.period * 0.55 : clock.elapsedTime;
    plan.tables.forEach((table, j) => {
      poseAt(table, plan.loop, t, pose);
      const tr = tractors.current[j];
      const tl = trailers.current[j];
      if (!tr || !tl) return;
      const shown = pose[7] > 0.5;
      tr.visible = tl.visible = shown;
      tr.position.set(pose[0], 0, pose[1]);
      tr.rotation.y = pose[2];
      tl.position.set(pose[0], 0, pose[1]);
      tl.rotation.y = pose[5];
      // this truck's dock (counted from the left): door up while it loads, light red while it is in
      const i = DOCKS.indexOf(LOOP_DOCKS[j]);
      const docked = shown && Math.abs(pose[3] - LOOP_DOCKS[j]) < 0.02 && pose[4] < DOCK_Z + 0.1;
      const g = doors.current[i];
      if (g) g.scale.y = Math.max(0.04, 1 - pose[8]);
      const l = lights.current[i];
      if (l) l.color.set(docked ? '#FF3B30' : '#38D66B'), l.emissive.set(docked ? '#FF3B30' : '#2FD873');
    });
    // the parked trailers' doors are up, their lights red
    PARKED_DOCKS.forEach((x) => {
      const i = DOCKS.indexOf(x);
      const g = doors.current[i];
      if (g) g.scale.y = 0.04;
    });
  });
  return (
    <group ref={frame}>
      <group ref={root}>
        {plan.tables.map((_, j) => (
          <group key={j}>
            <group ref={(g) => void (tractors.current[j] = g)}>
              <Tractor />
            </group>
            <group ref={(g) => void (trailers.current[j] = g)}>
              <Trailer />
            </group>
          </group>
        ))}
      </group>
      {/* two trailers left at the outer docks, standing on their legs */}
      {PARKED_DOCKS.map((x) => (
        <group key={x} position={[x, 0, DOCK_Z + AXLE_TO_REAR + HITCH_TO_AXLE]} rotation-y={-Math.PI / 2}>
          <Trailer legs />
        </group>
      ))}
    </group>
  );
}

/* the road: cars and Gordon box trucks pass between the semis' turns */
function Car({ color }: { color: string }) {
  return (
    <group>
      <Box size={[0.1, 0.022, 0.048]} pos={[0, 0.026, 0]} color={color} rough={0.45} metal={0.2} />
      <Box size={[0.055, 0.02, 0.044]} pos={[-0.006, 0.047, 0]} color="#2C3540" rough={0.2} metal={0.3} />
      <Box size={[0.05, 0.004, 0.04]} pos={[-0.006, 0.059, 0]} color={color} rough={0.45} />
      {[-0.032, 0.032].map((x) => [-0.022, 0.022].map((z) => <Wheel key={`${x}${z}`} pos={[x, 0.012, z]} r={0.012} w={0.008} />))}
      <mesh position={[0.0505, 0.028, 0]}>
        <boxGeometry args={[0.002, 0.006, 0.036]} />
        <meshStandardMaterial color="#FFF8E6" emissive="#FFF4D6" emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

function BoxTruck() {
  const right = createTrailerTexture(true);
  const left = createTrailerTexture(false);
  return (
    <group>
      <Box size={[0.2, 0.012, 0.05]} pos={[0, 0.026, 0]} color="#22252A" />
      <Box size={[0.16, 0.075, 0.066]} pos={[-0.03, 0.075, 0]} color="#F7F7F5" rough={0.5} />
      <mesh position={[-0.03, 0.075, 0.0332]}>
        <planeGeometry args={[0.16, 0.075]} />
        <meshStandardMaterial map={right} roughness={0.5} />
      </mesh>
      <mesh position={[-0.03, 0.075, -0.0332]} rotation-y={Math.PI}>
        <planeGeometry args={[0.16, 0.075]} />
        <meshStandardMaterial map={left} roughness={0.5} />
      </mesh>
      <Box size={[0.05, 0.06, 0.062]} pos={[0.078, 0.06, 0]} color={RED} rough={0.45} metal={0.15} />
      <Box size={[0.004, 0.022, 0.054]} pos={[0.1035, 0.075, 0]} color="#1C2733" rough={0.15} />
      {[-0.03, 0.03].map((z) => [-0.07, 0.075].map((x) => <Wheel key={`${x}${z}`} pos={[x, 0.014, z]} r={0.014} w={0.01} />))}
    </group>
  );
}

function RoadTraffic({ period }: { period: number }) {
  const cars = useRef<(Group | null)[]>([]);
  const root = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const walls = useClipWalls('x', HALF);
  useLayoutEffect(() => walls.clip(root.current), [walls]);
  const frozen = useMemo(still, []);
  // per period: one westbound vehicle once the arriving semi has turned in, one eastbound after the departing one has gone
  const runs = useMemo(
    () => [
      { lane: LANE_IN, dir: -1, start: 12, speed: 0.5 },
      { lane: LANE_OUT, dir: 1, start: 8.5, speed: 0.5 },
      { lane: LANE_IN, dir: -1, start: 13.6, speed: 0.55 },
    ],
    [],
  );
  useFrame(({ clock }) => {
    walls.follow(frame.current);
    const t = frozen ? 4 : clock.elapsedTime;
    const loop = period * 3;
    cars.current.forEach((g, k) => {
      if (!g) return;
      // vehicle k drives in run (k % 3), in period ⌊k / 3⌋ of the three
      const run = runs[k % 3];
      const local = (((t - Math.floor(k / 3) * period - run.start) % loop) + loop) % loop;
      const x = -run.dir * (HALF + 0.2) + run.dir * local * run.speed;
      g.visible = Math.abs(x) < HALF + 0.2;
      g.position.set(x, 0.008, run.lane);
      g.rotation.y = run.dir > 0 ? 0 : Math.PI;
    });
  });
  const kinds = ['#5C6E86', 'box', '#C9CDD2', 'box', '#7A2E2A', '#2F3540', '#D8DADD', 'box', '#4C5A6E'];
  return (
    <group ref={frame}>
      <group ref={root}>
        {kinds.map((k, i) => (
          <group key={i} ref={(g) => void (cars.current[i] = g)}>
            {k === 'box' ? <BoxTruck /> : <Car color={k} />}
          </group>
        ))}
      </group>
    </group>
  );
}

/** the forklift by the side door: out with a pallet to the box truck, back in empty, through the door's invisible wall */
function Forklift() {
  const lift = useRef<Group>(null);
  const forks = useRef<Group>(null);
  const pallet = useRef<Group>(null);
  const root = useRef<Group>(null);
  const frame = useRef<Group>(null);
  const gl = useThree((s) => s.gl);
  const plane = useMemo(() => ({ local: new Plane(new Vector3(0, 0, 1), -(DC.z1 - 0.004)), world: new Plane() }), []);
  const frozen = useMemo(still, []);
  useLayoutEffect(() => {
    gl.localClippingEnabled = true;
    root.current?.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        m.clippingPlanes = [plane.world];
        m.clipShadows = true;
        m.needsUpdate = true;
      });
    });
  }, [gl, plane]);
  const Z_IN = DC.z1 - 0.06;
  const Z_OUT = -0.44;
  useFrame(({ clock }) => {
    if (frame.current) plane.world.copy(plane.local).applyMatrix4(frame.current.matrixWorld);
    const cycle = 9;
    const k = ((frozen ? 2.6 : clock.elapsedTime) % cycle) / cycle;
    // 0–.4 out with a load, .4–.5 set it down in the truck, .5–.9 back in, .9–1 pick up the next one inside
    const ease = (u: number) => u * u * (3 - 2 * u);
    let z = Z_IN;
    let up = 0.02;
    let loaded = true;
    if (k < 0.4) z = Z_IN + (Z_OUT - Z_IN) * ease(k / 0.4);
    else if (k < 0.5) {
      z = Z_OUT;
      up = 0.02 + 0.03 * Math.sin(((k - 0.4) / 0.1) * Math.PI);
      loaded = k < 0.46;
    } else if (k < 0.9) {
      z = Z_OUT + (Z_IN - Z_OUT) * ease((k - 0.5) / 0.4);
      loaded = false;
    } else loaded = k > 0.95;
    if (lift.current) lift.current.position.z = z;
    if (forks.current) forks.current.position.y = up;
    if (pallet.current) pallet.current.visible = loaded;
  });
  const box = ['#C9884B', '#8DB35A', '#D7B45B', '#B9603E'];
  return (
    <group ref={frame}>
      <group ref={root}>
        <group ref={lift} position={[SIDE_DOOR_X, 0.007, Z_IN]}>
          {/* body facing +z (forks first out of the door), counterweight behind, a cage over the seat */}
          <Box size={[0.034, 0.02, 0.042]} pos={[0, 0.022, -0.004]} color="#E3A92B" rough={0.5} />
          <Box size={[0.034, 0.016, 0.012]} pos={[0, 0.03, -0.024]} color="#3A3E44" />
          {[-0.014, 0.014].map((x) => [-0.017, 0.012].map((z) => <Wheel key={`${x}${z}`} pos={[x, 0.009, z]} r={0.009} w={0.007} />))}
          {[-0.015, 0.015].map((x) =>
            [-0.016, 0.012].map((z) => <Box key={`${x}${z}`} size={[0.003, 0.04, 0.003]} pos={[x, 0.052, z]} color="#2C2F34" shadow={false} />),
          )}
          <Box size={[0.034, 0.003, 0.032]} pos={[0, 0.072, -0.002]} color="#2C2F34" />
          <Box size={[0.03, 0.07, 0.004]} pos={[0, 0.045, 0.02]} color="#4B5058" />
          <group ref={forks}>
            {[-0.009, 0.009].map((x) => (
              <Box key={x} size={[0.005, 0.002, 0.034]} pos={[x, 0, 0.04]} color="#2C2F34" shadow={false} />
            ))}
            <group ref={pallet} position={[0, 0.002, 0.04]}>
              <Box size={[0.032, 0.005, 0.032]} pos={[0, 0.0025, 0]} color="#B08B5A" />
              {[0, 1, 2, 3].map((i) => (
                <Box key={i} size={[0.014, 0.014, 0.014]} pos={[(i % 2 ? 1 : -1) * 0.008, 0.012 + Math.floor(i / 2) * 0.0, (i < 2 ? 1 : -1) * 0.008]} color={box[i]} />
              ))}
              <Box size={[0.03, 0.012, 0.03]} pos={[0, 0.026, 0]} color={box[(1 + 2) % 4]} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

/* ---------------- people and props ---------------- */

/** people at the headquarters: two talking by the doors, one walking out to the road and back */
function HqPeople() {
  const roots = useRef<(Group | null)[]>([]);
  const rigs = useRef<Rig[]>([]);
  const frozen = useMemo(still, []);
  const spots: [number, number, number][] = [
    [ENTRY_X - 0.12, HQ.z1 + 0.06, 1.2],
    [ENTRY_X - 0.06, HQ.z1 + 0.075, -1.9],
    [ENTRY_X + 0.13, HQ.z1 + 0.07, 2.6],
  ];
  useFrame(({ clock }) => {
    if (rigs.current.length !== roots.current.length) rigs.current = roots.current.map((g) => rigOf(g!));
    const t = frozen ? 3 : clock.elapsedTime;
    rigs.current.forEach((r, i) => {
      if (i < spots.length) {
        const [x, z, f] = spots[i];
        stride(r, 0, 0);
        r.root.position.set(x, 0.011, z);
        r.root.rotation.y = f;
        r.head.rotation.y = Math.sin(t * 0.9 + i * 2) * 0.4;
        if (i < 2) r.armR.rotation.x = Math.sin(t * 2.4 + i) * 0.3 - 0.3;
        return;
      }
      // the walker: from the doors down the walk to the flagpoles' circle and back, pausing at each end
      const cyc = 14;
      const u = ((t + i * 3) % cyc) / cyc;
      const z0 = HQ.z1 + 0.11;
      const z1 = 0.25;
      const leg = u < 0.42 ? u / 0.42 : u < 0.5 ? 1 : u < 0.92 ? 1 - (u - 0.5) / 0.42 : 0;
      const walking = (u < 0.42 || (u >= 0.5 && u < 0.92));
      const z = z0 + (z1 - z0) * (leg * leg * (3 - 2 * leg));
      const bob = stride(r, t * 9, walking ? 1 : 0);
      r.root.position.set(ENTRY_X + (i === 3 ? 0.014 : -0.014), 0.011 + bob, z);
      r.root.rotation.y = u < 0.5 ? 0 : Math.PI;
    });
  });
  return (
    <group>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)} scale={PEOPLE}>
          <Person seed={40 + i * 7} />
        </group>
      ))}
      {/* a dock worker in a high-vis vest watching the forklift */}
      <group position={[SIDE_DOOR_X + 0.07, 0.007, -0.55]} rotation-y={-1.2} scale={PEOPLE}>
        <Person seed={77} coat="#D7E04A" />
      </group>
    </group>
  );
}

function LightPole({ pos }: { pos: Vec3 }) {
  return (
    <group position={pos}>
      <Cyl r={0.004} rb={0.006} h={0.3} pos={[0, 0.15, 0]} color="#7D838A" seg={6} />
      <Box size={[0.05, 0.008, 0.016]} pos={[0.02, 0.3, 0]} color="#4A4F56" />
      <mesh position={[0.03, 0.295, 0]}>
        <boxGeometry args={[0.022, 0.002, 0.012]} />
        <meshStandardMaterial color="#FFF6E0" emissive="#FFF2D0" emissiveIntensity={1.1} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ParkedCars() {
  const cars = useMemo(() => {
    const out: { x: number; z: number; r: number; c: string }[] = [];
    const colors = ['#D8DADD', '#2F3540', '#7A2E2A', '#C9CBCF', '#4C5A6E', '#5C6E86', '#8A8F96', '#1E2228', '#A8AEB5'];
    let n = 0;
    for (let x = 0.335; x < 1.2; x += 0.07)
      for (const [z, r] of [
        [0.665, Math.PI / 2],
        [0.935, -Math.PI / 2],
      ] as const) {
        if (hash(n * 3.7 + 1) < 0.3) {
          n++;
          continue;
        }
        out.push({ x, z, r, c: colors[n++ % colors.length] });
      }
    return out;
  }, []);
  return (
    <group>
      {cars.map((c, i) => (
        <group key={i} position={[c.x, 0.007, c.z]} rotation-y={c.r} scale={0.85}>
          <Car color={c.c} />
        </group>
      ))}
    </group>
  );
}

function Monument() {
  return (
    <group position={[0.02, 0, 0.7]}>
      <Box size={[0.36, 0.03, 0.06]} pos={[0, 0.015, 0]} color="#8C6A4F" />
      <Box size={[0.32, 0.075, 0.03]} pos={[0, 0.065, 0]} color="#ECE6DA" />
      <Sign text="Gordon Food Service" bg="#FFFFFF" fg={RED} w={0.27} h={0.045} pos={[0, 0.067, 0.016]} glow={0.35} />
      {[-0.2, 0.2].map((x) => (
        <mesh key={x} position={[x, 0.025, 0.02]} castShadow>
          <icosahedronGeometry args={[0.03, 0]} />
          <meshStandardMaterial color="#6E9353" flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Plantings() {
  const trees: [number, number, number, 'p' | 'd'][] = [
    // round the pond and the front lawn
    [-1.12, 0.78, 0.55, 'd'],
    [-0.98, 1.12, 0.5, 'p'],
    [-0.2, 1.1, 0.5, 'd'],
    [-0.05, 0.98, 0.45, 'p'],
    [-0.42, 1.25, 0.45, 'd'],
    [-0.92, 0.64, 0.42, 'p'],
    // the left of the court
    [-1.34, -0.25, 0.5, 'p'],
    [-1.33, 0.08, 0.5, 'd'],
    [-1.3, -0.6, 0.45, 'd'],
    [-1.2, -1.15, 0.5, 'p'],
    // the headquarters' lawn
    [0.37, -0.06, 0.42, 'd'],
    [1.32, 0.05, 0.5, 'd'],
    [1.36, -0.32, 0.45, 'p'],
    [1.22, 0.2, 0.42, 'p'],
    [1.2, -0.9, 0.5, 'p'],
    // along the car park
    [1.32, 0.8, 0.45, 'd'],
    [0.2, 1.08, 0.42, 'd'],
    [0.72, 1.12, 0.45, 'p'],
  ];
  return (
    <group>
      {trees.map(([x, z, s, k], i) => (k === 'p' ? <TieredPine key={i} pos={[x, 0, z]} s={s * 0.75} seed={i + 3} /> : <DeciduousTree key={i} pos={[x, 0, z]} s={s * 0.8} seed={i + 11} />))}
      {[
        [-1.12, -0.45],
        [-0.1, 0.27],
        [0.62, 0.8],
        [-1.16, 0.2],
      ].map(([x, z], i) => (
        <LightPole key={i} pos={[x, 0.006, z]} />
      ))}
      {/* the guard booth at the court's gate */}
      <group position={[0.47, 0.011, 0.12]}>
        <Box size={[0.06, 0.07, 0.05]} pos={[0, 0.035, 0]} color="#ECEAE4" />
        <Box size={[0.062, 0.03, 0.052]} pos={[0, 0.05, 0]} color="#5D7B95" rough={0.2} metal={0.3} glow={0.25} emissive="#FFE2B0" />
        <Box size={[0.075, 0.008, 0.065]} pos={[0, 0.074, 0]} color={RED} />
      </group>
    </group>
  );
}

/** the straight box truck at the side door, its back open to the forklift */
function LoadingTruck() {
  return (
    <group position={[SIDE_DOOR_X, 0.007, -0.32]} rotation-y={-Math.PI / 2}>
      <BoxTruck />
    </group>
  );
}

export function GfsIsland() {
  const doors = useRef<(Group | null)[]>([]);
  const lights = useRef<(MeshStandardMaterial | null)[]>([]);
  const plan = useMemo(planTrucks, []);
  return (
    <group rotation-y={Math.PI / 4}>
      <Plinth outline={outline} tiers={TIERS} />
      <Ground />
      <DistributionCentre doors={doors} lights={lights} />
      <Headquarters />
      <Dynamic><Flags /></Dynamic>
      <Monument />
      <Plantings />
      <ParkedCars />
      <LoadingTruck />
      <Dynamic><Forklift /></Dynamic>
      <Dynamic><Semis plan={plan} doors={doors} lights={lights} /></Dynamic>
      <Dynamic><RoadTraffic period={plan.period} /></Dynamic>
      <Dynamic><HqPeople /></Dynamic>
    </group>
  );
}

