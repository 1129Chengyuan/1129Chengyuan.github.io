import { useEffect, useMemo, useRef, type ComponentType, type MutableRefObject, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Vector3, type Group, type Mesh, type MeshBasicMaterial, type PerspectiveCamera } from 'three';
import { RESUME, SECTION_SHORT, type ResumeEntry, type Section } from '../data/resume';
import { createGlowTexture } from '../scene/textures';
import { CapstoneIsland } from '../scene/dioramas/CapstoneIsland';
import { DeltaIsland } from '../scene/dioramas/DeltaIsland';
import { GfsIsland } from '../scene/dioramas/GfsIsland';
import { SmallDbIsland } from '../scene/dioramas/SmallDbIsland';
import { KalshiIsland } from '../scene/dioramas/KalshiIsland';
import { GeorgiaTechIsland } from '../scene/dioramas/GeorgiaTechIsland';

/*
 * The island gallery: one transparent canvas over the cream page, one floating
 * island per role, project and school, grouped by category: experience on the
 * first row, projects centred beneath it, Georgia Tech alone under Education (each row centred, so two islands never
 * leave an empty third slot). Each island has a soft contact shadow and a
 * plain-text label (title, subtitle, and a short category-coloured rule that
 * widens on hover); each category has a small
 * caption above its first row. Clicking an island focuses it: the camera eases
 * in, the others sink away, and the island slowly revolves on the right while
 * the page shows its detail panel on the left. No orbit controls, so page
 * scrolling is never caught. Labels are DOM elements positioned each frame by
 * projecting a point under each island. Motion is eased in useFrame against
 * refs (no React state per frame).
 */

export type IslandId = ResumeEntry['id'];

const ISLANDS: Record<IslandId, ComponentType> = {
  capstone: CapstoneIsland,
  delta: DeltaIsland,
  gfs: GfsIsland,
  smalldb: SmallDbIsland,
  kalshi: KalshiIsland,
  gt: GeorgiaTechIsland,
};

/** The entries shown as islands: every resume entry, Georgia Tech included. */
export const ISLAND_ENTRIES = RESUME.filter((e): e is ResumeEntry & { id: IslandId } => e.id in ISLANDS);
const SECTIONS: Section[] = ['experience', 'projects', 'education'];

/* the Capstone tower is much taller than the rest */
const FIT: Partial<Record<IslandId, number>> = { capstone: 0.8 };
const GALLERY_SCALE = 0.78;
/* the islands were built to face the +x/+z diagonal; turn that side to the camera */
const FACE = -Math.PI / 4;
const SPACING_X = 5.3;
const SPACING_Y = 5.0;
/* island extent around its slot, in gallery scale: label below, Capstone's mast above */
const EXTENT = { side: 2.3, below: 2.25, above: 3.5 };
/* extra room before a new category's first row, for its caption */
const SECTION_GAP = 1.3;
/* the category caption: above its first row (Capstone's tower is the tallest), left-aligned with the widest row */
const CAPTION_RISE: Record<Section, number> = { experience: 3.1, projects: 2.35, education: 2.35 };

const GALLERY_TILT = (13 * Math.PI) / 180;
const FOCUS_TILT = (24 * Math.PI) / 180;
const FOCUS_DIST = 12;
/* where the focused island lands across the canvas (0.5 = middle) */
const FOCUS_X = 0.68;
/* classic → physical light units, as on the islands' first page */
const CLASSIC = 1.7;

type Refs<K extends string> = MutableRefObject<Partial<Record<K, HTMLElement | null>>>;

interface Layout {
  slots: Record<IslandId, Vector3>;
  captions: Record<string, Vector3>;
  halfW: number;
  halfH: number;
  cy: number;
}

