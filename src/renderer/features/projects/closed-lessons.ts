/**
 * Enseignements des projets clos (mandat D-288, tranche x-e, EXT-E4) — règle pure de l'encart de l'assistant « Nouveau projet »
 * (`NewProjectWizard.tsx`) : bilans et retours d'expérience des projets clos ou archivés de la même méthode que le compte peut lire.
 * Aucune lecture ici : l'appelant fournit les lectures (`LessonReads`). Le filtre par droits est celui du noyau : `projects.list` ne
 * rend que les projets que le compte voit ; les documents d'un projet ne sont listés qu'avec le droit de les lister.
 */
import type { DocumentSummary } from '../../../core/contracts/api/documents';
import type { ProjectSummary } from '../../../core/contracts/entities';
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

/** Lectures de l'encart : projets (déjà filtrés par droits par le noyau) ; documents d'un projet, `null` sans le droit de les lister. */
export interface LessonReads {
  projects(): Promise<ProjectSummary[]>;
  documents(projectId: string): Promise<DocumentSummary[] | null>;
}

/** Pliage du noyau (`foldText` : accents et casse), apostrophes lues comme une espace. */
const plain = (t: string) => foldText(t).replace(/[’'`ʼ]/g, ' ');
/**
 * Document d'enseignements : titre ou modèle qui dit « bilan », « REX » ou « retour d'expérience ». Bilans et REX seulement
 * (réponse du propriétaire à Q-x-e-2, 2026-12-10) : ni les éléments d'un registre « Enseignement », ni un document qui ne dit
 * que « enseignement ». Aucun type ni modèle imposé, la règle se lit sur les mots.
 */
export function isLessonDocument(d: Pick<DocumentSummary, 'item' | 'templateName'>): boolean {
  return [d.item.title, d.templateName ?? ''].some((t) => /\bbilan\b|\brex\b|retour d ?experience/.test(plain(t)));
}

/** Nombre d'enseignements montrés au plus (projets clos les plus récents d'abord). */
export const LESSONS_MAX = 10;

/**
 * Enseignements des projets clos ou archivés de la méthode `methodKey`, toutes versions, projets supprimés exclus. Un projet dont le
 * compte ne peut pas lister les documents (`documents` rend `null`) n'apparaît pas ; aucune lecture n'est tentée sans droit, donc
 * aucun refus inscrit. Lecture seule : rien n'est recopié.
 */
export async function readClosedLessons(methodKey: string, reads: LessonReads, max = LESSONS_MAX): Promise<ClosedLesson[]> {
  const projects = (await reads.projects())
    .filter((pr) => pr.methodKey === methodKey && (pr.status === 'closed' || pr.status === 'archived') && !pr.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const out: ClosedLesson[] = [];
  for (const pr of projects) {
    if (out.length >= max) break;
    const docs = await reads.documents(pr.id);
    if (!docs) continue;
    for (const d of [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      if (out.length >= max) break;
      if (d.archived || d.currentVersion === null || !isLessonDocument(d)) continue;
      out.push({ projectId: pr.id, projectName: pr.name, documentId: d.item.id, ref: d.item.ref, title: d.item.title, version: d.currentVersion });
    }
  }
  return out;
}
