/**
 * Dupliquer un projet géré par une méthode (BAO-18, étape B ; UC-04, UC-05 ; UC-36 et UC-42 en contrainte) : **règles pures**, sans accès à la base
 * ni à l'écran, sans jour courant. D'après ce que l'écran a lu du projet source (fiche, étapes, éléments, étiquettes, listes à cocher, liens), le
 * **plan** de la copie, vérifié en entier **avant toute écriture** : au-delà de la borne, ou si un élément ne peut pas être rangé (parent en
 * boucle, type inconnu), rien n'est créé.
 *
 * Ce que l'on copie d'un élément est la recette de T5 (`copyRecipe`, `card-copy.ts`) : titre, champs saisis (ni calculés ni vides), noms des
 * étiquettes, listes à cocher décochées. Seules les étiquettes posées sur un élément copié sont recréées. Ici seulement : les dates (gardées, décalées de N jours du calendrier ou vidées), dont la contrainte
 * de date et la date limite (D-555), le responsable et l'échéance de chaque case, la couverture d'une couleur (D-552), l'étape de rattachement et le document attendu repris, le parent (BAO-2) et les champs `reference` réécrits vers l'élément **copié**, les dépendances internes avec leur
 * type et leur décalage (GANTT-LIENS). Un document et une ligne de budget sont des éléments : leur fiche se copie, jamais les fichiers, les versions, les réserves ni les
 * virements. Un déroulé heure par heure se copie avec ses étapes, sans aucune heure réelle (D-861). Jamais copiés : ce que dit `PROJECT_COPY_NEVER` (`project-copy-messages.ts`), dont les statuts (chaque élément part au statut de départ), l'historique,
 * les pièces jointes, les réunions, les cartes archivées du tableau (écartées comme en T9) et le code du projet.
 *
 * Le projet copié reste une suite d'opérations existantes (`project-copy/project-copy-run.ts`) : aucune méthode de copie n'existe côté serveur.
 */
import type { FieldValues, Link, PhaseState } from '../contracts/entities';
import type { FieldDef, ObjectTypeDef } from '../contracts/method';
import { copyBoardName, isFreeBoardProject } from './board-copy';
import { copyRecipe, type DetailedCopyList } from './card-copy';
import { dueKeyOf, startKeyOf } from './automation-dates';
import { dependentIssues, isRequiredNow } from './field-rules';
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { sheetDate } from './project-target';
import { compareItemsByRank } from './rank';
import { checkScheduling, hasScheduling, redateScheduling, type TaskScheduling } from './task-constraint';
import { isLinkField, linkedIds } from './link-fields';
import { localDay } from '../reminders/personal';
import { onDay } from '../runsheets/follow';
import type { RunsheetStep } from '../runsheets/model';
import { withoutHappened } from './happened-fields';

/** Borne [H] : éléments copiés d'un projet (la copie d'un tableau libre, T9, en garde 200). */
export const PROJECT_COPY_ITEMS_MAX = 500;
/** Borne du décalage des dates : dix ans, dans un sens ou dans l'autre (garde de faute de frappe). */
export const PROJECT_COPY_SHIFT_MAX = 3650;
/** Genre de lien copié : la dépendance (« dépend de ») ; les autres genres ne se copient pas (dits au bilan). */
export const COPIED_LINK_KIND = 'depends_on';

/** Nom proposé pour la copie : « Copie de X », 200 signes au plus (le même que la copie d'un tableau, T9). */
export const copyProjectName = copyBoardName;

/* ------------------------------------------------------------------------------------------------------ Source refusée */

