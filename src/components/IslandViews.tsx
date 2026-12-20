import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Box3, InstancedMesh, Mesh, Sphere, Vector3, type Group, type PerspectiveCamera as PerspCam } from 'three';
import type { ResumeEntry } from '../data/resume';
import { createGlowTexture } from '../scene/textures';
import { CapstoneIsland } from '../scene/dioramas/CapstoneIsland';
import { DeltaIsland } from '../scene/dioramas/DeltaIsland';
import { GfsIsland } from '../scene/dioramas/GfsIsland';
import { SmallDbIsland } from '../scene/dioramas/SmallDbIsland';
import { KalshiIsland } from '../scene/dioramas/KalshiIsland';
import { GeorgiaTechIsland } from '../scene/dioramas/GeorgiaTechIsland';
import { PokeballIsland } from '../scene/dioramas/PokeballIsland';

/*
 * The islands on the page. Every tile has its own small canvas inside the
 * page, so it scrolls with its text (one canvas fixed behind the page lagged
 * a frame behind the browser's scrolling); a tile off screen stops
 * rendering. Each tile frames
 * its island from its bounding sphere, so islands of any height fill their
 * tile alike. The zoomed-in focus view has its own canvas, where the island
 * turns slowly and can be dragged round.
 */

export type IslandId = ResumeEntry['id'];

export const ISLANDS: Record<IslandId, ComponentType> = {
  capstone: CapstoneIsland,
  delta: DeltaIsland,
  gfs: GfsIsland,
  smalldb: SmallDbIsland,
  kalshi: KalshiIsland,
  pokemon: PokeballIsland,
  gt: GeorgiaTechIsland,
};

/*
 * Islands framed by what they look like on screen rather than by a sphere:
 * their true outline (a long island turned 45°, Delta's airfield, has a world
 * box far bigger than itself), centred in the view and filling it, with room
 * kept above for the hover lift. A sphere leaves a tall tower's street block,
 * or a long, flat airfield, small and low in its tile.
 */
const TIGHT_FIT = new Set<IslandId>(['capstone', 'delta', 'gfs', 'smalldb', 'kalshi', 'gt']);
/* how far a tight-fit island reaches, in the view's own units (1 = the edge) */
const FILL_Y = 0.82;
const FILL_X = 0.86;

/* the islands were built facing the +x/+z diagonal: look at them from there, a little above */
const VIEW_DIR = new Vector3(1, 0.5, 1).normalize();
const FOV = 26;
/* classic → physical light units */
const CLASSIC = 1.7;

