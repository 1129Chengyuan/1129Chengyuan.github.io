import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

/*
 * Procedural CanvasTextures, generated once and cached by their parameters.
 * Window grids come as a pair: a day colour map and a night emissive map, so
 * switching modes only changes an emissive intensity (no shader rebuild).
 */

const cache = new Map<string, unknown>();
function cached<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function tex(c: HTMLCanvasElement, repeat = false): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Seeded 0..1 hash. */
export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Bold sans-serif signage, 512 × 128. */
export function createSignTexture(text: string, bg: string, fg: string, accentBorder?: string): Texture {
  return cached(`sign:${text}:${bg}:${fg}:${accentBorder}`, () => {
    const { c, ctx } = canvas(512, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    if (accentBorder) {
      ctx.strokeStyle = accentBorder;
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, 500, 116);
    }
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 84;
    ctx.font = `800 ${size}px Inter, "Helvetica Neue", Arial, sans-serif`;
    while (ctx.measureText(text).width > 440 && size > 20) {
      size -= 4;
      ctx.font = `800 ${size}px Inter, "Helvetica Neue", Arial, sans-serif`;
    }
    ctx.fillText(text, 256, 68);
    return tex(c);
  });
}

/** Runway: dark tarmac, white piano-key thresholds, a dashed yellow centreline, white edge lines. 1024 × 160 along x. */
/**
 * A runway seen from above, `length` × `width` units, landing toward +u:
 * edge stripes, threshold bars and designators at each end (each reading
 * from its own approach), aiming-point blocks and touchdown-zone bars, a
 * dashed centreline, and dark tyre marks where wheels touch down. 2048 × 256.
 */
export function createRunwayTexture(length: number, width: number, near: string, far: string): Texture {
  return cached(`runway:${length}:${width}:${near}:${far}`, () => {
    const W = 2048;
    const H = 256;
    const { c, ctx } = canvas(W, H);
    const u = (x: number) => (x / length) * W; // units along the runway → px
    const v = (z: number) => (z / width) * H; // units across → px
    ctx.fillStyle = '#353A42';
    ctx.fillRect(0, 0, W, H);
    // a faint grain of patched asphalt
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.015 + hash(i * 3.7) * 0.02})`;
      ctx.fillRect(hash(i * 1.3) * W, hash(i * 2.1) * H, 40 + hash(i * 5.3) * 160, 6 + hash(i * 7.1) * 30);
    }
    // tyre marks past each aiming point, where the mains touch down
    for (const [x0, dir] of [
      [0.55, 1],
      [length - 0.55, -1],
    ] as const) {
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1;
        const len = u(0.08 + hash(i * 9.1 + x0) * 0.35);
        const x = u(x0) + dir * u(hash(i * 4.3 + x0) * 0.4);
        ctx.fillStyle = `rgba(14,15,18,${0.18 + hash(i * 2.9) * 0.25})`;
        ctx.fillRect(dir > 0 ? x : x - len, H / 2 + side * v(0.035 + hash(i * 6.7) * 0.03) - 3, len, 6);
      }
    }
    ctx.fillStyle = '#F2F3F5';
    // edge stripes
    ctx.fillRect(0, v(0.012), W, v(0.008));
    ctx.fillRect(0, H - v(0.02), W, v(0.008));
    const bars = (x: number, len: number) => {
      // threshold: eight bars each side of the centre
      for (let i = 0; i < 16; i++) {
        if (i === 7 || i === 8) continue;
        const z = 0.035 + i * ((width - 0.07) / 16);
        ctx.fillRect(u(x), v(z), u(len), v(((width - 0.07) / 16) * 0.55));
      }
    };
    const block = (x: number, len: number, rows: number[]) => rows.forEach((z) => ctx.fillRect(u(x), v(width / 2 + z), u(len), v(0.022)));
    const text = (t: string, x: number, up: 1 | -1) => {
      ctx.save();
      ctx.translate(u(x), H / 2);
      ctx.rotate((up * Math.PI) / 2);
      ctx.font = `700 ${Math.round(v(0.15))}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, 0, 0);
      ctx.restore();
    };
    for (const end of [0, 1] as const) {
      const at = (x: number, len: number) => (end ? length - x - len : x);
      bars(at(0.04, 0.16), 0.16);
      text(end ? far : near, end ? length - 0.33 : 0.33, end ? -1 : 1);
      // aiming point: two broad blocks; touchdown zone: pairs of bars
      block(at(0.55, 0.2), 0.2, [-0.085, -0.06, 0.04, 0.063]);
      for (const [x, n] of [
        [0.9, 3],
        [1.1, 2],
        [1.28, 2],
        [1.45, 1],
      ] as const)
        if (x + 0.08 < length / 2 - 0.1) for (let k = 0; k < n; k++) block(at(x, 0.08), 0.08, [-0.14 + k * 0.028, 0.118 - k * 0.028]);
    }
    // centreline
    for (let x = 0.62; x < length - 0.7; x += 0.2) ctx.fillRect(u(x), H / 2 - v(0.005), u(0.12), v(0.01));
    return tex(c);
  });
}