export const SOURCE_PARTIAL_COPY = 'Ce projet est une copie partielle reçue du point : son contenu est incomplet, il ne se duplique pas.';
export const SOURCE_HANDED_BACK = 'Vous avez rendu ce projet : il ne vous appartient plus, il ne se duplique pas.';
export const SOURCE_LENT_HERE = 'Ce projet vous est prêté : son contenu n’est que prêté, il ne se duplique pas. Il pourra l’être par la personne qui l’a prêté.';
export const SOURCE_DELETED = 'Ce projet est supprimé : restaurez-le pour le dupliquer.';
export const SOURCE_FREE_BOARD = 'Ce projet est un tableau libre : ouvrez-le et choisissez « Copier le tableau » dans le menu du tableau.';
export const SOURCE_DEPRECATED = (version: string): string => `La version ${version} de la méthode de ce projet est archivée : un projet neuf ne peut pas l’utiliser, la duplication est impossible.`;

export interface SourceProjectFacts {
  copy?: true | undefined;
  handedBack?: unknown;
  deletedAt?: string | undefined;
  methodKey: string;
  methodStatus: string;
  methodVersion: string;
  phases: number;
  types: readonly Pick<ObjectTypeDef, 'fields'>[];
  /** Le projet est prêté **à ce poste** (relais ouvert, ce poste le tient par un prêt). */
  lentHere: boolean;
}

/** Pourquoi ce projet ne se duplique pas ; `null` : il se duplique. Ordre : ce qui n'est pas à soi d'abord, puis la forme du projet. */
export function sourceRefusal(p: SourceProjectFacts): string | null {
  if (p.copy === true) return SOURCE_PARTIAL_COPY;
  if (p.handedBack !== undefined && p.handedBack !== null) return SOURCE_HANDED_BACK;
  if (p.lentHere) return SOURCE_LENT_HERE;
  if (p.deletedAt !== undefined) return SOURCE_DELETED;
  if (isFreeBoardProject({ methodKey: p.methodKey, phases: p.phases, types: p.types })) return SOURCE_FREE_BOARD;
  if (p.methodStatus === 'deprecated') return SOURCE_DEPRECATED(p.methodVersion);
  return null;
}

/** Le projet est-il prêté **à ce poste** ? (Ligne de relais ouverte : ce poste tient le projet par un prêt.) Un don définitif ou une reprise : à soi. */
export function isLentToHere(relays: readonly { projectId: string; role: string; kind: string; state: string }[], projectId: string): boolean {
  return relays.some((r) => r.projectId === projectId && r.role === 'holds' && r.kind === 'lend' && r.state === 'open');
}

/** Types qu'on peut choisir : tous, sauf les réunions (jamais copiées : une réunion appartient à son projet) et les faits de `events` (D-860). */
export function copyableTypes(types: readonly ObjectTypeDef[], events?: ReadonlySet<string>): ObjectTypeDef[] {
  return types.filter((t) => !t.traits.includes('meeting') && !events?.has(t.key));
}

/* ------------------------------------------------------------------------------------------------------------- Dates */

/** `start` (D-639) : la première date du projet tombe ce jour-là, les autres suivent ; une date de jour de travail reste un jour de travail. */
export type DateChoice = { mode: 'keep' } | { mode: 'shift'; days: number } | { mode: 'start'; on: string } | { mode: 'clear' };
/** Le choix une fois la première date connue : `workday` ne sert qu'au choix `start`. */
type AppliedDates = { mode: 'keep' } | { mode: 'shift'; days: number; workday?: IsWorkday | undefined } | { mode: 'clear' };
export type IsWorkday = (iso: string) => boolean;
/** Jours parcourus au plus pour trouver un jour de travail (un calendrier fermé longtemps garde la date tombée). */
const WORKDAY_SEARCH_MAX = 60;

export const SHIFT_INVALID = `Le décalage est un nombre entier de jours, de −${PROJECT_COPY_SHIFT_MAX} à ${PROJECT_COPY_SHIFT_MAX}.`;

/** Le décalage demandé est-il permis ? (Entier, borné ; 0 est permis et vaut « garder ».) */
export function shiftProblem(choice: DateChoice): string | null {
  if (choice.mode === 'start') return isIsoDate(choice.on) ? null : START_INVALID;
  if (choice.mode !== 'shift') return null;
  return Number.isInteger(choice.days) && Math.abs(choice.days) <= PROJECT_COPY_SHIFT_MAX ? null : SHIFT_INVALID;
}

