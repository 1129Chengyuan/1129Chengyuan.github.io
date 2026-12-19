import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera } from '@react-three/drei';
import { KalshiDiorama } from './KalshiDiorama';

/*
 * A standalone stage for one hero diorama: transparent canvas over the pastel
 * sky gradient in hero.html, an isometric orthographic camera, and golden-hour
 * light. Intensities are classic light units scaled for three.js' physical
 * units (classic × π would wash the pastels out, so a little under that).
 */
const CLASSIC = 1.7;

function Stage() {
  const size = useThree((s) => s.size);
  const zoom = Math.max(40, Math.min(size.width / 10, size.height / 8.2));
  return (
    <>
      <OrthographicCamera makeDefault position={[9.2, 8.45, 9.2]} zoom={zoom} near={0.1} far={100} />
      <OrbitControls makeDefault target={[0.2, 0.25, 0.2]} enablePan={false} enableDamping minPolarAngle={0.5} maxPolarAngle={1.25} minZoom={zoom * 0.7} maxZoom={zoom * 4} />
      <hemisphereLight color="#C6E6F7" groundColor="#7D6A52" intensity={0.75 * CLASSIC} />
      <directionalLight
        color="#FFE6C0"
        position={[6, 7, 3.5]}
        intensity={2.0 * CLASSIC}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-radius={3}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={25}
      />
      <KalshiDiorama />
    </>
  );
}

export function HeroApp() {
  return (
    <Canvas shadows="percentage" dpr={[1, 2]} gl={{ antialias: true, alpha: true }} style={{ width: '100vw', height: '100vh' }}>
      <Stage />
    </Canvas>
  );
}
