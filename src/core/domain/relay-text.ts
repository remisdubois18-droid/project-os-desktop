/**
 * Phrases du relais d'un projet (F3, UC-42 partiel) : état d'un prêt, échéance, bandeau de la fiche du projet. Noyau pur.
 * Mots du glossaire : « Chez Marie », « Prêté par Paul », « Rendre le projet » ; jamais « paquet », « relais », « empreinte »,
 * « synchroniser ». **Aucune phrase ne promet un verrou** : le prêt n'interdit rien, mais (F3B, D-87) une confirmation est
 * demandée avant de modifier chez celui qui a donné (valable 2 minutes pour ce projet) ; un retour est refusé si le projet a changé.
 * F3D (D-132 (4)) : chez celui qui a **rendu** le projet, la copie se lit mais ne se modifie plus ; les phrases le disent, sans pronom. Un nom venu d'un fichier passe par `displayText` avant d'arriver ici (l'appelant). Proposé, à relire
 * par le propriétaire (P-9).
 */
import type { RelayClosedReason, RelayKind, RelayRole } from '../contracts/project-relay';
import type { LateUnit } from './late-days';
import { relayDue, type RelayDue } from './project-relay';
import { plural } from './text';
import { DEPARTURE_DAYS } from './workday-words';
import { LENT_WINDOW_MINUTES } from './relay-guard';

/** `2026-11-14` → `14/11/2026`. Une chaîne qui n'est pas une date est rendue telle quelle. */
export function formatRelayDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : day;
}

/** Mots de l'origine des jours comptés (les mêmes que pour les boutons, la charge et le planning) ; apostrophe typographique (U+2019). */
const DAY_ORIGIN_WORDS: Record<NonNullable<RelayDue['origin']>, string> = {
  team: 'jours de l’équipe',
  project: 'jours du projet',
  default: DEPARTURE_DAYS,
};

/**
 * Échéance dite avec des mots, jamais la couleur seule (CAL-j, D-136 Q4 (a)). Compte en jours de travail : « En retard » seul tant qu'aucun jour de travail n'est passé,
 * « En retard de 2 jours de travail (jours de l’équipe) » ensuite ; jours du calendrier (jours non lus, date hors de 2000 à 2999) : « (jours du calendrier) » ; sans
 * calendrier passé, la phrase d'avant. La date n'est jamais déplacée : quand elle tombe un jour non travaillé, la phrase le dit.
 */
export function dueText(due: RelayDue, until: string | null): string {
  const where = due.origin ? ` (${DAY_ORIGIN_WORDS[due.origin]})` : '';
  const off = due.off ? ` : tombe un jour non travaillé${where}` : '';
  switch (due.state) {
    case 'none':
      return '';
    case 'today':
      return `À rendre aujourd’hui${off}`;
    case 'overdue':
      if (due.counted === 'workdays') return due.days === 0 ? 'En retard' : `En retard de ${plural(due.days, 'jour de travail', 'jours de travail')}${where}`;
      if (due.counted === 'calendar') return `En retard de ${plural(due.days, 'jour', 'jours')} (jours du calendrier)`;
      return `En retard de ${plural(due.days, 'jour', 'jours')}`;
    default:
      return `À rendre le ${formatRelayDay(until ?? '')}${off}`;
  }
}