/** Une date AAAA-MM-JJ selon le choix : gardée, décalée en jours **du calendrier** (`dayNumber`, jamais l'heure), ou vidée (`null`). */
export function applyDate(iso: string, choice: AppliedDates): string | null {
  if (choice.mode === 'clear') return null;
  if (choice.mode === 'keep' || choice.days === 0 || !isIsoDate(iso)) return iso;
  const day = dayNumber(iso) + choice.days;
  const { workday } = choice;
  if (!workday || !workday(iso)) return fromDayNumber(day);
  for (let n = 0; n <= WORKDAY_SEARCH_MAX; n += 1) if (workday(fromDayNumber(day + n))) return fromDayNumber(day + n);
  return fromDayNumber(day);
}

export const START_INVALID = 'Choisissez la nouvelle date de début.';
export const START_WITHOUT_DATE = 'Aucune date de début, d’échéance ou de jalon dans ce qui est choisi : il n’y a rien à recaler. Gardez les dates.';
export const START_TOO_FAR = `La nouvelle date de début est à plus de ${PROJECT_COPY_SHIFT_MAX} jours de l’ancienne.`;

/** Types dont les dates font le planning : un risque à revoir en janvier n'est pas le début du projet. */
const PLANNED_TRAITS = ['action', 'milestone', 'deliverable'];

/** Première date du planning (début, échéance, jalon) des éléments donnés ; sans elle, la première date des autres éléments ; sinon la première fin prévue d'une étape. */
export function firstPlannedDate(items: readonly Pick<SourceItem, 'typeKey' | 'fields'>[], types: readonly ObjectTypeDef[], phases: ProjectCopyInput['phases']): string | null {
  const keysOf = new Map(types.map((t) => [t.key, [startKeyOf(t), dueKeyOf(t)]]));
  const datesOf = (list: typeof items) => list.flatMap((i) => (keysOf.get(i.typeKey) ?? []).flatMap((k) => (k ? [i.fields[k]] : []))).filter(isIsoDate);
  const planned = new Set(types.filter((t) => t.traits.some((x) => PLANNED_TRAITS.includes(x))).map((t) => t.key));
  const main = datesOf(items.filter((i) => planned.has(i.typeKey)));
  const dates = main.length > 0 ? main : datesOf(items);
  const found = dates.length > 0 ? dates : phases.map((p) => p.plannedEnd).filter(isIsoDate);
  return found.reduce<string | null>((a, b) => (a === null || b < a ? b : a), null);
}

/* --------------------------------------------------------------------------------------------------------- Entrée */

export interface SourceItem {
  id: string;
  typeKey: string;
  title: string;
  fields: FieldValues;
  phase: string | null;
  rank?: string | undefined;
  ref: string;
  /** Jamais copié ; un modèle de projet y lit qu'une décision est déjà prise (D-1228). */
  state?: string | null | undefined;
  deletedAt: string | null;
  methodElement?: string | undefined;
  parentId?: string | undefined;
  /** Contrainte de date et date limite (D-555) ; absent : aucune. */
  scheduling?: TaskScheduling | undefined;
  /** Place parmi les lignes du planning (D-945) ; absent : celle de sa référence. */
  planRank?: string | undefined;
  /** Couverture d'une couleur (D-552) ; absent : aucune, ou une image (pièce jointe, non copiée). */
  coverColor?: string | undefined;
}

/** Étape d'un déroulé copié : ce qui est prévu, jamais ce qui s'est passé. */
export type PlanRunsheetStep = Pick<RunsheetStep, 'track' | 'kind' | 'title' | 'details' | 'assignee' | 'offsetMin' | 'durationMin'>;

/** Déroulé heure par heure du projet source (D-861) ; ses heures réelles et ses décisions n'entrent pas ici. */
export interface SourceRunsheet {
  title: string;
  notes: string;
  startAt: string;
  itemId: string | null;
  steps: readonly PlanRunsheetStep[];
  /** Déjà lancé ou terminé : il raconte ce qui s'est passé, et ne se déplace pas. */
  launched?: boolean | undefined;
}

