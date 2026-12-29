/** Phrases communes aux écrans des modèles de projet (D-695 à D-697) : ce qui est compté, ce qui n'a pas de place. */
import { plural } from '../../../../core/domain/text';
import type { FromProjectLosses, ProjectTemplateContent, TemplateLosses } from '../../../../core/project-templates';
import type { ProjectCopyProgress, ProjectCopyResult, ProjectCopyStage } from '../project-copy/project-copy-run';
import { leftOutSentences } from '../project-copy/project-copy-messages';

export const FROM_TEMPLATE_ENTRY = 'Partir d’un modèle de projet…';
export const METHOD_GONE = 'La méthode de ce modèle n’est plus proposée dans cet Espace de travail. Ajoutez-la dans « Méthodes », puis revenez ici.';

/** « 12 éléments, 8 enchaînements, 3 rôles ». */
export const contentCounts = (c: Pick<ProjectTemplateContent, 'items' | 'links' | 'roles' | 'runsheets'>): string =>
  [plural(c.items.length, 'élément', 'éléments'), plural(c.links.length, 'enchaînement', 'enchaînements'), plural(c.roles.length, 'rôle', 'rôles'), ...(c.runsheets ? [plural(c.runsheets.length, 'déroulé', 'déroulés')] : [])].join(', ');

const shortList = (titles: readonly string[]): string => `${titles.slice(0, 3).map((t) => `« ${t} »`).join(', ')}${titles.length > 3 ? '…' : ''}`;

/** Ce que la méthode, changée depuis, ne sait plus recevoir. */
export function lossSentences(l: TemplateLosses): string[] {
  const out: string[] = [];
  if (l.items.length > 0) out.push(`${plural(l.items.length, 'élément d’un type retiré', 'éléments de types retirés')} : ${shortList(l.items)}.`);
  if (l.values > 0) out.push(`${plural(l.values, 'réponse sans champ', 'réponses sans champ')}.`);
  if (l.phases > 0) out.push(`${plural(l.phases, 'étape disparue', 'étapes disparues')} : leurs éléments passent dans la première étape.`);
  if (l.links > 0) out.push(`${plural(l.links, 'enchaînement', 'enchaînements')} avec un élément retiré.`);
  if (l.roles > 0) out.push(`${plural(l.roles, 'rôle de la méthode retiré', 'rôles de la méthode retirés')}.`);
  return out;
}

/** Ce qu'un projet contient et que le modèle ne prend pas. */
export function keptOutSentences(l: FromProjectLosses): string[] {
  const out: string[] = [];
  if (l.archived > 0) out.push(`${plural(l.archived, 'carte archivée', 'cartes archivées')} du tableau.`);
  if (l.linksOutside > 0) out.push(`${plural(l.linksOutside, 'enchaînement', 'enchaînements')} avec un élément qui n’est pas pris.`);
  if (l.refsCleared > 0) out.push(`${plural(l.refsCleared, 'lien', 'liens')} vers un élément qui n’est pas pris.`);
  if (l.datesDropped > 0) out.push(`${plural(l.datesDropped, 'date', 'dates')} sans place dans le planning du modèle.`);
  if (l.runsheetsLeft > 0) out.push(`${plural(l.runsheetsLeft, 'déroulé', 'déroulés')} d’un élément qui n’est pas pris.`);
  if (l.factsCleared > 0) out.push(`${plural(l.factsCleared, 'information', 'informations')} sur ce qui est arrivé : accord, paiement, étape faite, remise…`);
  return out;
}

const STEP: Record<ProjectCopyStage, string> = {
  project: 'Création du projet…',
  phases: 'Fins prévues des étapes…',
  labels: 'Étiquettes…',
  items: 'Création des éléments…',
  refs: 'Liens entre les éléments…',
  links: 'Enchaînements…',
  runsheets: 'Déroulés…',
};
export const progressText = (p: ProjectCopyProgress | null): string => (p?.stage === 'items' && p.itemsTotal > 0 ? `Création des éléments : ${p.itemsDone} sur ${p.itemsTotal}` : STEP[p?.stage ?? 'project']);

/** Le bilan d'un projet créé, ou la raison pour laquelle rien n'a été créé. */
export function outcomeSentences(r: ProjectCopyResult): string[] {
  if (r.project === null) return [r.stopped ? 'La création est arrêtée : rien n’a été créé.' : `Le projet n’a pas été créé${r.failure ? ` : ${r.failure.message}` : '.'} Rien n’a été écrit.`];
  return [`Le projet « ${r.project.name} » est créé : ${plural(r.itemsDone, 'élément', 'éléments')}, ${plural(r.linksDone, 'enchaînement', 'enchaînements')}${r.runsheetsDone > 0 ? `, ${plural(r.runsheetsDone, 'déroulé', 'déroulés')}` : ''}.`, ...leftOutSentences(r.peopleLeftOut)];
}
