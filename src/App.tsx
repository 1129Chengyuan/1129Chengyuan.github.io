import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gallery, ISLAND_ENTRIES, type IslandId } from './components/Gallery';
import { RichText } from './components/RichText';
import { PROFILE, RESUME, SECTION_LABEL, type ResumeEntry } from './data/resume';

/*
 * The home page, in the site's warm-cream style: the shared header, a
 * one-line intro with the List view toggle, the island gallery (experience
 * row, projects row), a Georgia Tech → TA tree, the read-more row and the
 * footer. Clicking an island (or its label, or a list row) focuses it: the
 * island revolves on the right and its detail panel opens on the left. The
 * education strip opens the same panel as a card over the page.
 */

type Id = ResumeEntry['id'];

const GT = RESUME.find((e) => e.id === 'gt')!;

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const fn = () => setOn(m.matches);
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [query]);
  return on;
}

const external = (href: string) => (href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {});

function SiteHeader() {
  return (
    <header className="site-head">
      <div className="inner">
        <a className="brand" href="./index.html">
          {PROFILE.name}
        </a>
        <nav aria-label="Site">
          <a className="cur" aria-current="page" href="./index.html">
            Home
          </a>
          <a href="./about.html">About</a>
          <a href={PROFILE.resumePdf} target="_blank" rel="noopener">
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
      <span>{PROFILE.name} · Georgia Tech</span>
      <span>
        {PROFILE.links.map((l, i) => (
          <span key={l.href}>
            {i > 0 && ' · '}
            <a href={l.href} {...external(l.href)}>
              {l.label}
            </a>
          </span>
        ))}
      </span>
    </footer>
  );
}

function DetailPanel({ e, onBack, mode }: { e: ResumeEntry; onBack: () => void; mode: 'overlay' | 'inline' | 'modal' }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus({ preventScroll: true }), [e.id]);
  return (
    <aside className={'panel ' + mode} aria-label={e.title} role={mode === 'modal' ? 'dialog' : undefined} aria-modal={mode === 'modal' || undefined}>
      <button type="button" className="back" ref={back} onClick={onBack}>
        {mode === 'modal' ? '× Close' : '← Back to overview'}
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
  );
}

/** Georgia Tech as a parent node, the TA role branching beneath it; opens the education card. */
function EducationTree({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="edu" aria-labelledby="edu-caption">
      <p className="section-caption" id="edu-caption">
        Education
      </p>
      <button type="button" className="edu-tree" onClick={onOpen}>
        <span className="node parent">
          <b>Georgia Institute of Technology</b>
          <small>BS Computer Science · 4.0 GPA · Expected May 2028</small>
        </span>
        <span className="node child">
          <b>Undergraduate TA</b>
          <small>CS 4400 Database Systems (450+ students) · CS 1331 OOP</small>
        </span>
        <span className="edu-more">
          Details <span aria-hidden="true">→</span>
        </span>
      </button>
    </section>
  );
}

function ListView({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: Id) => void }) {
  return (
    <section className={'list' + (open ? ' open' : '')} aria-label="All roles and projects" aria-hidden={!open}>
      <button type="button" className="list-close" onClick={onClose} aria-label="Close list view" tabIndex={open ? 0 : -1}>
        ×
      </button>
      <div className="list-inner">
        <h2>Roles and projects</h2>
        <ol>
          {RESUME.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => onPick(e.id)} tabIndex={open ? 0 : -1}>
                <span>
                  <b>{e.title}</b>
                  <small>{e.role}</small>
                </span>
                <em>{e.dates}</em>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function App() {
  const webgl = useMemo(hasWebGL, []);
  const wide = useMedia('(min-width: 860px)');
  const narrow = useMedia('(max-width: 640px)');
  const [focusId, setFocusId] = useState<IslandId | null>(null);
  const [hoverId, setHoverId] = useState<IslandId | null>(null);
  const [eduOpen, setEduOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const open = useCallback((id: Id) => {
    setHoverId(null);
    if (id === 'gt') {
      setEduOpen(true);
      return;
    }
    setFocusId(id);
    stage.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);
  const back = useCallback(() => setFocusId(null), []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (eduOpen) setEduOpen(false);
      else if (listOpen) setListOpen(false);
      else setFocusId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listOpen, eduOpen]);

  const focused = focusId ? RESUME.find((e) => e.id === focusId)! : null;

  return (
    <>
      <SiteHeader />
      <section className="intro">
        <p>Backend systems, cloud data, and pipelines.</p>
        <button type="button" className="chip" aria-pressed={listOpen} onClick={() => setListOpen((o) => !o)}>
          List view
        </button>
      </section>
      <main className="wrap">
        {webgl ? (
          <div className={'stage' + (focused ? ' focused' : '')} ref={stage}>
            <Gallery
              cols={narrow ? 2 : 3}
              focusId={focusId}
              hoverId={hoverId}
              offsetFocus={wide}
              onHover={setHoverId}
              onFocus={open}
            />
            {focused && wide && <DetailPanel e={focused} onBack={back} mode="overlay" />}
          </div>
        ) : (
          !focused && (
            <ol className="fallback">
              {ISLAND_ENTRIES.map((e) => (
                <li key={e.id}>
                  <button type="button" className={`ilabel ${e.section}`} onClick={() => open(e.id)}>
                    <span className="t">
                      <i aria-hidden="true" />
                      {e.label}
                    </span>
                    <span className="s">{e.blurb}</span>
                  </button>
                </li>
              ))}
            </ol>
          )
        )}
        {focused && (!wide || !webgl) && <DetailPanel e={focused} onBack={back} mode="inline" />}
        <EducationTree onOpen={() => setEduOpen(true)} />
        <nav className="sources" aria-label="Read more">
          <a href="./projects/index.html">
            <b>Case studies</b>
            <small>write-ups</small>
          </a>
          <a href="./about.html">
            <b>About</b>
            <small>how I think about systems</small>
          </a>
          <a href={PROFILE.resumePdf} target="_blank" rel="noopener">
            <b>Resume</b>
            <small>pdf</small>
          </a>
        </nav>
      </main>
      <SiteFooter />
      {eduOpen && (
        <div className="modal-backdrop" onClick={(ev) => ev.target === ev.currentTarget && setEduOpen(false)}>
          <DetailPanel e={GT} onBack={() => setEduOpen(false)} mode="modal" />
        </div>
      )}
      <ListView
        open={listOpen}
        onClose={() => setListOpen(false)}
        onPick={(id) => {
          setListOpen(false);
          open(id);
        }}
      />
    </>
  );
}
