import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

/* dev only: `/?poster=<id>` renders that island's tile poster (scripts/posters.mjs) */
const poster = import.meta.env.DEV ? new URLSearchParams(location.search).get('poster') : null;
const PosterStage = import.meta.env.DEV ? lazy(() => import('./dev/PosterStage')) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {poster && PosterStage ? (
      <Suspense>
        <PosterStage id={poster as never} at={Number(new URLSearchParams(location.search).get('at') ?? 6)} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
