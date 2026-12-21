/**
 * Lecture en échec affichée comme telle (RCI-03, audit du 21/12/2026) : un écran dont la lecture a échoué ne montre jamais son
 * état vide (« Aucun jalon à venir », boutons de statut absents), qui serait alors faux. Il dit ce qui n'a pas pu être lu, la
 * raison donnée par la partie locale, et propose « Réessayer » (relecture, rien n'est écrit).
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { ApiError } from '../api/client';
import type { QueryState } from '../api/hooks';
import { StatusIcon } from './icons';
import { Button } from './ui';

export const READ_RETRY = 'Réessayer';
export const READ_LOADING = 'Chargement…';
export const READ_RETRYING = 'Nouvel essai en cours…';

/** Phrase de tête : « Impossible de lire <ce qui manque>. » ; `what` commence par un article (« les étapes du projet »). */
export function readFailedTitle(what: string): string {
  return `Impossible de lire ${what}.`;
}

/**
 * Bandeau d'une lecture en échec : ce qui n'a pas pu être lu, la raison, et « Réessayer ». `stale` : une version lue plus tôt reste
 * affichée en dessous ; la phrase le dit pour qu'elle ne soit pas prise pour la version à jour.
 */
export function ReadFailed({ what, error, onRetry, stale = false, testId }: { what: string; error: ApiError | { message: string }; onRetry?: (() => void) | undefined; stale?: boolean; testId?: string | undefined }) {
  // Retour visible de « Réessayer » : « Nouvel essai en cours… » jusqu'à la réponse ; un nouvel échec (autre erreur) le retire.
  const [retrying, setRetrying] = useState(false);
  useEffect(() => setRetrying(false), [error]);
  return (
    <div className="banner banner-error" role="alert" data-testid={testId ?? 'read-failed'} data-read-failed="">
      <StatusIcon kind="error" />
      <strong>{readFailedTitle(what)}</strong>
      <div className="small">
        {error.message}
        {stale ? ' Ce qui est affiché vient d’une lecture précédente et n’est peut-être plus à jour.' : ''}
      </div>
      {onRetry && (
        <p>
          <Button
            size="sm"
            disabled={retrying}
            onClick={() => {
              setRetrying(true);
              onRetry();
            }}
          >
            {READ_RETRY}
          </Button>
          {retrying && (
            <span className="small" role="status">
              {' '}
              {READ_RETRYING}
            </span>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Affichage d'une lecture selon son état : chargement, échec (bandeau avec « Réessayer »), ou le contenu. Le contenu n'est rendu
 * qu'avec une donnée lue : l'état vide d'un écran (« Aucun … ») n'apparaît donc jamais pendant un chargement ni après un échec.
 * `loading` : ce qui est montré pendant le chargement (par défaut « Chargement… » ; `null` : rien).
 */
export function QueryView<T>({
  q,
  what,
  loading,
  children,
}: {
  q: Pick<QueryState<T>, 'data' | 'error' | 'loading' | 'reload'>;
  what: string;
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  // Même règle que `queryStatus` (api/hooks), lue sur les champs : les doubles de `useQuery` des essais n'ont pas tous `status`.
  if (q.error) return <ReadFailed what={what} error={q.error} onRetry={q.reload} />;
  if (q.data === undefined) return <>{loading === undefined ? <p className="muted small">{READ_LOADING}</p> : loading}</>;
  return <>{children(q.data)}</>;
}
