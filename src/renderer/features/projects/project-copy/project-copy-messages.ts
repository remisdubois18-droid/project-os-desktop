/**
 * Textes de « Dupliquer un projet… » (BAO-18, étape B ; UC-04, UC-05) : une seule source, en mots simples (« dupliquer », « élément », « statut »,
 * « étape »). Ce qui est dit avant le clic est vrai (comparé au comportement par `bao18-duplication-api` et `bao18-duplication-ecrans`). Un nom cité
 * est coupé par une fonction idempotente (`cutName`).
 */
import { cutName } from '../../../../core/domain/board-copy';
import { PROJECT_COPY_ITEMS_MAX, PROJECT_COPY_SHIFT_MAX, type PlanSkipped } from '../../../../core/domain/project-copy';
import type { ProjectCopyResult, ProjectCopyStage } from './project-copy-run';
import { plural } from '../../../../core/domain/text';

export const PROJECT_COPY_ENTRY = 'Dupliquer un projet…';
export const PROJECT_COPY_TITLE = 'Dupliquer un projet';
export const PROJECT_COPY_SOURCE = 'Projet à dupliquer';
export const PROJECT_COPY_SOURCE_NONE = 'Aucun projet ne peut être dupliqué ici.';
export const PROJECT_COPY_PICK = 'Choisissez le projet à dupliquer.';
export const PROJECT_COPY_MODEL_HELP = 'Un projet clos ou archivé sert de modèle : choisissez-le dans la liste, il se duplique comme les autres.';
export const PROJECT_COPY_NAME = 'Nom du projet neuf';
export const PROJECT_COPY_NAME_REQUIRED = 'Donnez un nom au projet neuf.';
export const PROJECT_COPY_NAME_TOO_LONG = 'Ce nom est trop long : 200 signes au plus.';
export const PROJECT_COPY_TYPES = 'Éléments à dupliquer';
export const PROJECT_COPY_TYPES_HELP = `Chaque élément part au statut de départ de la méthode. ${PROJECT_COPY_ITEMS_MAX} éléments au plus.`;
/** Types décochés au départ (D-1222). */
export const projectCopyLeft = (labels: readonly string[]): string =>
  `${labels.map((l) => `« ${l} »`).join(' et ')} : décoché au départ. Une facture a été reçue pour le projet d’origine ; dupliquée, elle serait à payer une seconde fois.`;
export const PROJECT_COPY_NO_TYPE = 'Cette méthode n’a aucun type d’élément à dupliquer : seules la fiche et les étapes le seront.';
export const PROJECT_COPY_DATES = 'Dates';
export const PROJECT_COPY_DATES_KEEP = 'Garder les dates';
export const PROJECT_COPY_DATES_SHIFT = 'Décaler les dates de';
export const PROJECT_COPY_DATES_DAYS = 'jours du calendrier';
export const PROJECT_COPY_DATES_START = 'Faire commencer le projet le';
export const PROJECT_COPY_DATES_CLEAR = 'Vider les dates';
export const PROJECT_COPY_DATES_HELP = `Le choix s’applique aux dates des éléments, à leurs contraintes de date et dates limites, aux échéances des cases et aux fins prévues des étapes. La fiche du projet garde ses dates. Avec une date de début, la première date du planning tombe ce jour-là et les autres suivent ; un jour de travail reste un jour de travail. Le décalage compte les jours du calendrier (de −${PROJECT_COPY_SHIFT_MAX} à ${PROJECT_COPY_SHIFT_MAX}), pas les jours de travail. Une date obligatoire n’est jamais vidée.`;
export const PROJECT_COPY_SUBMIT = 'Dupliquer';
export const PROJECT_COPY_CANCEL = 'Annuler';
export const PROJECT_COPY_STOP = 'Arrêter';
export const PROJECT_COPY_CLOSE = 'Fermer';
export const PROJECT_COPY_OPEN = 'Ouvrir le projet';
export const PROJECT_COPY_LOADING = 'Lecture du projet…';

/** Ce qui est copié, dit avant le clic. */
export const PROJECT_COPY_COPIED: readonly string[] = [
  'La même méthode, dans la même version ; la fiche du projet et sa description (sans le code).',
  'Les éléments des types cochés : titre, informations saisies, étape, étiquettes et couleur de couverture.',
  'Les listes à cocher : cases décochées, avec leur responsable et leur échéance.',
  'Les lignes de budget et les documents sont des éléments : leur fiche se duplique si leur type est coché, avec le montant prévu.',
  'Les étiquettes posées sur un élément dupliqué ; les autres étiquettes du projet ne sont pas recréées.',
  'Les contraintes de date et les dates limites des éléments. « Le plus tard possible » est gardé, même si vous videz les dates.',
  'Le rangement des éléments (parent) et les dépendances entre eux, avec leur type et leur décalage.',
  'Les fins prévues des étapes, et les jours de travail propres au projet.',
  'Les déroulés heure par heure, avec leurs étapes, leurs responsables et leurs horaires prévus. Un déroulé garde toujours une date.',
];

