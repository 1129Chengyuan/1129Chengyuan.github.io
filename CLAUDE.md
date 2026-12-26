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

A centred editorial layout on warm cream (`#F4EFE6`): Crimson Pro for the
headline, Commissioner for text, Spline Sans Mono for kickers, section
labels, dates and tags (Google Fonts, in `index.html`); hairline rules and
tonal pills, no boxes, so the 3D islands carry the colour. Top to bottom:
the header (Home · About · Case studies, and a dark Resume pill), the hero
(kicker, serif headline, one line, a **3D Islands / List view** switch),
the islands in three ruled sections (Experience, Projects, Education), three
read-more links, the footer. **100% procedural** islands (three.js geometry
+ `CanvasTexture`s; no `.glb` or image files; the only images are the
tiles' posters, rendered from the islands). Without WebGL the tiles show
their posters.

- `src/data/resume.ts` — **`RESUME`** (ordered: Capstone, Delta, GFS,
  SmallDB, Kalshi, Pokémon, Georgia Tech) and **`PROFILE`**. Per entry: `id` picks its
  island; `label` + `blurb` are its tile's title and subtitle (Georgia Tech's
  tile uses `title`); `title`, `role`, `dates` are its list row; in the
  focus card, `metrics` (or `focus`, for roles not started) head it, then
  `bullets`, `tags` (its stack line; coursework for Georgia Tech) and
  `links`. Wrap key numbers in `**double asterisks**` to bold them.
- `src/App.tsx` — the page: header, hero + view switch, island tiles (a
  ruled caption per section; 3 / 2 / 1 per row, one column on phones), list
  view (inline rows), read-more row, footer. Clicking a tile or row zooms
  in: the sections give way to the focus view (detail card left, the island
  large and turning right; stacked on phones, with Back above the island); `← Back to overview` or Esc
  returns to that tile. Spacing is fluid (`--pad`, `--gap`, `--gap-sm` and
  the tile height are `clamp()`s on the window width).
