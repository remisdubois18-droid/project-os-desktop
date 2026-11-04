/**
 * Textes et décisions de l'écran « Partage de projets » (F2, UC-42 partiel) : fonctions pures, sans React ni appel d'API,
 * donc essayées sans écran (`tests/unit-web/f2-ecrans.test.ts`). Les refus de F1A passent tous par la table du noyau
 * (`core/domain/sharing-text.ts`) : aucune règle n'est inventée ici. Tout texte venu du fichier arrive déjà passé par `displayText`
 * (le module backend le nettoie) ; l'écran n'insère jamais de HTML et ne construit jamais de chemin.
 */
import type { ProjectFileInspection, ProjectFileList, ProjectFileListEntry } from '../../../core/contracts/api/projectfile';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileReason } from '../../../core/contracts/project-file';
import { NAME_PHRASES } from '../../../core/domain/session-name';
import { notCarriedText, refusalSentence, refusalText, type RefusalSide } from '../../../core/domain/sharing-text';
import { displayText } from '../../../core/domain/project-file';
import { plural } from '../../components/text';

export const SHARING_TITLE = 'Partage de projets';

/** Phrase d'avertissement du fichier en clair, montrée **avant** le clic : le clic vaut accord. */
export const PLAIN_WARNING = 'Ce fichier est en clair : toute personne qui a accès au dossier partagé peut lire tout le projet.';
export const PLAIN_MORE = 'Les éléments supprimés et les anciens textes voyagent aussi dans le fichier. Les documents restent dans le dossier partagé ; les pièces jointes des réunions et des cartes restent sur ce poste.';
export const REMOVE_OLD_FILE = 'Pour retirer un ancien fichier, supprimez-le dans le dossier partagé.';
export const REFRESH_HINT = 'Rien reçu pour l’instant ? Un dossier partagé peut mettre un moment à montrer un nouveau fichier.';
export const HEADER_HINT = 'Le nom du projet, l’auteur et les décomptes viennent de l’en-tête du fichier : ils sont recoupés quand vous voyez ce que le fichier contient.';
export const FOLDER_STAYS = 'Si vous changez de dossier partagé, les fichiers de projet restent dans l’ancien dossier.';
export const TEAM_GESTURES = 'Dans un espace d’équipe, les projets se partagent par les droits et le point de synchronisation.';
export const TEAM_NAME = 'Dans un espace d’équipe, votre nom est celui de votre compte.';

/* ------------------------------------------------------------------ Dossier partagé --------------------------- */

export interface SharedFolder {
  /** Dossier des documents réglé sur ce poste (le dossier partagé), `null` s'il n'y en a pas. */
  folder: string | null;
  status: 'none' | 'reachable' | 'unreachable';
  message: string | null;
}

export function sharedFolderView(f: SharedFolder): { text: string; word: 'joignable' | 'injoignable' | null; chooseLabel: string; message: string | null } {
  if (f.folder === null) return { text: 'Aucun dossier partagé n’est choisi sur ce poste.', word: null, chooseLabel: 'Choisir le dossier partagé', message: null };
  return { text: `Dossier partagé de ce poste : ${f.folder}`, word: f.status === 'reachable' ? 'joignable' : 'injoignable', chooseLabel: 'Changer le dossier partagé', message: f.status === 'unreachable' ? f.message : null };
}

/* ------------------------------------------------------------------ Liste ------------------------------------- */

export type EntryWord = 'Déjà sur ce poste' | 'Enregistré avec une autre version de Project OS' | 'Fichier incomplet' | 'Pas un fichier de projet' | 'Trop gros' | 'Illisible avec vos droits' | 'Plus récent que votre Project OS';

/** Le mot qui accompagne une entrée (jamais la couleur seule) ; `null` : entrée ordinaire, à ouvrir. */
export function entryWord(e: ProjectFileListEntry): EntryWord | null {
  switch (e.status) {
    case 'incomplete':
      return 'Fichier incomplet';
    case 'not-project-file':
      return 'Pas un fichier de projet';
    case 'too-big':
      return 'Trop gros';
    case 'unreadable':
      return 'Illisible avec vos droits';
    case 'too-new':
      return 'Plus récent que votre Project OS';
    case 'ok':
      if (e.compat !== null && e.compat !== 'same') return 'Enregistré avec une autre version de Project OS';
      return e.alreadyHere ? 'Déjà sur ce poste' : null;
  }
}

