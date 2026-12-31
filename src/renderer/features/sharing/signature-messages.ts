/**
 * Textes et choix d'affichage de la signature des fichiers du projet (F1B) : fonctions pures, sans état ni appel (vitest ne lit pas
 * de `.tsx`). Les mots sont ceux du glossaire « proposé » : « Signé par », « Personnes reconnues », « Reconnaître cette personne »,
 * « Ne plus reconnaître », « fichier non reconnu », « sans signature ». Jamais : clé, empreinte, jeton, hash, certificat. Aucun code à
 * recopier (D-88) : la personne qui reconnaît compare un **repère** (12 signes de l'ordinateur) avec celui que l'autre personne lui dit.
 * Les états sont écrits en toutes lettres, jamais par la couleur seule.
 */
import type { ProjectSignerSelf, ProjectSignerView } from '../../../core/contracts/api/projectfile';
import type { ProjectFileListEntry } from '../../../core/contracts/api/projectfile';
import type { ProjectFileSignature, SignerState } from '../../../core/contracts/project-signature';
import { canResume, shortSignerName } from '../../../core/domain/project-signature';
import { refusalSentence } from '../../../core/domain/sharing-text';

export const SIGNERS_TITLE = 'Personnes reconnues';
export const SIGNERS_HINT =
  'Une personne reconnue est une personne dont vous avez vérifié que ses fichiers viennent bien d’elle. Un fichier signé par une personne que cet ordinateur ne connaît pas ne peut pas être repris tant que vous ne l’avez pas reconnue.';
export const SIGNATURE_MEANS =
  'La signature dit seulement de quel ordinateur vient le fichier et qu’il n’a pas changé depuis. Elle ne dit pas que la personne est de confiance ni que le contenu est sûr, et elle ne cache rien : le fichier reste en clair.';
export const MY_COMPUTER_BUTTON = 'Le repère de mon ordinateur';
export const MY_COMPUTER_TITLE = 'Le repère de mon ordinateur';

/** Le mot d'état d'une signature, en toutes lettres. */
export function signatureWord(sig: ProjectFileSignature): string {
  switch (sig.state) {
    case 'mine':
      return 'Signé par vous';
    case 'recognized':
      return `Signé par ${shortSignerName(sig.name)} — reconnu`;
    case 'unknown':
      return 'Signature d’une personne que cet ordinateur ne connaît pas';
    case 'unsigned':
      return 'Sans signature : fait avant la signature';
    case 'invalid':
      return 'Signature fausse : ce fichier a été modifié ou n’est pas ce qu’il prétend être';
    case 'retired':
      return 'Personne que vous ne reconnaissez plus';
  }
}

/** Phrase de conduite à côté de l'état d'un fichier qu'on ne peut pas reprendre ; `null` : rien à ajouter. */
export function signatureAdvice(state: SignerState): string | null {
  switch (state) {
    case 'unknown':
      return refusalSentence('signer_unknown');
    case 'unsigned':
      return refusalSentence('unsigned');
    case 'invalid':
      return refusalSentence('signature_invalid');
    case 'retired':
      return refusalSentence('signer_retired');
    case 'mine':
    case 'recognized':
      return null;
  }
}

export type PreviewAction = { kind: 'resume' } | { kind: 'recognize'; label: string } | { kind: 'none'; reason: string };

/** Le bouton principal de l'aperçu selon l'état : « Reprendre » seulement pour un fichier de ce poste ou d'une personne reconnue. */
export function previewAction(state: SignerState): PreviewAction {
  if (canResume(state)) return { kind: 'resume' };
  if (state === 'unknown') return { kind: 'recognize', label: 'Reconnaître cette personne' };
  if (state === 'retired') return { kind: 'recognize', label: 'Reconnaître de nouveau cette personne' };
  return { kind: 'none', reason: signatureAdvice(state) ?? '' };
}

const DAY_MS = 86_400_000;

/** « Fait le 12/09, il y a 49 jours » — `now` est donné par l'appelant (aucune lecture de l'horloge ici). */
export function ageLine(createdAt: string, now: Date): string {
  const made = new Date(createdAt);
  if (Number.isNaN(made.getTime())) return '';
  const day = `${String(made.getDate()).padStart(2, '0')}/${String(made.getMonth() + 1).padStart(2, '0')}`;
  const days = Math.floor((now.getTime() - made.getTime()) / DAY_MS);
  if (days <= 0) return `Fait le ${day}, aujourd’hui`;
  return `Fait le ${day}, ${days === 1 ? 'hier' : `il y a ${days} jours`}`;
}

/** La ligne de signature d'une entrée de la liste ; `null` : en-tête illisible (le statut du fichier le dit déjà). */
export function entrySignatureWord(e: ProjectFileListEntry): string | null {
  return e.signature ? signatureWord(e.signature) : null;
}

/** L'entrée s'ouvre-t-elle pour la reconnaître ? (même bouton qu'un fichier ordinaire, le détail dit l'état). */
export const entryNeedsRecognition = (e: ProjectFileListEntry): boolean => e.status === 'ok' && e.signature?.state === 'unknown';

