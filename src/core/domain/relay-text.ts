/**
 * Phrases du relais d'un projet (F3, UC-42 partiel) : état d'un prêt, échéance, bandeau de la fiche du projet. Noyau pur.
 * Mots du glossaire : « Chez Marie », « Prêté par Paul », « Rendre le projet » ; jamais « paquet », « relais », « empreinte »,
 * « synchroniser ». **Aucune phrase ne promet un verrou** : le prêt est souple (rien n'empêche d'écrire, un retour est refusé
 * si le projet a changé). Un nom venu d'un fichier passe par `displayText` avant d'arriver ici (l'appelant). Proposé, à relire
 * par le propriétaire (P-9).
 */
import type { RelayClosedReason, RelayKind, RelayRole } from '../contracts/project-relay';
import type { RelayDue } from './project-relay';
import { plural } from './text';

/** `2026-11-14` → `14/11/2026`. Une chaîne qui n'est pas une date est rendue telle quelle. */
export function formatRelayDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : day;
}

/** Échéance dite avec des mots, jamais la couleur seule. */
export function dueText(due: RelayDue, until: string | null): string {
  switch (due.state) {
    case 'none':
      return '';
    case 'today':
      return 'À rendre aujourd’hui';
    case 'overdue':
      return `En retard de ${plural(due.days, 'jour', 'jours')}`;
    default:
      return `À rendre le ${formatRelayDay(until ?? '')}`;
  }
}

export interface RelayLineView {
  role: RelayRole;
  kind: RelayKind;
  open: boolean;
  counterpartName: string | null;
  until: string | null;
  openedAt: string;
  closedReason: RelayClosedReason | null;
}

const who = (name: string | null): string => (name === null || name === '' ? 'une autre personne' : name);

/** Phrase du bandeau d'un projet : dit ce qui est, jamais « verrouillé ». */
export function bannerText(line: RelayLineView): string {
  const day = formatRelayDay(line.openedAt.slice(0, 10));
  if (!line.open) return '';
  if (line.role === 'gave') return line.kind === 'lend' && line.until ? `Chez ${who(line.counterpartName)} jusqu’au ${formatRelayDay(line.until)}` : `Donné à ${who(line.counterpartName)} le ${day}`;
  if (line.kind === 'lend') return `Prêté par ${who(line.counterpartName)}${line.until ? ` jusqu’au ${formatRelayDay(line.until)}` : ''}`;
  return line.kind === 'takeover' ? `Repris sans l’accord de ${who(line.counterpartName)} le ${day}` : `Donné par ${who(line.counterpartName)} le ${day}`;
}
