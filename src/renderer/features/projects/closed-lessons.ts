/**
 * Enseignements des projets clos (mandat D-288, tranche x-e, EXT-E4) — règle pure de l'encart de l'assistant « Nouveau projet »
 * (`NewProjectWizard.tsx`) : bilans et retours d'expérience des projets clos ou archivés de la même méthode.
 * D-805 y ajoute les éléments de leur registre des enseignements. Aucune lecture ici : l'appelant fournit les lectures (`LessonReads`).
 */
import type { DocumentSummary } from '../../../core/contracts/api/documents';
import type { Item, ProjectSummary } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { stateCategory } from '../../../core/domain/method-model';
import { foldText } from '../../../core/domain/text';

/** Enseignement d'un projet clos : un document (bilan, retour d'expérience) qui a au moins une version. */
export interface ClosedLesson {
  projectId: string;
  projectName: string;
  documentId: string;
  ref: string;
  title: string;
  version: number;
}

/** Lectures de l'encart : projets clos ou archivés ; documents d'un projet. */
export interface LessonReads {
  projects(): Promise<ProjectSummary[]>;
  documents(projectId: string): Promise<DocumentSummary[]>;
}

/** Enseignement d'un registre : l'élément, ce qu'il décrit et ce qu'il conseille. */
export interface RegisterLesson {
  projectId: string;
  projectName: string;
  itemId: string;
  ref: string;
  title: string;
  description: string;
  /** Autres textes longs remplis (« Recommandation »…), avec le nom que leur donne la méthode. */
  advice: { label: string; text: string }[];
}

/** Registre des projets clos : ce qui est montré, et combien d'autres attendent dans chaque projet. */
export interface RegisterLessons {
  lessons: RegisterLesson[];
  /** `viewKey` : liste du registre dans ce projet, si sa méthode en montre une. */
  more: { projectId: string; projectName: string; count: number; viewKey: string | null }[];
}

/** Lectures du registre (D-805) : la méthode d'un projet, dans sa version, et ses éléments de certains types. */
export interface RegisterReads extends Pick<LessonReads, 'projects'> {
  method(project: ProjectSummary): Promise<MethodDefinition>;
  items(projectId: string, typeKeys: string[]): Promise<Item[]>;
}

/** Pliage du noyau (`foldText` : accents et casse), apostrophes lues comme une espace. */
const plain = (t: string) => foldText(t).replace(/[’'`ʼ]/g, ' ');
/**
 * Document d'enseignements : titre ou modèle qui dit « bilan », « REX » ou « retour d'expérience ». Bilans et REX seulement
 * (réponse du propriétaire à Q-x-e-2, 2026-12-10) : ni les éléments d'un registre « Enseignement », ni un document qui ne dit
 * que « enseignement ». Aucun type ni modèle imposé, la règle se lit sur les mots. Les éléments d'un registre ont leur propre lecture
 * depuis D-805 (`readRegisterLessons`).
 */
export function isLessonDocument(d: Pick<DocumentSummary, 'item' | 'templateName'>): boolean {
  return [d.item.title, d.templateName ?? ''].some((t) => /\bbilan\b|\brex\b|retour d ?experience/.test(plain(t)));
}

/** Nombre d'enseignements montrés au plus (projets clos les plus récents d'abord). */
export const LESSONS_MAX = 10;

/** Projets clos ou archivés de la méthode, supprimés exclus, les plus récents d'abord. */
const closedOf = (projects: readonly ProjectSummary[], methodKey: string): ProjectSummary[] =>
  projects.filter((pr) => pr.methodKey === methodKey && (pr.status === 'closed' || pr.status === 'archived') && !pr.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/**
 * Enseignements des projets clos ou archivés de la méthode `methodKey`, toutes versions, projets supprimés exclus. Lecture seule : rien n'est recopié.
 */
export async function readClosedLessons(methodKey: string, reads: LessonReads, max = LESSONS_MAX): Promise<ClosedLesson[]> {
  const projects = closedOf(await reads.projects(), methodKey);
  const out: ClosedLesson[] = [];
  for (const pr of projects) {
    if (out.length >= max) break;
    const docs = await reads.documents(pr.id);
    for (const d of [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      if (out.length >= max) break;
      if (d.archived || d.currentVersion === null || !isLessonDocument(d)) continue;
      out.push({ projectId: pr.id, projectName: pr.name, documentId: d.item.id, ref: d.item.ref, title: d.item.title, version: d.currentVersion });
    }
  }
  return out;
}

/** Enseignements d'un même projet montrés au plus : un seul projet bavard ne cache pas les autres. */
export const LESSONS_PER_PROJECT = 4;
/** Longueur au-delà de laquelle un texte est coupé : la fiche le montre en entier. */
const TEXT_MAX = 300;
const shorten = (value: unknown): string => {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  return text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX).trimEnd()}…` : text;
};

/**
 * Type d'un registre d'enseignements : son nom dit « enseignement », « leçon », « REX » ou « retour d'expérience ». Reconnu aux mots, comme les
 * documents : la règle vaut pour les méthodes fournies et pour un type créé dans le Studio. Un type de documents garde sa propre règle.
 */
export function isLessonType(type: Pick<ObjectTypeDef, 'label' | 'pluralLabel' | 'traits'>): boolean {
  return !type.traits.includes('document') && [type.label, type.pluralLabel].some((t) => /\benseignements?\b|\blecons?\b|\brex\b|\bretours? d ?experience/.test(plain(t)));
}

/**
 * Registre des enseignements des projets clos ou archivés de la même méthode (D-805), écartés et supprimés exclus. Les enseignements partagés
 * passent avant ceux seulement notés. Lecture seule : rien n'est recopié.
 */
export async function readRegisterLessons(methodKey: string, reads: RegisterReads, max = LESSONS_MAX): Promise<RegisterLessons> {
  const out: RegisterLessons = { lessons: [], more: [] };
  for (const pr of closedOf(await reads.projects(), methodKey)) {
    if (out.lessons.length >= max) break;
    const def = await reads.method(pr);
    const types = def.objectTypes.filter(isLessonType);
    if (types.length === 0) continue;
    const category = (i: Item) => stateCategory(def, i.typeKey, i.state);
    const found = (await reads.items(pr.id, types.map((t) => t.key)))
      .filter((i) => !i.deletedAt && category(i) !== 'cancelled')
      .sort((a, b) => Number(category(b) === 'done') - Number(category(a) === 'done') || b.updatedAt.localeCompare(a.updatedAt));
    const shown = found.slice(0, Math.min(LESSONS_PER_PROJECT, max - out.lessons.length));
    for (const i of shown) {
      const type = types.find((t) => t.key === i.typeKey)!;
      const main = type.roles?.description;
      out.lessons.push({
        projectId: pr.id, projectName: pr.name, itemId: i.id, ref: i.ref, title: i.title,
        description: main ? shorten(i.fields[main]) : '',
        advice: type.fields.filter((f) => f.type === 'longtext' && f.key !== main).flatMap((f) => (shorten(i.fields[f.key]) ? [{ label: f.label, text: shorten(i.fields[f.key]) }] : [])),
      });
    }
    if (found.length === shown.length) continue;
    const view = def.views.find((v) => v.kind === 'list' && v.typeKeys.length > 0 && v.typeKeys.every((k) => types.some((t) => t.key === k)));
    out.more.push({ projectId: pr.id, projectName: pr.name, count: found.length - shown.length, viewKey: view?.key ?? null });
  }
  return out;
}