function Lights({ shadowMap = 1024 }: { shadowMap?: number }) {
  return (
    <>
      <hemisphereLight color="#FFFFFF" groundColor="#D8CBB4" intensity={1.05 * CLASSIC} />
      <directionalLight
        color="#FFF0DA"
        position={[2, 9, 7]}
        intensity={2.3 * CLASSIC}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={5}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight color="#DCE6F3" position={[-6, 4, 2]} intensity={0.55 * CLASSIC} />
      {/* a local studio (not drei's CDN presets) for soft reflections */}
      <Environment resolution={64} environmentIntensity={0.45}>
        <color attach="background" args={['#EFE8DC']} />
        <Lightformer form="rect" intensity={3} color="#FFF3E0" position={[6, 9, 8]} scale={[10, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} color="#FFFFFF" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer form="rect" intensity={1} color="#E4ECF6" position={[-9, 4, 6]} scale={[10, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

/**
 * Frames `target` in the view's camera: its bounding sphere, measured once at
 * rest, fills the view with `margin` to spare; then, if any part of it would
 * still fall outside the view (a tall, slim tower overflows its sphere's
 * margin), the camera backs off until it all fits, seen from `turns`
 * directions round it (the focus view turns). Re-fits when the view resizes.
 */
interface Fit {
  center: Vector3;
  radius: number;
  bottom: number;
  /** the corners of every mesh's box: the points that must stay in view */
  points: Vector3[];
}

/** a mesh's box in its own space: every instance's, for an instanced mesh */
function localBox(o: Mesh): Box3 {
  if (o instanceof InstancedMesh) {
    if (!o.boundingBox) o.computeBoundingBox();
    return o.boundingBox!;
  }
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  return o.geometry.boundingBox!;
}

const turnY = (v: Vector3, a: number) => new Vector3(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

function useFit(target: RefObject<Group | null>, margin: number, turns = 1, tight = false): Fit | null {
  const camera = useThree((s) => s.camera) as PerspCam;
  const size = useThree((s) => s.size);
  const [fit, setFit] = useState<Fit | null>(null);
  const [look, setLook] = useState<Vector3 | null>(null);
  const measure = useCallback((): Fit | null => {
    const g = target.current;
    if (!g) return null;
    const box = new Box3().setFromObject(g);
    const s = box.getBoundingSphere(new Sphere());
    const points: Vector3[] = [];
    g.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      // tight: the corners of the mesh's own box, carried into the world; otherwise its world box's corners
      const b = tight ? localBox(o) : new Box3().setFromObject(o);
      if (b.isEmpty()) return;
      // a big plain mesh (a whole island's turf, say, in a turned frame): its own vertices, as its box's corners would overshoot
      const pos = o.geometry.getAttribute('position');
      if (tight && !(o instanceof InstancedMesh) && pos && b.getSize(new Vector3()).length() > 0.5) {
        const step = Math.max(1, Math.floor(pos.count / 400));
        for (let i = 0; i < pos.count; i += step) points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
        return;
      }
      for (let i = 0; i < 8; i++) {
        const q = new Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        points.push(tight ? q.applyMatrix4(o.matrixWorld) : q);
      }
    });
    if (tight) {
      const c = new Box3().setFromPoints(points).getCenter(new Vector3());
      const r = points.reduce((m, q) => Math.max(m, q.distanceTo(c)), 0);
      return { center: c, radius: r, bottom: box.min.y, points };
    }
    return { center: s.center.clone(), radius: s.radius, bottom: box.min.y, points };
  }, [target, tight]);
  useLayoutEffect(() => {
    const f = fit ?? measure();
    if (!f) return;
    if (!fit) setFit(f);
    const { center, radius, points } = f;
    const aspect = size.width / Math.max(1, size.height);
    const vHalf = (camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    let dist = (radius * margin) / Math.sin(Math.min(vHalf, hHalf));
    const at = center.clone();
    const place = (d: number, a: number) => {
      camera.position.copy(at).addScaledVector(turnY(VIEW_DIR, a), d);
      camera.near = d / 20;
      camera.far = d * 4;
      camera.lookAt(at);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    };
    const p = new Vector3();
    if (tight) {
      // centre the island's on-screen extent vertically, then come in until it fills the view
      const tanV = Math.tan(vHalf);
      const cosEl = Math.sqrt(1 - VIEW_DIR.y * VIEW_DIR.y);
      for (let it = 0; it < 10; it++) {
        let y0 = Infinity;
        let y1 = -Infinity;
        let x1 = 0;
        for (let t = 0; t < turns; t++) {
          place(dist, (t / turns) * Math.PI * 2);
          for (const q of points) {
            p.copy(q).project(camera);
            y0 = Math.min(y0, p.y);
            y1 = Math.max(y1, p.y);
            x1 = Math.max(x1, Math.abs(p.x));
          }
        }
        at.y += (((y0 + y1) / 2) * tanV * dist) / cosEl;
        dist *= Math.max((y1 - y0) / 2 / FILL_Y, x1 / FILL_X);
      }
    }
    const inView = (d: number) => {
      for (let t = 0; t < turns; t++) {
        place(d, (t / turns) * Math.PI * 2);
        for (const q of points) {
          p.copy(q).project(camera);
          if (Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.96) return false;
        }
      }
      return true;
    };
    for (let k = 0; k < 40 && !inView(dist); k++) dist *= 1.03;
    place(dist, 0);
    setLook((l) => (l && l.distanceTo(at) < 1e-4 ? l : at));
  }, [camera, size.width, size.height, margin, turns, fit, measure, tight]);
  // the point the camera looks at (and the focus view turns round)
  return useMemo(() => (fit && look ? { ...fit, center: look } : fit), [fit, look]);
}

/** A soft contact shadow under the island. */
function Shadow({ y, r }: { y: number; r: number }) {
  const glow = useMemo(createGlowTexture, []);
  return (
    <mesh position={[0, y, 0]} rotation-x={-Math.PI / 2} scale={[r * 2.4, r * 1.6, 1]} renderOrder={-1}>
      <planeGeometry />
      <meshBasicMaterial map={glow} color="#6B5A42" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** One tile's island: idle bob, a lift and a slight grow on hover (`hot`). */
function TileIsland({ id, hot, index }: { id: IslandId; hot: boolean; index: number }) {
  const Island = ISLANDS[id];
  const outer = useRef<Group>(null);
  const body = useRef<Group>(null);
  const fit = useFit(body, 0.8, 1, TIGHT_FIT.has(id));
  const lift = useRef(0);
  useFrame(({ clock }, dt) => {
    const b = body.current;
    if (!b) return;
    const k = 1 - Math.exp(-8 * Math.min(dt, 0.1));
    lift.current += ((hot ? 1 : 0) - lift.current) * k;
    const bob = Math.sin(clock.elapsedTime * 0.8 + index * 1.3) * 0.05;
    b.position.y = bob + lift.current * 0.18;
    b.scale.setScalar(1 + lift.current * 0.04);
    b.rotation.y = lift.current * 0.12;
  });
  return (
    <group ref={outer}>
      <group ref={body}>
        <Island />
      </group>
      {fit && <Shadow y={fit.bottom - 0.12} r={Math.min(fit.radius, 2.4)} />}
    </group>
  );
}

/** A tile's 3D box: its own canvas, rendering only while it is on screen. */
export function IslandTile({ id, hot, index, className }: { id: IslandId; hot: boolean; index: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([en]) => setVisible(en.isIntersecting), { rootMargin: '120px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className={className}>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: FOV }}
        style={{ pointerEvents: 'none' }}
      >
        <Lights />
        <TileIsland id={id} hot={hot} index={index} />
      </Canvas>
    </div>
  );
}

function DrawerIsland({ id }: { id: IslandId }) {
  const Island = ISLANDS[id];
  const body = useRef<Group>(null);
  const tight = TIGHT_FIT.has(id);
  // a tight-fit island is framed from the front and then kept filling the view as it turns (FollowFit); others fit every side at once
  const fit = useFit(body, 0.8, tight ? 1 : 8, tight);
  return (
    <>
      <group ref={body}>
        <Island />
      </group>
      {fit && <Shadow y={fit.bottom - 0.12} r={Math.min(fit.radius, 2.4)} />}
      {fit && <Controls target={fit.center} />}
      {fit && tight && <FollowFit fit={fit} />}
    </>
  );
}

/**
 * Keeps a turning island filling the focus view: each frame, eases the
 * camera's distance (along its current direction, so the orbit is
 * untouched) toward the distance at which the island just fills the view
 * from where it now looks. A long island comes in close side-on and backs
 * off end-on, instead of being framed for its deepest side all the way round.
 */
/* the focus view has no hover lift: its island may come nearer the edges */
const FOCUS_FILL_X = 0.96;
const FOCUS_FILL_Y = 0.9;

function FollowFit({ fit }: { fit: Fit }) {
  const p = useMemo(() => new Vector3(), []);
  const off = useMemo(() => new Vector3(), []);
  useFrame(({ camera }, dt) => {
    const cam = camera as PerspCam;
    cam.updateMatrixWorld();
    let ext = 0;
    for (const q of fit.points) {
      p.copy(q).project(cam);
      ext = Math.max(ext, Math.abs(p.y) / FOCUS_FILL_Y, Math.abs(p.x) / FOCUS_FILL_X);
    }
    if (!ext) return;
    off.copy(cam.position).sub(fit.center);
    const d = off.length();
    const k = 1 - Math.exp(-4 * Math.min(dt, 0.1));
    const next = d + (d * ext - d) * k;
    cam.position.copy(fit.center).addScaledVector(off.normalize(), next);
    cam.near = next / 20;
    cam.far = next * 4;
    cam.updateProjectionMatrix();
  });
  return null;
}

/* drag to turn: no zoom or pan (so page scrolling and pinch stay the page's), a slow turn when idle */
function Controls({ target }: { target: Vector3 }) {
  return (
    <OrbitControls
      target={target}
      enableZoom={false}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.7}
      autoRotate
      autoRotateSpeed={0.9}
      minPolarAngle={Math.PI * 0.18}
      maxPolarAngle={Math.PI * 0.5}
      makeDefault
    />
  );
}

/** The focused island, large, in its own canvas: it turns slowly and can be dragged round. */
export function FocusCanvas({ id, children }: { id: IslandId; children?: ReactNode }) {
  return (
    <Canvas className="focus-canvas" shadows="percentage" dpr={[1, 2]} gl={{ alpha: true, antialias: true }} camera={{ fov: FOV }}>
      <Lights shadowMap={2048} />
      <DrawerIsland key={id} id={id} />
      {children}
    </Canvas>
  );
}