export interface ProjectCopyInput {
  description: string;
  projectFields: readonly FieldDef[];
  projectValues: FieldValues;
  types: readonly ObjectTypeDef[];
  /** Statut de départ d'un type, pour les champs exigés selon le statut (D-595). */
  initialOf?: (type: ObjectTypeDef) => string | null;
  /** `endField` : champ de la fiche que la fin de l'étape reprend d'elle-même à la création (D-1376). */
  phases: readonly (Pick<PhaseState, 'key' | 'plannedEnd'> & { endField?: string | undefined })[];
  /** Éléments du projet (supprimés compris : écartés ici). */
  items: readonly SourceItem[];
  /** Cartes archivées du tableau (`board.getArchive`, T4a, clé = l'élément) : jamais copiées, comme dans la copie d'un tableau (T9). */
  archivedItemIds: ReadonlySet<string>;
  labels: readonly { id: string; name: string; color: string }[];
  assignments: readonly { itemId: string; labelId: string }[];
  /** Listes à cocher des éléments qui en ont (clé = identifiant de l'élément). */
  listsOf: ReadonlyMap<string, readonly DetailedCopyList[]>;
  links: readonly Pick<Link, 'fromId' | 'toId' | 'kind' | 'dependencyType' | 'lagDays'>[];
  /** Déroulés du projet (D-861) ; absent : aucun. */
  runsheets?: readonly SourceRunsheet[] | undefined;
  /** Informations d'un type qui disent ce qui est arrivé (`happenedFields`, D-860) : elles partent vides. Absent : tout est gardé (déplacement). */
  factsOf?: ((typeKey: string) => ReadonlySet<string>) | undefined;
  /** Types dont les éléments sont eux-mêmes des faits (`happenedTypes`) : jamais copiés. */
  factTypes?: ReadonlySet<string> | undefined;
  /** Types choisis par la personne. */
  typeKeys: readonly string[];
  dates: DateChoice;
  /** Jours de travail de l'équipe, pour le choix `start` ; absent : chaque date tombe où le décalage la mène. */
  workday?: IsWorkday | undefined;
}

/* ------------------------------------------------------------------------------------------------------------- Plan */

export interface PlanItem {
  /** Identifiant de l'élément source : la table « ancien → neuf » est tenue par le moteur. */
  sourceId: string;
  typeKey: string;
  title: string;
  /** Champs posés à la création (références comprises quand la cible est déjà créée). */
  fields: FieldValues;
  /** `undefined` : l'étape que le projet donne à un élément neuf (D-637). */
  phase: string | null | undefined;
  methodElement?: string | undefined;
  /** Contrainte de date et date limite (D-555), selon le choix des dates ; absent : rien à écrire. */
  scheduling?: TaskScheduling | undefined;
  /** Place parmi les lignes du planning (D-945). */
  planRank?: string | undefined;
  /** Parent source (déjà créé plus haut dans le plan), ou `null` : à la racine. */
  parentSourceId: string | null;
  labelNames: string[];
  lists: DetailedCopyList[];
  coverColor?: string | undefined;
  /** Champs `reference` dont la cible est copiée **plus bas** : posés après toutes les créations (`items.update`). */
  laterRefs: Record<string, string | string[]>;
}

export interface PlanLink {
  fromSourceId: string;
  toSourceId: string;
  dependencyType?: string | undefined;
  lagDays?: number | undefined;
}

export interface PlanRunsheet extends Omit<SourceRunsheet, 'itemId' | 'launched'> {
  itemSourceId: string | null;
}