const UNREADABLE = 'Ce fichier existe mais votre poste n’a pas le droit de le lire : demandez à la personne qui l’a enregistré, ou à qui gère le dossier partagé, d’en ouvrir la lecture.';

/** Phrase qui explique le mot d'une entrée, avant même de l'ouvrir. */
export function entryExplanation(e: ProjectFileListEntry): string | null {
  switch (e.status) {
    case 'incomplete':
      return refusalSentence('truncated');
    case 'not-project-file':
      return refusalSentence('not_project_file');
    case 'too-big':
      return refusalSentence('too_big');
    case 'too-new':
      return refusalSentence('too_new');
    case 'unreadable':
      return UNREADABLE;
    case 'ok':
      if (e.compat !== null && e.compat !== 'same') return refusalSentence('schema_differs', e.compat as RefusalSide);
      if (e.alreadyHere) return refusalSentence('already_present');
      return null;
  }
}

/** Une entrée peut-elle s'ouvrir (voir ce que contient le fichier) ? Les autres disent leur état et restent là. */
export const entryOpenable = (e: ProjectFileListEntry): boolean => e.status === 'ok';

export function entryTitle(e: ProjectFileListEntry): string {
  return e.summary?.name || displayText(e.fileName);
}

export function formatDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** « 12 éléments, 1 réunion, 2 documents ». Les décisions sont des éléments : elles sont comptées avec eux. */
export function countsLine(counts: Record<string, number>): string {
  const parts = [
    plural(counts.items ?? 0, 'élément', 'éléments'),
    plural(counts.meeting_details ?? 0, 'réunion', 'réunions'),
    plural(counts.document_details ?? 0, 'document', 'documents'),
  ];
  const decisions = counts.milestone_decisions ?? 0;
  if (decisions > 0) parts.push(plural(decisions, 'décision de jalon', 'décisions de jalon'));
  return parts.join(', ');
}

export function entryDetail(e: ProjectFileListEntry): string {
  const s = e.summary;
  if (!s) return displayText(e.fileName);
  const by = `enregistré par ${s.createdBy.name || 'une personne'}${s.createdAt ? ` le ${formatDay(s.createdAt)}` : ''}`;
  return `${by} · ${countsLine(s.counts)}`;
}

/** Nom accessible du bouton d'une entrée : il contient le nom du projet. */
export const viewButtonName = (e: ProjectFileListEntry): string => `Voir ce que contient le fichier du projet ${entryTitle(e)}`;

export function listView(list: ProjectFileList): { kind: 'none' | 'unreachable' | 'empty' | 'list'; text: string | null; notes: string[] } {
  const notes: string[] = [];
  if (list.folder.state === 'none') return { kind: 'none', text: 'Aucun dossier partagé n’est choisi sur ce poste.', notes };
  if (list.folder.state === 'unreachable') return { kind: 'unreachable', text: list.folder.message ?? 'Le dossier partagé est injoignable.', notes };
  if (list.tooManyEntries) notes.push('Le dossier contient beaucoup trop de fichiers : la lecture s’est arrêtée, seuls les plus récents sont affichés. Retirez les anciens fichiers du dossier partagé.');
  if (list.truncatedList > 0) notes.push(`${plural(list.truncatedList, 'fichier plus ancien n’est pas affiché', 'fichiers plus anciens ne sont pas affichés')}.`);
  if (list.ignored > 0) notes.push(`${plural(list.ignored, 'élément du dossier n’est pas un fichier de projet et est ignoré', 'éléments du dossier ne sont pas des fichiers de projet et sont ignorés')}.`);
  if (list.entries.length === 0) return { kind: 'empty', text: 'Aucun fichier de projet dans le dossier partagé pour l’instant.', notes };
  return { kind: 'list', text: null, notes };
}

/* ------------------------------------------------------------------ Aperçu ------------------------------------ */

export interface PreviewView {
  title: string;
  meta: string[];
  documents: string[];
  attachments: string[];
  notCarried: string[];
  warnings: string[];
  identity: string[];
  blockers: string[];
  canCreate: boolean;
}

const ATTACHMENT_TABLES = new Set(['card_files', 'meeting_attachments']);

