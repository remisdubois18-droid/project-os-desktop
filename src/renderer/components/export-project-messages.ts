/**
 * Phrases de l'export d'un projet dans un fichier (T9c, UC-03 partiel) : une seule source. Elles sont vraies pour un fichier posé n'importe où
 * (`PLAIN_WARNING` et `PLAIN_MORE` de la page Partage parlent du « dossier partagé » et ne sont pas réutilisées). Mots simples, aucun jargon.
 */
import { PROJECT_FILES_DIR } from '../../core/contracts/project-file';
import { notCarriedText } from '../../core/domain/sharing-text';
import { plural } from './text';

export const EXPORT_ENTRY = 'Exporter le projet…';
export const EXPORT_TITLE = 'Exporter le projet dans un fichier';
export const EXPORT_SECTION_TITLE = 'Exporter un projet dans un fichier';
export const EXPORT_INTRO = 'Le fichier du projet se range où vous voulez sur cet ordinateur. C’est le même fichier que celui du dossier partagé : une autre personne pourra le reprendre depuis son poste.';

/** Avertissement affiché AVANT le clic : le clic vaut accord. */
export const EXPORT_PLAIN_WARNING = 'Ce fichier est en clair : toute personne qui ouvre ce fichier peut lire tout le projet.';
export const EXPORT_PLAIN_MORE = 'Les éléments supprimés et les anciens textes voyagent aussi dans le fichier.';
export const EXPORT_SIGNED = 'Le fichier est signé par ce poste.';
export const EXPORT_NOT_INCLUDED = 'Les documents et les pièces jointes ne sont pas dans ce fichier.';
export const EXPORT_TEAM = 'Dans un espace d’équipe, un projet ne s’exporte pas dans un fichier : les projets se partagent par les droits.';
export const EXPORT_LENT = 'Ce projet est prêté ou donné : il ne peut pas être exporté tant que le prêt dure ou que vous ne l’avez pas repris.';
export const EXPORT_PICK_PROJECT = 'Projet à exporter';
export const EXPORT_SUBMIT = 'Choisir l’emplacement et exporter';
export const EXPORT_CLOSE = 'Fermer';
export const EXPORT_CANCEL = 'Annuler';
export const EXPORT_BUSY = 'Export en cours…';
export const EXPORT_DIALOG_TITLE = 'Exporter le projet';
export const EXPORT_FILE_TYPE = 'Fichier du projet (.posprojet)';
/** Un fichier existe déjà : la fabrication du fichier ne remplace jamais un fichier. */
export const EXPORT_EXISTS = 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé. Choisissez un autre nom.';
export const EXPORT_FAILED = 'Le projet n’a pas pu être exporté.';

/** Comment le reprendre : la reprise se fait depuis le dossier partagé de l’autre poste (jamais d’un chemin quelconque). */
export const EXPORT_REOPEN = `Pour le reprendre sur un autre poste, rangez ce fichier dans le dossier « ${PROJECT_FILES_DIR} » de son dossier partagé : il apparaît alors dans la page Partage, sous « Ouvrir un projet du dossier partagé ».`;

export interface ExportedView {
  headline: string;
  lines: string[];
}

/** Le résultat de la fabrication du fichier, en mots : où est le fichier, ce qu’il contient, ce qui n’y est pas. */
export function exportResultView(r: { path: string; counts: Record<string, number>; events: number; warnings: string[]; notCarried: Record<string, number> }, projectName: string): ExportedView {
  const rows = Object.values(r.counts).reduce((n, c) => n + c, 0);
  return {
    headline: `Le projet « ${projectName} » est exporté : ${r.path}`,
    lines: [
      `${plural(rows, 'ligne', 'lignes')} et ${plural(r.events, 'événement', 'événements')} de l’historique.`,
      `${EXPORT_PLAIN_WARNING} ${EXPORT_SIGNED}`,
      EXPORT_NOT_INCLUDED,
      ...Object.entries(r.notCarried)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => notCarriedText(k, n)),
      ...r.warnings,
      EXPORT_REOPEN,
    ],
  };
}

/** Nom de fichier proposé : le nom du projet, rendu portable par l’appelant. */
export const exportDefaultName = (portable: string): string => `${portable}.posprojet`;