- `src/components/IslandViews.tsx` — the 3D. Each tile's `IslandTile` is
  its own small canvas inside the page, so it scrolls with its text (a
  single canvas fixed behind the page, drawing every tile through drei
  `View`s, lagged visibly behind scrolling); a tile off screen stops
  rendering (IntersectionObserver → `frameloop="never"`); its canvas is
  only built within ~¾ of a screen of the view (and torn down beyond),
  canvases starting one at a time, fading in once drawn. The 3D loads
  lazily, only once the page has loaded and the browser is idle; until a
  tile's island has drawn, it shows a still of it (`src/posters.ts`:
  `src/assets/posters/<id>.webp`, rendered by `node scripts/posters.mjs`
  against the dev server via its dev-only `/?poster=<id>` stage; **re-render
  them when an island changes**), cropped so it lines up with the 3D. On touch screens or small machines
  (`LITE`) tiles draw at 30 fps, at a 1.5× pixel ratio, with smaller shadow
  maps. Every island is wrapped in `Static` (islandHelpers), which bakes
  the meshes that never move into one mesh per material; whatever a
  `useFrame` moves must sit inside a `Dynamic` (merged only as rigid parts,
  split again automatically if anything inside moves). Each frames its
  island with its own camera from the island's bounding
  sphere (so tall and flat islands fill their tiles alike), backing off if
  any mesh would still overflow. `TIGHT_FIT` islands (all but Pokémon) are
  instead framed by their on-screen extent (box corners per mesh; a big
  mesh's own vertices, since a turned frame's boxes overshoot): centred and filling the tile,
  with room above for the hover lift; in the focus view their camera eases
  in and out as they turn (`FollowFit`), so a long island fills it side-on. Idle bob; hover
  lifts and grows it. The focus view has its own canvas (`FocusCanvas`)
  where the island turns slowly and can be dragged round (drei
  `OrbitControls`, no pan) and zoomed by scrolling over it (`WheelZoom`). Daylight studio lights (local
  light panels, not drei's CDN presets) and a soft contact shadow.
- `src/scene/islandHelpers.tsx` — the shared low-poly language: `rim` +
  `prismGeometry`/`Prism` (irregular faceted solids, wedges, rings with
  holes), `IslandBase` (cap on a tapered skirt with embedded boulders),
  `TieredPine`, `DeciduousTree`, `Boulder`, `PostLantern`, `FramedWindow`
  (recessed in a real trim frame), `GableRoof`, `Deck`, `Sign`,
  `BoxInstances`, `useClipWalls`; `chamferRect` + `Plinth` (a clean tiered
  model base, its tiers `[h, inset, color, glow, foot]`), `RockUnderside`
  (a floating island's jagged underside, banded earth and rock, with hanging
  points) and `flowRibbonGeometry` (a ribbon along a 3D polyline that folds
  over edges, u along its length for scrolling water or glow, an optional
  fade at its end). y = 0 is the top of the island cap; `FRONT` (the +x/+z
  diagonal) faces the default camera; several islands are laid out in a group
  turned π/4, so there x runs across the view and +z comes toward it.
- `src/scene/dioramas/` — one island per entry. Stills of some of them are
  the case-study pictures (`public/assets/islands/*.png`).
  Capstone is 7 World Trade Center on its real street plan (its office
  shaft compressed so the street block reads at tile size) (the park with
  Split Star, the lobby's scrolling LED wall), playing a looping street scene
  (traffic, a cab drop-off, a subway in its plinth); its plaza crowd lives in
  `CapstonePeople.tsx`. Delta is an airfield on a clean model base, runway
  27R/9L laid across the view: two jets in Delta colours land in a loop
  (approach lights with a running strobe, flare, tyre smoke, rollout, exit,
  taxi), with the tower, an apron, and a small HQ tucked into a corner.
  Nothing pops in or out of sight: cars, trains and planes pass through
  invisible walls (`useClipWalls`, clipping planes), people walk into the
  tower or out of the cab. GFS is a square plinth: the HQ (precast and glass,
  entry pavilion, flags) beside a distribution centre whose dock doors roll
  up for tractor-trailers that pull in, back into a door, load and leave
  (`gfsTrucks.ts` plans their tractor-trailer kinematics ahead of time
  into a pose table), with road traffic, a forklift and a pond. Georgia
  Tech is Tech Tower (brick and granite, arched third floor, lit TECH
  signs) on its hill over a lawn of paths, students walking in and out of
  its porch, sitting, tossing a frisbee, and the Ramblin' Wreck on the
  drive. SmallDB and Kalshi are abstract floating islands: SmallDB's copper
  towers and a big database drum (the icon), amber channels pulsing data
  into it and over the edge in glowing falls, a cabin and a lantern islet;
  Kalshi's glass lakehouse on a rock terrace, a turquoise cascade into a
  faceted pool (the lake) with data cubes riding the water, a dock and a
  waterfall off the front.
- `src/scene/textures.ts` — cached textures: signs, runway, brick, clock
  dial, paving, glow, LED text, GFS trailer livery and panel walls, the TECH
  sign, running water and glow pulses.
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

About (`about.html`) and Case studies (`projects/index.html`) follow the
home page's editorial design (`assets/editorial.css`, under
`body.editorial`; Crimson Pro / Commissioner / Spline Sans Mono): a centred
serif hero, mono labels between hairlines, unboxed text. Case studies are
one article per `PROJECTS` entry with its island snapshot
(`assets/islands/<island>.png`: stills of the home page's 3D islands;
re-render them if an island changes) and topic filter pills (`TOPICS`,
each project's `topic`). Each write-up (`projects/<name>.html`, `body.editorial
writeup`) has the same look: a hero with its island (`#p-art`) and dates
(`#p-timeline`), both filled from `PROJECTS`, a pill switch between panes, then
ruled sections of prose. About's timeline is `UPCOMING` (accepted roles not
started; kept out of `ROLES` so the ontology is unchanged), then `ROLES`,
then education; its Core stack is `SKILLS`.

Every legacy page gets the same persistent header nav (Home · About · Case
studies · Resume) and footer from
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
