/**
 * Phrases simples du partage de projet (F2, UC-42 partiel) : la **seule** table que les écrans lisent pour dire un refus du
 * fichier du projet ou du dépôt dans le dossier partagé. Une phrase de **constat** (ce qui s'est passé) et une phrase de
 * **conduite** (ce que la personne fait). `PROJECT_FILE_PHRASES` reste le texte d'erreur de l'API ; cette table la remplace
 * à l'écran, avec les mêmes familles et la même promesse (« Rien n'a été modifié » seulement là où F1A le prouve).
 *
 * Mots du glossaire : « poste », « code de contrôle », « historique » ; jamais « paquet », « empreinte », « migration »,
 * « identifiant », « table », « rejeu », « synchroniser » ; « enregistré » est le mot unique (jamais « fabriqué »). Aucune
 * phrase ne prend une valeur du fichier : un texte venu du fichier ne passe jamais par ici. Noyau pur, sans importation hors
 * du noyau. Proposé (P-9), à relire par le propriétaire.
 */
import type { MigrationSide, ProjectFileReason } from '../contracts/project-file';
import { plural } from './text';

export type RefusalSide = MigrationSide;
export interface SharingText {
  /** Ce qui s'est passé. */
  finding: string;
  /** Ce que la personne fait. */
  advice: string;
}

/** Mots que les textes du partage n'emploient jamais (balayage des essais). */
export const SHARING_FORBIDDEN_WORDS = /paquet|empreinte|migration|identifiant|\btables?\b|rejeu|\(s\)|synchroniser|fabriqu/i;

const NOTHING_CHANGED = 'Rien n’a été modifié.';
const NOTHING_WRITTEN = 'Rien n’a été écrit.';

const REFUSALS: Record<ProjectFileReason, SharingText> = {
  not_project_file: { finding: 'Ce fichier n’est pas un fichier de projet Project OS.', advice: `Choisissez un autre fichier. ${NOTHING_CHANGED}` },
  unreadable_source: {
    finding: 'Ce fichier ne peut pas être lu : il a disparu, ce n’est pas un fichier ordinaire, ou il a changé pendant la lecture.',
    advice: `Actualisez la liste, puis réessayez. ${NOTHING_CHANGED}`,
  },
  too_big: { finding: 'Ce fichier est plus gros qu’un fichier de projet ne peut l’être.', advice: `Il ne peut pas être ouvert ici. ${NOTHING_CHANGED}` },
  truncated: {
    finding: 'Ce fichier est abîmé ou incomplet : il a peut-être été copié en partie.',
    advice: `Attendez la fin de la copie, ou demandez à la personne de l’enregistrer de nouveau. ${NOTHING_CHANGED}`,
  },
  altered: {
    finding: 'Ce fichier a été modifié depuis qu’il a été enregistré : son code de contrôle ne correspond plus.',
    advice: `Demandez à la personne de l’enregistrer de nouveau. ${NOTHING_CHANGED}`,
  },
  too_new: {
    finding: 'Ce fichier a été enregistré avec une version plus récente de Project OS que la vôtre.',
    advice: `Installez la version la plus récente sur ce poste, puis ouvrez de nouveau le fichier. ${NOTHING_CHANGED}`,
  },
  schema_differs: {
    finding: 'Ce fichier et votre logiciel ne sont pas à la même version de Project OS.',
    advice: `Mettez à jour Project OS du côté qui est en retard, puis enregistrez de nouveau le projet. ${NOTHING_CHANGED}`,
  },
  hostile: { finding: 'Ce fichier contient des données non valides ou pas sûres : il n’a pas été utilisé.', advice: `Ne l’ouvrez pas et prévenez la personne qui vous l’a donné. ${NOTHING_CHANGED}` },
  already_present: { finding: 'Ce projet est déjà sur ce poste. Project OS ne le remplace pas.', advice: `La mise à jour d’un projet déjà présent n’existe pas encore. ${NOTHING_CHANGED}` },
  code_taken: { finding: 'Le code de ce projet est déjà utilisé par un autre projet de cet espace.', advice: `Changez le code de l’autre projet, puis recommencez. ${NOTHING_CHANGED}` },
  method_conflict: { finding: 'La méthode de ce projet existe déjà ici avec un contenu différent.', advice: `Elle n’est pas remplacée : demandez conseil à la personne qui gère les méthodes. ${NOTHING_CHANGED}` },
  method_unavailable: { finding: 'La méthode de ce projet n’est pas disponible dans votre logiciel.', advice: `Mettez Project OS à jour, puis recommencez. ${NOTHING_CHANGED}` },
  team_space: {
    finding: 'Dans un espace d’équipe, les projets se partagent par les droits et le point de synchronisation.',
    advice: 'Le partage par fichier est pour les espaces individuels.',
  },
  documents_folder_required: {
    finding: 'Ce projet contient des documents.',
    advice: `Choisissez d’abord le dossier partagé de ce poste, puis recommencez. ${NOTHING_CHANGED}`,
  },
  folder_not_set: { finding: 'Aucun dossier partagé n’est choisi sur ce poste.', advice: `Choisissez d’abord le dossier partagé, puis recommencez. ${NOTHING_WRITTEN}` },
  folder_unreachable: {
    finding: 'Le dossier partagé est injoignable : il est déconnecté, déplacé, ou vous n’avez pas le droit d’y écrire.',
    advice: `Rétablissez l’accès au dossier, puis réessayez. ${NOTHING_WRITTEN}`,
  },
};

