/** Aides communes du module d'interface Réunions. */
import { useCallback, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { toApiError, type ApiError } from '../../api/client';
import { useToast } from '../../components/toast';

export const ATTENDANCE_LABELS = {
  unknown: 'Non renseignée',
  present: 'Présent',
  excused: 'Excusé',
  absent: 'Absent',
} as const;

export const ALERT_LABELS = {
  duplicate_item: 'Doublon possible',
  duplicate_proposal: 'Proposition semblable',
  already_decided: 'Contradiction possible',
} as const;

/** Types d'objets qu'une réunion peut proposer (traits action ou décision). */
export function proposableTypes(def: MethodDefinition): ObjectTypeDef[] {
  return def.objectTypes.filter((t) => t.traits.includes('action') || t.traits.includes('decision'));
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
        if (success) toast.success(typeof success === 'function' ? success(r) : success);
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
