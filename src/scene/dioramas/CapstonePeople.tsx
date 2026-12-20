import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Object3D } from 'three';
import { Box, type Pt } from '../islandHelpers';
import { hash } from '../textures';

/*
 * The people round 7 World Trade Center (CapstoneIsland). Some stand about in
 * groups, talking (the speaker gestures, the others nod): two in the lobby
 * by Holzer's wall, some on the plaza across Vesey, some in the park; two sit
 * on the fountain's rim; some look at their phones and glance up. Others walk
 * the sidewalks: along Greenwich, round the corner onto Vesey, over the
 * raised crossing to the plaza; they pause to look round, stop by a group for
 * a moment, walk in through the lobby doors (the tower hides them inside) and
 * later walk back out. Others stroll the park's walks, and one walks a dog
 * there. Nobody ever pops in or out of sight. Everyone is drawn a little
 * larger than life so they read in a small tile. The coordinates follow
 * CapstoneIsland's plan.
 */

export const PERSON_S = 1.3;
const PLAZA_H = 0.05;

export type Pose = 'stand' | 'sit' | 'phone';
const COATS = ['#3A4150', '#5B4A42', '#2F3A48', '#6B6F78', '#8A6E52', '#4D5E4A', '#9A8F82', '#6A4258', '#2E4B5C', '#7C5A3C'];
const SKIN = ['#D9B79C', '#C69A7A', '#A8785A', '#E3C2A6', '#8E6248'];
const PANTS = '#2A2A2E';

const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- one person ---------------- */

/** the moving parts of a person, found by name once they mount */
export interface Rig {
  root: Group;
  legL: Object3D;
  legR: Object3D;
  armL: Object3D;
  armR: Object3D;
  head: Object3D;
}
export function rigOf(root: Group): Rig {
  const get = (n: string) => root.getObjectByName(n)!;
  return { root, legL: get('legL'), legR: get('legR'), armL: get('armL'), armR: get('armR'), head: get('head') };
}

/** A person: legs, coat, arms, head, each limb on a pivot so it can swing. Seated ones sit on a curb, legs out. */
export function Person({ seed, pose = 'stand', coat }: { seed: number; pose?: Pose; coat?: string }) {
  const sit = pose === 'sit';
  const c = coat ?? COATS[(seed * 7 + 3) % COATS.length];
  const skin = SKIN[(seed * 3 + 1) % SKIN.length];
  const hip = sit ? 0.035 : 0.04;
  const torsoY = sit ? 0.06 : 0.065;
  const shoulder = torsoY + 0.021;
  const headY = sit ? 0.082 : 0.102;
  return (
    <group scale={PERSON_S}>
      {/* legs hang from the hip; seated, they bend forward over the curb */}
      {[-0.007, 0.007].map((x, i) => (
        <group key={x} name={i ? 'legR' : 'legL'} position={[x, hip, 0]} rotation-x={sit ? -Math.PI / 2 : 0}>
          <Box size={[0.014, 0.04, 0.012]} pos={[0, -0.02, 0]} color={PANTS} shadow={false} />
        </group>
      ))}
      {sit && [-0.007, 0.007].map((x) => <Box key={x} size={[0.014, 0.034, 0.012]} pos={[x, 0.018, 0.04]} color={PANTS} shadow={false} />)}
      <Box size={[0.032, 0.05, 0.02]} pos={[0, torsoY, 0]} color={c} />
      {/* arms hang from the shoulders */}
      {[-0.021, 0.021].map((x, i) => (
        <group key={x} name={i ? 'armR' : 'armL'} position={[x, shoulder, 0]}>
          <Box size={[0.009, 0.04, 0.01]} pos={[0, -0.019, 0]} color={c} shadow={false} />
          {i === 1 && pose === 'phone' && <Box size={[0.012, 0.003, 0.017]} pos={[-0.006, -0.042, 0.002]} color="#CFE3F2" glow={0.6} emissive="#BFDDF5" shadow={false} />}
        </group>
      ))}
      <group name="head" position={[0, headY, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.012, 6, 5]} />
          <meshStandardMaterial color={skin} roughness={0.8} flatShading />
        </mesh>
      </group>
    </group>
  );
}

/** a walking stride: legs and arms swing opposite, a little bob; `amount` 0 stands still */
export function stride(r: Rig, phase: number, amount: number) {
  const s = Math.sin(phase) * amount;
  r.legL.rotation.x = s * 0.6;
  r.legR.rotation.x = -s * 0.6;
  r.armL.rotation.x = -s * 0.5;
  r.armR.rotation.x = s * 0.5;
  r.armL.rotation.z = 0;
  r.armR.rotation.z = 0;
  r.head.rotation.set(0, 0, 0);
  return Math.abs(Math.sin(phase)) * amount * 0.006; // the bob
}

