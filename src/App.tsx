import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IslandId } from './components/IslandViews';

/* the 3D (three.js and every island) loads after the page's text, in its own chunk */
const IslandTile = lazy(() => import('./components/IslandViews').then((m) => ({ default: m.IslandTile })));
const FocusCanvas = lazy(() => import('./components/IslandViews').then((m) => ({ default: m.FocusCanvas })));
import { RichText } from './components/RichText';
import { POSTER, posterBox } from './posters';
import { PROFILE, RESUME, SECTION_LABEL, type ResumeEntry, type Section } from './data/resume';

/*
 * The home page, a centred editorial layout on warm cream: the header (Home ·
 * About · Case studies, and a dark Resume pill), a hero (kicker, serif
 * headline, one line, and a 3D Islands / List view switch), then the islands
 * in three ruled sections (experience, projects, education), each island a
 * live 3D model over its title, subtitle and a short rule. The list view
 * swaps the islands for plain rows. Clicking an island or a row zooms in: the
 * sections give way to its detail card on the left and the island, large and
 * slowly turning (drag to turn it, scroll to zoom), on the right; Back or Esc returns to the
 * tile. Then three read-more links and the footer.
 */

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'education', label: 'Education' },
];


function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const external = (href: string) => (href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {});
const tileTitle = (e: ResumeEntry) => (e.section === 'education' ? e.title : e.label);

/* small line icons standing in for the design's Material Symbols (no icon font to load) */
const Icon = {
  cube: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5Z M2.5 5 8 8.2 13.5 5 M8 8.2v6" />
    </svg>
  ),
  list: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.2" y="3" width="11.6" height="10" rx="1.2" />
      <path d="M2.2 6.4h11.6 M2.2 9.6h11.6 M5.4 3v10" />
    </svg>
  ),
  arrow: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 8h10.5 M9 4l4 4-4 4" />
    </svg>
  ),
};

function SiteHeader() {
  return (
    <header className="site-head">
      <div className="inner">
        <a className="brand" href="./index.html">
          {PROFILE.name}
        </a>
        <nav aria-label="Primary navigation">
          <a className="pill cur" aria-current="page" href="./index.html">
            Home
          </a>
          <a className="pill" href="./about.html">
            About
          </a>
          <a className="pill" href="./projects/index.html">
            Case studies
          </a>
          <a className="pill primary" href={PROFILE.resumePdf} target="_blank" rel="noopener">
            Resume
          </a>
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="inner">
        <span>{PROFILE.name} · Georgia Tech</span>
        <span className="links">
          {PROFILE.links.map((l) => (
            <a key={l.href} href={l.href} {...external(l.href)}>
              {l.label}
            </a>
          ))}
        </span>
      </div>
    </footer>
  );
}

function Hero({ list, setList }: { list: boolean; setList: (v: boolean) => void }) {
  return (
    <section className="hero">
      <span className="kicker">Georgia Tech CS · Atlanta, GA</span>
      <h1>Backend systems, cloud data, and pipelines.</h1>
      <p>Click any floating island to inspect architecture, role impact, and write-ups.</p>
      <div className="switch" role="tablist" aria-label="Portfolio view mode">
        <button type="button" role="tab" aria-selected={!list} onClick={() => setList(false)}>
          {Icon.cube}
          3D Islands
        </button>
        <button type="button" role="tab" aria-selected={list} onClick={() => setList(true)}>
          {Icon.list}
          List view
        </button>
      </div>
    </section>
  );
}

/*
 * The 3D waits until the page has loaded (text, fonts and the posters) and the
 * browser is idle; until then, and until each tile's island has drawn, the
 * tile shows its poster.
 */
function usePageSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let cancel = () => {};
    const idle = () => {
      if ('requestIdleCallback' in window) {
        const h = requestIdleCallback(() => setSettled(true), { timeout: 1500 });
        cancel = () => cancelIdleCallback(h);
      } else {
        const h = setTimeout(() => setSettled(true), 300);
        cancel = () => clearTimeout(h);
      }
    };
    if (document.readyState === 'complete') idle();
    else window.addEventListener('load', idle, { once: true });
    return () => (window.removeEventListener('load', idle), cancel());
  }, []);
  return settled;
}

