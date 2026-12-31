/**
 * Signal unique « modifiable » d'un projet pour l'écran (F3D, UC-42 partiel ; C5) : le statut ne suffit plus, car une copie
 * **rendue** (D-132 (4)) reste « active » mais ne se modifie plus. Noyau pur : le service remplit `handedBack` et `teamRights` (une fois par
 * appel de `projects.list` / `projects.get`), l'écran ne lit rien de plus. On n'ajoute **pas** « pas supprimé » : le cas supprimé
 * est traité à part (A5).
 *
 * Projet partagé avec une équipe (D-535) : l'écran dit la rubrique de ses gestes (`'budget'`…). Sans rubrique : la personne peut-elle modifier
 * quelque chose dans ce projet ?
 */
import type { MethodDefinition } from '../contracts/method';
import type { ClosedProject, Project, ProjectTeamRights } from '../contracts/entities';
import { TEAM_RUBRIC_LABELS, TEAM_RUBRICS, teamRightAtLeast, type TeamCellRight, type TeamRubric } from '../team/profiles';
import { refusalMessage } from '../team/rights/judge';
import { ELEMENT_RUBRICS, rubricOfTraits } from '../team/rights/rubrics';
import { formatDateFr, toIsoDate } from './dates';
import { handedBackBannerText } from './relay-text';

type TeamInput = { teamRights?: ProjectTeamRights | undefined };
type WritableInput = Pick<Project, 'status'> & { copy?: true | undefined; handedBack?: Project['handedBack'] | undefined } & TeamInput;

/**
 * Projet montré par la fenêtre « à côté » (D-1393) : tout s'y lit, rien ne s'y change, quels que soient les droits de la personne. Un projet déjà fermé à cet
 * ordinateur garde sa raison, mais sa copie ne se retire pas d'ici.
 */
export const shownBeside = <P extends TeamInput>(project: P): P => ({
  ...project,
  teamRights: {
    owner: false,
    rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read'])) as ProjectTeamRights['rights'],
    closed: project.teamRights?.closed ? { ...project.teamRights.closed, removable: false } : { why: 'beside', at: null, removable: false, ...(project.teamRights ? { shared: true } : {}) },
  },
});
export const isBeside = (project: TeamInput): boolean => project.teamRights?.closed?.why === 'beside';

export const writesSomething = (team: ProjectTeamRights): boolean => team.owner || TEAM_RUBRICS.some((r) => team.rights[r] !== 'read');

/** Vrai si la personne a ce droit sur cette rubrique ; toujours vrai pour un projet non partagé. Ne regarde pas l'état du projet. */
export function hasTeamRight(project: TeamInput, rubric?: TeamRubric, right: TeamCellRight = 'edit'): boolean {
  const team = project.teamRights;
  if (!team) return true;
  return rubric === undefined ? writesSomething(team) : team.owner || teamRightAtLeast(team.rights[rubric], right);
}

/** Vrai si les gestes d'écriture du projet sont offerts : statut actif, pas une copie partielle, pas une copie rendue, droit d'équipe suffisant. */
export function projectWritable(project: WritableInput, rubric?: TeamRubric, right: TeamCellRight = 'edit'): boolean {
  return project.status === 'active' && project.copy !== true && project.handedBack === undefined && hasTeamRight(project, rubric, right);
}

/** Projet partagé avec une équipe : le service remplit `teamRights` pour lui seul. */
export const isShared = (project: TeamInput): boolean => project.teamRights !== undefined && (!isBeside(project) || project.teamRights.closed?.shared === true);

/** Gestes du projet entier (clôturer, archiver, supprimer, changer de méthode) : au responsable, dans un projet partagé. */
export const ownsProject = (project: TeamInput): boolean => project.teamRights === undefined || project.teamRights.owner;

