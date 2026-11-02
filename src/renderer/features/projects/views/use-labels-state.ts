/**
 * État des étiquettes du tableau (D2a, UC-37) : lecture des étiquettes du projet (`label.get`) et droits de créer, poser et
 * gérer. Même repli que les colonnes de D1B : `label.get` vise le projet entier, donc un compte à lecture limitée y est
 * refusé (voulu) ; l'écran n'appelle pas pour voir (`permissionFor` ne laisse aucun refus inscrit), ne montre aucune
 * pastille ni commande, et le dit en une phrase. Copie partielle : aucun appel.
 */
import { useEffect, useMemo, useState } from 'react';
import type { LabelState } from '../../../../core/contracts/api/labels';
import { labelsOfItem, type LabelRecord } from '../../../../core/domain/labels';
import { callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor, permissionFor, type Permission } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';

export interface LabelAccess {
  /** Lecture limitée : les étiquettes de ce projet ne sont pas montrées. */
  limited: boolean;
  canCreate: boolean;
  canAttach: boolean;
  canManage: boolean;
}

/**
 * Lecture seule (copie partielle, projet clôturé ou archivé) : jamais de commande. Droit de lire partiel ou refusé : repli.
 * Droit partiel ou refusé pour une commande : cette commande n'est pas proposée.
 */
export function labelAccess(a: { readOnly: boolean; read: Permission; create: Permission; attach: Permission; manage: Permission }): LabelAccess {
  const limited = a.read !== 'yes';
  const open = !a.readOnly && !limited;
  return { limited, canCreate: open && a.create === 'yes', canAttach: open && a.attach === 'yes', canManage: open && a.manage === 'yes' };
}

export interface LabelsUiState extends LabelAccess {
  /** Étiquettes et poses lues ; `null` : lecture limitée, copie partielle ou pas encore lues. */
  state: LabelState | null;
  /** Vrai pour une copie partielle : ni pastille, ni commande, ni phrase. */
  copy: boolean;
  ready: boolean;
  labelsOf: (itemId: string) => LabelRecord[];
  /** Adopte l'état rendu par un appel (sans attendre la relecture). */
  apply: (state: LabelState) => void;
  reload: () => void;
}

export function useLabelsState(ctx: ProjectContext, readOnly: boolean): LabelsUiState {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const q = useQuery(
    async () => {
      if (copy) return { read: 'yes' as Permission, create: 'no' as Permission, attach: 'no' as Permission, manage: 'no' as Permission, state: null as LabelState | null };
      const decided = await decisionFor('label.get', projectId);
      const read = decided.permission;
      if (read !== 'yes') return { read, create: 'no' as Permission, attach: 'no' as Permission, manage: 'no' as Permission, state: null as LabelState | null };
      const [create, attach, manage] = await Promise.all([permissionFor('label.create', projectId), permissionFor('label.attach', projectId), permissionFor('label.update', projectId)]);
      return { read, create, attach, manage, state: await callFor(decided.account, 'label.get', { projectId }) };
    },
    [projectId, copy],
    (notices) => notices.some((n) => (n.entityKind === 'label' && n.projectId === projectId) || n.entityKind.startsWith('access')),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<LabelState | null>(null);
  useEffect(() => setFresh(null), [q.data]);
  const access = useMemo(
    () => labelAccess({ readOnly: readOnly || copy, read: q.data?.read ?? 'yes', create: q.data?.create ?? 'no', attach: q.data?.attach ?? 'no', manage: q.data?.manage ?? 'no' }),
    [readOnly, copy, q.data],
  );
  const state = access.limited ? null : (fresh ?? q.data?.state ?? null);
  const labelsOf = useMemo(() => (itemId: string) => (state ? labelsOfItem(state.labels, state.assignments, itemId) : []), [state]);
  return { ...access, state, copy, ready: copy || q.data !== undefined || q.error !== null, labelsOf, apply: setFresh, reload: q.reload };
}
