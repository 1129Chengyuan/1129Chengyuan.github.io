import {
  useMemo,
  useRef,
  type ComponentType,
  type MutableRefObject,
  type ReactNode,
} from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import {
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type PerspectiveCamera,
} from "three";
import { RESUME, type ResumeEntry } from "../data/resume";
import { createGlowTexture } from "../scene/textures";
import { CapstoneIsland } from "../scene/dioramas/CapstoneIsland";
import { DeltaIsland } from "../scene/dioramas/DeltaIsland";
import { GfsIsland } from "../scene/dioramas/GfsIsland";
import { SmallDbIsland } from "../scene/dioramas/SmallDbIsland";
import { KalshiIsland } from "../scene/dioramas/KalshiIsland";
import { GeorgiaTechIsland } from "../scene/dioramas/GeorgiaTechIsland";

/*
 * The island gallery: one transparent canvas over the cream page, six floating
 * islands on a grid (3 × 2, or 2 × 3 when narrow), each with its label pill
 * underneath and a soft contact shadow below. Clicking an island focuses it:
 * the camera eases in, the others sink away, and the island slowly revolves on
 * the right while the page shows its detail panel on the left. No orbit
 * controls, so page scrolling is never caught. Motion is eased in useFrame
 * against refs (no React state per frame).
 */

type Id = ResumeEntry["id"];

const ISLANDS: Record<Id, ComponentType> = {
  capstone: CapstoneIsland,
  delta: DeltaIsland,
  gfs: GfsIsland,
  smalldb: SmallDbIsland,
  kalshi: KalshiIsland,
  gt: GeorgiaTechIsland,
};

/* the 7 WTC tower is much taller than the rest */
const FIT: Partial<Record<Id, number>> = { capstone: 0.8 };
const GALLERY_SCALE = 0.78;
/* the islands were built to face the +x/+z diagonal; turn that side to the camera */
const FACE = -Math.PI / 4;
const SPACING_X = 5.3;
const SPACING_Y = 4.9;
/* island extent around its slot, in gallery scale: label below, Capstone's mast above */
const EXTENT = { left: 2.3, right: 2.3, below: 1.9, above: 3.2 };

const GALLERY_TILT = (13 * Math.PI) / 180;
const FOCUS_TILT = (24 * Math.PI) / 180;
const FOCUS_DIST = 12;
/* where the focused island lands across the canvas (0.5 = middle) */
const FOCUS_X = 0.68;
/* classic → physical light units, as on the islands' first page */
const CLASSIC = 1.7;

export interface GalleryProps {
  cols: 2 | 3;
  focusId: Id | null;
  /** island hovered with the pointer (lights its skills) */
  hoverId: Id | null;
  /** islands that use the hovered skill */
  hot: Set<Id>;
  /** put the focused island right of centre, leaving room for the panel */
  offsetFocus: boolean;
  onHover: (id: Id | null) => void;
  onFocus: (id: Id) => void;
}

function slotOf(i: number, cols: number) {
  const rows = Math.ceil(RESUME.length / cols);
  const col = i % cols;
  const row = Math.floor(i / cols);
  return new Vector3(
    (col - (cols - 1) / 2) * SPACING_X,
    ((rows - 1) / 2 - row) * SPACING_Y,
    0,
  );
}

function boundsOf(cols: number) {
  const rows = Math.ceil(RESUME.length / cols);
  const halfW = ((cols - 1) / 2) * SPACING_X + EXTENT.right;
  const top = ((rows - 1) / 2) * SPACING_Y + EXTENT.above;
  const bottom = -((rows - 1) / 2) * SPACING_Y - EXTENT.below;
  return { halfW, halfH: (top - bottom) / 2, cy: (top + bottom) / 2 };
}

