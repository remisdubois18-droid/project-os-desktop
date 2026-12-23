/**
 * Textes et décisions des écrans du relais d'un projet (F3, UC-42 partiel) : fonctions pures, sans React ni appel d'API, donc
 * essayées sans écran (`tests/unit-web/f3-ecrans.test.ts`). Les phrases du bandeau viennent du noyau (`core/domain/relay-text.ts`) et
 * **ne promettent jamais un verrou** : le prêt est souple (chez celui qui a donné ; F3D : chez celui qui a rendu, la copie se lit mais ne se modifie plus, et le bandeau le dit). Tout texte venu d'un fichier arrive déjà nettoyé par le backend
 * (`displayText`) ; l'écran n'insère jamais de HTML et ne construit jamais de chemin. Mots à relire par le propriétaire (P-9).
 */
import type { ProjectFileAbsence, ProjectFileGivePreview, ProjectFileInspection, ProjectFileTaken, ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { handedBackVerdict } from '../../../core/domain/relay-guard';
import { canRedoReturn } from '../../../core/domain/project-relay';
import type { WorkcalProjectCalendar, WorkcalRhythm, WorkcalSpan } from '../../../core/contracts/api/workcal';
import { lentCopySummary, type LentCopySummary } from '../../../core/domain/workcal-lent';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { displayText } from '../../../core/domain/project-file';
import { RELAY_FILE_PENDING_TEXT, RETURN_NOT_WRITTEN_TEXT, bannerText, formatRelayDay, handedBackBannerText } from '../../../core/domain/relay-text';
import { plural } from '../../components/text';
import { FOCUS_IDS, countsLine } from './sharing-messages';

export const GIVE_TITLE = 'Donner un projet';
export const RELAYS_TITLE = 'Prêts en cours';
export const GIVE_INTRO = 'Passez un projet à une personne : le projet est rangé dans le dossier partagé, avec la date jusqu’à laquelle vous le lui prêtez. Sans date, le don est définitif.';
export const GIVE_NO_LOCK = 'Un prêt n’interdit pas d’ouvrir le projet ici : une confirmation vous sera demandée avant de le modifier ; elle vaut 2 minutes pour ce projet. Si vous le modifiez, le retour de l’autre personne peut ne plus pouvoir s’appliquer et vous devrez garder votre version.';
export const RECLAIM_NOTE = 'Le fichier donné reste dans le dossier partagé : supprimez-le à la main si vous ne voulez plus qu’on puisse l’ouvrir.';
/** Main reprise avant que le dossier ait répondu. */
export const RECLAIM_PENDING_NOTE = 'Son fichier attendait le retour du dossier partagé : il ne sera pas déposé, ou sera retiré.';
export const NO_RELAYS = 'Aucun prêt ni don en cours sur ce poste.';

/* ------------------------------------------------------------------ Prêts en cours ---------------------------- */

export type RelayAction = 'handBack' | 'extend' | 'reclaim';

/** La ligne rendue dont le fichier de retour n'a pas été écrit (F3D, C7) : seule ligne fermée qui garde un geste. */
const redoable = (r: ProjectRelayView): boolean => canRedoReturn({ role: r.role, kind: r.kind, state: r.state, closedReason: r.closedReason, fileWritten: r.fileWritten });

/** Note du fichier de retour non écrit (C7) ; `null` pour toute autre ligne. */
export function relayRedoNote(r: ProjectRelayView, latest: boolean): string | null {
  return latest && redoable(r) ? (r.filePending ? RELAY_FILE_PENDING_TEXT : RETURN_NOT_WRITTEN_TEXT) : null;
}

/** Les gestes possibles sur une ligne ; une ligne fermée n'en a aucun, sauf (F3D, C7) la plus récente d'un projet rendu sans fichier : `latest` le dit. */
export function relayActions(r: ProjectRelayView, latest = false): RelayAction[] {
  if (r.state !== 'open') return latest && redoable(r) && !r.filePending ? ['handBack'] : [];
  const out: RelayAction[] = [];
  if (r.role === 'holds' && r.kind === 'lend') out.push('handBack');
  if (r.kind === 'lend' && r.until !== null) out.push('extend');
  if (r.role === 'gave') out.push('reclaim');
  return out;
}

const who = (name: string | null): string => (name === null || name === '' ? 'une autre personne' : name);

const CLOSED: Record<string, string> = {
  returned: 'Rendu et repris',
  handed_back: 'Rendu',
  reclaimed: 'Main reprise',
  superseded: 'Remplacé par une mise à jour',
  handed_on: 'Donné à une autre personne',
};

/** Le mot qui dit l'état d'une ligne (jamais la couleur seule). */
export function relayWord(r: ProjectRelayView): string {
  if (r.state === 'closed') return CLOSED[r.closedReason ?? ''] ?? 'Terminé';
  if (r.role === 'gave' && !r.fileWritten) return r.filePending ? 'Fichier en attente' : 'Fichier non écrit';
  if (r.role === 'gave') return r.kind === 'lend' ? `Chez ${who(r.counterpartName)}` : `Donné à ${who(r.counterpartName)}`;
  return r.kind === 'lend' ? `Prêté par ${who(r.counterpartName)}` : r.kind === 'takeover' ? 'Repris' : `Donné par ${who(r.counterpartName)}`;
}

/** Texte d'une ligne : projet, état, échéance dite avec des mots. */
export function relayRowView(r: ProjectRelayView): { title: string; word: string; detail: string; due: string; needsAttention: boolean } {
  const detail = r.state === 'closed' ? (r.closedAt ? `le ${formatRelayDay(r.closedAt.slice(0, 10))}` : '') : r.until ? `jusqu’au ${formatRelayDay(r.until)}` : r.kind === 'lend' ? '' : 'définitivement';
  return { title: r.projectName || 'Projet', word: relayWord(r), detail, due: r.state === 'open' ? r.due.text : '', needsAttention: r.state === 'open' && (r.due.state === 'today' || r.due.state === 'overdue' || (r.role === 'gave' && !r.fileWritten)) };
}

/** Ligne de détail d'une ligne de prêt : la date de fin ou de fin de prêt, puis l'échéance. */
export function relayDetailLine(v: { detail: string; due: string }): string {
  return [v.detail, v.due].filter(Boolean).join(' · ');
}

/** Noms accessibles des boutons : ils contiennent le nom du projet. */
export function actionButtonName(action: RelayAction, projectName: string): string {
  switch (action) {
    case 'handBack':
      return `Rendre le projet ${projectName}`;
    case 'extend':
      return `Prolonger le prêt du projet ${projectName}`;
    case 'reclaim':
      return `Reprendre la main sur le projet ${projectName}`;
  }
}
export const ACTION_LABEL: Record<RelayAction, string> = { handBack: 'Rendre le projet', extend: 'Prolonger', reclaim: 'Reprendre la main' };

/** Phrase du bandeau de la fiche du projet ; `null` : aucun relais ouvert, rien à montrer (une personne seule ne voit rien). */
export function relayBannerText(relays: readonly ProjectRelayView[], projectId: string): string | null {
  const open = relays.find((r) => r.projectId === projectId && r.state === 'open');
  if (!open) {
    // F3D : la ligne la plus récente du projet (la liste met les lignes ouvertes d'abord, puis les plus récentes) est un prêt rendu : copie en lecture seule.
    const latest = relays.find((r) => r.projectId === projectId);
    const back = latest ? handedBackVerdict({ role: latest.role, kind: latest.kind, state: latest.state, closedReason: latest.closedReason, counterpartName: latest.counterpartName, closedAt: latest.closedAt, fileWritten: latest.fileWritten }) : null;
    return back && back.kind === 'readOnly' ? handedBackBannerText(back) : null;
  }
  const text = bannerText({ role: open.role, kind: open.kind, open: true, counterpartName: open.counterpartName, until: open.until, openedAt: open.openedAt, closedReason: open.closedReason });
  const due = open.due.text;
  return due && (open.due.state === 'today' || open.due.state === 'overdue') ? `${text}. ${due}` : text;
}

/** Phrase ajoutée au bandeau chez celui qui a donné (F3B) : dite seulement parce que l'e2e `f3b-pret-confirmation` exécute la confirmation. */
export const GAVE_CONFIRM_HINT = 'Une confirmation vous sera demandée avant de modifier ce projet ; elle vaut 2 minutes.';

/** Chez celui qui a donné (relais ouvert), le rappel de la confirmation ; `null` ailleurs (celui qui tient le projet n'en reçoit pas). */
export function relayBannerHint(relays: readonly ProjectRelayView[], projectId: string): string | null {
  const open = relays.find((r) => r.projectId === projectId && r.state === 'open');
  return open && open.role === 'gave' ? GAVE_CONFIRM_HINT : null;
}

/** Résultat d'un geste sur une ligne. */
export function actionResultView(action: RelayAction, projectName: string, extra: { until?: string | null; returnedTo?: string | null; warnings?: string[]; filePending?: boolean }): { headline: string; lines: string[] } {
  const lines = [...(extra.warnings ?? [])];
  switch (action) {
    case 'handBack':
      return { headline: `Le projet « ${projectName} » est rendu${extra.returnedTo ? ` à ${extra.returnedTo}` : ''}${extra.filePending ? '.' : ' : un fichier de retour est rangé dans le dossier partagé.'}`, lines };
    case 'extend':
      return { headline: `Le prêt du projet « ${projectName} » est prolongé jusqu’au ${formatRelayDay(extra.until ?? '')} sur ce poste. L’autre personne garde la date qu’elle a lue.`, lines };
    case 'reclaim':
      return { headline: `Vous reprenez la main sur le projet « ${projectName} ». ${extra.filePending ? RECLAIM_PENDING_NOTE : RECLAIM_NOTE}`, lines };
  }
}

/* ------------------------------------------------------------------ Donner -------------------------------------- */

/* ------------------------------------------------------------------ Jours de travail portés par un prêt (CAL-i) -- */

export const WORKDAYS_NO_GIFT = 'Aucun jour de travail ne voyage avec un don définitif.';
export const DATES_TITLE = 'Dates qui voyagent';
export const CARRIED_DATES_TITLE = 'Dates portées par ce prêt';
export const CARRIED_DATES_UNREAD = 'Les dates portées par ce prêt ne se lisent pas depuis ce poste.';
export const CARRIED_UNREADABLE_LINE = 'Les jours de travail portés par ce prêt ne se lisent pas : ce poste ne compte avec aucun autre jour à leur place.';

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const PART_TEXT = { day: '', am: ' (matin)', pm: ' (après-midi)' } as const;
/** Noms lisibles des fériés, ceux de l'écran des jours de l'équipe (`frenchHolidays`) ; une clé inconnue n'est jamais montrée. */
const HOLIDAY_LABELS: ReadonlyMap<string, string> = new Map(frenchHolidays(2000, { alsaceMoselle: true }).map((h) => [h.key, h.label]));
const holidayLabel = (key: string): string => HOLIDAY_LABELS.get(key) ?? 'un jour férié';

function rhythmText(r: WorkcalRhythm | null): string {
  if (r === null) return 'lundi à vendredi';
  const week = (days: WorkcalRhythm['weeks'][number]): string =>
    [...days]
      .sort((a, b) => a.day - b.day)
      .map((d) => `${DAY_NAMES[d.day - 1] ?? d.day}${PART_TEXT[d.part]}`)
      .join(', ') || 'aucun jour';
  if (r.weeks.length === 1) return week(r.weeks[0]!);
  // Deux semaines : la semaine de départ (date d'ancrage, un lundi) est dite, comme sur l'écran des jours de l'équipe.
  return `${r.anchor ? `semaine du ${formatRelayDay(r.anchor)}` : 'première semaine'} : ${week(r.weeks[0]!)} ; semaine suivante : ${week(r.weeks[1] ?? [])}`;
}

/** Un intervalle de dates : la date ISO reste dans les données (`from`, `to`), le texte est celui de l'écran. */
export interface DateEntry {
  from: string;
  to: string;
  text: string;
}
const spanEntry = (s: WorkcalSpan): DateEntry => ({ from: s.from, to: s.to, text: `${s.from === s.to ? formatRelayDay(s.from) : `du ${formatRelayDay(s.from)} au ${formatRelayDay(s.to)}`}${PART_TEXT[s.part]}` });

/** Liste repliable des dates (équipe, puis chaque personne) : même fonction pour « Voir ce qui voyage » et le bandeau de l'emprunteur. */
export interface DatesView {
  title: string;
  groups: { heading: string; entries: DateEntry[] }[];
}

export function datesView(summary: LentCopySummary, title: string): DatesView {
  const t = summary.team;
  const team: DateEntry[] = [
    { from: '', to: '', text: `Rythme de base : ${rhythmText(t.rhythm)}${t.source === 'default' ? ' (rien n’est réglé : fériés de métropole)' : ''}` },
    ...t.rhythms.map((r) => ({ from: r.from, to: r.from, text: `Rythme à partir du ${formatRelayDay(r.from)} : ${rhythmText(r.rhythm)}` })),
    ...t.closed.map((c) => ({ ...spanEntry(c), text: `Fermé ${spanEntry(c).text}` })),
    ...t.worked.map((c) => ({ ...spanEntry(c), text: `Travaillé quand même ${spanEntry(c).text}` })),
    ...t.holidaysOff.map((h) => ({ from: `${h.year}`, to: `${h.year}`, text: `Férié retiré en ${h.year} : ${holidayLabel(h.key)}` })),
    ...(t.alsaceMoselle ? [{ from: '', to: '', text: 'Alsace-Moselle : Vendredi saint et 26 décembre fériés' }] : []),
  ];
  return {
    title,
    groups: [
      { heading: 'Équipe', entries: team },
      ...summary.people.map((p) => ({
        heading: p.name,
        entries: [
          ...p.rhythms.map((r) => ({ from: r.from, to: r.from, text: `Rythme à partir du ${formatRelayDay(r.from)} : ${r.rhythm === null ? 'comme l’équipe' : rhythmText(r.rhythm)}` })),
          ...p.off.map((c) => ({ ...spanEntry(c), text: `Ne travaille pas ${spanEntry(c).text}` })),
          ...p.worked.map((c) => ({ ...spanEntry(c), text: `Travaille quand même ${spanEntry(c).text}` })),
        ],
      })),
    ],
  };
}

const namesText = (names: readonly string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`);

/**
 * Phrase du prêt. Point (k) de la fiche : seule la personne à qui le prêt est adressé le reprend avec votre accord et compte avec ces jours ; qui le reprend
 * sans accord (prêt adressé à personne, ou à un autre nom : un motif est demandé) compte avec ses propres jours. La phrase ne promet donc rien d'autre.
 */
function lendSentence(w: WorkcalProjectCalendar, to: string | null): string {
  const team = w.team.source === 'default' ? 'les jours de travail de votre équipe (lundi à vendredi, fériés de métropole)' : 'les jours de travail de votre équipe';
  const names = w.people.map((p) => p.name);
  const who = names.length > 0 ? ` et les jours et le rythme de travail de ${namesText(names)}, nommés dans le projet` : '';
  const none = names.length > 0 ? '' : ' Aucune personne nommée dans le projet n’a de jours notés.';
  const start = `Avec ce prêt voyagent, en lecture seule, ${team}${who} : dates seules, sans motif.${none}`;
  const shared = 'toute personne qui lit le dossier partagé peut les lire.';
  const name = displayText(to ?? '');
  if (name === '') return `${start} Ce prêt n’est adressé à personne : qui le reprend le fait sans votre accord, en donnant un motif, et compte avec ses propres jours, pas avec ceux-ci ; ${shared}`;
  return `${start} ${name}, à qui le prêt est adressé, compte avec eux et ne peut pas les modifier ; ils restent dans sa copie après le retour ; ${shared} Une personne à qui le prêt n’est pas adressé peut le reprendre sans votre accord, en donnant un motif : elle compte alors avec ses propres jours, pas avec ceux-ci.`;
}

/**
 * Ce qui voyage dans un don : mêmes phrases que « Enregistrer », plus le cas d'un détenteur qui donne à son tour. `options.lend` (CAL-i) : la date de fin
 * est remplie, donc prêt (la copie des jours voyage, avec sa liste de dates) ; sinon don définitif (rien ne voyage). `options.to` : la personne saisie dans
 * « À qui ? » (`null` ou vide : prêt adressé à personne). Un ancien serveur (`workdays` absent) : aucune ligne ajoutée.
 */
export function givePreviewView(p: ProjectFileGivePreview, options?: { lend: boolean; to: string | null }): { title: string; lines: string[]; warnings: string[]; notes: string[]; dates?: DatesView } {
  const notes = [GIVE_NO_LOCK];
  if (p.closesHolding) notes.push('Ce projet vous a été donné : en le donnant à votre tour, vous ne le tenez plus.');
  const lines = [countsLine(p.counts)];
  let dates: DatesView | undefined;
  if (options && p.workdays) {
    if (options.lend) {
      lines.push(lendSentence(p.workdays, options.to));
      dates = datesView(lentCopySummary(p.workdays), DATES_TITLE);
    } else lines.push(WORKDAYS_NO_GIFT);
  }
  return { title: p.projectName, lines, warnings: p.warnings, notes, ...(dates ? { dates } : {}) };
}

/**
 * Chez l'emprunteur (CAL-i) : la ligne tenue par un prêt dit d'où viennent les jours comptés. Le texte du bandeau (`relayBannerText`) ne change pas.
 * `null` : projet non tenu par un prêt, ou sans jours portés.
 */
export function relayWorkdaysLine(relays: readonly ProjectRelayView[], projectId: string): string | null {
  const latest = relays.find((r) => r.projectId === projectId);
  if (!latest || latest.role !== 'holds' || latest.kind !== 'lend') return null;
  if (latest.workdays === 'carried') return `Ce projet compte avec les jours de travail portés par le prêt de ${latest.counterpartName ?? 'son prêteur'}, en lecture seule.`;
  if (latest.workdays === 'unreadable') return CARRIED_UNREADABLE_LINE;
  return null;
}

export function giveResultView(r: { to: string | null; until: string | null; fileName: string; unchanged: boolean; warnings: string[]; filePending?: boolean | undefined }, projectName: string): { headline: string; lines: string[] } {
  const to = r.to ? ` à ${r.to}` : '';
  const how = r.until ? `jusqu’au ${formatRelayDay(r.until)}` : 'définitivement';
  if (r.filePending) return { headline: `Le projet « ${projectName} » est donné${to} ${how}.`, lines: r.warnings };
  return { headline: `Le projet « ${projectName} » est donné${to} ${how}. Fichier : ${r.fileName}`, lines: [...r.warnings, 'Pour retirer le fichier du dossier partagé, supprimez-le à la main.'] };
}

/* ------------------------------------------------------------------ Reprendre ----------------------------------- */

const CATEGORY: Record<string, [string, string]> = {
  created: ['ajout', 'ajouts'],
  modified: ['modification', 'modifications'],
  decision: ['décision', 'décisions'],
  meeting: ['action sur une réunion', 'actions sur des réunions'],
  comment: ['commentaire', 'commentaires'],
  other: ['autre action', 'autres actions'],
};

/** « Pendant votre absence » : par jour et par personne, des décomptes, jamais un texte saisi. */
export function absenceLines(a: ProjectFileAbsence): string[] {
  const lines: string[] = [];
  if (a.total === 0 && a.traces.length === 0) return ['Rien de nouveau dans l’historique du projet.'];
  for (const day of a.days)
    for (const p of day.people) {
      const parts = Object.entries(p.counts)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => plural(n, CATEGORY[k]![0], CATEGORY[k]![1]));
      lines.push(`Le ${formatRelayDay(day.day)}, ${p.name || 'une personne'} : ${parts.join(', ')}.`);
    }
  for (const t of a.traces) {
    const when = formatRelayDay(t.day);
    if (t.kind === 'taken_over') lines.push(`Le ${when}, ${t.personName} a repris le projet sans l’accord de la personne qui le tenait${t.motive ? ` (motif : ${t.motive})` : ''}.`);
    else if (t.kind === 'received') lines.push(`Le ${when}, ${t.personName} a repris le projet sur son poste.`);
    else lines.push(`Le ${when}, ${t.personName} a mis à jour le projet depuis un fichier.`);
  }
  if (a.inconsistentDates) lines.push('Certaines dates sont plus anciennes que le don : vérifiez la date et l’heure des deux postes.');
  return lines;
}

/** Décomptes d'une mise à jour, sans nom de table : « 12 lignes ajoutées, 3 modifiées, 1 retirée ». */
export function updateCountsLine(counts: Record<string, { inserted: number; modified: number; retired: number }>): string {
  let inserted = 0;
  let modified = 0;
  let retired = 0;
  for (const c of Object.values(counts)) {
    inserted += c.inserted;
    modified += c.modified;
    retired += c.retired;
  }
  const parts = [plural(inserted, 'ligne ajoutée', 'lignes ajoutées'), plural(modified, 'modifiée', 'modifiées'), plural(retired, 'retirée', 'retirées')];
  return parts.join(', ');
}

export interface TakeView {
  mode: 'create' | 'update';
  button: string;
  offer: string[];
  motive: { required: boolean; label: string; hint: string };
  update: string[];
  absence: string[];
}

export const TAKE_BUTTON = 'Reprendre';
const MOTIVE_LABEL = 'Pourquoi reprenez-vous ce projet ? (2 à 500 caractères)';
const MOTIVE_HINT = 'Ce fichier ne vous est pas adressé, ou ne répond pas à un prêt de ce poste : la personne qui tenait ce projet pourra lire votre motif dans l’historique.';

/** Ce que le détail d'un fichier ajoute pour le relais : l'offre, le motif, la mise à jour et « pendant votre absence ». */
export function takeView(i: ProjectFileInspection): TakeView {
  const r = i.relay;
  const offer: string[] = [];
  if (r.offer) {
    const o = r.offer;
    const until = o.until ? ` jusqu’au ${formatRelayDay(o.until)}` : '';
    if (o.kind === 'give') offer.push(`Don de ${o.fromName}${o.toName ? ` à ${o.toName}` : ''}${o.until ? `, prêt${until}` : ', définitif'}.`);
    else if (o.kind === 'return') offer.push(`Retour de ${o.fromName}${o.toName ? ` à ${o.toName}` : ''}.`);
    else offer.push(`Copie enregistrée par ${o.fromName}.`);
    if (o.takeover) offer.push('Cette personne avait elle-même repris ce projet sans l’accord de la précédente.');
  }
  if (r.alreadyTaken) offer.push('Vous avez déjà repris ce don.');
  const update = r.mode === 'update' && r.update ? [`Ce fichier met à jour le projet qui est déjà sur ce poste : ${updateCountsLine(r.update.counts)}.`, 'Rien n’est écrasé si le projet n’a pas changé ici depuis qu’il a été donné.'] : [];
  return {
    mode: r.mode,
    button: TAKE_BUTTON,
    offer,
    motive: { required: r.motiveRequired, label: MOTIVE_LABEL, hint: MOTIVE_HINT },
    update,
    absence: r.mode === 'update' && r.update ? absenceLines(r.update.absence) : [],
  };
}

/** Résultat de « Reprendre » : création ou mise à jour. */
export function takeResultView(t: Pick<ProjectFileTaken, 'name' | 'counts' | 'warnings' | 'mode' | 'update' | 'withoutConsent' | 'fromName'>): { headline: string; lines: string[] } {
  const lines = [...t.warnings];
  if (t.withoutConsent) lines.push(`Vous avez repris ce projet sans l’accord de ${t.fromName ?? 'la personne qui le tenait'} : votre motif est écrit dans l’historique du projet. Pour l’en informer, enregistrez le projet dans le dossier partagé.`);
  if (t.mode === 'updated' && t.update) return { headline: `Le projet « ${t.name} » est mis à jour (${updateCountsLine(t.update.counts)}).`, lines };
  return { headline: `Le projet « ${t.name} » est repris sur ce poste (${countsLine(t.counts)}).`, lines };
}

/* ------------------------------------------------------------------ Focus ---------------------------------------- */

export const RELAY_FOCUS_IDS = {
  giveTitle: 'relay-give-title',
  givePreview: 'relay-give-preview',
  giveResult: 'relay-give-result',
  giveError: 'relay-give-error',
  relaysTitle: 'relay-relays-title',
  relayResult: 'relay-result',
  relayError: 'relay-error',
  takeError: 'sharing-take-error',
  row: (id: string): string => `relay-row-${id}`,
} as const;

export type RelayFocusEvent =
  | { kind: 'give-previewed' }
  | { kind: 'give-done' }
  | { kind: 'give-refused' }
  | { kind: 'relay-acted' }
  | { kind: 'relay-refused' }
  | { kind: 'take-done' }
  | { kind: 'take-refused' }
  /** Fenêtre du motif ou de la date (Échap, annuler, confirmer) : `Modal` rend le focus au bouton d'origine, sauf si la ligne a disparu. */
  | { kind: 'dialog-closed'; rowStillListed: boolean; rowId: string };

/** Où va le focus ; `null` : l'élément d'origine le reprend déjà. */
export function relayFocusTarget(e: RelayFocusEvent): string | null {
  switch (e.kind) {
    case 'give-previewed':
      return RELAY_FOCUS_IDS.givePreview;
    case 'give-done':
      return RELAY_FOCUS_IDS.giveResult;
    case 'give-refused':
      return RELAY_FOCUS_IDS.giveError;
    case 'relay-acted':
      return RELAY_FOCUS_IDS.relayResult;
    case 'relay-refused':
      return RELAY_FOCUS_IDS.relayError;
    case 'take-done':
      return FOCUS_IDS.createResult;
    case 'take-refused':
      return RELAY_FOCUS_IDS.takeError;
    case 'dialog-closed':
      return e.rowStillListed ? null : RELAY_FOCUS_IDS.relaysTitle;
  }
}