/* ---------------- people standing about ---------------- */

/* [x, z, facing, pose, group] (facing 0 = +z, towards the front); people sharing a group take turns to talk */
const STANDERS: [number, number, number, Pose, number][] = [
  // in the lobby, in front of the LED wall
  [-0.165, -0.4, 0, 'stand', 1],
  [-0.165, -0.29, Math.PI, 'stand', 1],
  // on the plaza across Vesey
  [-1.0, 1.52, -0.88, 'stand', 3],
  [-1.12, 1.62, 2.27, 'stand', 3],
  [-0.2, 1.75, 3.0, 'phone', 0],
  // in the park: a pair by the fountain, someone under the pears, two sitting on the fountain's rim
  [1.04, -0.36, 1.99, 'stand', 2],
  [1.13, -0.4, -1.15, 'stand', 2],
  [1.55, -0.12, -0.8, 'phone', 0],
  [1.17 + 0.155 * Math.sin(0.1), -0.1 + 0.155 * Math.cos(0.1), 0.1, 'sit', 5],
  [1.17 + 0.155 * Math.sin(0.5), -0.1 + 0.155 * Math.cos(0.5), 0.5, 'sit', 5],
];

function Standers() {
  const roots = useRef<(Group | null)[]>([]);
  const rigs = useRef<Rig[]>([]);
  const frozen = useMemo(still, []);
  useFrame(({ clock }) => {
    if (frozen) return;
    if (rigs.current.length !== STANDERS.length) rigs.current = roots.current.map((g) => rigOf(g!));
    const t = clock.elapsedTime;
    rigs.current.forEach((r, i) => {
      const [, , facing, pose, grp] = STANDERS[i];
      const h = hash(i * 7.3 + 1);
      // a slow sway, and now and then a turn to look round
      const sway = Math.sin(t * (0.6 + h * 0.5) + i * 2.3);
      const glance = Math.max(0, Math.sin(t * 0.3 + i * 1.9)) ** 4 * (h > 0.5 ? 0.8 : -0.8);
      r.root.rotation.y = facing + sway * 0.1 + glance * (pose === 'sit' ? 0.4 : 1);
      r.head.rotation.set(0, glance * 0.5, 0);
      if (pose === 'phone') {
        // phone held up in front; head down at it, with a glance up now and then
        const up = Math.max(0, Math.sin(t * 0.45 + i * 3.1)) ** 8;
        r.armR.rotation.set(-1.25, 0, 0.25);
        r.armL.rotation.set(-0.9, 0, -0.35);
        r.head.rotation.x = 0.45 * (1 - up);
        r.armR.rotation.x += Math.sin(t * 3 + i) * 0.04; // scrolling
        return;
      }
      if (pose === 'sit') {
        r.armL.rotation.set(-0.7, 0, 0);
        r.armR.rotation.set(-0.7, 0, 0);
      }
      if (!grp) return;
      // in a group, one talks at a time: the speaker gestures, the rest nod now and then
      const members = STANDERS.map((s, j) => (s[4] === grp ? j : -1)).filter((j) => j >= 0);
      const speaker = members[Math.floor(t / 3.2 + grp * 0.7) % members.length];
      if (i === speaker) {
        const g = t * 5 + i;
        r.armR.rotation.set(-0.5 - Math.max(0, Math.sin(g)) * 0.7, 0, 0.15);
        r.armL.rotation.set(pose === 'sit' ? -0.7 : -0.2 - Math.max(0, Math.sin(g * 0.7 + 1)) * 0.5, 0, -0.1);
        r.head.rotation.z = Math.sin(t * 2.3) * 0.12;
        r.root.position.y = PLAZA_H + (pose === 'sit' ? 0 : Math.abs(Math.sin(t * 4)) * 0.002);
      } else {
        if (pose !== 'sit') {
          r.armL.rotation.set(0, 0, 0);
          r.armR.rotation.set(0, 0, 0);
        }
        r.head.rotation.x = Math.max(0, Math.sin(t * 3 + i)) ** 6 * 0.35; // a nod
      }
    });
  });
  return (
    <group>
      {STANDERS.map(([x, z, r, pose], i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)} position={[x, PLAZA_H, z]} rotation-y={r}>
          <Person seed={i} pose={pose} />
        </group>
      ))}
    </group>
  );
}

