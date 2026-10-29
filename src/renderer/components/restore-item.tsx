/**
 * « Restaurer » un élément supprimé (A4, UC-37 ; A5, Demande 7) : bouton, crochet et fonctions pures partagés par l'onglet
 * « Éléments supprimés » (`features/trash`, qui les réexporte) et par la fiche d'un élément supprimé (`features/projects`).
 * Ils vivent ici parce qu'un module de `features/` n'en importe pas un autre (`scripts/check-boundaries.mjs`).
 * Un clic = un appel `items.restore` avec la révision lue, sans fenêtre de confirmation (le geste défait la suppression,
 * qui se refait). Aucune suppression définitive.
 */
import { useState } from 'react';
import type { Item, Project } from '../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../api/client';
import type { Permission } from './permissions';
import { useToast } from './toast';
import { Button, formatDateTime } from './ui';

/** Raison pour laquelle restaurer est impossible dans ce projet, sinon `null` (« supprimé » passe avant « clôturé » et « archivé »). */
export function restoreBlockedReason(project: Pick<Project, 'status'> & { deletedAt?: string | null | undefined }): string | null {
  if (project.deletedAt) return 'Ce projet est supprimé : restaurez-le d’abord pour restaurer cet élément.';
  if (project.status === 'closed') return 'Ce projet est clôturé : rouvrez-le pour restaurer cet élément.';
  if (project.status === 'archived') return 'Ce projet est archivé : désarchivez-le pour restaurer cet élément.';
  return null;
}

export const NO_RESTORE_RIGHT = 'Votre compte ne peut pas restaurer d’élément dans ce projet.';

/** Message de succès : nomme l'élément et dit où il est revenu. */
export function restoreMessage(item: Pick<Item, 'ref' | 'title'>, project: Pick<Project, 'name'> | null = null): string {
  return `${item.ref} « ${item.title} » est revenu dans ${project ? `le projet « ${project.name} »` : 'ce projet'}.`;
}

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

/**
 * Bandeau « supprimé » de la fiche d'un élément, suivi du bouton « Restaurer A-1 » : désactivé avec sa raison (projet
 * supprimé, clôturé ou archivé), absent avec une phrase sans droit (`no`), essayable pour `partial` ou un droit pas encore
 * lu (le noyau décide). Rien pour un élément vivant ni pour une copie partielle.
 */
export function DeletedItemBanner({
  item,
  project,
  right,
  busy,
  onRestore,
}: {
  item: Item;
  project: (Pick<Project, 'status'> & { deletedAt?: string | null | undefined }) | null;
  right: Permission | undefined;
  busy: boolean;
  onRestore: () => void;
}) {
  if (!item.deletedAt || item.copy) return null;
  const reason = project ? restoreBlockedReason(project) : null;
  const reasonId = `restore-reason-${item.id}`;
  return (
    <div className="banner banner-warning" data-testid="deleted-item-banner">
      <p>Cet élément a été supprimé le {formatDateTime(item.deletedAt)}.</p>
      {right === 'no' ? (
        <p className="small">{NO_RESTORE_RIGHT}</p>
      ) : (
        <p>
          <RestoreItemButton item={item} busy={busy} disabled={reason !== null} {...(reason ? { describedBy: reasonId } : {})} onRestore={onRestore} />
          {reason && (
            <span id={reasonId} className="small">
              {' '}
              {reason}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
