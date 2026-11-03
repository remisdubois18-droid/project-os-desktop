/**
 * Textes et décisions des écrans du relais d'un projet (F3, UC-42 partiel) : fonctions pures, sans React ni appel d'API, donc
 * essayées sans écran (`tests/unit-web/f3-ecrans.test.ts`). Les phrases du bandeau viennent du noyau (`core/domain/relay-text.ts`) et
 * **ne promettent jamais un verrou** : le prêt est souple (chez celui qui a donné ; F3D : chez celui qui a rendu, la copie se lit mais ne se modifie plus, et le bandeau le dit). Tout texte venu d'un fichier arrive déjà nettoyé par le backend
 * (`displayText`) ; l'écran n'insère jamais de HTML et ne construit jamais de chemin. Mots à relire par le propriétaire (P-9).
 */
import type { ProjectFileAbsence, ProjectFileGivePreview, ProjectFileInspection, ProjectFileTaken, ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { handedBackVerdict } from '../../../core/domain/relay-guard';
import { canRedoReturn } from '../../../core/domain/project-relay';
import { RETURN_NOT_WRITTEN_TEXT, bannerText, formatRelayDay, handedBackBannerText } from '../../../core/domain/relay-text';
import { plural } from '../../components/text';
import { FOCUS_IDS, countsLine } from './sharing-messages';

export const GIVE_TITLE = 'Donner un projet';
export const RELAYS_TITLE = 'Prêts en cours';
export const GIVE_INTRO = 'Passez un projet à une personne : le projet est rangé dans le dossier partagé, avec la date jusqu’à laquelle vous le lui prêtez. Sans date, le don est définitif.';
export const GIVE_NO_LOCK = 'Un prêt n’interdit pas d’ouvrir le projet ici : une confirmation vous sera demandée avant de le modifier ; elle vaut 2 minutes pour ce projet. Si vous le modifiez, le retour de l’autre personne peut ne plus pouvoir s’appliquer et vous devrez garder votre version.';
export const RECLAIM_NOTE = 'Le fichier donné reste dans le dossier partagé : supprimez-le à la main si vous ne voulez plus qu’on puisse l’ouvrir.';
export const NO_RELAYS = 'Aucun prêt ni don en cours sur ce poste.';

/* ------------------------------------------------------------------ Prêts en cours ---------------------------- */

export type RelayAction = 'handBack' | 'extend' | 'reclaim';

/** La ligne rendue dont le fichier de retour n'a pas été écrit (F3D, C7) : seule ligne fermée qui garde un geste. */
const redoable = (r: ProjectRelayView): boolean => canRedoReturn({ role: r.role, kind: r.kind, state: r.state, closedReason: r.closedReason, fileWritten: r.fileWritten });

/** Note du fichier de retour non écrit (C7) ; `null` pour toute autre ligne. */
export function relayRedoNote(r: ProjectRelayView, latest: boolean): string | null {
  return latest && redoable(r) ? RETURN_NOT_WRITTEN_TEXT : null;
}

/** Les gestes possibles sur une ligne ; une ligne fermée n'en a aucun, sauf (F3D, C7) la plus récente d'un projet rendu sans fichier : `latest` le dit. */
export function relayActions(r: ProjectRelayView, latest = false): RelayAction[] {
  if (r.state !== 'open') return latest && redoable(r) ? ['handBack'] : [];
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
  if (r.role === 'gave' && !r.fileWritten) return 'Fichier non écrit';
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
export function actionResultView(action: RelayAction, projectName: string, extra: { until?: string | null; returnedTo?: string | null; warnings?: string[] }): { headline: string; lines: string[] } {
  const lines = [...(extra.warnings ?? [])];
  switch (action) {
    case 'handBack':
      return { headline: `Le projet « ${projectName} » est rendu${extra.returnedTo ? ` à ${extra.returnedTo}` : ''} : un fichier de retour est rangé dans le dossier partagé.`, lines };
    case 'extend':
      return { headline: `Le prêt du projet « ${projectName} » est prolongé jusqu’au ${formatRelayDay(extra.until ?? '')} sur ce poste. L’autre personne garde la date qu’elle a lue.`, lines };
    case 'reclaim':
      return { headline: `Vous reprenez la main sur le projet « ${projectName} ». ${RECLAIM_NOTE}`, lines };
  }
}

/* ------------------------------------------------------------------ Donner -------------------------------------- */

/** Ce qui voyage dans un don : mêmes phrases que « Enregistrer », plus le cas d'un détenteur qui donne à son tour. */
export function givePreviewView(p: ProjectFileGivePreview): { title: string; lines: string[]; warnings: string[]; notes: string[] } {
  const notes = [GIVE_NO_LOCK];
  if (p.closesHolding) notes.push('Ce projet vous a été donné : en le donnant à votre tour, vous ne le tenez plus.');
  return { title: p.projectName, lines: [countsLine(p.counts)], warnings: p.warnings, notes };
}

export function giveResultView(r: { to: string | null; until: string | null; fileName: string; unchanged: boolean; warnings: string[] }, projectName: string): { headline: string; lines: string[] } {
  const to = r.to ? ` à ${r.to}` : '';
  const how = r.until ? `jusqu’au ${formatRelayDay(r.until)}` : 'définitivement';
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
