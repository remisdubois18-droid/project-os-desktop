/** Aides communes du module d'interface Réunions. */
import { useCallback, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toApiError, type ApiError } from '../../api/client';
import { useToast } from '../../components/toast';

export { ATTENDANCE_LABELS } from '../../components/attendance';

export { ALERT_LABELS } from '../../../core/meetings/similarity';

/**
 * Types d'objets qu'une réunion peut proposer : actions, décisions et, si la méthode déclare le rôle « Exigences », exigences
 * (règle du noyau, `core/meetings/proposable.ts`, partagée avec la partie locale de l'application).
 */
export { proposableTypes } from '../../../core/meetings/proposable';
import { proposableTypes } from '../../../core/meetings/proposable';

/**
 * Mandat D-288, atelier (S16) et atelier-exigence : l'écran de la réunion offre-t-il « Proposer » aux panneaux (synthèse d'un
 * sondage) ? Seulement avec le droit `meetings.createProposal` (réponse « yes »), sur une réunion modifiable, et si la méthode a
 * au moins un type proposable (chaque panneau cache ensuite son geste si aucune de ses natures n'est offerte).
 */
export function meetingProposeOffered(input: { permission: string | undefined; editable: boolean; def: MethodDefinition }): boolean {
  return input.permission === 'yes' && input.editable && proposableTypes(input.def).length > 0;
}

export const concernsProject = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);

/** Exécute une écriture : état occupé, erreur affichable, notification de succès. */
export function useRunner() {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string | ((r: T) => string)): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        // Un message vide (rendu par une fonction) n'annonce rien.
        const message = success === undefined ? '' : typeof success === 'function' ? success(r) : success;
        if (message) toast.success(message);
        return r;
      } catch (e) {
        setError(toApiError(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, error, setError, busy };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

/* ------------------------------------------------------------------ Saisies non enregistrées */

/**
 * Copie de secours locale (poste) d'une saisie non encore enregistrée : si l'application est fermée
 * au milieu d'une saisie, le texte est proposé à la reprise. Rien n'est écrit dans l'espace sans
 * action explicite « Enregistrer ».
 */
const LOCAL_PREFIX = 'project-os.meetings.unsaved.';

export interface LocalCopy {
  value: string;
  at: string;
}

export function readLocalCopy(key: string): LocalCopy | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_PREFIX + key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LocalCopy>;
    return typeof v.value === 'string' && typeof v.at === 'string' ? { value: v.value, at: v.at } : null;
  } catch {
    return null;
  }
}

export function writeLocalCopy(key: string, value: string): void {
  try {
    window.localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify({ value, at: new Date().toISOString() }));
  } catch {
    /* stockage local indisponible : la saisie reste en mémoire */
  }
}

export function clearLocalCopy(key: string): void {
  try {
    window.localStorage.removeItem(LOCAL_PREFIX + key);
  } catch {
    /* sans effet */
  }
}

/** Texte modifiable adossé à une valeur enregistrée, avec copie de secours locale et reprise. */
export function useRecoverableText(key: string, saved: string) {
  const [value, setValueState] = useState(saved);
  const [recovered, setRecovered] = useState<LocalCopy | null>(() => {
    const copy = readLocalCopy(key);
    if (copy && copy.value === saved) {
      clearLocalCopy(key);
      return null;
    }
    return copy;
  });
  const setValue = useCallback(
    (v: string) => {
      setValueState(v);
      if (v === saved) clearLocalCopy(key);
      else writeLocalCopy(key, v);
    },
    [key, saved],
  );
  return {
    value,
    setValue,
    dirty: value !== saved,
    recovered,
    restore: () => {
      if (recovered) setValueState(recovered.value);
      setRecovered(null);
    },
    discard: () => {
      clearLocalCopy(key);
      setRecovered(null);
    },
    markSaved: () => clearLocalCopy(key),
  };
}