/** Ce qui n'est jamais copié, dit avant le clic. */
export const PROJECT_COPY_NEVER: readonly string[] = [
  'Les statuts et l’avancement réel : chaque élément part au statut de départ.',
  'Ce qui est arrivé : accords donnés, motifs des décisions, résultats de tests, bilans, constats, paiements, montants engagés et payés, étapes de déploiement faites, numéros de série et remises de matériel, réserves levées, formations suivies.',
  'Les livraisons reçues et leurs lignes.',
  'L’historique, les commentaires, les pièces jointes et les couvertures tirées d’une image.',
  'Les fichiers des documents, leurs versions, leurs dossiers et leurs visas.',
  'Les réservations de matériel et de salles, les heures réelles et les décisions des déroulés.',
  'Les réunions, les décisions de jalon, les références (lignes de base) et les variantes du planning, les points d’avancement, les sondages et les formulaires.',
  'Les temps passés, les affectations de personnes et les personnes qui tiennent les rôles du projet.',
  'Les automatismes, les règles, les boutons, les répétitions et les rappels.',
  'Les tableaux ajoutés au projet, les modèles de carte et les vues enregistrées.',
  'Les réglages du tableau (colonnes, couleurs, consignes, limites) : le projet neuf a les colonnes de départ.',
  'Les dépendances vers un autre projet et les liens d’un autre genre.',
  'Les cartes archivées du tableau.',
];

/** La copie passe par le lot de l'écran (D-314) : jamais un projet à moitié fait. */
export const PROJECT_COPY_ALL_OR_NOTHING = 'Tout ou rien : si la duplication s’arrête avant la fin, rien n’est créé. Le projet d’origine n’est jamais modifié.';

export const PROJECT_COPY_STEP: Record<ProjectCopyStage, string> = {
  project: 'Duplication en cours : création du projet',
  phases: 'Duplication en cours : fins prévues des étapes',
  labels: 'Duplication en cours : étiquettes',
  items: 'Duplication en cours : éléments',
  refs: 'Duplication en cours : informations qui renvoient à un autre élément',
  links: 'Duplication en cours : dépendances',
  runsheets: 'Duplication en cours : déroulés',
  meetings: 'Réunions…',
  flows: 'Automatismes…',
};
export const projectCopyProgress = (done: number, total: number): string => `Duplication en cours : ${done} éléments sur ${total}`;

/** Ce qui n'a pas été copié par règle ou par choix (une phrase par cas non nul). */
export function skippedSentences(s: PlanSkipped): string[] {
  const out: string[] = [];
  if (s.notChosen > 0) out.push(`${plural(s.notChosen, 'élément d’un type non coché (ou réunion) n’est', 'éléments de types non cochés (ou réunions) ne sont')} pas dupliqué${s.notChosen > 1 ? 's' : ''}.`);
  if (s.archived > 0) out.push(`${plural(s.archived, 'carte archivée du tableau n’est', 'cartes archivées du tableau ne sont')} pas dupliquée${s.archived > 1 ? 's' : ''}.`);
  if (s.parentsAtRoot > 0) out.push(`${plural(s.parentsAtRoot, 'élément est rangé', 'éléments sont rangés')} à la racine : leur parent n’est pas dupliqué.`);
  if (s.refsCleared > 0) out.push(`${plural(s.refsCleared, 'information qui renvoyait', 'informations qui renvoyaient')} à un élément non dupliqué ${s.refsCleared > 1 ? 'sont vidées' : 'est vidée'}.`);
  if (s.projectRefsCleared > 0) out.push(`${plural(s.projectRefsCleared, 'information de la fiche qui renvoyait', 'informations de la fiche qui renvoyaient')} à un élément du projet d’origine ${s.projectRefsCleared > 1 ? 'sont vidées' : 'est vidée'}.`);
  if (s.requiredDatesKept > 0) out.push(`${plural(s.requiredDatesKept, 'date obligatoire est gardée', 'dates obligatoires sont gardées')} : elle${s.requiredDatesKept > 1 ? 's' : ''} ne se vide${s.requiredDatesKept > 1 ? 'nt' : ''} pas.`);
  if (s.factsCleared > 0) out.push(`${plural(s.factsCleared, 'information qui disait ce qui est arrivé (accord, paiement, étape faite…) est laissée vide', 'informations qui disaient ce qui est arrivé (accord, paiement, étape faite…) sont laissées vides')}.`);
  if (s.factsKept > 0) out.push(`${plural(s.factsKept, 'information obligatoire est gardée alors qu’elle dit ce qui est arrivé : vérifiez-la', 'informations obligatoires sont gardées alors qu’elles disent ce qui est arrivé : vérifiez-les')}.`);
  if (s.runsheetsLeft > 0) out.push(`${plural(s.runsheetsLeft, 'déroulé d’un élément non dupliqué n’est', 'déroulés d’éléments non dupliqués ne sont')} pas repris.`);
  if (s.linksOutside > 0) out.push(`${plural(s.linksOutside, 'dépendance vers un autre projet ou un élément non dupliqué n’est', 'dépendances vers un autre projet ou un élément non dupliqué ne sont')} pas reprise${s.linksOutside > 1 ? 's' : ''}.`);
  if (s.labelsUnused > 0) out.push(`${plural(s.labelsUnused, 'étiquette posée sur aucun élément dupliqué n’est', 'étiquettes posées sur aucun élément dupliqué ne sont')} pas recréée${s.labelsUnused > 1 ? 's' : ''}.`);
  if (s.linksOtherKind > 0) out.push(`${plural(s.linksOtherKind, 'lien d’un autre genre qu’une dépendance n’est', 'liens d’un autre genre qu’une dépendance ne sont')} pas repris.`);
  return out;
}

