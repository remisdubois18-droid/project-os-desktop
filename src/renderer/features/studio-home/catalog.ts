/** La liste de « Modèles » (D-735) : tous les modèles de l'espace, quelle que soit leur sorte, avec ce qui les ouvre. */
import type { MessageTemplate } from '../../../core/contracts/api/communications';
import type { DiagramTemplate, TemplateSummary } from '../../../core/contracts/api/documents';
import type { ProjectTemplate } from '../../../core/contracts/api/projecttemplates';
import type { WorkTemplate } from '../../../core/contracts/api/worktemplates';
import { DIAGRAM_KIND_LABELS } from '../../../core/diagrams';
import { plural } from '../../../core/domain/text';
import { searchFold } from '../../../core/domain/search-text';
import type { TemplateFamily } from '../../../core/templates';
import { partsOf } from '../../components/work-templates/use-work-templates';
import type { Route } from '../../shell/navigation';

/** Sortes montrées, dans l'ordre des cartes de création. */
export const TEMPLATE_KINDS = {
  docx: 'Word',
  xlsx: 'Excel',
  pptx: 'PowerPoint',
  message: 'Message',
  project: 'Projet',
  task: 'Tâche',
  page: 'Page',
  diagram: 'Schéma',
  report: 'Rapport',
  survey: 'Sondage',
  abacus: 'Abaque',
} as const;
export type TemplateKind = keyof typeof TEMPLATE_KINDS;

export interface TemplateRow {
  id: string;
  /** `office` : un fichier Word, Excel ou PowerPoint, dont la fiche tient les versions et les réglages. */
  family: TemplateFamily | 'office';
  kind: TemplateKind;
  title: string;
  /** Ce que la sorte ne dit pas : méthode, forme du schéma… */
  detail: string;
  /** Encore à publier. */
  draft: boolean;
  archived: boolean;
  /** Vu par toute l'équipe. */
  shared: boolean;
  /** Révision lue, pour renommer ; un fichier n'en a pas. */
  rev: number | null;
  at: string;
  by: string | null;
  route: Route;
  /** Un modèle de projet vide ne peut rien créer. */
  usable: boolean;
}

const KIND_OF_FORMAT: Record<TemplateSummary['format'], TemplateKind> = {
  docx: 'docx', docm: 'docx', odt: 'docx', fodt: 'docx', rtf: 'docx',
  xlsx: 'xlsx', xlsm: 'xlsx', ods: 'xlsx', fods: 'xlsx',
  pptx: 'pptx', pptm: 'pptx', odp: 'pptx', fodp: 'pptx',
};
const at = (key: string, anchor: string): Route => ({ kind: 'section', key, anchor });

export interface TemplateSources {
  files: readonly TemplateSummary[];
  messages: readonly MessageTemplate[];
  diagrams: readonly DiagramTemplate[];
  projects: readonly ProjectTemplate[];
  others: readonly WorkTemplate[];
}

export function templateRows({ files, messages, diagrams, projects, others }: TemplateSources): TemplateRow[] {
  const mine = (t: { id: string; title: string; archived: boolean; shared: boolean; rev: number; updatedAt: string; updatedBy: string }) => ({ id: t.id, title: t.title, archived: t.archived, shared: t.shared, rev: t.rev, at: t.updatedAt, by: t.updatedBy, draft: false, usable: true });
  return [
    ...files.map((t): TemplateRow => ({
      id: t.id,
      family: 'office',
      kind: KIND_OF_FORMAT[t.format],
      title: t.name,
      detail: t.methodName ?? '',
      draft: t.draftVersion !== null || t.publishedVersion === null,
      archived: t.archived,
      // Un brouillon jamais publié reste chez son auteur.
      shared: t.publishedVersion !== null,
      rev: null,
      at: t.updatedAt,
      by: null,
      route: at('documents', `fiche-${t.id}`),
      usable: true,
    })),
    ...messages.map((t): TemplateRow => ({ ...mine(t), family: 'message', kind: 'message', detail: '', route: at('documents', `message-${t.id}`) })),
    ...projects.map((t): TemplateRow => ({ ...mine(t), family: 'project', kind: 'project', detail: `${t.methodName} · ${plural(t.items, 'élément', 'éléments')}`, route: at('project-templates', `modele-${t.id}`), usable: t.items > 0 })),
    ...diagrams.map((t): TemplateRow => ({ ...mine(t), family: 'diagram', kind: 'diagram', detail: DIAGRAM_KIND_LABELS[t.kind] ?? '', route: at('diagram-templates', `modele-${t.id}`) })),
    ...others.map((t): TemplateRow => ({ ...mine(t), family: 'work', kind: t.kind, detail: partsOf(t), route: at('work-templates', `modele-${t.id}`) })),
  ];
}

export type TemplateOrder = 'recent' | 'name';

/** Modèles qui répondent à la recherche et au filtre ; les mots se cherchent dans le nom, la sorte et le détail. */
export function shownTemplates(rows: readonly TemplateRow[], { query, kind, order }: { query: string; kind: TemplateKind | null; order: TemplateOrder }): TemplateRow[] {
  const words = searchFold(query).split(/\s+/).filter(Boolean);
  return rows
    .filter((r) => {
      if (kind !== null && r.kind !== kind) return false;
      const text = searchFold(`${r.title} ${TEMPLATE_KINDS[r.kind]} ${r.detail}`);
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (order === 'name' ? a.title.localeCompare(b.title, 'fr', { numeric: true }) : b.at.localeCompare(a.at)) || a.title.localeCompare(b.title, 'fr'));
}

/** Sortes présentes et leur nombre, dans l'ordre des cartes. */
export const kindCounts = (rows: readonly TemplateRow[]): { kind: TemplateKind; count: number }[] =>
  (Object.keys(TEMPLATE_KINDS) as TemplateKind[]).map((kind) => ({ kind, count: rows.filter((r) => r.kind === kind).length })).filter((k) => k.count > 0);
