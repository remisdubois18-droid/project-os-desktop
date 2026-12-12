/**
 * Droits des rubriques pour le masquage par défaut (chantier U, lot U3 ; ADR-U1 v3 §6.3). V1 sans comptes ni droits (audit
 * du 2026-12-11, D-312) : rien n'est masqué.
 */
import type { EntryRight } from '../../../core/ui/resolve';

export interface MenuRights {
  right(key: string): EntryRight;
  /** Libellé de la capacité refusée, pour le refus expliqué. */
  deniedLabel(key: string): string | null;
}

const ALL_YES: MenuRights = { right: () => 'yes', deniedLabel: () => null };

export function useMenuRights(): MenuRights {
  return ALL_YES;
}