/** Ce qui n'est pas copié, compté pour le bilan (dit avant et après le clic). */
export interface PlanSkipped {
  /** Éléments des types non choisis (réunions comprises, archivés compris). */
  notChosen: number;
  /** Éléments des types choisis archivés comme cartes du tableau : jamais copiés (T9 les écarte aussi). */
  archived: number;
  /** Éléments rangés à la racine : leur parent n'est pas copié. */
  parentsAtRoot: number;
  /** Champs `reference` vidés : la cible n'est pas copiée. */
  refsCleared: number;
  /** Dates obligatoires gardées alors que « vider » est choisi (un champ obligatoire ne se vide pas). */
  requiredDatesKept: number;
  /** Dépendances vers un autre projet, ou dont un bout n'est pas copié. */
  linksOutside: number;
  /** Liens d'un autre genre que la dépendance. */
  linksOtherKind: number;
  /** Champs `reference` de la fiche du projet : vidés (ils désignent des éléments du projet source). */
  projectRefsCleared: number;
  /** Étiquettes du projet posées sur aucun élément copié : non recréées. */
  labelsUnused: number;
  /** Informations sur ce qui est arrivé (accord, paiement, étape faite, remise…), laissées vides (D-860). */
  factsCleared: number;
  /** Les mêmes, gardées parce qu'elles sont obligatoires dès le départ. */
  factsKept: number;
  /** Déroulés d'un élément qui n'est pas copié. */
  runsheetsLeft: number;
}

export interface ProjectCopyPlan {
  description: string;
  projectFields: FieldValues;
  /** `from` : date que la création aura déjà posée d'après la fiche. */
  phases: { phaseKey: string; plannedEnd: string; endField?: string }[];
  labels: { name: string; color: string }[];
  items: PlanItem[];
  links: PlanLink[];
  runsheets: PlanRunsheet[];
  skipped: PlanSkipped;
}

export type ProjectPlanResult = { ok: true; plan: ProjectCopyPlan } | { ok: false; message: string };

export const TOO_MANY_ITEMS = (n: number): string => `Ce projet compte ${n} éléments des types choisis : on en duplique ${PROJECT_COPY_ITEMS_MAX} au plus. Rien n’a été créé ; décochez des types.`;
export const UNKNOWN_TYPE = 'Un élément a un type que la méthode ne connaît plus : rien n’a été créé.';
export const PARENT_LOOP = 'Le découpage du projet a une boucle (un élément est son propre parent) : rien n’a été créé.';
export const SCHEDULING_OUT_OF_BOUNDS = 'Avec ce décalage, une contrainte de date ou une date limite sort des années 2000 à 2999 : rien n’a été créé.';
export const MEETING_CHOSEN = 'Les réunions ne se dupliquent pas : rien n’a été créé.';

