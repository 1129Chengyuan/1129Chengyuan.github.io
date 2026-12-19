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
export function createRunwayTexture(): Texture {
  return cached('runway', () => {
    const W = 1024;
    const H = 160;
    const { c, ctx } = canvas(W, H);
    ctx.fillStyle = '#2C313A';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#F3F5F8';
    for (const x0 of [16, W - 16 - 70]) for (let i = 0; i < 8; i++) ctx.fillRect(x0, 18 + i * 16, 70, 9);
    ctx.fillRect(0, 5, W, 4);
    ctx.fillRect(0, H - 9, W, 4);
    ctx.fillStyle = '#E5B53B';
    for (let x = 120; x < W - 140; x += 64) ctx.fillRect(x, H / 2 - 3, 36, 6);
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