/* ---------------- people walking about ---------------- */

/*
 * The walks, as two graphs that keep clear of lamps, trees and bollards: the
 * sidewalks round the tower (with the lobby) and the plaza over Vesey, and,
 * across Greenwich Street (nobody crosses through the traffic), the park.
 */
const NODES: Pt[] = [
  [-0.13, -0.05], // 0 the lobby doors
  [-0.02, -0.05], // 1 the sidewalk outside them
  [-0.02, -0.5], // 2 Greenwich sidewalk, north
  [-0.02, -0.84], // 3 by Barclay
  [-0.02, 0.4], // 4 Greenwich sidewalk, south
  [-0.02, 0.58], // 5 the corner of Vesey
  [-0.02, 1.2], // 6 over the raised crossing
  [-0.5, 0.34], // 7 Vesey sidewalk
  [-0.95, 0.183], // 8 Vesey sidewalk, west
  [-0.5, 1.35], // 9 the plaza across Vesey
  [-1.1, 1.2], // 10 the plaza, west
  [-0.55, 1.65], // 11 the plaza, front
  [0.0, 1.6], // 12 the plaza, by Greenwich
  [-0.34, -0.05], // 13 past the lobby's back wall: walking here takes them in, and the tower hides them
  // the park
  [0.94, -0.55], // 14 its Barclay end
  [0.96, -0.1], // 15 beside the fountain
  [0.97, 0.3], // 16 under the pears
  [0.93, 0.7], // 17 towards its tip
  [1.36, -0.42], // 18 along Barclay
  [1.5, -0.25], // 19 under the West Broadway pears
];
const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [1, 4],
  [4, 5],
  [5, 6],
  [5, 7],
  [7, 8],
  [6, 9],
  [6, 12],
  [9, 10],
  [9, 11],
  [11, 12],
  [0, 13],
  [14, 15],
  [15, 16],
  [16, 17],
  [14, 18],
  [18, 19],
];
const LINKS = NODES.map((_, i) => EDGES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
const DOOR_NODE = 0;
const LOBBY_NODE = 13;
const DOOR_AT = NODES[DOOR_NODE];

/** a small deterministic random stream per walker */
function rng(seed: number) {
  let s = Math.floor(seed * 1e6) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Walker {
  from: number;
  to: number;
  k: number; // progress along the edge
  speed: number;
  pause: number; // seconds left standing at a node
  inside: number; // seconds left inside the tower
  phase: number; // stride
  look: number; // where they look while paused
  rand: () => number;
}

/* the walkers' starting edges; the last one walks a dog, in the park */
const STARTS: [number, number, number][] = [
  [1, 2, 0.3],
  [2, 3, 0.5],
  [4, 5, 0.4],
  [5, 7, 0.6],
  [7, 8, 0.3],
  [6, 9, 0.5],
  [9, 10, 0.4],
  [11, 12, 0.6],
  [14, 18, 0.4],
  [15, 16, 0.5],
];
const DOG_WALKER = STARTS.length - 1;

function pickNext(w: Walker, at: number, dogs: boolean) {
  // the dog walker never goes into the tower
  const opts = LINKS[at].filter((n) => n !== w.from && !(dogs && n === LOBBY_NODE));
  const pool = opts.length ? opts : LINKS[at];
  return pool[Math.floor(w.rand() * pool.length)];
}

function Walkers({ door }: { door: MutableRefObject<number> }) {
  const roots = useRef<(Group | null)[]>([]);
  const rigs = useRef<Rig[]>([]);
  const dog = useRef<Group>(null);
  const dogLegs = useRef<(Group | null)[]>([]);
  const frozen = useMemo(still, []);
  const walkers = useMemo<Walker[]>(
    () =>
      STARTS.map(([from, to, k], i) => {
        const rand = rng(i * 0.137 + 0.21);
        return { from, to, k, speed: 0.15 + rand() * 0.09, pause: 0, inside: 0, phase: rand() * 6, look: 0, rand };
      }),
    [],
  );

  useFrame(({ clock }, delta) => {
    if (rigs.current.length !== walkers.length) rigs.current = roots.current.map((g) => rigOf(g!));
    const dt = frozen ? 0 : Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    let wantDoor = 0;
    walkers.forEach((w, i) => {
      const r = rigs.current[i];
      const [x0, z0] = NODES[w.from];
      const [x1, z1] = NODES[w.to];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const heading = Math.atan2(x1 - x0, z1 - z0);

      if (w.inside > 0) {
        // inside the tower, out of sight; when the time is up, walk back out through the doors
        w.inside -= dt;
        if (w.inside <= 0) {
          w.from = LOBBY_NODE;
          w.to = DOOR_NODE;
          w.k = 0;
        }
      } else if (w.pause > 0) {
        w.pause -= dt;
      } else {
        w.k += (w.speed * dt) / len;
        w.phase += dt * 13 * (w.speed / 0.2);
        if (w.k >= 1) {
          const at = w.to;
          w.k = 0;
          if (at === LOBBY_NODE) {
            w.inside = 3 + w.rand() * 7; // in the tower for a while
            w.from = at;
            w.to = DOOR_NODE;
          } else {
            if (at !== DOOR_NODE && w.rand() < 0.45) {
              w.pause = 1 + w.rand() * 3.5;
              w.look = (w.rand() - 0.5) * 2.4;
            }
            w.to = pickNext(w, at, i === DOG_WALKER);
            w.from = at;
          }
        }
      }

      // place and pose
      const fx = NODES[w.from][0] + (NODES[w.to][0] - NODES[w.from][0]) * w.k;
      const fz = NODES[w.from][1] + (NODES[w.to][1] - NODES[w.from][1]) * w.k;
      // the doors open for anyone walking up to them, from either side
      if (w.inside <= 0 && Math.hypot(fx - DOOR_AT[0], fz - DOOR_AT[1]) < 0.12) wantDoor = 1;
      const walking = w.pause <= 0 && w.inside <= 0;
      const bob = stride(r, w.phase, walking ? 1 : 0);
      r.root.position.set(fx, PLAZA_H + bob, fz);
      const idle = walking ? 0 : w.look + Math.sin(t * 0.8 + i) * 0.4;
      r.root.rotation.y = w.pause > 0 ? heading + idle : heading;
      if (!walking) r.head.rotation.y = Math.sin(t * 1.1 + i * 2) * 0.5;

      // the dog trots at the walker's right, a little ahead, and sniffs about when they stop
      if (i === DOG_WALKER && dog.current) {
        const side = heading - Math.PI / 2;
        const sniff = walking ? 0 : Math.sin(t * 2.2) * 0.04;
        dog.current.position.set(fx + Math.sin(side) * 0.055 + Math.sin(heading) * (0.03 + sniff), PLAZA_H, fz + Math.cos(side) * 0.055 + Math.cos(heading) * (0.03 + sniff));
        dog.current.rotation.y = heading + (walking ? 0 : Math.sin(t * 1.5) * 0.8);
        dogLegs.current.forEach((l, j) => {
          if (l) l.rotation.x = walking ? Math.sin(w.phase * 1.6 + (j % 2) * Math.PI) * 0.7 : 0;
        });
      }
    });
    door.current = wantDoor;
  });

  return (
    <group>
      {walkers.map((_, i) => (
        <group key={i} ref={(g) => void (roots.current[i] = g)}>
          <Person seed={20 + i * 3} />
        </group>
      ))}
      {/* a small tan dog */}
      <group ref={dog} scale={PERSON_S}>
        <Box size={[0.016, 0.014, 0.034]} pos={[0, 0.024, 0]} color="#B7874F" />
        <Box size={[0.014, 0.014, 0.016]} pos={[0, 0.034, 0.022]} color="#B7874F" />
        <Box size={[0.006, 0.006, 0.008]} pos={[0, 0.031, 0.032]} color="#3A2A1E" shadow={false} />
        <Box size={[0.004, 0.012, 0.004]} pos={[0, 0.034, -0.02]} rot={[-0.7, 0, 0]} color="#B7874F" shadow={false} />
        {[
          [-0.005, 0.012],
          [0.005, 0.012],
          [-0.005, -0.012],
          [0.005, -0.012],
        ].map(([x, z], j) => (
          <group key={j} ref={(g) => void (dogLegs.current[j] = g)} position={[x, 0.018, z]}>
            <Box size={[0.004, 0.018, 0.004]} pos={[0, -0.009, 0]} color="#9C7040" shadow={false} />
          </group>
        ))}
      </group>
    </group>
  );
}

/** everyone on the plaza; `door` is set to 1 while a walker wants the lobby doors open */
export function PlazaPeople({ door }: { door: MutableRefObject<number> }) {
  return (
    <group>
      <Standers />
      <Walkers door={door} />
    </group>
  );
}