/** Noms laissés vides, avec l'endroit où les choisir (trois endroits cités au plus ; un même endroit n'est cité qu'une fois). */
export function leftOutSentences(people: ProjectCopyResult['peopleLeftOut']): string[] {
  if (people.length === 0) return [];
  const where = [...new Set(people.map((p) => `« ${cutName(p.name, 60)} » (${p.on === null ? 'fiche du projet' : `« ${cutName(p.on, 60)} »`})`))];
  const more = where.length > 3 ? `, et ${plural(where.length - 3, 'autre endroit', 'autres endroits')}` : '';
  return [
    `${plural(people.length, 'nom de personne n’est pas repris : il ressemble', 'noms de personnes ne sont pas repris : ils ressemblent')} à un autre nom de votre liste des personnes.`,
    `À choisir vous-même : ${where.slice(0, 3).join(', ')}${more}.`,
  ];
}

/** Vers un projet partagé où la personne n'écrit pas les déroulés ; vide : rien à dire. */
export const runsheetsRefusedText = (n: number): string => (n > 0 ? `${plural(n, 'déroulé n’a pas suivi', 'déroulés n’ont pas suivi')} : dans l’autre projet, vous ne pouvez pas écrire les déroulés.` : '');

export const WORKDAYS_UNREAD = 'Les jours de travail propres au projet d’origine ne se lisent pas : le nouveau projet suit ceux de l’équipe.';

/** Phrase finale : dit exactement ce qui est fait et ce qui ne l'est pas. */
export function projectCopyOutcome(r: ProjectCopyResult, name: string): string {
  const shown = cutName(r.project?.name ?? name, 60);
  if (r.project === null && r.rolledBack && r.stopped) return 'La duplication est arrêtée : rien n’a été créé. Le projet d’origine n’a pas changé.';
  if (r.project === null) return `Le projet n’a pas été créé${r.failure ? ` : ${r.failure.message}` : '.'} Rien n’a été écrit.`;
  const skipped = [...(r.workdaysUnread ? [WORKDAYS_UNREAD] : []), ...leftOutSentences(r.peopleLeftOut), ...skippedSentences(r.skipped)];
  const tail = skipped.length > 0 ? ` ${skipped.join(' ')}` : '';
  if (r.complete) {
    const imposed = r.schedulingDone > 0 ? ` (dont ${r.schedulingDone} avec une contrainte de date ou une date limite)` : '';
    const parts = [`${plural(r.itemsDone, 'élément', 'éléments')}${imposed}`, plural(r.linksDone, 'dépendance', 'dépendances'), plural(r.phasesDone, 'fin d’étape prévue', 'fins d’étape prévues'), ...(r.runsheetsDone > 0 ? [plural(r.runsheetsDone, 'déroulé', 'déroulés')] : [])];
    return `Le projet « ${shown} » est créé : ${parts.join(', ')}.${tail}`;
  }
  const why = r.failure ? ` ${r.failure.message}` : '';
  const stopped = r.stopped ? 'La duplication est arrêtée' : 'La duplication n’est pas finie';
  return `${stopped} : ${r.itemsDone} éléments sur ${r.itemsTotal} sont faits, ${r.linksDone} dépendances sur ${r.linksTotal}.${why} Le projet « ${shown} » existe en partie : ouvrez-le pour le compléter ou le supprimer. Le projet d’origine n’a pas changé.`;
}