/** Warm terracotta brick with mortar joints, tiling. */
export function createFacadeBrickTexture(): Texture {
  return cached('brick', () => {
    const { c, ctx } = canvas(128, 128);
    ctx.fillStyle = '#D8CFC2';
    ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 16; r++) {
      for (let k = -1; k < 8; k++) {
        const x = k * 16 + (r % 2 ? 8 : 0);
        const v = hash(r * 13 + k * 7);
        ctx.fillStyle = `rgb(${160 + v * 22},${70 + v * 12},${55 + v * 10})`;
        ctx.fillRect(x + 1, r * 8 + 1, 14, 6);
      }
    }
    return tex(c, true);
  });
}

/** A clock dial (hands are separate meshes so they can turn). */
export function createClockTexture(): Texture {
  return cached('clock', () => {
    const { c, ctx } = canvas(128, 128);
    ctx.fillStyle = '#F7F3EA';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2D3846';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#2D3846';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillRect(64 + Math.sin(a) * 46 - 3, 64 - Math.cos(a) * 46 - 3, 6, 6);
    }
    return tex(c);
  });
}

/** Plaza paving: subtle square seams, tiling. */
export function createPavingTexture(base: string): Texture {
  return cached(`paving:${base}`, () => {
    const { c, ctx } = canvas(128, 128);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    for (let i = 0; i <= 128; i += 32) {
      ctx.fillRect(i, 0, 2, 128);
      ctx.fillRect(0, i, 128, 2);
    }
    return tex(c, true);
  });
}

/**
 * Rows of glowing text running across a black wall, as on Jenny Holzer's LED
 * wall in 7 World Trade Center's lobby: word-like runs of letter blocks (no
 * real text), white on black, 1024 × 64, repeating sideways so it can scroll.
 */
export function createLedTextTexture(): Texture {
  return cached('ledtext', () => {
    const { c, ctx } = canvas(1024, 64);
    ctx.fillStyle = '#05070A';
    ctx.fillRect(0, 0, 1024, 64);
    for (let r = 0; r < 4; r++) {
      const y = 6 + r * 15;
      let x = Math.floor(hash(r * 7.1) * 30);
      let n = r * 101;
      while (x < 1010) {
        const letters = 2 + Math.floor(hash(n++ * 0.73) * 8);
        ctx.fillStyle = hash(n * 1.9) > 0.85 ? '#BFD8FF' : '#F4F6F8';
        for (let l = 0; l < letters && x < 1018; l++) {
          const tall = hash(n++ * 2.3) > 0.7 ? 1 : 0;
          ctx.fillRect(x, y + 2 - tall * 2, 3 + Math.floor(hash(n * 3.1) * 2), 7 + tall * 2);
          x += 5;
        }
        x += 6 + Math.floor(hash(n * 5.7) * 4);
      }
    }
    const t = tex(c, true);
    t.repeat.set(0.5, 1);
    return t;
  });
}

/** A soft radial glow (for lamp pools and headlights), white on transparent. */
export function createGlowTexture(): Texture {
  return cached('glow', () => {
    const { c, ctx } = canvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return tex(c);
  });
}

/**
 * The side of a white refrigerated trailer in Gordon Food Service's colours:
 * a bold red italic wordmark with a red sweep beneath it, a grey rub rail,
 * faint panel seams. 1024 × 256, reading from the trailer's front at the left
 * (mirror it with `flip` for the other side).
 */
