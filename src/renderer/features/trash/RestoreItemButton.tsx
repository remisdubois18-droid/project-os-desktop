/**
 * Bouton « Restaurer » d'un élément supprimé (A4, UC-37). Un clic = un appel `items.restore` avec la révision lue, sans
 * fenêtre de confirmation (le geste défait la suppression, qui se refait). Utilisé par l'onglet « Éléments supprimés ».
 */
import { useState } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button } from '../../components/ui';
import { useToast } from '../../components/toast';
import { restoreMessage } from './trash-model';

export function RestoreItemButton({
  item,
  busy,
  disabled,
  describedBy,
  onRestore,
}: {
  item: Pick<Item, 'ref'>;
  busy: boolean;
  disabled: boolean;
  describedBy?: string;
  onRestore: () => void;
}) {
  return (
    <Button size="sm" aria-label={`Restaurer ${item.ref}`} {...(describedBy ? { 'aria-describedby': describedBy } : {})} disabled={disabled || busy} onClick={onRestore}>
      {busy ? 'Restauration…' : 'Restaurer'}
    </Button>
  );
}

/** Restaure `item` ; succès : message qui nomme l'élément et son projet ; échec : le message de l'API, rien n'est caché. */
export function useRestoreItem(onRestored: () => void) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const restore = async (item: Item, project: Pick<Project, 'name'> | null = null) => {
    setBusyId(item.id);
    setError(null);
    try {
      await call('items.restore', { id: item.id, rev: item.rev });
      toast.success(restoreMessage(item, project));
      onRestored();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, error, restore };
}