/** Eases the camera between the whole gallery and one island. */
function CameraRig({
  cols,
  focusId,
  offsetFocus,
}: Pick<GalleryProps, "cols" | "focusId" | "offsetFocus">) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const target = useRef(new Vector3());
  const shift = useRef(0);
  const scratch = useMemo(
    () => ({ goal: new Vector3(), pos: new Vector3(), dir: new Vector3() }),
    [],
  );
  const first = useRef(true);

  useFrame((_, dt) => {
    const { goal, pos, dir } = scratch;
    const aspect = size.width / size.height;
    const vHalf = (camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    let dist: number;
    let tilt: number;
    let shiftGoal = 0;
    if (focusId) {
      const i = RESUME.findIndex((e) => e.id === focusId);
      goal
        .copy(slotOf(i, cols))
        .add(new Vector3(0, focusId === "capstone" ? 1.3 : 0.55, 0));
      dist = FOCUS_DIST * (aspect < 1 ? 1.35 : 1);
      tilt = FOCUS_TILT;
      if (offsetFocus) shiftGoal = FOCUS_X - 0.5;
    } else {
      const b = boundsOf(cols);
      goal.set(0, b.cy, 0);
      dist =
        Math.max(b.halfW / Math.tan(hHalf), b.halfH / Math.tan(vHalf)) + 2.4;
      tilt = GALLERY_TILT;
    }
    dir.set(0, Math.sin(tilt), Math.cos(tilt));
    pos.copy(goal).addScaledVector(dir, dist);
    const k = first.current ? 1 : 1 - Math.exp(-3.2 * Math.min(dt, 0.1));
    first.current = false;
    target.current.lerp(goal, k);
    camera.position.lerp(pos, k);
    camera.lookAt(target.current);
    shift.current += (shiftGoal - shift.current) * k;
    camera.setViewOffset(
      size.width,
      size.height,
      -shift.current * size.width,
      0,
      size.width,
      size.height,
    );
  });
  return null;
}

function nearestAngle(from: number, to: number) {
  const tau = Math.PI * 2;
  return to + Math.round((from - to) / tau) * tau;
}

function GalleryIsland({
  entry,
  index,
  slot,
  focused,
  hidden,
  lifted,
  dimmed,
  onHover,
  onFocus,
  labels,
  children,
}: {
  entry: ResumeEntry;
  labels: MutableRefObject<Partial<Record<Id, HTMLButtonElement | null>>>;
  index: number;
  slot: Vector3;
  focused: boolean;
  hidden: boolean;
  lifted: boolean;
  dimmed: boolean;
  onHover: (id: Id | null) => void;
  onFocus: (id: Id) => void;
  children: ReactNode;
}) {
  const anchor = useMemo(() => new Vector3(), []);
  const outer = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const body = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const scale = useRef(GALLERY_SCALE * (FIT[entry.id] ?? 1));
  const glow = useMemo(createGlowTexture, []);
  const fit = FIT[entry.id] ?? 1;

  useFrame(({ clock, camera, size }, dt) => {
    const o = outer.current;
    const s = spin.current;
    const b = body.current;
    if (!o || !s || !b) return;
    const k = 1 - Math.exp(-6 * Math.min(dt, 0.1));
    o.position.lerp(slot, k);

    const goal = hidden
      ? 0.001
      : focused
        ? fit
        : fit * GALLERY_SCALE * (lifted ? 1.07 : dimmed ? 0.93 : 1);
    scale.current += (goal - scale.current) * k;
    b.scale.setScalar(scale.current);
    b.visible = scale.current > 0.02;

    const bob = Math.sin(clock.elapsedTime * 0.8 + index * 1.3) * 0.05;
    const yGoal = hidden ? -1.4 : bob + (lifted ? 0.22 : 0);
    b.position.y += (yGoal - b.position.y) * k;

    if (focused) s.rotation.y += dt * 0.28;
    else {
      const to = nearestAngle(s.rotation.y, FACE);
      s.rotation.y += (to - s.rotation.y) * k;
    }

    // the contact shadow: below the island, fainter and wider as it floats higher
    const sh = shadow.current;
    if (sh) {
      const lift = b.position.y - bob;
      sh.position.y = -1.05 * scale.current - 0.35;
      sh.scale.setScalar(scale.current * (4.4 + lift * 1.2));
      (sh.material as MeshBasicMaterial).opacity = b.visible
        ? 0.3 - lift * 0.35
        : 0;
    }

    // the label pill: an ordinary button in the page, moved to just under the island
    const label = labels.current[entry.id];
    if (label) {
      anchor
        .set(0, -1.75 * (scale.current / (fit * GALLERY_SCALE)), 0)
        .add(o.position)
        .project(camera);
      label.style.transform = `translate(-50%, -50%) translate(${((anchor.x + 1) / 2) * size.width}px, ${((1 - anchor.y) / 2) * size.height}px)`;
    }
  });

  const over = (ev: ThreeEvent<PointerEvent>) => {
    ev.stopPropagation();
    if (hidden || focused) return;
    onHover(entry.id);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = "";
  };
  const click = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation();
    if (hidden || focused) return;
    document.body.style.cursor = "";
    onFocus(entry.id);
  };

  return (
    <group ref={outer} position={slot}>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} renderOrder={-1}>
        <planeGeometry args={[1, 0.62]} />
        <meshBasicMaterial
          map={glow}
          color="#6B5A42"
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group ref={body} onPointerOver={over} onPointerOut={out} onClick={click}>
        <group ref={spin} rotation-y={FACE}>
          {children}
        </group>
      </group>
    </group>
  );
}

