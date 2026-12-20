import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Box3, Sphere, Vector3, type Group, type PerspectiveCamera as PerspCam } from 'three';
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
 * rest, fills the view with `margin` to spare. Re-fits when the view resizes.
 */
interface Fit {
  center: Vector3;
  radius: number;
  bottom: number;
}

function useFit(target: RefObject<Group | null>, margin: number): Fit | null {
  const camera = useThree((s) => s.camera) as PerspCam;
  const size = useThree((s) => s.size);
  const [fit, setFit] = useState<Fit | null>(null);
  const measure = useCallback((): Fit | null => {
    const g = target.current;
    if (!g) return null;
    const box = new Box3().setFromObject(g);
    const s = box.getBoundingSphere(new Sphere());
    return { center: s.center.clone(), radius: s.radius, bottom: box.min.y };
  }, [target]);
  useLayoutEffect(() => {
    const f = fit ?? measure();
    if (!f) return;
    if (!fit) setFit(f);
    const { center, radius } = f;
    const aspect = size.width / Math.max(1, size.height);
    const vHalf = (camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const dist = (radius * margin) / Math.sin(Math.min(vHalf, hHalf));
    camera.position.copy(center).addScaledVector(VIEW_DIR, dist);
    camera.near = dist / 20;
    camera.far = dist * 4;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, margin, fit, measure]);
  return fit;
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
  const fit = useFit(body, 0.8);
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
  const fit = useFit(body, 0.8);
  return (
    <>
      <group ref={body}>
        <Island />
      </group>
      {fit && <Shadow y={fit.bottom - 0.12} r={Math.min(fit.radius, 2.4)} />}
      {fit && <Controls target={fit.center} />}
    </>
  );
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