/** Phrases propres à la différence de version : le côté en retard est nommé. Sans côté (colonnes différentes à versions égales) : phrase générique. */
const SIDES: Record<RefusalSide, SharingText> = {
  'file-newer': {
    finding: 'Ce fichier a été enregistré avec une version plus récente de Project OS que la vôtre.',
    advice: `Installez la version la plus récente sur ce poste, puis ouvrez de nouveau le fichier. ${NOTHING_CHANGED}`,
  },
  'here-newer': {
    finding: 'Ce fichier a été enregistré avec une version plus ancienne de Project OS que la vôtre.',
    advice: `Demandez à la personne qui l’a enregistré de mettre à jour Project OS, puis d’enregistrer de nouveau le projet. ${NOTHING_CHANGED}`,
  },
  both: {
    finding: 'Ce fichier et votre logiciel ne sont pas à la même version de Project OS.',
    advice: `Mettez Project OS à jour des deux côtés, puis enregistrez de nouveau le projet. ${NOTHING_CHANGED}`,
  },
};

/** Constat et conduite d'un refus. `side` ne sert qu'à `schema_differs` ; absent, la phrase est générique. Aucune valeur du fichier n'y entre. */
export function refusalText(reason: ProjectFileReason, side?: RefusalSide): SharingText {
  if (reason === 'schema_differs' && side !== undefined) return SIDES[side];
  return REFUSALS[reason];
}

/** Constat et conduite en une seule phrase de texte. */
export function refusalSentence(reason: ProjectFileReason, side?: RefusalSide): string {
  const t = refusalText(reason, side);
  return `${t.finding} ${t.advice}`;
}

/* ------------------------------------------------------------------ Ce qui n'est pas repris ---------------- */

const NOT_CARRIED: Record<string, (n: number) => string> = {
  links: (n) => `${plural(n, 'lien vers un autre projet n’est', 'liens vers d’autres projets ne sont')} pas repris.`,
  meeting_minutes_drafts: (n) => `${plural(n, 'brouillon de compte rendu à texte parlé n’est', 'brouillons de compte rendu à texte parlé ne sont')} pas repris.`,
  link_ends: (n) => `${plural(n, 'lien posé par la synchronisation d’équipe n’est', 'liens posés par la synchronisation d’équipe ne sont')} pas repris.`,
  recording_shares: (n) => `${plural(n, 'partage d’enregistrement n’est', 'partages d’enregistrements ne sont')} pas repris.`,
  recording_share_grants: (n) => `${plural(n, 'accord de partage d’enregistrement n’est', 'accords de partage d’enregistrements ne sont')} pas repris.`,
  connector_mail_accounts: (n) => `${plural(n, 'réglage de messagerie n’est', 'réglages de messagerie ne sont')} pas repris.`,
  connector_mail_proposals: (n) => `${plural(n, 'proposition de messagerie n’est', 'propositions de messagerie ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
  connector_mail_sends: (n) => `${plural(n, 'message envoyé n’est', 'messages envoyés ne sont')} pas repris.`,
  ui_preferences: (n) => `${plural(n, 'préférence d’affichage n’est', 'préférences d’affichage ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
  ui_team_templates: (n) => `${plural(n, 'modèle de disposition d’équipe n’est', 'modèles de disposition d’équipe ne sont')} pas repris.`,
};

/** Phrase d'un décompte de « ce qui n'est pas repris ». Une clé inconnue, du poste ou non classée donne la phrase générique, sans montrer la clé. */
export function notCarriedText(key: string, count: number): string {
  const known = Object.hasOwn(NOT_CARRIED, key) ? NOT_CARRIED[key] : undefined;
  if (known) return known(count);
  return `${plural(count, 'élément appartient aux autres données propres à ce poste et n’est', 'éléments appartiennent aux autres données propres à ce poste et ne sont')} pas repris.`;
}