const KEPT = 'Vous gardez ce que vous avez reçu, en lecture.';
/** Projet qui ne s'échange plus avec cet ordinateur (D-548). */
export function closedNote({ why, at }: ClosedProject): string {
  const since = at === null ? '' : ` depuis le ${formatDateFr(toIsoDate(new Date(at)))}`;
  switch (why) {
    case 'access':
      return `Ce projet ne vous est plus ouvert${since}. ${KEPT}`;
    case 'left':
      return `Vous ne faites plus partie de l’équipe${since}. ${KEPT}`;
    case 'device':
      return `Cet ordinateur ne fait plus partie de l’équipe${since}. Le projet s’y consulte seulement. Pour le modifier, ouvrez-le sur votre autre ordinateur.`;
    case 'waiting':
      return `L’équipe attend la réponse d’un administrateur pour cet ordinateur. ${KEPT}`;
    case 'beside':
      return 'Cette fenêtre montre le projet en lecture. Pour le modifier, ouvrez-le dans la fenêtre principale.';
  }
}

/** Pourquoi un geste est refusé dans un projet partagé ; `null` : il est permis, ou le projet n'est pas partagé. */
export function teamRightNote(project: TeamInput, rubric?: TeamRubric, right: TeamCellRight = 'edit'): string | null {
  if (hasTeamRight(project, rubric, right)) return null;
  if (project.teamRights?.closed) return closedNote(project.teamRights.closed);
  return refusalMessage(rubric === undefined || !writesSomething(project.teamRights!) ? { code: 'readOnly' } : { code: 'right', missing: [{ rubric, right }] });
}

export const ownerNote = (project: TeamInput): string | null => (ownsProject(project) ? null : project.teamRights?.closed ? closedNote(project.teamRights.closed) : refusalMessage({ code: 'owner' }));

/** En tête d'une rubrique ou d'une fiche qui se lit seulement : personne n'a fait de geste, la phrase dit donc l'état, et comment en sortir. */
export function teamReadNote(project: TeamInput, rubric?: TeamRubric): string | null {
  if (hasTeamRight(project, rubric)) return null;
  if (project.teamRights?.closed) return closedNote(project.teamRights.closed);
  const whole = rubric === undefined || !writesSomething(project.teamRights!);
  return `${whole ? 'Ce projet est en lecture pour vous.' : `La partie « ${TEAM_RUBRIC_LABELS[rubric]} » est en lecture pour vous.`} Pour ${whole ? 'le' : 'la'} modifier, demandez à la personne responsable du projet.`;
}

/** Rubrique d'un type d'élément ; un type que la méthode ne connaît plus n'en a pas. */
export function rubricOfType(def: Pick<MethodDefinition, 'objectTypes'>, typeKey: string): TeamRubric | null {
  const type = def.objectTypes.find((t) => t.key === typeKey);
  return type ? rubricOfTraits(type.traits) : null;
}

/** Droit sur un élément d'après son type. Un type inconnu demande toutes les rubriques d'éléments, comme le jugement des lots. */
export function hasItemRight(project: TeamInput, def: Pick<MethodDefinition, 'objectTypes'>, typeKey: string, right: TeamCellRight = 'edit'): boolean {
  if (!project.teamRights) return true;
  const rubric = rubricOfType(def, typeKey);
  return rubric ? hasTeamRight(project, rubric, right) : ELEMENT_RUBRICS.every((r) => hasTeamRight(project, r, right));
}

/** Lier deux éléments : le droit sur les deux ; avec une réunion, sur l'un des deux (même règle que le jugement des lots). */
export function canLinkTypes(project: TeamInput, def: Pick<MethodDefinition, 'objectTypes'>, one: string, other: string): boolean {
  const may = [one, other].map((typeKey) => hasItemRight(project, def, typeKey));
  return [one, other].some((typeKey) => rubricOfType(def, typeKey) === 'reunions') ? may.includes(true) : !may.includes(false);
}

export function itemRightNote(project: TeamInput, def: Pick<MethodDefinition, 'objectTypes'>, typeKey: string, right: TeamCellRight = 'edit'): string | null {
  if (hasItemRight(project, def, typeKey, right)) return null;
  const rubric = rubricOfType(def, typeKey) ?? ELEMENT_RUBRICS.find((r) => !hasTeamRight(project, r, right))!;
  return teamRightNote(project, rubric, right);
}