/** Rows by category, each row centred; `cols` islands per row at most. */
function layoutFor(cols: number): Layout {
  const rows: (typeof ISLAND_ENTRIES)[] = [];
  const firstRowOf: Record<string, number> = {};
  for (const sec of SECTIONS) {
    const items = ISLAND_ENTRIES.filter((e) => e.section === sec);
    firstRowOf[sec] = rows.length;
    for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  }
  const widest = Math.max(...rows.map((r) => r.length));
  const left = (-(widest - 1) / 2) * SPACING_X - EXTENT.side + 0.4;
  // row centres from the top down; a section's first row gets the extra gap
  const ys: number[] = [];
  let y = 0;
  rows.forEach((_, r) => {
    if (r > 0) y -= SPACING_Y + (Object.values(firstRowOf).includes(r) ? SECTION_GAP : 0);
    ys.push(y);
  });
  const top = ys[0] + EXTENT.above;
  const bottom = ys[ys.length - 1] - EXTENT.below;
  const slots = {} as Record<IslandId, Vector3>;
  rows.forEach((row, r) => {
    row.forEach((e, c) => {
      slots[e.id] = new Vector3((c - (row.length - 1) / 2) * SPACING_X, ys[r], 0);
    });
  });
  const captions: Record<string, Vector3> = {};
  for (const sec of SECTIONS) captions[sec] = new Vector3(left, ys[firstRowOf[sec]] + CAPTION_RISE[sec], 0);
  return {
    slots,
    captions,
    halfW: ((widest - 1) / 2) * SPACING_X + EXTENT.side,
    halfH: (top - bottom) / 2,
    cy: (top + bottom) / 2,
  };
}

const place = (el: HTMLElement, p: Vector3, w: number, h: number, align: 'center' | 'left') => {
  const x = ((p.x + 1) / 2) * w;
  const y = ((1 - p.y) / 2) * h;
  el.style.transform = `${align === 'center' ? 'translate(-50%, 0)' : 'translate(0, -50%)'} translate(${x}px, ${y}px)`;
};

/** Eases the camera between the whole gallery and one island; keeps the category captions in place. */
function CameraRig({
  layout,
  focusId,
  offsetFocus,
  captions,
}: {
  layout: Layout;
  focusId: IslandId | null;
  offsetFocus: boolean;
  captions: Refs<string>;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const target = useRef(new Vector3());
  const shift = useRef(0);
  const scratch = useMemo(() => ({ goal: new Vector3(), pos: new Vector3(), dir: new Vector3(), p: new Vector3() }), []);
  const first = useRef(true);

  useFrame((_, dt) => {
    const { goal, pos, dir, p } = scratch;
    const aspect = size.width / size.height;
    const vHalf = (camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    let dist: number;
    let tilt: number;
    let shiftGoal = 0;
    if (focusId) {
      goal.copy(layout.slots[focusId]).add(p.set(0, focusId === 'capstone' ? 1.3 : 0.55, 0));
      dist = FOCUS_DIST * (aspect < 1 ? 1.35 : 1);
      tilt = FOCUS_TILT;
      if (offsetFocus) shiftGoal = FOCUS_X - 0.5;
    } else {
      goal.set(0, layout.cy, 0);
      dist = Math.max(layout.halfW / Math.tan(hHalf), layout.halfH / Math.tan(vHalf)) + 2.2;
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
    camera.setViewOffset(size.width, size.height, -shift.current * size.width, 0, size.width, size.height);

    // captions keep the page's left margin (as the Education caption below the canvas does); only their height follows the rows
    const margin = size.width <= 640 ? 16 : 32;
    for (const sec of SECTIONS) {
      const el = captions.current[sec];
      if (!el) continue;
      p.copy(layout.captions[sec]).project(camera);
      el.style.transform = `translate(${margin}px, ${((1 - p.y) / 2) * size.height}px) translate(0, -50%)`;
    }
  });
  return null;
}

function nearestAngle(from: number, to: number) {
  const tau = Math.PI * 2;
  return to + Math.round((from - to) / tau) * tau;
}

/*
 * Drag to turn the focused island: sideways drags spin it (with a little
 * momentum when let go), vertical drags tilt it within a small range. The
 * slow automatic turn resumes a moment after the last drag. On touch, only
 * sideways drags are taken (touch-action: pan-y), so the page still scrolls.
 */
interface Drag {
  on: boolean;
  /** spin to apply this frame, radians */
  yaw: number;
  /** spin velocity after release, radians / second */
  vel: number;
  pitch: number;
  /** clock time of the last drag movement */
  at: number;
}
const DRAG_YAW = 0.009;
const DRAG_PITCH = 0.004;
const MAX_PITCH = 0.35;
const AUTO_RESUME = 1.6;

function DragTurn({ drag, enabled }: { drag: MutableRefObject<Drag>; enabled: boolean }) {
  const el = useThree((s) => s.gl.domElement);
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    el.style.cursor = enabled ? 'grab' : '';
    el.style.touchAction = enabled ? 'pan-y' : '';
    if (!enabled) return;
    let x = 0;
    let y = 0;
    let t = 0;
    const down = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      drag.current.on = true;
      drag.current.vel = 0;
      x = ev.clientX;
      y = ev.clientY;
      t = performance.now();
      el.setPointerCapture(ev.pointerId);
      el.style.cursor = 'grabbing';
    };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d.on) return;
      const dx = ev.clientX - x;
      const dy = ev.clientY - y;
      const now = performance.now();
      const dt = Math.max(1, now - t) / 1000;
      d.yaw += dx * DRAG_YAW;
      d.vel = (dx * DRAG_YAW) / dt;
      if (ev.pointerType !== 'touch') d.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, d.pitch + dy * DRAG_PITCH));
      d.at = clock.elapsedTime;
      x = ev.clientX;
      y = ev.clientY;
      t = now;
    };
    const up = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d.on) return;
      d.on = false;
      // a pause before letting go means no fling
      if (performance.now() - t > 80) d.vel = 0;
      d.at = clock.elapsedTime;
      if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
      el.style.cursor = 'grab';
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      drag.current.on = false;
      el.style.cursor = '';
      el.style.touchAction = '';
    };
  }, [el, clock, enabled, drag]);
  return null;
}

