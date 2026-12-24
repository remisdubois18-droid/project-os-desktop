/** Agenda dans les deux sens (D-586) : mots et ordre de l'écran d'analyse. Calcul pur. */
import type { AgendaRunCounts } from '../../../../core/contracts/api/connectors-agenda';
import type { AgendaDecision, AgendaResolution, AgendaRow, AgendaTotals } from '../../../../core/connectors/agenda/plan';
import { plural } from '../../../../core/domain/text';

export const DECISION_LABELS: Readonly<Record<AgendaDecision, string>> = {
  apply: 'Mettre à jour',
  send: 'Envoyer dans l’agenda',
  create: 'Créer la réunion',
  link: 'Relier',
  recreate: 'Envoyer de nouveau dans l’agenda',
  remove: 'Retirer de l’agenda',
  unfollow: 'Ne plus suivre',
  follow: 'Suivre à nouveau',
  skip: 'Ne rien faire',
};
export const RESOLUTION_LABELS: Readonly<Record<AgendaResolution, string>> = { project: 'Garder Project OS', agenda: 'Prendre l’agenda', ignore: 'Ne rien changer' };

export const GROUPS: readonly { key: string; title: string; has: (r: AgendaRow) => boolean }[] = [
  { key: 'attention', title: 'À trancher', has: (r) => r.kind === 'missing_in_agenda' || r.kind === 'gone_in_project' || r.changes.some((c) => c.direction === 'conflict') },
  { key: 'changes', title: 'Changements', has: (r) => r.kind === 'linked' },
  { key: 'send', title: 'À envoyer dans l’agenda', has: (r) => r.kind === 'new_in_project' },
  { key: 'same', title: 'Déjà identiques, à relier', has: (r) => r.kind === 'same' },
  { key: 'new', title: 'Nouveaux dans l’agenda', has: (r) => r.kind === 'new_in_agenda' },
  { key: 'unfollowed', title: 'Non suivis', has: (r) => r.kind === 'unfollowed' },
];

/** Chaque ligne dans un seul groupe, le premier qui la prend. */
export function grouped(rows: readonly AgendaRow[]): { key: string; title: string; rows: AgendaRow[] }[] {
  const out = GROUPS.map((g) => ({ key: g.key, title: g.title, rows: [] as AgendaRow[] }));
  for (const r of rows) out[GROUPS.findIndex((g) => g.has(r))]?.rows.push(r);
  return out.filter((g) => g.rows.length);
}

/** La ligne du haut : ce que ferait le bouton, puis ce qui attend un choix. */
export function summaryLine(t: AgendaTotals, proposed: number): string {
  const doing = [
    ...(t.toAgenda ? [`${plural(t.toAgenda, 'changement', 'changements')} vers l’agenda`] : []),
    ...(t.toProject ? [`${plural(t.toProject, 'changement', 'changements')} vers le projet`] : []),
    ...(t.settled ? [plural(t.settled, 'suivi réglé', 'suivis réglés')] : []),
  ];
  const waiting = [
    ...(t.open + t.signals ? [`${t.open + t.signals} à trancher`] : []),
    ...(proposed ? [plural(proposed, 'nouvel événement proposé', 'nouveaux événements proposés')] : []),
  ];
  return `${doing.length ? `Prêt : ${doing.join(', ')}.` : 'Rien à appliquer pour l’instant.'}${waiting.length ? ` En attente de votre choix : ${waiting.join(', ')}.` : ''}`;
}

export function runLine(c: AgendaRunCounts): string {
  return [
    plural(c.done, 'changement fait', 'changements faits'),
    ...(c.changed ? [plural(c.changed, 'événement changé entre-temps', 'événements changés entre-temps')] : []),
    ...(c.unknown ? [plural(c.unknown, 'réponse manquante', 'réponses manquantes')] : []),
    ...(c.failed ? [plural(c.failed, 'échec', 'échecs')] : []),
  ].join(', ');
}