export function createTrailerTexture(flip = false): Texture {
  return cached(`trailer:${flip}`, () => {
    const W = 1024;
    const H = 256;
    const { c, ctx } = canvas(W, H);
    ctx.fillStyle = '#F7F7F5';
    ctx.fillRect(0, 0, W, H);
    if (flip) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    // panel seams
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let x = 40; x < W; x += 52) ctx.fillRect(flip ? W - x : x, 0, 2, H);
    // the red sweep, rising toward the rear
    ctx.fillStyle = '#C8102E';
    ctx.beginPath();
    ctx.moveTo(flip ? W : 0, 200);
    ctx.quadraticCurveTo(W * 0.5, 210, flip ? 0 : W, 150);
    ctx.lineTo(flip ? 0 : W, 176);
    ctx.quadraticCurveTo(W * 0.5, 232, flip ? W : 0, 222);
    ctx.closePath();
    ctx.fill();
    if (flip) ctx.setTransform(1, 0, 0, 1, 0, 0);
    // the wordmark (never mirrored)
    ctx.fillStyle = '#C8102E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 800 92px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('Gordon', W * 0.5, 82);
    ctx.font = 'italic 700 40px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#5A5F66';
    ctx.fillText('FOOD SERVICE', W * 0.5, 146);
    // rub rail
    ctx.fillStyle = '#9AA0A6';
    ctx.fillRect(0, H - 14, W, 14);
    return tex(c);
  });
}

/**
 * Tilt-up concrete wall panels for a warehouse: pale grey slabs with dark
 * joints, a faint vertical score in each and a darker band at the foot.
 * `panels` across, tiling once over the wall. 512 × 128.
 */
export function createPanelWallTexture(panels: number, base = '#E4E3DF'): Texture {
  return cached(`panelwall:${panels}:${base}`, () => {
    const { c, ctx } = canvas(512, 128);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 128);
    const w = 512 / panels;
    for (let i = 0; i < panels; i++) {
      const v = hash(i * 3.3) * 0.04;
      ctx.fillStyle = `rgba(0,0,0,${v})`;
      ctx.fillRect(i * w, 0, w, 128);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(i * w, 0, 1.5, 128);
      ctx.fillStyle = 'rgba(0,0,0,0.05)';
      ctx.fillRect(i * w + w / 2, 10, 1, 108);
    }
    ctx.fillStyle = 'rgba(60,64,70,0.35)';
    ctx.fillRect(0, 116, 512, 12);
    return tex(c);
  });
}

/**
 * Tech Tower's sign: TECH in tall gold block letters edged in dark bronze, on
 * transparent (so the brick shows round them). Used as the colour and glow
 * map of a plane on each face of the tower. 512 × 160.
 */
export function createTechSignTexture(): Texture {
  return cached('techsign', () => {
    const { c, ctx } = canvas(512, 160);
    ctx.clearRect(0, 0, 512, 160);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 150px "Helvetica Neue", Arial, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#3B2E1E';
    const letters = ['T', 'E', 'C', 'H'];
    letters.forEach((l, i) => ctx.strokeText(l, 64 + i * 128, 86));
    ctx.fillStyle = '#F4C84A';
    letters.forEach((l, i) => ctx.fillText(l, 64 + i * 128, 86));
    return tex(c);
  });
}

/**
 * Pulses running along a glowing channel: a dim base glow with bright dashes
 * and soft tails, along u, repeating. Scroll its offset to make them run.
 * 256 × 8.
 */
export function createPulseTexture(): Texture {
  return cached('pulse', () => {
    const { c, ctx } = canvas(256, 8);
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgb(90,90,90)');
    g.addColorStop(0.55, 'rgb(90,90,90)');
    g.addColorStop(0.8, 'rgb(150,150,150)');
    g.addColorStop(0.94, 'rgb(255,255,255)');
    g.addColorStop(1, 'rgb(90,90,90)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 8);
    const t = tex(c, true);
    return t;
  });
}

/**
 * Running water, for streams and falls: turquoise with pale streaks along u
 * (the direction of flow), repeating. Scroll its offset to make it run.
 * 256 × 64.
 */
export function createWaterTexture(): Texture {
  return cached('water', () => {
    const { c, ctx } = canvas(256, 64);
    ctx.fillStyle = '#3FBFC6';
    ctx.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 70; i++) {
      const x = hash(i * 1.7) * 256;
      const y = hash(i * 2.9 + 4) * 64;
      const l = 18 + hash(i * 5.3) * 50;
      const a = 0.25 + hash(i * 7.1) * 0.5;
      ctx.fillStyle = i % 3 ? `rgba(160,236,236,${a})` : `rgba(255,255,255,${a})`;
      // drawn twice, so streaks crossing the seam wrap round
      for (const dx of [0, -256]) ctx.fillRect(x + dx, y, l, 2 + (i % 2));
    }
    return tex(c, true);
  });
}