/** Mise en phrase de l'aperçu d'un fichier : tout vient de `inspect` (F1A), rien n'est inventé ; la conduite des homonymes dépend du nom de ce poste. */
export function previewView(i: ProjectFileInspection, name: NameStatus | null): PreviewView {
  const documents = i.files.filter((f) => f.table.startsWith('document_'));
  const attachments = i.files.filter((f) => ATTACHMENT_TABLES.has(f.table));
  const found = documents.filter((f) => f.state === 'found').length;
  const unreachable = documents.filter((f) => f.state === 'unreachable').length;
  const elsewhere = documents.length - found - unreachable;
  const docs: string[] = [];
  if (found > 0) docs.push(`${plural(found, 'document retrouvé', 'documents retrouvés')} dans le dossier partagé.`);
  if (elsewhere > 0) docs.push(`${plural(elsewhere, 'document n’est', 'documents ne sont')} seulement sur un autre poste : ${elsewhere > 1 ? 'ils apparaîtront manquants' : 'il apparaîtra manquant'} ici tant qu’${elsewhere > 1 ? 'ils ne sont' : 'il n’est'} pas rangé${elsewhere > 1 ? 's' : ''} dans le dossier partagé.`);
  if (unreachable > 0) docs.push(`${plural(unreachable, 'document n’a', 'documents n’ont')} pas pu être vérifié${unreachable > 1 ? 's' : ''} : le dossier partagé ne répond pas.`);
  const pieces: string[] = [];
  if (attachments.length > 0) pieces.push(`${plural(attachments.length, 'pièce jointe reste', 'pièces jointes restent')} sur le poste d’origine : ${attachments.length > 1 ? 'elles ne voyagent' : 'elle ne voyage'} pas avec le projet.`);
  // L'avertissement « fichiers non retrouvés » de l'aperçu est dit plus bas, document par document et pièce par pièce.
  const warnings = i.warnings.filter((w) => !/^\d+ fichiers? du projet (ne sont|n’est) pas retrouvé/.test(w));
  const identity = [
    'Les noms des auteurs sont ceux écrits dans le fichier : ils ne sont pas vérifiés. Toute personne qui écrit dans le dossier partagé peut y déposer un fichier à n’importe quel nom.',
  ];
  for (const h of i.homonyms) identity.push(h);
  if (i.homonyms.length > 0 && name) identity.push(name.locked ? 'Votre nom ne peut plus être changé : prévenez la personne.' : 'Vous pouvez encore changer votre nom une fois, dans la rubrique Partage de projets.');
  return {
    title: i.project.name,
    meta: [
      `Code : ${i.project.code || '—'} · méthode : ${i.method.name || i.method.key}`,
      `Enregistré par ${i.createdBy.name || 'une personne'}${i.createdAt ? ` le ${formatDay(i.createdAt)}` : ''}, dans l’espace « ${i.origin.workspaceName} »`,
      `Auteurs des actions : ${i.authors.map((a) => `${a.name || 'inconnu'} (${plural(a.events, 'action', 'actions')})`).join(', ') || 'aucun'}`,
      countsLine(i.counts),
    ],
    documents: docs,
    attachments: pieces,
    notCarried: Object.entries(i.notCarried)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => notCarriedText(k, n)),
    warnings,
    identity,
    blockers: i.blockers.map((b) => refusalSentence(b.reason)),
    canCreate: i.canApply,
  };
}

/* ------------------------------------------------------------------ Refus d'un appel --------------------------- */

/** Phrase d'un refus de l'API : par la table du noyau quand la famille est connue, sinon le message du serveur (déjà en français). */
export function refusalMessage(error: { message: string; details?: unknown }): string {
  const d = error.details as { reason?: unknown; side?: unknown } | undefined;
  const reasons: readonly string[] = ['not_project_file', 'unreadable_source', 'too_big', 'truncated', 'altered', 'too_new', 'schema_differs', 'hostile', 'already_present', 'code_taken', 'method_conflict', 'method_unavailable', 'team_space', 'documents_folder_required', 'folder_not_set', 'folder_unreachable', 'clock_ahead', 'motive_required', 'motive_invalid', 'recipient_invalid', 'offer_changed', 'update_unknown', 'changed_here', 'already_current', 'history_older', 'history_diverged', 'relay_busy', 'holding', 'not_lent', 'not_given', 'date_invalid', 'in_trash', 'already_taken', 'handed_back_update', 'handed_back_give', 'handed_back_redo', 'unsigned', 'signature_invalid', 'signer_unknown', 'signer_retired', 'signing_unavailable', 'own_signer', 'name_invalid'];
  if (d && typeof d.reason === 'string' && reasons.includes(d.reason)) {
    const side = d.side === 'file-newer' || d.side === 'here-newer' || d.side === 'both' ? d.side : undefined;
    return refusalSentence(d.reason as ProjectFileReason, side);
  }
  return error.message;
}

