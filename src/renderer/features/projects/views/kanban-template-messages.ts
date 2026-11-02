/**
 * Phrases des modèles de carte (T5b, UC-16, UC-37) : français clair, sans jargon ; chaque promesse est vraie (essai de textes). « Modèle »
 * est toujours « modèle de carte » (le glossaire réserve « modèle » aux modèles de documents et d'interface) ; le mot « copie » ne
 * désigne jamais une carte. Un nom de colonne, d'étiquette ou un titre cité l'est en entier (ou par `cutColumnName`, idempotent).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { plural } from '../../../../core/domain/text';

// ---- Entrées de menu
export const TEMPLATES_ENTRY = 'Modèles de carte…';
export const FROM_TEMPLATE_ENTRY = 'Ajouter une carte depuis un modèle…';

// ---- Ce que garde un modèle (phrase de la fiche, exacte)
export const TEMPLATE_HELP =
  'Un modèle de carte garde le titre, les champs saisis, les étiquettes (par leur nom) et les cases de la liste à cocher d’une carte, à la suite dans une seule liste « Liste à cocher » (les titres des listes ne sont pas gardés). Il appartient à ce projet et suit le fichier du projet. Une étiquette renommée ou retirée n’est pas posée.';
export const TEMPLATE_NO_EDIT = 'Un modèle de carte ne se modifie pas : enregistrez-en un nouveau, puis archivez l’ancien.';

// ---- Enregistrer depuis la fiche
export const SAVE_BUTTON = 'Garder comme modèle de carte';
export const SAVE_TITLE = 'Garder comme modèle de carte';
export const SAVE_FIELD = 'Nom du modèle (titre de la future carte)';
export const SAVE_CONFIRM = 'Enregistrer';
export const SAVE_CANCEL = 'Annuler';
export const SAVE_BUSY = 'Enregistrement…';
export const SAVE_DONE = 'Modèle de carte enregistré.';
export const saveFailed = (reason: string): string => `Le modèle de carte n’a pas été enregistré (${reason}).`;
export const SAVE_TOO_LONG = 'Le titre d’un modèle tient en 500 signes au plus.';
export const SAVE_EMPTY = 'Le nom du modèle est obligatoire.';
export const SAVE_SAVE_FIRST = 'Le modèle de carte reprend lui aussi l’état enregistré.';
export const SAVE_LABELS_UNREAD = 'Les étiquettes de la carte n’ont pas été reprises : vous ne pouvez pas les lire.';
export const SAVE_ENTRIES_UNREAD = 'La liste à cocher de la carte n’a pas été reprise : vous ne pouvez pas la lire.';

// ---- Fenêtre « Modèles de carte… »
export const TEMPLATES_TITLE = 'Modèles de carte';
export const TEMPLATES_ACTIVE = 'Modèles';
export const TEMPLATES_ARCHIVED = 'Modèles archivés';
export const TEMPLATES_NONE = 'Aucun modèle de carte. Ouvrez une carte, puis « Garder comme modèle de carte » dans la section « Réutiliser cette carte ».';
export const TEMPLATES_ARCHIVED_NONE = 'Aucun modèle archivé.';
export const TEMPLATES_LOADING = 'Chargement des modèles…';
export const TEMPLATES_FAILED = 'Les modèles de carte n’ont pas pu être chargés. Fermez la fenêtre et recommencez.';
export const TEMPLATES_READ_ONLY = 'Ce projet est en lecture seule : les modèles de carte ne se changent pas.';
export const TEMPLATES_CLOSE = 'Fermer';
export const TEMPLATE_ARCHIVE = 'Archiver';
export const TEMPLATE_RESTORE = 'Restaurer';
export const TEMPLATE_UNUSABLE = 'Modèle illisible : il ne peut pas servir. Enregistrez-le de nouveau depuis une carte, puis archivez celui-ci.';
export const templateArchiveName = (title: string): string => `Archiver le modèle de carte « ${title} »`;
export const templateRestoreName = (title: string): string => `Restaurer le modèle de carte « ${title} »`;
export const templateArchived = (title: string): string => `Modèle de carte « ${title} » archivé.`;
export const templateRestored = (title: string): string => `Modèle de carte « ${title} » restauré.`;
export const templateChangeFailed = (reason: string): string => `Le modèle de carte n’a pas été changé (${reason}).`;
export const templateSummary = (typeLabel: string, entries: number, labels: number): string => {
  const parts = [typeLabel];
  if (entries > 0) parts.push(plural(entries, 'case', 'cases'));
  if (labels > 0) parts.push(plural(labels, 'étiquette', 'étiquettes'));
  return parts.join(' · ');
};

// ---- Fenêtre « Ajouter une carte depuis un modèle… »
export const fromTemplateTitle = (column: string): string => `Ajouter une carte depuis un modèle dans « ${cutColumnName(column)} »`;
export const FROM_TEMPLATE_CHOOSE = 'Modèle de carte';
export const FROM_TEMPLATE_TITLE_FIELD = 'Titre de la carte';
export const FROM_TEMPLATE_CREATE = 'Créer la carte';
export const FROM_TEMPLATE_CANCEL = 'Annuler';
export const FROM_TEMPLATE_BUSY = 'Création…';
export const FROM_TEMPLATE_CLOSE = 'Fermer';
export const FROM_TEMPLATE_NONE = 'Aucun modèle de carte ne peut servir dans ce tableau.';
export const FROM_TEMPLATE_BOTTOM = 'La carte arrive en bas de la colonne. Les dates et les champs du modèle sont repris : changez-les dans la fiche si besoin.';
export const FROM_TEMPLATE_STEPS = 'La nouvelle carte commence à l’étape de départ.';
export const FROM_TEMPLATE_EMPTY_TITLE = 'Le titre de la carte est obligatoire.';
export const fromTemplateLimit = (column: string, counted: number, limit: number): string =>
  `La colonne « ${cutColumnName(column)} » compte ${plural(counted, 'carte', 'cartes')} sur ${limit} : y ajouter une carte dépasse sa limite. Vous pouvez la créer quand même.`;
export const fromTemplateDone = (ref: string): string => `Carte créée : ${ref}.`;
export const fromTemplateMissingLabels = (names: readonly string[]): string => `${names.length > 1 ? 'Ces étiquettes n’existent plus et n’ont pas été posées' : 'Cette étiquette n’existe plus et n’a pas été posée'} : ${names.map((n) => `« ${n} »`).join(', ')}.`;
export const fromTemplateLabelsDenied = 'Les étiquettes du modèle n’ont pas été posées : vous ne pouvez pas les lire ou les poser.';
export const fromTemplateEntriesFailed = (done: number, total: number, reason: string): string => `${plural(done, 'case ajoutée', 'cases ajoutées')} sur ${total} (${reason}). La carte existe ; les cases suivantes ne sont pas ajoutées.`;
export const fromTemplatePlaceFailed = (column: string, reason: string): string => `La carte est créée, mais elle est restée dans la première colonne : elle n’a pas pu être rangée dans « ${cutColumnName(column)} » (${reason}).`;
export const fromTemplateFailed = (reason: string): string => `La carte n’a pas été créée (${reason}).`;
export const fromTemplateHidden = (ref: string): string => `${ref} a été créée, mais le filtre la masque.`;
