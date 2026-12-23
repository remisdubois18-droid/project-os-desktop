/**
 * Clé des projets (D-506), à côté de « Renouveler aussi la clé des données » : ce que ce geste change pour les projets rangés dans leur
 * dossier, dit avant, puis où il en est. Le même texte pour les trois entrées : mot de passe changé, feuille refaite, feuille retirée.
 *
 * Tout vient de la base : ni l'un ni l'autre n'attend un dossier.
 */
import { useContext, useEffect, useState } from 'react';
import type { NamedProject } from '../../../core/contracts/project-copy';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { NavigationContext } from '../../shell/navigation';
import { Button, ErrorBanner } from '../ui';
import * as T from './project-keys-texts';

const REFRESH_MS = 3_000;

function Names({ projects }: { projects: readonly NamedProject[] }) {
  return (
    <ul>
      {projects.map((p) => (
        <li key={p.projectId}>{p.projectName}</li>
      ))}
    </ul>
  );
}

/** Case cochée : ce que le geste ferme, ce qu'il retire, ce qu'il ne reprend pas. Sans projet rangé dans un dossier, rien. */
export function ProjectKeysNotice() {
  const q = useQuery(() => call('projectcopy.keys', {}), []);
  if (!q.data) return <ErrorBanner error={q.error} />;
  if (q.data.folders === 0) return <ErrorBanner error={q.error} />;
  const { withPassword } = q.data;
  return (
    <div data-testid="project-keys-notice">
      <ErrorBanner error={q.error} />
      <p>{T.CLOSES}</p>
      {withPassword.length > 0 && (
        <div className="banner banner-warning" role="status">
          <p>{T.losesPassword(withPassword.length)}</p>
          <Names projects={withPassword} />
          <p>{T.GIVE_ANOTHER}</p>
        </div>
      )}
      {T.LIMITS.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

/** Après le geste, dans le Coffre. Disparaît quand chaque dossier est à jour et que plus rien n'est à choisir. `justRenewed` : fait à l'instant. */
export function ProjectKeysFollowUp({ justRenewed }: { justRenewed: boolean }) {
  const q = useQuery(() => call('projectcopy.keys', {}), []);
  const nav = useContext(NavigationContext);
  const [error, setError] = useState<ApiError | null>(null);
  const { reload } = q;
  const going = justRenewed || (q.data?.renewal ?? null) !== null;
  useEffect(() => {
    if (!going) return undefined;
    const timer = window.setInterval(reload, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [going, reload]);
  if (!q.data) return <ErrorBanner error={q.error} />;
  const { renewal, dropped, folders } = q.data;
  const told = justRenewed && folders > 0;
  if (renewal === null && dropped.length === 0 && !told) return <ErrorBanner error={q.error} />;
  const seen = () =>
    call('projectcopy.keysSeen', {})
      .then(() => reload())
      .catch((e: unknown) => setError(toApiError(e)));
  return (
    <div className="banner banner-info" data-testid="project-keys-follow-up">
      <h3>{T.FOLLOW_TITLE}</h3>
      <ErrorBanner error={error ?? q.error} />
      {(renewal !== null || told) && <p role="status">{T.progressLine(renewal)}</p>}
      {renewal !== null && renewal.left.length > 0 && (
        <>
          <ul>
            {renewal.left.map((p) => (
              <li key={p.projectId}>
                <strong>{p.projectName}</strong> : {p.reason}
              </li>
            ))}
          </ul>
          {renewal.left.some((p) => !p.needsYou) && <p>{T.LEFT}</p>}
          {renewal.left.some((p) => p.needsYou) && <p>{T.NEEDS_YOU}</p>}
        </>
      )}
      {renewal !== null && renewal.elsewhere.length > 0 && (
        <>
          <p>{T.ELSEWHERE}</p>
          <Names projects={renewal.elsewhere} />
          <p>
            <Button size="sm" onClick={() => void seen()}>
              J’ai compris
            </Button>
          </p>
        </>
      )}
      {dropped.length > 0 && (
        <>
          <p>{T.DROPPED}</p>
          <Names projects={dropped} />
        </>
      )}
      {(renewal !== null || told) && (
        <p>
          {T.BACK_UP}{' '}
          {nav && (
            <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: 'backup' })}>
              Faire une sauvegarde…
            </Button>
          )}
        </p>
      )}
    </div>
  );
}