function GalleryIsland({
  entry,
  index,
  slot,
  focused,
  hidden,
  lifted,
  labels,
  drag,
  onHover,
  onFocus,
  children,
}: {
  drag: MutableRefObject<Drag>;
  entry: ResumeEntry & { id: IslandId };
  index: number;
  slot: Vector3;
  focused: boolean;
  hidden: boolean;
  lifted: boolean;
  labels: Refs<IslandId>;
  onHover: (id: IslandId | null) => void;
  onFocus: (id: IslandId) => void;
  children: ReactNode;
}) {
  const anchor = useMemo(() => new Vector3(), []);
  const outer = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const tilt = useRef<Group>(null);
  const body = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const fit = FIT[entry.id] ?? 1;
  const scale = useRef(GALLERY_SCALE * fit);
  const glow = useMemo(createGlowTexture, []);

  useFrame(({ clock, camera, size }, dt) => {
    const o = outer.current;
    const s = spin.current;
    const b = body.current;
    if (!o || !s || !b) return;
    const k = 1 - Math.exp(-6 * Math.min(dt, 0.1));
    o.position.lerp(slot, k);

    const goal = hidden ? 0.001 : focused ? fit : fit * GALLERY_SCALE * (lifted ? 1.04 : 1);
    scale.current += (goal - scale.current) * k;
    b.scale.setScalar(scale.current);
    b.visible = scale.current > 0.02;

    const bob = Math.sin(clock.elapsedTime * 0.8 + index * 1.3) * 0.05;
    const yGoal = hidden ? -1.4 : bob + (lifted ? 0.2 : 0);
    b.position.y += (yGoal - b.position.y) * k;

    const d = drag.current;
    if (focused) {
      // drag, then momentum, then (after a pause) the slow automatic turn
      s.rotation.y += d.yaw;
      d.yaw = 0;
      if (!d.on) {
        s.rotation.y += d.vel * Math.min(dt, 0.1);
        d.vel *= Math.exp(-3 * Math.min(dt, 0.1));
        if (clock.elapsedTime - d.at > AUTO_RESUME) s.rotation.y += dt * 0.28;
      }
      if (tilt.current) tilt.current.rotation.x += (d.pitch - tilt.current.rotation.x) * k;
    } else {
      s.rotation.y += (nearestAngle(s.rotation.y, FACE) - s.rotation.y) * k;
      if (tilt.current) tilt.current.rotation.x += (0 - tilt.current.rotation.x) * k;
    }

    // the contact shadow: below the island, fainter and wider as it floats higher
    const sh = shadow.current;
    if (sh) {
      const lift = b.position.y - bob;
      sh.position.y = -1.05 * scale.current - 0.35;
      sh.scale.setScalar(scale.current * (4.4 + lift * 1.2));
      (sh.material as MeshBasicMaterial).opacity = b.visible ? 0.3 - lift * 0.35 : 0;
    }

    // the label: just under the island (its top edge sits at the anchor)
    const label = labels.current[entry.id];
    if (label) {
      anchor.set(0, -1.55 * Math.min(1, scale.current / (fit * GALLERY_SCALE)), 0).add(o.position).project(camera);
      place(label, anchor, size.width, size.height, 'center');
    }
  });

  const over = (ev: ThreeEvent<PointerEvent>) => {
    ev.stopPropagation();
    if (hidden || focused) return;
    onHover(entry.id);
    document.body.style.cursor = 'pointer';
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = '';
  };
  const click = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation();
    if (hidden || focused) return;
    document.body.style.cursor = '';
    onFocus(entry.id);
  };

  return (
    <group ref={outer} position={slot}>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} renderOrder={-1}>
        <planeGeometry args={[1, 0.62]} />
        <meshBasicMaterial map={glow} color="#6B5A42" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={body} onPointerOver={over} onPointerOut={out} onClick={click}>
        <group ref={tilt}>
          <group ref={spin} rotation-y={FACE}>
            {children}
          </group>
        </group>
      </group>
    </group>
  );
}