/** Échéance d'un prêt comme la personne compte un retard (D-620) : le service compte en jours de travail, `unit` peut demander ceux du calendrier. */
export function relayDueText(r: { until: string | null; due: { state: RelayDue['state']; text: string } }, today: string, unit: LateUnit): string {
  return r.due.state === 'overdue' && unit === 'calendar' ? dueText(relayDue(r.until, today), r.until) : r.due.text;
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

/* ------------------------------------------------------------------ Copie rendue (F3D) ------------------------------- */

/** Ce que les phrases de la copie rendue disent : à qui et quand (nom déjà nettoyé par `displayText`). Aucun pronom de personne (D-95 (c)). */
export interface HandedBackText {
  counterpartName: string;
  handedBackAt: string;
}

const handedBackWhen = (v: HandedBackText): string => `Rendu à ${v.counterpartName}${v.handedBackAt ? ` le ${formatRelayDay(v.handedBackAt.slice(0, 10))}` : ''}`;

/** Bandeau de la fiche d'une copie rendue : dit ce qui est et ce qui rend l'écriture. */
export function handedBackBannerText(v: HandedBackText): string {
  return `${handedBackWhen(v)} : ce projet se consulte ici mais ne se modifie plus. Un nouveau prêt ou don de ce projet, repris ici, permettra de le modifier.`;
}

/** Refus d'une écriture sur une copie rendue (service). */
export function handedBackRefusalText(v: HandedBackText): string {
  return `${handedBackWhen(v)} : ce projet se consulte sur ce poste mais ne s’y modifie plus. Rien n’a été modifié.`;
}

/** Donner refusé sur une copie rendue (C8). */
export function handedBackGiveText(): string {
  return 'Ce projet a été rendu depuis ce poste : le donner ou le prêter revient à la personne qui le tient maintenant. Rien n’a été écrit.';
}

/** Don ou retour fait pendant une coupure : le fichier est gardé sur ce poste et part tout seul au retour du dossier. */
export const RELAY_FILE_PENDING_TEXT = 'Le dossier partagé ne répond plus : le fichier n’y est peut-être pas encore. Project OS le déposera dès que le dossier répondra.';

/** Note du fichier de retour qui n'a pas pu être écrit (C7). */
export const RETURN_NOT_WRITTEN_TEXT = 'Le fichier de retour n’a pas été écrit : choisissez « Rendre le projet » pour le refaire.';
/** Retour écrit, mais que l'autre personne n'a pas pu reprendre. */
export const RETURN_REDO_TEXT = 'Si l’autre personne n’a pas pu reprendre le fichier de retour, choisissez « Refaire le retour ».';

/* ------------------------------------------------------------------ Confirmation avant modification (F3B) -------- */

/** Ce que la fenêtre de confirmation et le refus de repli disent d'un projet donné (verdict `ask` de `relay-guard`). */
export interface LentTextInput {
  relayKind: 'lend' | 'transfer';
  counterpartName: string;
  since: string;
  until: string | null;
  overdueDays: number;
}

/** Fenêtre de confirmation (D-87 (2)) : à qui, depuis quand, jusqu'à quand, et ce que cela change pour le retour. Mots simples. */
/** Ce que la confirmation vaut, dit en mots simples (D-91) : une seule fois pour les gestes qui suivent. */
export const LENT_WINDOW_NOTE = `Valable ${LENT_WINDOW_MINUTES} minutes pour ce projet.`;

export function lentWindowText(v: LentTextInput): { title: string; body: string } {
  const since = formatRelayDay(v.since);
  const effect = `Si vous le modifiez ici, le retour de ${v.counterpartName} peut ne plus pouvoir s’appliquer à ce projet : son fichier restera dans le dossier partagé.`;
  if (v.relayKind === 'transfer' || v.until === null) {
    return { title: `Vous avez donné ce projet à ${v.counterpartName}`, body: `Vous l’avez donné le ${since}. ${effect} ${LENT_WINDOW_NOTE}` };
  }
  const until = formatRelayDay(v.until);
  const period = v.overdueDays > 0 ? `Vous l’avez prêté le ${since} ; il devait être rendu le ${until}.` : `Vous l’avez prêté le ${since}, jusqu’au ${until}.`;
  return { title: `Ce projet est chez ${v.counterpartName}`, body: `${period} ${effect} ${LENT_WINDOW_NOTE}` };
}

/** Phrase de repli d'un refus pour un appelant qui ne sait pas rejouer. */
export function lentFallbackText(v: LentTextInput): string {
  const where = v.relayKind === 'transfer' ? `Vous avez donné ce projet à ${v.counterpartName}` : `Ce projet est chez ${v.counterpartName}`;
  return `${where} : confirmez la modification dans l’application. Rien n’a été modifié.`;
}

export const LENT_DECLINED_TEXT = 'Rien n’a été modifié.';

/** Message de fin de prêt (F3B partie B) : ce qu'un fichier dit, jamais un fait ; aucun pronom, aucun motif, aucun nombre. */
export function endNoticeText(v: { kind: 'returned' | 'taken_over'; fromName: string; projectName: string; previousName: string | null }): string {
  if (v.kind === 'returned') {
    return `Un fichier du dossier partagé dit que ${v.fromName} vous a rendu le projet « ${v.projectName} ». Ouvrez « Partage de projets » pour le reprendre.`;
  }
  const place = v.previousName === null || v.previousName === '' ? '' : ` à la place de ${v.previousName}`;
  return `Un fichier du dossier partagé dit que ${v.fromName} a repris le projet « ${v.projectName} »${place}.`;
}