/** Le plan d'écriture, vérifié en entier avant la première écriture. Ordre des éléments : **parents d'abord**, puis l'ordre du projet (rang). */
export function planProjectCopy(source: ProjectCopyInput): ProjectPlanResult {
  const { input, facts } = withoutFacts(source);
  const problem = shiftProblem(input.dates);
  if (problem) return { ok: false, message: problem };
  let dates: AppliedDates;
  if (input.dates.mode === 'start') {
    const first = firstPlannedDate(input.items.filter((i) => i.deletedAt === null && input.typeKeys.includes(i.typeKey) && !input.archivedItemIds.has(i.id)), input.types, input.phases);
    if (first === null) return { ok: false, message: START_WITHOUT_DATE };
    const days = dayNumber(input.dates.on) - dayNumber(first);
    if (Math.abs(days) > PROJECT_COPY_SHIFT_MAX) return { ok: false, message: START_TOO_FAR };
    dates = { mode: 'shift', days, workday: input.workday };
  } else dates = input.dates;
  const typeOf = new Map(input.types.map((t) => [t.key, t]));
  const chosen = new Set(input.typeKeys);
  for (const key of chosen) if (typeOf.get(key)?.traits.includes('meeting')) return { ok: false, message: MEETING_CHOSEN };

  // Fiche du projet : champs saisis, gardés tels quels (seules les dates des éléments et les fins prévues des étapes suivent le choix des dates) ;
  // ni champ calculé, ni champ `reference` (il désigne un élément du projet source : vidé et dit).
  const projectFields: FieldValues = {};
  let projectRefsCleared = 0;
  for (const def of input.projectFields) {
    if (def.formula) continue;
    const value = Object.prototype.hasOwnProperty.call(input.projectValues, def.key) ? input.projectValues[def.key] : undefined;
    if (value === undefined || value === null) continue;
    if (isLinkField(def)) {
      projectRefsCleared += 1;
      continue;
    }
    projectFields[def.key] = Array.isArray(value) ? [...value] : value;
  }

  // La date que reprend une étape (D-1376) suit le même choix : la fiche et le jalon disent toujours le même jour.
  for (const { endField } of input.phases) {
    const date = sheetDate(endField, projectFields);
    if (endField === undefined || date === null) continue;
    const moved = applyDate(date, dates);
    if (moved !== null) projectFields[endField] = moved;
    else if (!input.projectFields.find((d) => d.key === endField)?.required) delete projectFields[endField];
  }

  const phases: ProjectCopyPlan['phases'] = [];
  for (const p of input.phases) {
    if (p.plannedEnd === null || !isIsoDate(p.plannedEnd)) continue;
    const end = applyDate(p.plannedEnd, dates);
    if (end !== null) phases.push({ phaseKey: p.key, plannedEnd: end, ...(p.endField ? { endField: p.endField } : {}) });
  }

  const live = input.items.filter((i) => i.deletedAt === null);
  const copied = live.filter((i) => chosen.has(i.typeKey) && !input.archivedItemIds.has(i.id));
  const archived = live.filter((i) => chosen.has(i.typeKey) && input.archivedItemIds.has(i.id)).length;
  if (copied.length > PROJECT_COPY_ITEMS_MAX) return { ok: false, message: TOO_MANY_ITEMS(copied.length) };
  for (const i of copied) if (!typeOf.has(i.typeKey)) return { ok: false, message: UNKNOWN_TYPE };
  const copiedIds = new Set(copied.map((i) => i.id));
  const byId = new Map(live.map((i) => [i.id, i]));

  // Parent copié seulement si lui-même est copié ; sinon l'élément va à la racine (dit). Boucle : refus.
  const parentOf = (i: SourceItem): string | null => (i.parentId !== undefined && copiedIds.has(i.parentId) ? i.parentId : null);
  for (const i of copied) {
    const seen = new Set<string>([i.id]);
    let at = parentOf(i);
    while (at !== null) {
      if (seen.has(at)) return { ok: false, message: PARENT_LOOP };
      seen.add(at);
      at = parentOf(byId.get(at)!);
    }
  }

  // Ordre : parents d'abord ; parmi les éléments prêts, l'ordre du projet (rang, puis référence).
  const ordered = [...copied].sort(compareItemsByRank);
  const done = new Set<string>();
  const sequence: SourceItem[] = [];
  const waiting = [...ordered];
  while (waiting.length > 0) {
    const at = waiting.findIndex((i) => {
      const p = parentOf(i);
      return p === null || done.has(p);
    });
    // Toujours trouvé : les boucles sont refusées plus haut.
    const next = waiting.splice(at === -1 ? 0 : at, 1)[0]!;
    done.add(next.id);
    sequence.push(next);
  }

  const imposed = new Map<string, TaskScheduling>();
  for (const i of sequence) {
    if (!i.scheduling) continue;
    const { halves, pauses, ...bounds } = redateScheduling(i.scheduling, (iso) => applyDate(iso, dates));
    // Sans date, plus de demi-journée (D-1368) ni d'arrêt (D-1555).
    const dated = dates.mode !== 'clear';
    const next: TaskScheduling = { ...bounds, ...(halves && dated ? { halves } : {}), ...(pauses && dated ? { pauses } : {}) };
    if (!checkScheduling(next).ok) return { ok: false, message: SCHEDULING_OUT_OF_BOUNDS };
    if (hasScheduling(next)) imposed.set(i.id, next);
  }

  const labelName = new Map(input.labels.map((l) => [l.id, l.name]));
  const created = new Set<string>();
  let parentsAtRoot = 0;
  let refsCleared = 0;
  let requiredDatesKept = 0;
  const items: PlanItem[] = sequence.map((item) => {
    const type = typeOf.get(item.typeKey)!;
    const names = input.assignments.filter((a) => a.itemId === item.id).map((a) => labelName.get(a.labelId)).filter((n): n is string => n !== undefined);
    const recipe = copyRecipe(item, type, names, [], input.listsOf.get(item.id));
    const fields: FieldValues = {};
    const laterRefs: Record<string, string | string[]> = {};
    for (const def of type.fields) {
      if (!Object.prototype.hasOwnProperty.call(recipe.fields, def.key)) continue;
      const value = recipe.fields[def.key]!;
      if (def.type === 'date' && typeof value === 'string') {
        const next = applyDate(value, dates);
        // Exigée d'office ou dans la situation de l'élément (D-595), à son statut de départ.
        if (next === null && isRequiredNow(def, type.fields, recipe.fields, { title: item.title, state: input.initialOf?.(type) ?? null })) {
          requiredDatesKept += 1;
          fields[def.key] = value;
        } else if (next !== null) fields[def.key] = next;
        continue;
      }
      if (def.type === 'reference') {
        const target = typeof value === 'string' ? value : '';
        if (!copiedIds.has(target)) {
          refsCleared += 1;
          continue;
        }
        if (created.has(target)) fields[def.key] = target;
        else laterRefs[def.key] = target;
        continue;
      }
      if (def.type === 'references') {
        const targets = linkedIds(value);
        const kept = targets.filter((t) => copiedIds.has(t));
        refsCleared += targets.length - kept.length;
        // Ceux déjà créés s'écrivent tout de suite (un champ obligatoire a besoin d'une valeur), la liste entière ensuite.
        const now = kept.filter((t) => created.has(t));
        if (now.length > 0) fields[def.key] = now;
        if (now.length < kept.length) laterRefs[def.key] = kept;
        continue;
      }
      // Les pièces jointes ne se dupliquent pas : le champ qui les désigne part vide.
      if (def.type === 'file') continue;
      fields[def.key] = value;
    }
    keepOrder(type, item.fields, fields);
    // Choix qui ne va plus avec la liste dont il dépend (méthode changée depuis) : la création le refuserait, il est laissé vide (D-595).
    for (const i of dependentIssues(type.fields, fields, Object.keys(fields))) delete fields[i.path!.slice('fields.'.length)];
    // Responsable et échéance de chaque case, repris dans l'ordre des listes de la recette.
    const source = input.listsOf.get(item.id) ?? [];
    const lists = recipe.lists.map((l, n): DetailedCopyList => {
      const details = source[n]?.details;
      return details ? { ...l, details: details.map((d) => ({ assignee: d.assignee, dueOn: d.dueOn === null ? null : applyDate(d.dueOn, dates) })) } : l;
    });
    const parentSourceId = parentOf(item);
    if (item.parentId !== undefined && parentSourceId === null) parentsAtRoot += 1;
    created.add(item.id);
    const scheduling = imposed.get(item.id);
    return {
      sourceId: item.id,
      typeKey: item.typeKey,
      title: recipe.title,
      fields,
      phase: item.phase,
      ...(item.methodElement !== undefined ? { methodElement: item.methodElement } : {}),
      ...(scheduling ? { scheduling } : {}),
      ...(item.planRank !== undefined ? { planRank: item.planRank } : {}),
      parentSourceId,
      labelNames: recipe.labelNames,
      lists,
      ...(item.coverColor !== undefined ? { coverColor: item.coverColor } : {}),
      laterRefs,
    };
  });

  // Étiquettes : seules celles posées sur un élément copié, dans l'ordre du projet (les autres sont comptées, jamais recréées).
  const used = new Set(items.flatMap((i) => i.labelNames));
  const labels = input.labels.filter((l) => used.has(l.name));

  const links: PlanLink[] = [];
  let linksOutside = 0;
  let linksOtherKind = 0;
  for (const l of input.links) {
    if (l.kind !== COPIED_LINK_KIND) {
      if (byId.has(l.fromId) || byId.has(l.toId)) linksOtherKind += 1;
      continue;
    }
    if (!copiedIds.has(l.fromId) || !copiedIds.has(l.toId)) {
      // Entre deux éléments qui restent, rien n'est perdu (D-1230).
      if (copiedIds.has(l.fromId) || copiedIds.has(l.toId)) linksOutside += 1;
      continue;
    }
    links.push({
      fromSourceId: l.fromId,
      toSourceId: l.toId,
      ...(l.dependencyType !== undefined && l.dependencyType !== 'fs' ? { dependencyType: l.dependencyType } : {}),
      ...(l.lagDays !== undefined && l.lagDays !== 0 ? { lagDays: l.lagDays } : {}),
    });
  }

  // Déroulés : à la même heure, le jour suivant le choix des dates. Un déroulé a toujours une date : « vider » garde la sienne.
  const sheets = (input.runsheets ?? []).filter((r) => r.itemId === null || copiedIds.has(r.itemId));
  const runsheets = sheets.map(({ itemId, startAt, title, notes, steps }): PlanRunsheet => {
    const day = applyDate(localDay(new Date(startAt)), dates);
    return { title, notes, steps, startAt: day === null ? startAt : onDay(startAt, day), itemSourceId: itemId };
  });

  const factCount = (which: 'cleared' | 'kept'): number => copied.reduce((n, i) => n + (facts.get(i.id)?.[which] ?? 0), 0);
  return {
    ok: true,
    plan: {
      description: input.description,
      projectFields,
      phases,
      labels: labels.map((l) => ({ name: l.name, color: l.color })),
      items,
      links,
      runsheets,
      skipped: { notChosen: live.length - copied.length - archived, archived, parentsAtRoot, refsCleared, requiredDatesKept, linksOutside, linksOtherKind, projectRefsCleared, labelsUnused: input.labels.length - labels.length, factsCleared: factCount('cleared'), factsKept: factCount('kept'), runsheetsLeft: (input.runsheets?.length ?? 0) - sheets.length },
    },
  };
}

