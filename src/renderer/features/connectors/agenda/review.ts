/** Agenda dans les deux sens (D-586) : mots et ordre de l'écran d'analyse. Calcul pur. */
import type { AgendaRunCounts } from '../../../../core/contracts/api/connectors-agenda';
import { AGENDA_DECISIONS, conflictKey, decisionOf, type AgendaChoices, type AgendaDecision, type AgendaResolution, type AgendaRow, type AgendaTotals } from '../../../../core/connectors/agenda/plan';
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
  { key: 'different', title: 'Différences, sans action possible', has: (r) => r.kind === 'linked' && r.allowed.length === 1 },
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

const ALL_LABELS: Readonly<Record<Exclude<AgendaDecision, 'skip'>, string>> = {
  apply: 'Tout mettre à jour',
  send: 'Tout envoyer dans l’agenda',
  create: 'Tout cocher',
  link: 'Tout relier',
  recreate: 'Tout envoyer de nouveau dans l’agenda',
  remove: 'Tout retirer de l’agenda',
  unfollow: 'Ne plus rien suivre',
  follow: 'Tout suivre à nouveau',
};
/** « Ne rien faire », dans les mots de chaque groupe. */
const NONE_LABELS: Readonly<Record<string, string>> = { changes: 'Ne rien mettre à jour', send: 'Ne rien envoyer', same: 'Ne rien relier', new: 'Tout décocher', unfollowed: 'Ne rien suivre à nouveau' };

export interface GroupChoice {
  decision: AgendaDecision;
  /** Dit le nombre de lignes quand le choix n'en touche qu'une partie. */
  label: string;
  /** Lignes que le choix touche ; les autres gardent le leur. */
  ids: string[];
  /** Toutes ces lignes ont déjà ce choix. */
  current: boolean;
}

/**
 * Une ligne suit un choix d'ensemble si elle permet la décision, sauf deux cas laissés à la main : un conflit, tranché champ
 * par champ, et l'écriture d'un événement que Project OS n'a pas écrit (non proposée : ses invités peuvent être prévenus).
 */
const follows = (r: AgendaRow, d: AgendaDecision): boolean => r.allowed.includes(d) && !r.changes.some((c) => c.direction === 'conflict') && (d !== 'apply' || r.decision === 'apply');

/** Choix proposés pour tout un groupe : ceux que deux lignes au moins permettent. Rien n'est écrit : la personne applique ensuite. */
export function groupChoices(g: { key: string; rows: readonly AgendaRow[] }, choices: AgendaChoices): GroupChoice[] {
  const out = AGENDA_DECISIONS.map((decision) => {
    const rows = g.rows.filter((r) => follows(r, decision));
    const label = decision === 'skip' ? (NONE_LABELS[g.key] ?? DECISION_LABELS.skip) : ALL_LABELS[decision];
    return { decision, label: rows.length < g.rows.length ? `${label} (${rows.length} sur ${g.rows.length})` : label, ids: rows.map((r) => r.id), current: rows.every((r) => decisionOf(r, choices) === decision) };
  }).filter((x) => x.ids.length > 1);
  // Seul « ne rien faire » resterait possible : aucun choix à offrir.
  return out.some((x) => x.decision !== 'skip') ? out : [];
}

export const withDecision = (c: AgendaChoices, x: Pick<GroupChoice, 'decision' | 'ids'>): AgendaChoices => ({ ...c, rows: { ...c.rows, ...Object.fromEntries(x.ids.map((id) => [id, x.decision])) } });

/**
 * Comparaison refaite en cours de choix : une ligne identique garde le choix de la personne ; une ligne changée revient à ce
 * qui est proposé, et se compte (`redo`) pour être dite. Une ligne disparue n'a plus rien à choisir.
 */
export function keepChoices(before: readonly AgendaRow[], after: readonly AgendaRow[], c: AgendaChoices): { choices: AgendaChoices; redo: number } {
  const now = new Map(after.map((r) => [r.id, JSON.stringify(r)]));
  const rows: Record<string, AgendaDecision> = {};
  const conflicts: Record<string, AgendaResolution> = {};
  let redo = 0;
  for (const r of before) {
    const decision = c.rows?.[r.id];
    const solved = r.changes.flatMap((x) => {
      const key = conflictKey(r.id, x.field);
      const v = c.conflicts?.[key];
      return v ? [[key, v] as const] : [];
    });
    const same = now.get(r.id) === JSON.stringify(r);
    if (same) {
      if (decision) rows[r.id] = decision;
      for (const [key, v] of solved) conflicts[key] = v;
    } else if (now.has(r.id) && (solved.length > 0 || decisionOf(r, c) !== r.decision)) redo += 1;
  }
  return { choices: { rows, conflicts }, redo };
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
    ...(c.left ? [`arrêté avant ${plural(c.left, 'autre changement', 'autres changements')}`] : []),
  ].join(', ');
}
