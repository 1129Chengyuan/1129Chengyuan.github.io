import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Object3D } from 'three';
import { Box, type Pt } from '../islandHelpers';
import { hash } from '../textures';

/*
 * The people on Capstone's plaza. Some stand about in groups, talking (the
 * speaker gestures, the others nod), some sit on the bed curbs, some look at
 * their phones and glance up. Others wander the plaza's walks: they pause to
 * look round, stop by a group for a moment, walk in through the lobby doors
 * (the tower hides them inside) and later walk back out, and one walks a dog.
 * Nobody ever pops in or out of sight. Everyone is drawn a little larger than life so they
 * read in a small tile.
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
  // in front of the doors
  [-0.06, 0.4, 0.4, 'stand', 1],
  [0.06, 0.48, -2.4, 'stand', 1],
  [0.05, 0.24, 0.2, 'phone', 0],
  [-0.55, 0.21, 0.0, 'phone', 0],
  // a pair between the left beds
  [-0.86, 0.9, 1.0, 'stand', 2],
  [-0.72, 0.96, -2.0, 'stand', 2],
  // the main walk
  [-0.15, 1.27, -0.6, 'stand', 3],
  [-0.03, 1.2, -2.6, 'stand', 3],
  [0.1, 1.1, 2.7, 'phone', 0],
  // sitting on bed curbs
  [-0.25, 0.95, 1.57, 'sit', 4],
  [-0.25, 1.12, 1.57, 'sit', 4],
  [0.32, 0.83, 3.14, 'sit', 5],
  [0.5, 0.83, 3.14, 'phone', 0],
  [-0.92, 0.55, 1.57, 'sit', 0],
  // leaning by the tower's right face
  [0.19, -0.62, 1.57, 'phone', 0],
  // a group at the left edge
  [-1.5, -0.46, 1.2, 'stand', 6],
  [-1.47, -0.31, 2.2, 'stand', 6],
  [-1.5, 0.0, 1.4, 'phone', 0],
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

/* the plaza's walks, as a graph that keeps clear of the beds, trees and lamps */
const NODES: Pt[] = [
  [-0.32, 0.18], // 0 the doors
  [-0.3, 0.42], // 1 in front of the doors
  [-0.02, 0.76], // 2 the main walk
  [-0.04, 1.38], // 3 the front edge, centre
  [-0.85, 1.38], // 4 the front edge, left
  [-1.3, 1.38], // 5 the front-left corner
  [-0.72, 0.31], // 6 before the tower's left half
  [-0.79, 0.74], // 7 by the pair between the left beds
  [-1.3, 0.1], // 8 the left strip
  [-1.3, -0.95], // 9 the left strip, back
  [0.25, 0.7], // 10 the gap in the right beds
  [0.3, -0.1], // 11 the right strip
  [0.3, -1.05], // 12 the right strip, back
  [0.6, 1.38], // 13 the front edge, right
  [0.86, 0.6], // 14 the curb, by the cab stop
  [-0.32, -0.16], // 15 inside the lobby: walking here takes them through the doors, and the tower hides them
];
const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [1, 6],
  [6, 7],
  [6, 8],
  [8, 9],
  [2, 3],
  [2, 10],
  [10, 11],
  [11, 12],
  [10, 14],
  [0, 15],
  [3, 4],
  [4, 5],
  [3, 13],
];
const LINKS = NODES.map((_, i) => EDGES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
const DOOR_NODE = 0;
const LOBBY_NODE = 15;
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

/* the walkers' starting edges; the last one walks a dog */
const STARTS: [number, number, number][] = [
  [2, 3, 0.3],
  [6, 8, 0.6],
  [10, 11, 0.2],
  [3, 4, 0.5],
  [1, 2, 0.8],
  [8, 9, 0.4],
  [11, 12, 0.7],
  [3, 13, 0.3],
  [4, 5, 0.6],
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
      if (w.inside <= 0 && Math.hypot(fx - DOOR_AT[0], fz - DOOR_AT[1]) < 0.28) wantDoor = 1;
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
