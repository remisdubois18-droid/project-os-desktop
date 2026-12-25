/**
 * Lanceur commun d'une écriture de l'écran (RCI-09, audit du 21/12/2026) : état occupé, erreur affichable, message de succès. Un seul
 * crochet pour tous les écrans, à la place des copies de chaque dossier.
 */
import { useCallback, useRef, useState } from 'react';
import { toApiError, type ApiError } from '../api/client';
import { useToast } from './toast';
import { focusOrigin, restoreFocus } from './ui';

export interface RunnerOptions {
  /** Refuse un geste tant que le précédent n'est pas fini (il rend alors `undefined`, sans rien lancer). */
  once?: boolean;
  /** Appelé à la fin de chaque geste, réussi ou non (relecture de l'écran). */
  onSettled?: () => void;
}

export interface Runner {
  /** Rend le résultat du geste, ou `undefined` en échec (l'erreur est dans `error`). Un message de succès vide n'annonce rien. */
  run: <T>(fn: () => Promise<T>, success?: string | ((r: T) => string), onError?: (e: ApiError) => void) => Promise<T | undefined>;
  error: ApiError | null;
  setError: (e: ApiError | null) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

export function useRunner(options: RunnerOptions = {}): Runner {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(0);
  // Options lues au moment du geste : `run` garde la même identité d'un rendu à l'autre.
  const latest = useRef(options);
  latest.current = options;
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string | ((r: T) => string), onError?: (e: ApiError) => void): Promise<T | undefined> => {
      if (latest.current.once && running.current > 0) return undefined;
      // Un bouton désactivé pendant le geste perd le focus : il le retrouve à la fin, si la personne n'est pas allée ailleurs.
      // Un champ quitté avant le geste (Entrée, puis envoi) n'est pas repris : son prochain départ enverrait de nouveau.
      const last = focusOrigin();
      const origin = last !== null && document.activeElement === last ? last : null;
      running.current += 1;
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        const message = success === undefined ? '' : typeof success === 'function' ? success(r) : success;
        if (message) toast.success(message);
        return r;
      } catch (e) {
        const apiError = toApiError(e);
        setError(apiError);
        onError?.(apiError);
        return undefined;
      } finally {
        running.current -= 1;
        setBusy(false);
        latest.current.onSettled?.();
        if (origin !== null && document.activeElement === document.body && focusOrigin() === origin) restoreFocus(origin);
      }
    },
    [toast],
  );
  return { run, error, setError, busy, setBusy };
}
