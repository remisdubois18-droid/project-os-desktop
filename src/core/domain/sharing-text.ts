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
  already_present: { finding: 'Ce projet est déjà sur ce poste. Project OS ne le remplace pas.', advice: `Si vous avez donné ou prêté ce projet, le fichier de retour de l’autre personne le met à jour : ouvrez-le et choisissez « Reprendre ». ${NOTHING_CHANGED}` },
  code_taken: { finding: 'Le code de ce projet est déjà utilisé par un autre projet de cet Espace de travail.', advice: `Changez le code de l’autre projet, puis recommencez. ${NOTHING_CHANGED}` },
  method_conflict: { finding: 'La méthode de ce projet existe déjà ici avec un contenu différent.', advice: `Elle n’est pas remplacée : demandez conseil à la personne qui gère les méthodes. ${NOTHING_CHANGED}` },
  method_unavailable: { finding: 'La méthode de ce projet n’est pas disponible dans votre logiciel.', advice: `Mettez Project OS à jour, puis recommencez. ${NOTHING_CHANGED}` },
  documents_folder_required: {
    finding: 'Ce projet contient des documents.',
    advice: `Choisissez d’abord le dossier partagé de ce poste, puis recommencez. ${NOTHING_CHANGED}`,
  },
  folder_not_set: { finding: 'Aucun dossier partagé n’est choisi sur ce poste.', advice: `Choisissez d’abord le dossier partagé, puis recommencez. ${NOTHING_WRITTEN}` },
  folder_unreachable: {
    finding: 'Le dossier partagé est injoignable : il est déconnecté, déplacé, ou vous n’avez pas le droit d’y écrire.',
    advice: `Rétablissez l’accès au dossier, puis réessayez. ${NOTHING_WRITTEN}`,
  },
  // Relais d'un projet (F3). « Rien n'a été modifié » seulement là où l'essai de l'étape qui le prouve existe.
  clock_ahead: {
    finding: 'Les dates de ce fichier sont dans le futur par rapport à l’horloge de ce poste.',
    advice: `Vérifiez la date et l’heure des deux postes, puis réessayez. ${NOTHING_CHANGED}`,
  },
  motive_required: { finding: 'Ce fichier ne vous est pas adressé : le reprendre, c’est reprendre le projet sans l’accord de la personne qui le tenait.', advice: `Indiquez le motif de la reprise, puis réessayez. ${NOTHING_CHANGED}` },
  motive_invalid: { finding: 'Le motif n’est pas valable : il doit faire de 3 à 500 caractères, sans caractère de contrôle ni code technique.', advice: `Corrigez le motif, puis réessayez. ${NOTHING_CHANGED}` },
  recipient_invalid: { finding: 'Le nom de la personne à qui donner le projet n’est pas valable.', advice: `Écrivez un nom habituel, puis réessayez. ${NOTHING_WRITTEN}` },
  offer_changed: { finding: 'Ce fichier a changé depuis que vous l’avez regardé.', advice: `Regardez-le de nouveau avant de le reprendre. ${NOTHING_CHANGED}` },
  update_unknown: { finding: 'Ce projet n’a pas été donné ni rendu depuis ce poste : ce fichier ne le remplace pas.', advice: 'Gardez votre version. Rien n’a été modifié.' },
  changed_here: { finding: 'Le projet a changé sur ce poste depuis qu’il a été donné.', advice: 'Gardez votre version : le fichier reste dans le dossier partagé. Rien n’a été modifié.' },
  already_current: { finding: 'Ce projet est déjà à jour avec ce fichier.', advice: 'Il n’y a rien à reprendre. Rien n’a été modifié.' },
  history_older: { finding: 'L’historique de ce fichier est plus ancien que celui de ce poste.', advice: 'Gardez votre version. Rien n’a été modifié.' },
  history_diverged: { finding: 'Ce poste et ce fichier ont chacun des modifications que l’autre n’a pas.', advice: 'Gardez votre version : le fichier reste dans le dossier partagé. Rien n’a été modifié.' },
  relay_busy: { finding: 'Ce projet a déjà un don ou un prêt en cours sur ce poste.', advice: `Rendez-le ou reprenez la main d’abord. ${NOTHING_WRITTEN}` },
  holding: { finding: 'Ce projet vous a été prêté.', advice: `Rendez-le d’abord à la personne qui vous l’a prêté. ${NOTHING_WRITTEN}` },
  not_lent: { finding: 'Ce projet ne vous a pas été prêté.', advice: `Il n’y a rien à rendre. ${NOTHING_WRITTEN}` },
  not_given: { finding: 'Ce projet n’a pas de don en cours sur ce poste.', advice: `Il n’y a rien à reprendre ni à prolonger. ${NOTHING_WRITTEN}` },
  date_invalid: { finding: 'La date de fin n’est pas valable : elle doit être un jour réel du calendrier, pas avant aujourd’hui et dans les trois ans.', advice: `Choisissez une autre date, ou laissez vide pour donner définitivement. ${NOTHING_WRITTEN}` },
  already_taken: { finding: 'Vous avez déjà repris ce don sur ce poste.', advice: `Il n’est pas repris une seconde fois. ${NOTHING_CHANGED}` },
  handed_back_update: { finding: 'Ce projet a été rendu depuis ce poste : seul un nouveau prêt ou don de ce projet peut être repris ici.', advice: `Gardez votre copie en lecture. ${NOTHING_CHANGED}` },
  handed_back_give: { finding: 'Ce projet a été rendu depuis ce poste.', advice: `Le donner ou le prêter revient à la personne qui le tient maintenant. ${NOTHING_WRITTEN}` },
  handed_back_redo: { finding: 'Ce projet a changé depuis son rendu.', advice: `Le fichier de retour n’est pas refait. ${NOTHING_WRITTEN}` },
  team_shared: { finding: 'Ce projet est partagé avec votre équipe : il ne se passe pas aussi par un fichier.', advice: `Ouvrez-le à la personne depuis « Équipe », ou arrêtez d’abord le partage. ${NOTHING_WRITTEN}` },
  team_received: { finding: 'Ce projet se partage avec votre équipe.', advice: `Il ne se reçoit pas par un fichier. La page « Équipe » dit si vous y avez accès. ${NOTHING_CHANGED}` },
  in_trash: { finding: 'Ce projet est dans la corbeille de ce poste.', advice: `Restaurez-le d’abord, puis recommencez. ${NOTHING_WRITTEN}` },
  // Signature des fichiers (F1B). Aucune phrase ne reprend un nom ni un repère du fichier.
  unsigned: {
    finding: 'Ce fichier a été fait avant l’arrivée de la signature : Project OS ne peut pas vérifier qui l’a fait.',
    advice: `Demandez à la personne de l’enregistrer de nouveau. ${NOTHING_CHANGED}`,
  },
  signature_invalid: {
    finding: 'La signature de ce fichier est fausse : il a été modifié, ou il n’est pas ce qu’il prétend être.',
    advice: `Ne l’utilisez pas et prévenez la personne qui vous l’a donné. ${NOTHING_CHANGED}`,
  },
  signer_unknown: {
    finding: 'Ce fichier est signé par une personne que ce poste ne connaît pas.',
    advice: `Vérifiez que c’est bien elle, puis cliquez sur « C’est bien cette personne ». ${NOTHING_CHANGED}`,
  },
  signer_retired: {
    finding: 'Ce fichier est signé par une personne que vous avez décidé de ne plus reconnaître.',
    advice: `Il n’est pas utilisé. Si c’est une erreur, reconnaissez-la de nouveau depuis un de ses fichiers. ${NOTHING_CHANGED}`,
  },
  signing_unavailable: {
    finding: 'Le coffre de ce poste n’est pas utilisable : le fichier ne peut pas être signé.',
    advice: `Choisissez un coffre dans Paramètres › Coffre, puis réessayez. ${NOTHING_WRITTEN}`,
  },
  name_invalid: { finding: 'Le nom de la personne n’est pas valable : de 1 à 80 caractères, sans caractère de contrôle ni code technique.', advice: `Corrigez-le, puis recommencez. ${NOTHING_CHANGED}` },
  own_signer: { finding: 'Ce fichier a été fait par ce poste : il est déjà reconnu.', advice: `Il n’y a rien à retirer. ${NOTHING_CHANGED}` },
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
  connector_mail_files: (n) => `${plural(n, 'lien entre un message reçu et un document n’est', 'liens entre un message reçu et un document ne sont')} pas repris.`,
  connector_mail_sends: (n) => `${plural(n, 'message envoyé n’est', 'messages envoyés ne sont')} pas repris.`,
  'station:recordings': (n) => `${plural(n, 'enregistrement sonore n’est', 'enregistrements sonores ne sont')} pas repris.`,
  'station:recording_transcripts': (n) => `${plural(n, 'transcription n’est', 'transcriptions ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
  'station:timesheets_entries': (n) => `${plural(n, 'temps passé n’est', 'temps passés ne sont')} pas repris.`,
  'station:timesheets_remaining': (n) => `${plural(n, 'reste à faire en heures n’est', 'restes à faire en heures ne sont')} pas repris.`,
  'station:resources_assignments': (n) => `${plural(n, 'affectation de personne n’est', 'affectations de personnes ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
  'station:connector_connections': (n) => `${plural(n, 'connexion à un autre outil n’est', 'connexions à d’autres outils ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
  ui_preferences: (n) => `${plural(n, 'préférence d’affichage n’est', 'préférences d’affichage ne sont')} pas reprise${n > 1 ? 's' : ''}.`,
};

/** Phrase d'un décompte de « ce qui n'est pas repris ». Une clé inconnue, du poste ou non classée donne la phrase générique, sans montrer la clé. */
export function notCarriedText(key: string, count: number): string {
  const known = Object.hasOwn(NOT_CARRIED, key) ? NOT_CARRIED[key] : undefined;
  if (known) return known(count);
  return `${plural(count, 'élément appartient aux autres données propres à ce poste et n’est', 'éléments appartiennent aux autres données propres à ce poste et ne sont')} pas repris.`;
}
