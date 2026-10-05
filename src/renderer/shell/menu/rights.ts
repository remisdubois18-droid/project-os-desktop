/**
 * Droits des rubriques pour le masquage par défaut (chantier U, lot U3 ; ADR-U1 v3 §6.3) : capacité témoin lue par
 * `access.myPermissions` (portée espace, sans trace). Espace individuel ou aucun compte choisi : rien n'est masqué.
 * `partial` affiche la rubrique. Masquer n'est pas une protection : le noyau contrôle chaque appel.
 */
import type { EntryRight } from '../../../core/ui/resolve';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { WITNESS } from './model';

export interface MenuRights {
  right(key: string): EntryRight;
  /** Libellé de la capacité refusée, pour le refus expliqué. */
  deniedLabel(key: string): string | null;
}

const ALL_YES: MenuRights = { right: () => 'yes', deniedLabel: () => null };

async function loadRights(): Promise<MenuRights> {
  const status = await call('access.status');
  if (!status.team || !status.currentAccount) return ALL_YES;
  const mine = await call('access.myPermissions', {});
  const byMethod = new Map(mine.capabilities.map((c) => [c.method, c]));
  return {
    right: (key) => {
      const method = WITNESS[key];
      const d = method ? byMethod.get(method)?.decision : undefined;
      if (!method || d === undefined || d === 'always' || d === 'granted') return 'yes';
      return d === 'partial' ? 'partial' : 'no';
    },
    deniedLabel: (key) => {
      const method = WITNESS[key];
      const c = method ? byMethod.get(method) : undefined;
      return c && c.decision === 'denied' ? c.label : null;
    },
  };
}

export function useMenuRights(): MenuRights {
  const q = useQuery(loadRights, [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  return q.data ?? ALL_YES;
}
