# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Two parts:

1. **The home page: a 3D isometric city** (Vite + React + TypeScript +
   React Three Fiber). Source in `src/`, entry `index.html` at the repo root.
   `npm install`, then `npm run dev` to develop, `npm run build` to build into
   `dist/`. `.github/workflows/deploy.yml` builds and deploys `dist/` to GitHub
   Pages on every push to `main` (Pages source must be set to "GitHub Actions").
2. **The legacy static pages** (About, case studies, the old ontology at
   `ontology.html`, resume PDF) live unchanged in `public/`, which Vite copies
   into the build as-is. They still use the conventions below; the paths below
   are relative to `public/`.

## The home page (`src/`)

The site's warm-cream style on `#F4EFE6`: quiet tonal surfaces (`#EBE5D9`,
8px corners, no black outlines) so the 3D islands carry the visual weight.
Top to bottom: the header (Home · About · Resume), a one-line intro with a
**List view** toggle, the island gallery (Georgia Tech included), three
read-more links, the footer. **100% procedural** islands (three.js geometry
+ `CanvasTexture`s; no `.glb` or image files). Without WebGL the gallery is a
row of labels.

- `src/data/resume.ts` — **`RESUME`** (ordered: Capstone, Delta, GFS,
  SmallDB, Kalshi, Georgia Tech) and **`PROFILE`**. Per entry: `id` picks its
  island; `label` + `blurb` are its label under the island (`short` on
  phones); `metrics` (or `focus`, for roles not started) head its detail
  panel; `tags` are its stack line there (coursework for Georgia Tech). Wrap
  key numbers in `**double asterisks**` to bold them. Skills appear only
  inside the detail panels, not on the page.
- `src/App.tsx` — the page: header, intro, stage (three rows tall; one
  screen while an island is focused), detail panel (`← Back to overview`,
  or Esc), read-more row, footer, list view.
- `src/components/Gallery.tsx` — the canvas (transparent, over the cream).
  Islands are grouped by category, one row per category: experience (3),
  projects (2), then education (Georgia Tech), each row centred, each
  category captioned above its first row. Labels
  are plain text (title, subtitle) over a short 2px rule in the category
  colour (indigo experience, blue projects, ink education) that widens on hover. Category
  captions share the page's left margin; only their height follows the rows. Daylight studio lights (local
  light panels, not drei's CDN presets) and a soft contact shadow per
  island. Clicking an island focuses it: the camera eases in, the others
  sink away, and it revolves right of the panel; dragging turns it (sideways
  spins with momentum, vertical tilts a little; on touch only sideways, so
  the page still scrolls) and the slow turn resumes after a pause. No orbit
  controls, so page scrolling is never caught. Labels and captions are plain DOM positioned
  each frame by projecting points from the scene (not drei `Html`, which
  raced React's commit when mounted inside the canvas).
- `src/scene/islandHelpers.tsx` — the shared low-poly language: `rim` +
  `prismGeometry`/`Prism` (irregular faceted solids, wedges, rings with
  holes), `IslandBase` (cap on a tapered skirt with embedded boulders),
  `TieredPine`, `DeciduousTree`, `Boulder`, `PostLantern`, `FramedWindow`
  (recessed in a real trim frame), `GableRoof`, `Deck`, `Sign`,
  `BoxInstances`. y = 0 is the top of the island cap; `FRONT` (the +x/+z
  diagonal) faces the default camera.
- `src/scene/dioramas/` — one island per entry.
- `src/scene/textures.ts` — cached textures: signs, runway, brick, clock
  dial, paving, glow.
- `src/hero/` + `hero.html` — an earlier standalone diorama (Kalshi
  lakehouse), built as a second Vite entry.
- `archive/` — earlier home pages (the kit-based city and the procedural
  city grid with its HUD and campus data); outside `src/` and `public/`, so
  neither compiled nor deployed. Safe to delete.
- All animation runs in `useFrame` against refs; no React state per frame.
- `vite.config.ts` uses `base: './'` so asset paths work under any repo name.

## Legacy static pages (`public/`)

The old home page (now `public/ontology.html`) is a 3D ontology: me, my roles, and my projects as
line-art objects on a slab (three.js, loaded from a CDN via an import map),
with typed links between them and lines up to resume-skill panels. Its scene
and page-specific styles live in `ontology.html` + `assets/ontology.js`.

Every page, home included, gets the same persistent header nav and footer from
`mountChrome()` in `assets/site.js` (styles in `assets/chrome.css`, loaded by
every page), so that chrome lives in exactly one place. Case-study pages also get
an "All case studies" link and previous/next links. Contact is a section of
`about.html` (`#contact`), not its own page. Each HTML page
only contains its own body content plus a small bootstrap.

**Single source of truth: `assets/site.js`.** The data structures at the top of
the file feed nearly everything:

- **`STATS`** — every benchmark number shown anywhere. `STATS.totals` is
  **computed** at load by `deriveTotals()` from `PROJECTS` (project count,
  done/in-progress split); never hand-edit `totals`. Values are pulled into the
  DOM via `data-stat` attributes by `injectStats()`.
- **`PROJECTS`** — drives the ontology, the case-study grid
  (`projects/index.html`), and each case study's roadmap/timeline/source
  button. Key fields: `id`, `file` (page in `projects/`; a page's `SITE_PAGE`
  may match either), `status` (`done`|`wip`), `gh` (repo URL or `null` to grey
  out "view source"; private repos — PredictMarketPipeline, Dataform Slots —
  must stay `null`), `skills` (names from `SKILLS`), `related` (true links to a
  project or role, e.g. `[['gfs','Built at']]`), `pos` (fallback slab spot).
- **`ROLES`** — jobs/positions from the resume (the ontology's purple objects;
  also the About page's roles list).
- **`SKILLS`** — resume skills in groups; projects and roles reference them by
  name in `skills`. Drives the ontology's skill panels and the About page.

`assets/ontology.js` holds presentation only: `LAYOUT` (slab positions),
`MODEL` (which line-art model draws each object), `ROLE_VERB`.

## Per-page bootstrap convention

Each HTML page sets two globals before loading the shared script, and this is
how the shared code knows where it is and how to build relative links:

```html
<script>window.SITE_ROOT="";   window.SITE_PAGE="about";</script>   <!-- top-level pages ("home" for index.html) -->
<script>window.SITE_ROOT="../"; window.SITE_PAGE="smalldb";</script> <!-- pages in projects/ -->
```

`SITE_ROOT` (read as `R` in JS) prefixes every internal link; top-level pages use
`""`, pages under `projects/` use `"../"`. Match this when adding a page.

## Cache busting

(Legacy pages only; Vite fingerprints the park's files itself.) CSS/JS are linked with a `?v=YYYYMMDD` query string (e.g.
`site.css?v=20260723`). When you change `assets/site.css` or `assets/site.js`,
bump this version on **every** page that references them, or browsers serve
stale assets.

## Notes for edits

- Shared styling is in `assets/site.css`; shared behavior and all data in
  `assets/site.js`. The old ontology scene is `assets/ontology.js`.
- Removing a project means deleting both its `PROJECTS` entry and its
  `projects/*.html` file.
- See `README.md` for user-facing editing notes (adding a resume link,
  pre-publish checklist).