/** Ce qui est arrivé ne se copie pas (D-860) : retiré avant tout le reste, pour que ni la première date ni les compteurs ne le lisent. */
function withoutFacts(source: ProjectCopyInput): { input: ProjectCopyInput; facts: ReadonlyMap<string, { cleared: number; kept: number }> } {
  const facts = new Map<string, { cleared: number; kept: number }>();
  const { factsOf, factTypes } = source;
  if (!factsOf && !factTypes) return { input: source, facts };
  const typeOf = new Map(source.types.map((t) => [t.key, t]));
  const items = source.items.map((i) => {
    const type = typeOf.get(i.typeKey);
    if (!type || !factsOf) return i;
    const { fields, cleared, kept } = withoutHappened(i, type.fields, factsOf(i.typeKey), source.initialOf?.(type) ?? null);
    if (cleared + kept > 0) facts.set(i.id, { cleared, kept });
    return cleared > 0 ? { ...i, fields } : i;
  });
  return { input: { ...source, items, typeKeys: source.typeKeys.filter((k) => !factTypes?.has(k)) }, facts };
}

/** Un début poussé à un jour de travail ne passe pas après son échéance : l'échéance le suit (choix `start`, D-639). */
function keepOrder(type: ObjectTypeDef, before: FieldValues, fields: FieldValues): void {
  const [startKey, dueKey] = [startKeyOf(type), dueKeyOf(type)];
  if (!startKey || !dueKey) return;
  const [start, due] = [fields[startKey], fields[dueKey]];
  if (typeof start === 'string' && typeof due === 'string' && due < start && String(before[startKey]) <= String(before[dueKey])) fields[dueKey] = start;
}

/** Nombre d'écritures prévues par étape (barre d'avancement). */
export function planCounts(plan: ProjectCopyPlan): { phases: number; labels: number; items: number; refs: number; links: number } {
  return { phases: plan.phases.length, labels: plan.labels.length, items: plan.items.length, refs: plan.items.filter((i) => Object.keys(i.laterRefs).length > 0).length, links: plan.links.length };
}
