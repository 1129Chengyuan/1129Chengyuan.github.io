import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gallery } from './components/Gallery';
import { RichText } from './components/RichText';
import { PROFILE, RESUME, SECTION_LABEL, type ResumeEntry } from './data/resume';
import { ENTRY_SKILLS, SKILL_GROUPS, USED_SKILLS, entriesUsing } from './data/skills';

/*
 * The home page, in the site's original warm-cream style: the shared header,
 * a one-line intro with the List view toggle, the four-group skill matrix,
 * and the island gallery. Clicking an island (or its pill, or a list row)
 * focuses it: the island revolves on the right and its detail panel opens on
 * the left, with a way back to the overview.
 */

type Id = ResumeEntry['id'];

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
          <a className="pill-link" href={PROFILE.resumePdf} target="_blank" rel="noopener">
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

function SkillMatrix({
  lit,
  focusing,
  onSkill,
}: {
  lit: Set<string>;
  focusing: boolean;
  onSkill: (s: string | null) => void;
}) {
  return (
    <div className={'skills' + (focusing ? ' focus' : '')} aria-label="Skills">
      {SKILL_GROUPS.map((g) => (
        <div className="group" key={g.group}>
          <div className="gname">{g.group}</div>
          <div className="box">
            {g.items.map((s) => (
              <span
                key={s}
                className={'skill' + (lit.has(s) ? ' on' : '') + (USED_SKILLS.has(s) ? '' : ' solo')}
                onPointerEnter={() => onSkill(s)}
                onPointerLeave={() => onSkill(null)}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailPanel({ e, onBack, overlay }: { e: ResumeEntry; onBack: () => void; overlay: boolean }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus({ preventScroll: true }), [e.id]);
  return (
    <aside className={'panel' + (overlay ? ' overlay' : '')} aria-label={e.title} key={e.id}>
      <button type="button" className="back" ref={back} onClick={onBack}>
        ← Back to overview
      </button>
      <p className="cat">
        <span className={`ty ty-${e.section}`}>{SECTION_LABEL[e.section]}</span>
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
      <div className="tags">
        {e.tags.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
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
  const [focusId, setFocusId] = useState<Id | null>(null);
  const [hoverId, setHoverId] = useState<Id | null>(null);
  const [skill, setSkill] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const hot = useMemo(() => entriesUsing(skill), [skill]);
  const shownId = focusId ?? hoverId;
  const lit = useMemo(() => {
    const s = new Set<string>(shownId ? ENTRY_SKILLS[shownId] : []);
    if (skill) s.add(skill);
    return s;
  }, [shownId, skill]);

  const focus = useCallback((id: Id) => {
    setHoverId(null);
    setFocusId(id);
    stage.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);
  const back = useCallback(() => setFocusId(null), []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (listOpen) setListOpen(false);
      else setFocusId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listOpen]);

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
        <SkillMatrix lit={lit} focusing={lit.size > 0} onSkill={setSkill} />
        {webgl ? (
          <div className={'stage' + (focused ? ' focused' : '')} ref={stage}>
            <Gallery
              cols={narrow ? 2 : 3}
              focusId={focusId}
              hoverId={hoverId}
              hot={hot}
              offsetFocus={wide}
              onHover={setHoverId}
              onFocus={focus}
            />
            {focused && wide && <DetailPanel e={focused} onBack={back} overlay />}
          </div>
        ) : (
          !focused && (
            <ol className="fallback">
              {RESUME.map((e) => (
                <li key={e.id}>
                  <button type="button" className={`nlabel ty-${e.section}`} onClick={() => focus(e.id)}>
                    {e.label}
                  </button>
                </li>
              ))}
            </ol>
          )
        )}
        {focused && (!wide || !webgl) && <DetailPanel e={focused} onBack={back} overlay={false} />}
        <div className="stage-foot">
          <div className="legend" aria-label="Legend">
            <span className="ty ty-experience">experience</span>
            <span className="ty ty-projects">project</span>
            <span className="ty ty-education">education</span>
          </div>
          <div className="hint">{focused ? 'esc or ← back to return' : 'hover a skill or an island · click an island to open it'}</div>
        </div>
        <section className="fed" aria-label="Read more">
          <nav className="sources">
            <a href="./projects/index.html">
              <b>CASE STUDIES</b>
              <small>write-ups</small>
            </a>
            <a href="./about.html">
              <b>ABOUT</b>
              <small>how I think about systems</small>
            </a>
            <a href={PROFILE.resumePdf} target="_blank" rel="noopener">
              <b>RESUME</b>
              <small>pdf</small>
            </a>
          </nav>
        </section>
      </main>
      <SiteFooter />
      <ListView
        open={listOpen}
        onClose={() => setListOpen(false)}
        onPick={(id) => {
          setListOpen(false);
          focus(id);
        }}
      />
    </>
  );
}