function Lights() {
  return (
    <>
      <hemisphereLight
        color="#FFFFFF"
        groundColor="#D8CBB4"
        intensity={1.05 * CLASSIC}
      />
      <directionalLight
        color="#FFF0DA"
        position={[7, 13, 10]}
        intensity={2.3 * CLASSIC}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
        shadow-camera-near={1}
        shadow-camera-far={50}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight
        color="#DCE6F3"
        position={[-9, 5, 7]}
        intensity={0.55 * CLASSIC}
      />
      {/* a bright local studio (not drei's CDN-hosted presets) for soft reflections */}
      <Environment resolution={128} environmentIntensity={0.45}>
        <color attach="background" args={["#EFE8DC"]} />
        <Lightformer
          form="rect"
          intensity={3}
          color="#FFF3E0"
          position={[6, 9, 8]}
          scale={[10, 6, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#FFFFFF"
          position={[0, 10, 0]}
          rotation-x={Math.PI / 2}
          scale={[20, 20, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1}
          color="#E4ECF6"
          position={[-9, 4, 6]}
          scale={[10, 4, 1]}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  );
}

function useLabelRefs(): MutableRefObject<
  Partial<Record<Id, HTMLButtonElement | null>>
> {
  return useRef({});
}

export function Gallery({
  cols,
  focusId,
  hoverId,
  hot,
  offsetFocus,
  onHover,
  onFocus,
}: GalleryProps) {
  const anyHot = hot.size > 0;
  const labels = useLabelRefs();
  const state = (e: ResumeEntry) => ({
    focused: focusId === e.id,
    hidden: focusId !== null && focusId !== e.id,
    lifted: focusId === null && (hot.has(e.id) || hoverId === e.id),
    dimmed: focusId === null && anyHot && !hot.has(e.id),
  });
  return (
    <div className="gallery">
      <Canvas
        className="gallery-canvas"
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: 28, position: [0, 6, 30], near: 0.1, far: 120 }}
        onPointerMissed={() => onHover(null)}
      >
        <CameraRig cols={cols} focusId={focusId} offsetFocus={offsetFocus} />
        <Lights />
        {RESUME.map((e, i) => {
          const Island = ISLANDS[e.id];
          return (
            <GalleryIsland
              key={e.id}
              entry={e}
              index={i}
              slot={slotOf(i, cols)}
              {...state(e)}
              labels={labels}
              onHover={onHover}
              onFocus={onFocus}
            >
              <Island />
            </GalleryIsland>
          );
        })}
      </Canvas>
      <div className="labels">
        {RESUME.map((e) => {
          const st = state(e);
          const off = st.hidden || st.focused;
          return (
            <button
              key={e.id}
              ref={(el) => {
                labels.current[e.id] = el;
              }}
              type="button"
              className={
                `nlabel ty-${e.section}` +
                (st.lifted ? " hot" : "") +
                (st.dimmed ? " dim" : "") +
                (off ? " gone" : "")
              }
              tabIndex={off ? -1 : 0}
              onClick={() => onFocus(e.id)}
              onPointerEnter={() => onHover(e.id)}
              onPointerLeave={() => onHover(null)}
            >
              <span className="full">{e.label}</span>
              <span className="short">{e.short}</span>
              {e.section === "experience" && <small>{e.blurb}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