function Lights() {
  return (
    <>
      <hemisphereLight color="#FFFFFF" groundColor="#D8CBB4" intensity={1.05 * CLASSIC} />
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
      <directionalLight color="#DCE6F3" position={[-9, 5, 7]} intensity={0.55 * CLASSIC} />
      {/* a bright local studio (not drei's CDN-hosted presets) for soft reflections */}
      <Environment resolution={128} environmentIntensity={0.45}>
        <color attach="background" args={['#EFE8DC']} />
        <Lightformer form="rect" intensity={3} color="#FFF3E0" position={[6, 9, 8]} scale={[10, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} color="#FFFFFF" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer form="rect" intensity={1} color="#E4ECF6" position={[-9, 4, 6]} scale={[10, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

export interface GalleryProps {
  cols: 2 | 3;
  focusId: IslandId | null;
  hoverId: IslandId | null;
  /** put the focused island right of centre, leaving room for the panel */
  offsetFocus: boolean;
  onHover: (id: IslandId | null) => void;
  onFocus: (id: IslandId) => void;
}

export function Gallery({ cols, focusId, hoverId, offsetFocus, onHover, onFocus }: GalleryProps) {
  const layout = useMemo(() => layoutFor(cols), [cols]);
  const labels: Refs<IslandId> = useRef({});
  const captions: Refs<string> = useRef({});
  const drag = useRef<Drag>({ on: false, yaw: 0, vel: 0, pitch: 0, at: -10 });
  // a new focus starts level and still
  useEffect(() => {
    drag.current = { on: false, yaw: 0, vel: 0, pitch: 0, at: -10 };
  }, [focusId]);
  return (
    <div className={'gallery' + (focusId ? ' focusing' : '')}>
      <Canvas
        className="gallery-canvas"
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: 28, position: [0, 6, 30], near: 0.1, far: 120 }}
        onPointerMissed={() => onHover(null)}
      >
        <CameraRig layout={layout} focusId={focusId} offsetFocus={offsetFocus} captions={captions} />
        <Lights />
        <DragTurn drag={drag} enabled={focusId !== null} />
        {ISLAND_ENTRIES.map((e, i) => {
          const Island = ISLANDS[e.id];
          return (
            <GalleryIsland
              key={e.id}
              entry={e}
              index={i}
              slot={layout.slots[e.id]}
              focused={focusId === e.id}
              hidden={focusId !== null && focusId !== e.id}
              lifted={focusId === null && hoverId === e.id}
              labels={labels}
              drag={drag}
              onHover={onHover}
              onFocus={onFocus}
            >
              <Island />
            </GalleryIsland>
          );
        })}
      </Canvas>
      <div className="labels">
        {SECTIONS.map((sec) => (
          <span
            key={sec}
            className="row-caption"
            ref={(el) => {
              captions.current[sec] = el;
            }}
          >
            {SECTION_SHORT[sec]}
          </span>
        ))}
        {ISLAND_ENTRIES.map((e) => {
          const off = focusId !== null;
          return (
            <button
              key={e.id}
              ref={(el) => {
                labels.current[e.id] = el;
              }}
              type="button"
              className={`ilabel ${e.section}` + (hoverId === e.id && !off ? ' hot' : '') + (off ? ' gone' : '')}
              tabIndex={off ? -1 : 0}
              onClick={() => onFocus(e.id)}
              onPointerEnter={() => onHover(e.id)}
              onPointerLeave={() => onHover(null)}
            >
              <span className="t">
                <span className="full">{e.label}</span>
                <span className="short">{e.short}</span>
              </span>
              <span className="s">{e.blurb}</span>
              <span className="rule" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
