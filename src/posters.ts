import type { CSSProperties } from 'react';
import type { IslandId } from './components/IslandViews';

/*
 * Each tile's poster: a still of its island (src/assets/posters/<id>.webp,
 * rendered by scripts/posters.mjs; re-render them if an island changes),
 * shown at once while the page loads and until the tile's 3D has drawn.
 * A poster is cropped round the island's on-screen extent, POSTER_PAD times
 * it, so placed in a box POSTER_PAD times the island's reach it lines up
 * with the 3D that replaces it.
 */
export const POSTER_PAD = 1.5;

const files = import.meta.glob('./assets/posters/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
export const POSTER: Partial<Record<IslandId, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]),
);

/*
 * How far each island reaches in its tile (1 = the edge), across and up:
 * the tight-fit islands fill FILL_X × FILL_Y (IslandViews, kept in step by
 * hand so the page needn't load the 3D for it); Pokémon is framed by its
 * sphere, filling the tile's height.
 */
const REACH: Partial<Record<IslandId, [number, number]>> = { pokemon: [9, 0.955] };
const TIGHT: [number, number] = [0.86, 0.82];

export function posterBox(id: IslandId): CSSProperties {
  const [x, y] = REACH[id] ?? TIGHT;
  return { width: `${x * POSTER_PAD * 100}%`, height: `${y * POSTER_PAD * 100}%` };
}