/** Pourquoi la personne ne peut pas commenter cet élément ; `null` : elle le peut. La Lecture suffit, tant que le projet lui est ouvert. */
export const commentNote = (project: TeamInput, def: Pick<MethodDefinition, 'objectTypes'>, typeKey?: string): string | null =>
  project.teamRights?.comments ? null : typeKey === undefined ? teamRightNote(project) : itemRightNote(project, def, typeKey);

/** Phrase de la copie rendue (sans pronom) ou du droit d'équipe qui manque, `null` pour tout autre projet. */
export function readOnlyNote(project: Pick<Project, 'status'> & { handedBack?: Project['handedBack'] | undefined } & TeamInput, rubric?: TeamRubric): string | null {
  if (project.handedBack !== undefined) return handedBackBannerText({ counterpartName: project.handedBack.to ?? 'une autre personne', handedBackAt: project.handedBack.at });
  return project.status === 'active' ? teamRightNote(project, rubric) : null;
}

/**
 * Phrase de la fiche d'un élément ouverte en consultation (audit du 2026-12-16, FUN-N28) : pourquoi rien ne s'y modifie et comment
 * reprendre la main ; `null` pour un projet modifiable.
 */
export function projectReadOnlyReason(project: WritableInput, rubric?: TeamRubric): string | null {
  if (projectWritable(project, rubric)) return null;
  const note = project.handedBack === undefined && project.status === 'active' ? teamReadNote(project, rubric) : readOnlyNote(project, rubric);
  if (note) return note;
  // Rouvrir ou sortir des archives est réservé au responsable d'un projet partagé.
  if (!ownsProject(project) && project.status !== 'active') return `Ce projet est ${project.status === 'closed' ? 'clôturé' : 'archivé'} : il se lit, mais ne se modifie plus. Pour le rouvrir, demandez à la personne responsable du projet.`;
  if (project.status === 'closed') return 'Ce projet est clôturé : il est consultable mais plus modifiable. Pour le modifier, rouvrez-le depuis sa « Fiche projet » (« Rouvrir le projet… »).';
  if (project.status === 'archived') return 'Ce projet est archivé : il est consultable mais plus modifiable. Sortez-le des archives puis rouvrez-le depuis sa « Fiche projet » pour le modifier.';
  return 'Ce projet est en lecture : il est consultable mais plus modifiable.';
}

/** La rubrique qui manque pour modifier un élément de ce type. */
export const readRubric = (project: TeamInput, def: Pick<MethodDefinition, 'objectTypes'>, typeKey: string): TeamRubric => rubricOfType(def, typeKey) ?? ELEMENT_RUBRICS.find((r) => !hasTeamRight(project, r))!;

/** Un nom de personne peut être écrit dans n'importe quelle rubrique, sauf les temps. */
export const everyRubricWritable = (project: TeamInput): boolean => ELEMENT_RUBRICS.every((r) => hasTeamRight(project, r));

type DefTypes = Pick<MethodDefinition, 'objectTypes'>;

/** Gestes d'écriture offerts sur un élément de ce type. */
export const itemWritable = (project: WritableInput, def: DefTypes, typeKey: string, right: TeamCellRight = 'edit'): boolean => projectWritable(project) && hasItemRight(project, def, typeKey, right);

/** Un écran qui mêle plusieurs types : offert dès que la personne peut en modifier un ; un geste sur un autre type est refusé avec sa raison. */
export const typesWritable = (project: WritableInput, def: DefTypes, typeKeys: Iterable<string>, right: TeamCellRight = 'edit'): boolean =>
  projectWritable(project) && (project.teamRights === undefined || [...typeKeys].some((key) => hasItemRight(project, def, key, right)));

/** Un geste qui peut toucher n'importe quel élément (import, planning entier). */
export const everyTypeWritable = (project: WritableInput): boolean => projectWritable(project) && everyRubricWritable(project);

/** Pourquoi la fiche d'un élément s'ouvre en consultation ; `null` : elle se modifie. */
export const itemReadOnlyReason = (project: WritableInput, def: DefTypes, typeKey: string): string | null => projectReadOnlyReason(project) ?? (hasItemRight(project, def, typeKey) ? null : teamReadNote(project, readRubric(project, def, typeKey)));