export { refusalText };

/* ------------------------------------------------------------------ Dépôt et création ------------------------- */

export function depositResultView(r: { fileName: string; unchanged: boolean; warnings: string[] }, projectName: string): { headline: string; lines: string[] } {
  // Le nom d'un fichier déjà présent vient du dossier partagé : il est nettoyé avant d'être montré.
  const fileName = displayText(r.fileName);
  const headline = r.unchanged
    ? `Ce projet est déjà enregistré tel quel dans le fichier ${fileName} : rien n’a été écrit.`
    : `Le projet « ${projectName} » est enregistré dans le dossier partagé. Fichier : ${fileName}`;
  return { headline, lines: [...r.warnings, REMOVE_OLD_FILE] };
}

export function createResultView(applied: { name: string; counts: Record<string, number>; warnings: string[] }): { headline: string; lines: string[] } {
  return { headline: `Le projet « ${applied.name} » est créé sur ce poste (${countsLine(applied.counts)}).`, lines: applied.warnings };
}

/* ------------------------------------------------------------------ Mon nom ----------------------------------- */

export function nameView(s: NameStatus): { state: string; hint: string; canChange: boolean } {
  if (!s.confirmed)
    return {
      state: 'proposé par ce poste, pas encore confirmé',
      hint: 'Il sera confirmé au premier partage de projet. D’ici là vous pouvez le changer librement avec « Modifier mon nom », dans la barre de gauche.',
      canChange: false,
    };
  if (!s.locked) return { state: 'confirmé : modifiable une seule fois', hint: 'Si vous le changez, ce sera la seule fois. Les actions déjà faites gardent leur nom dans l’historique.', canChange: true };
  return { state: 'confirmé : ne peut plus être changé', hint: NAME_PHRASES.name_locked, canChange: false };
}

/** « Mes noms » : les noms adoptés depuis la confirmation, du plus ancien au plus récent. */
export function nameHistoryItems(s: NameStatus): string[] {
  return s.history.map((h) => `${h.name}${h.at ? ` · depuis le ${formatDay(h.at)}` : ''}`);
}

/* ------------------------------------------------------------------ Focus ------------------------------------- */

/** Cibles du focus, par identifiant d'élément du DOM : jamais perdu sur `body`. */
export const FOCUS_IDS = {
  title: 'sharing-title',
  detailTitle: 'sharing-detail-title',
  refresh: 'sharing-refresh',
  depositResult: 'sharing-deposit-result',
  depositError: 'sharing-deposit-error',
  createResult: 'sharing-create-result',
  entry: (key: string): string => `sharing-entry-${key}`,
} as const;

export type FocusEvent =
  | { kind: 'detail-opened' }
  | { kind: 'back-to-list'; entry: string; entryStillListed: boolean }
  | { kind: 'refreshed' }
  | { kind: 'deposit-done' }
  | { kind: 'deposit-refused' }
  | { kind: 'detail-failed' }
  | { kind: 'create-done' }
  | { kind: 'entry-gone' }
  /** Fermeture de la fenêtre du nom (confirmer, annuler, Échap) : `Modal` rend le focus au bouton d'origine ; l'écran n'a rien à poser. */
  | { kind: 'name-dialog-closed' };

/** Où va le focus après un événement ; `null` : l'élément d'origine le reprend déjà (fenêtre du nom, par `Modal`). */
export function focusTarget(e: FocusEvent): string | null {
  switch (e.kind) {
    case 'detail-opened':
      return FOCUS_IDS.detailTitle;
    case 'back-to-list':
      return e.entryStillListed ? FOCUS_IDS.entry(e.entry) : FOCUS_IDS.title;
    case 'refreshed':
      return FOCUS_IDS.refresh;
    case 'deposit-done':
      return FOCUS_IDS.depositResult;
    case 'deposit-refused':
      return FOCUS_IDS.depositError;
    case 'detail-failed':
    case 'entry-gone':
      return FOCUS_IDS.title;
    case 'create-done':
      return FOCUS_IDS.createResult;
    case 'name-dialog-closed':
      return null;
  }
}