/** « Paul, reconnu le 12/09 » — l'étiquette lue en entier pour une ligne de la liste. */
export function signerRowLabel(row: Pick<ProjectSignerView, 'label' | 'recognizedAt' | 'retiredAt'>): string {
  const when = new Date(row.recognizedAt);
  const day = Number.isNaN(when.getTime()) ? '' : ` le ${String(when.getDate()).padStart(2, '0')}/${String(when.getMonth() + 1).padStart(2, '0')}`;
  const name = shortSignerName(row.label);
  return row.retiredAt === null ? `${name}, reconnu${day}` : `${name}, plus reconnu`;
}

export const retiredWord = 'Plus reconnue';

/** Ce qui se dit avant « Ne plus reconnaître » : la confirmation nomme la personne. */
export function retireConfirm(label: string): { title: string; body: string[]; confirm: string } {
  const name = shortSignerName(label);
  return {
    title: `Ne plus reconnaître ${name} ?`,
    body: [
      `Les fichiers de ${name} seront refusés, quelle que soit leur date : on ne peut pas savoir quand ils ont été faits.`,
      'Vous pourrez la reconnaître de nouveau plus tard depuis un de ses fichiers.',
    ],
    confirm: 'Ne plus reconnaître',
  };
}

/** Texte de la fenêtre « Reconnaître cette personne » : le nom écrit dans le fichier (non vérifié), ou celui donné ici autrefois, et le repère de son ordinateur. */
export function recognizeView(sig: Pick<ProjectFileSignature, 'name' | 'short' | 'state'>): { title: string; lines: string[]; nameLabel: string; confirm: string; short: string } {
  const again = sig.state === 'retired';
  return {
    title: again ? 'Reconnaître de nouveau cette personne' : 'Reconnaître cette personne',
    lines: [
      again
        ? 'Vous aviez choisi de ne plus reconnaître l’ordinateur qui a signé ce fichier. Si vous continuez, tous ses fichiers seront de nouveau acceptés. Le nom ci-dessous est celui sous lequel vous le reconnaissiez.'
        : 'Ce fichier est signé par un ordinateur que le vôtre ne connaît pas. Le nom ci-dessous est celui qui est écrit dans le fichier : il n’est pas vérifié.',
      'Demandez à la personne, de vive voix ou par un message que vous avez reçu d’elle, le repère de son ordinateur (dans « Partage de projets », « Le repère de mon ordinateur »). Cliquez sur « C’est bien cette personne » seulement si c’est le même que celui-ci. Ne le demandez pas en le lisant dans le fichier.',
    ],
    nameLabel: 'Le nom sous lequel vous la reconnaissez',
    confirm: 'C’est bien cette personne',
    short: sig.short ?? '',
  };
}

/** Texte de la fenêtre « Le repère de mon ordinateur ». */
export function myComputerView(self: ProjectSignerSelf | null): { state: 'ready' | 'locked' | 'unavailable' | 'none'; lines: string[]; short: string | null } {
  if (!self || self.state === 'none')
    return { state: 'none', short: null, lines: ['Ce repère sera créé au moment où vous enregistrerez ou donnerez un projet, ou en cliquant sur « Afficher le repère » : c’est un geste de partage.'] };
  if (self.state === 'locked') return { state: 'locked', short: null, lines: ['Le coffre de cet ordinateur est verrouillé : déverrouillez-le pour voir ce repère.'] };
  if (self.state === 'unavailable') return { state: 'unavailable', short: null, lines: ['Le coffre de cet ordinateur n’est pas utilisable : choisissez un coffre dans Paramètres › Protection et mots de passe, puis réessayez.'] };
  return {
    state: 'ready',
    short: self.short,
    lines: [
      'Ce repère est celui de cet ordinateur. Quand une personne ouvre un de vos fichiers pour la première fois, elle vous le demande pour vérifier que le fichier vient bien de vous.',
      'Donnez-le-lui de vive voix ou dans un message : il ne cache rien et ne permet pas de se faire passer pour vous.',
    ],
  };
}

/** Le bloc « Personnes reconnues » n'apparaît que s'il a quelque chose à dire : une personne reconnue, un fichier non reconnu listé, ou un repère déjà créé. */
export function showSigners(signers: readonly ProjectSignerView[] | undefined, entries: readonly ProjectFileListEntry[] | undefined, self: ProjectSignerSelf | null | undefined): boolean {
  if (signers && signers.length > 0) return true;
  if (self && self.state === 'ready') return true;
  return !!entries?.some((e) => e.signature !== null && e.signature.state !== 'mine' && e.signature.state !== 'recognized');
}

/** Cibles du focus de la signature. */
export const SIGNER_FOCUS_IDS = {
  mine: 'sharing-signers-mine',
  title: 'sharing-signers-title',
  resume: 'sharing-resume',
  recognize: 'sharing-recognize',
  row: (id: string): string => `sharing-signer-${id}`,
} as const;

/** Où va le focus quand une ligne disparaît : la ligne suivante, sinon la précédente, sinon le bouton « Le repère de mon ordinateur ». */
export function focusAfterRetire(ids: readonly string[], removed: string): string {
  const i = ids.indexOf(removed);
  const next = ids[i + 1] ?? ids[i - 1];
  return next === undefined || i < 0 ? SIGNER_FOCUS_IDS.mine : SIGNER_FOCUS_IDS.row(next);
}
