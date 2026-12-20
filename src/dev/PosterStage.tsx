import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Vector3, type PerspectiveCamera } from 'three';
import { FOV, Lights, TileIsland, type Fit, type IslandId } from '../components/IslandViews';
import { POSTER_PAD } from '../posters';

/*
 * Dev only (`/?poster=<id>&at=<seconds>`, never built): renders one island
 * as its tile frames it, then sets `window.__poster` to a WebP of it, cropped
 * round the island's on-screen extent with POSTER_PAD to spare.
 * `scripts/posters.mjs` drives it and saves the stills to
 * `src/assets/posters/`, which the tiles show until their 3D is ready.
 */

const W = 1000;
const H = 625;
const DPR = 2;
/* draw the island smaller than its fit, so the padded crop stays inside the canvas (same perspective) */
const ZOOM = 1 / 1.6;
const OUT_H = 640;

function Grab({ fit, at }: { fit: Fit; at: number }) {
  const { gl, scene, camera, clock } = useThree();
  const done = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      if (done.current || clock.elapsedTime < at) return;
      done.current = true;
      const cam = camera as PerspectiveCamera;
      const p = new Vector3();
      // the island's extent at its fit, as its tile sees it
      let x = 0;
      let y = 0;
      for (const q of fit.points) {
        p.copy(q).project(cam);
        x = Math.max(x, Math.abs(p.x));
        y = Math.max(y, Math.abs(p.y));
      }
      cam.zoom = ZOOM;
      cam.updateProjectionMatrix();
      gl.render(scene, cam);
      const c = gl.domElement;
      const hw = x * ZOOM * POSTER_PAD * (c.width / 2);
      const hh = y * ZOOM * POSTER_PAD * (c.height / 2);
      const out = document.createElement('canvas');
      out.height = OUT_H;
      out.width = Math.round((OUT_H * hw) / hh);
      const g = out.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(c, c.width / 2 - hw, c.height / 2 - hh, 2 * hw, 2 * hh, 0, 0, out.width, out.height);
      (window as unknown as { __poster: unknown }).__poster = { x, y, data: out.toDataURL('image/webp', 0.82) };
    }, 100);
    return () => clearInterval(t);
  }, [fit, at, gl, scene, camera, clock]);
  return null;
}

export default function PosterStage({ id, at }: { id: IslandId; at: number }) {
  const [fit, setFit] = useState<Fit | null>(null);
  return (
    <div style={{ width: W, height: H }}>
      <Canvas shadows="percentage" dpr={DPR} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }} camera={{ fov: FOV }}>
        <Lights shadowMap={2048} />
        <TileIsland id={id} hot={false} index={0} still onFit={setFit} />
        {fit && <Grab fit={fit} at={at} />}
      </Canvas>
    </div>
  );
}