function Islands({ webgl, hot, setHot, onOpen }: { webgl: boolean; hot: IslandId | null; setHot: (id: IslandId | null) => void; onOpen: (id: IslandId) => void }) {
  const settled = usePageSettled();
  const [live, setLive] = useState<ReadonlySet<IslandId>>(new Set());
  const onLive = useCallback((id: IslandId, on: boolean) => {
    setLive((s) => {
      if (s.has(id) === on) return s;
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  return (
    <div className="islands">
      {SECTIONS.map((sec) => {
        const items = RESUME.filter((e) => e.section === sec.id);
        return (
          <section key={sec.id} className={`island-section ${sec.id}`} aria-labelledby={`sec-${sec.id}`}>
            <div className="ruled">
              <span />
              <h2 id={`sec-${sec.id}`}>{sec.label}</h2>
              <span />
            </div>
            <div className={`tiles n${items.length}`}>
              {items.map((e) => (
                <button
                  key={e.id}
                  data-id={e.id}
                  type="button"
                  className="tile"
                  onClick={() => onOpen(e.id)}
                  onPointerEnter={() => setHot(e.id)}
                  onPointerLeave={() => setHot(null)}
                  onFocus={() => setHot(e.id)}
                  onBlur={() => setHot(null)}
                >
                  <span className="tile-3d" aria-hidden="true">
                    {POSTER[e.id] && (
                      <img className={'tile-poster' + (live.has(e.id) ? ' off' : '')} src={POSTER[e.id]} alt="" decoding="async" style={posterBox(e.id)} />
                    )}
                    {webgl && settled && (
                      <Suspense fallback={null}>
                        <IslandTile id={e.id} hot={hot === e.id} index={RESUME.indexOf(e)} className="tile-live" onLive={onLive} />
                      </Suspense>
                    )}
                  </span>
                  <span className="tile-text">
                    <b>{tileTitle(e)}</b>
                    <small>{e.blurb}</small>
                  </span>
                  <span className="rule" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ListView({ onOpen }: { onOpen: (id: IslandId) => void }) {
  return (
    <div className="list" aria-label="All roles and projects">
      {RESUME.map((e) => (
        <button key={e.id} data-id={e.id} type="button" className="row" onClick={() => onOpen(e.id)}>
          <span className="what">
            <b>{e.title}</b>
            <small>{e.role}</small>
          </span>
          <span className="when">{e.dates}</span>
        </button>
      ))}
    </div>
  );
}

function ReadMore() {
  const items = [
    { title: 'Case studies', sub: 'Architecture write-ups', href: './projects/index.html' },
    { title: 'About', sub: 'How I think about systems', href: './about.html' },
    { title: 'Resume', sub: 'One-page PDF', href: PROFILE.resumePdf, blank: true },
  ];
  return (
    <nav className="more" aria-label="Read more">
      {items.map((it) => (
        <a key={it.title} href={it.href} {...(it.blank ? { target: '_blank', rel: 'noopener' } : {})}>
          <span>
            <b>{it.title}</b>
            <small>{it.sub}</small>
          </span>
          {Icon.arrow}
        </a>
      ))}
    </nav>
  );
}

/** The zoomed-in view of one entry: its detail card, and its island large beside it. */
function Focus({ e, webgl, onBack }: { e: ResumeEntry; webgl: boolean; onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [e.id]);
  return (
    <section className={'focus' + (webgl ? '' : ' flat')} ref={root} aria-label={e.title}>
      <aside className="panel">
        <button type="button" className="back" ref={back} onClick={onBack}>
          ← Back to overview
        </button>
        <p className="cat">
          <i className={`dot ${e.section}`} aria-hidden="true" />
          {SECTION_LABEL[e.section]}
          {e.isUpcoming && <span className="upcoming">Upcoming</span>}
        </p>
        <h2>{e.title}</h2>
        <p className="org">{e.role}</p>
        <p className="when">{[e.dates, e.place].filter(Boolean).join(' · ')}</p>
        {e.metrics && (
          <div className="stats">
            {e.metrics.map((m) => (
              <div key={m.label}>
                <b>{m.value}</b>
                <span>{m.label}</span>
              </div>
            ))}
          </div>
        )}
        {!e.metrics && e.focus && <p className="next">Focus: {e.focus}</p>}
        <ul className="bullets">
          {e.bullets.map((b) => (
            <li key={b}>
              <RichText text={b} />
            </li>
          ))}
        </ul>
        <p className="stack">
          <span>{e.section === 'education' ? 'Coursework' : 'Stack'}</span>
          {e.tags.join(' · ')}
        </p>
        {e.links && (
          <div className="actions">
            {e.links.map((l, i) => (
              <a key={l.href} className={i === 0 ? 'primary' : ''} href={l.href} {...external(l.href)}>
                {l.label}
              </a>
            ))}
          </div>
        )}
      </aside>
      {webgl && (
        <div className="focus-3d" title="Drag to turn, scroll to zoom">
          <Suspense fallback={null}>
            <FocusCanvas id={e.id} />
          </Suspense>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const webgl = useMemo(hasWebGL, []);
  const [list, setList] = useState(false);
  const [hot, setHot] = useState<IslandId | null>(null);
  const [openId, setOpenId] = useState<IslandId | null>(null);
  const open = useCallback((id: IslandId) => {
    setHot(null);
    setOpenId(id);
  }, []);
  // back returns to where the entry was: its tile (or row), scrolled into view
  const back = useCallback(() => {
    const id = openId;
    setOpenId(null);
    requestAnimationFrame(() => document.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }, [openId]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && back();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, back]);

  const entry = openId ? RESUME.find((e) => e.id === openId)! : null;

  return (
    <>
      <SiteHeader />
      <main className="page">
        <Hero list={list} setList={setList} />
        {entry ? (
          <Focus e={entry} webgl={webgl} onBack={back} />
        ) : list ? (
          <ListView onOpen={open} />
        ) : (
          <Islands webgl={webgl} hot={hot} setHot={setHot} onOpen={open} />
        )}
        <ReadMore />
      </main>
      <SiteFooter />
    </>
  );
}
