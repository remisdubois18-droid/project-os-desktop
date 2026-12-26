/** Ce que l'accueil du Studio propose de reprendre (D-625) : modèles, messages et méthodes de l'espace, du plus récent au plus ancien. */
import type { MessageTemplate } from '../../../core/contracts/api/communications';
import type { TemplateSummary } from '../../../core/contracts/api/documents';
import type { MethodVersionSummary } from '../../../core/contracts/entities';
import type { Route } from '../../shell/navigation';

export interface RecentItem {
  id: string;
  title: string;
  kind: string;
  /** Encore à finir : brouillon, ou modèle jamais publié. */
  draft: boolean;
  at: string;
  route: Route;
}

const FORMATS: Partial<Record<TemplateSummary['format'], string>> = {
  docx: 'Modèle Word', odt: 'Modèle de texte',
  xlsx: 'Modèle Excel', ods: 'Modèle de tableur',
  pptx: 'Modèle PowerPoint', odp: 'Modèle de présentation',
};

export function recentItems(templates: readonly TemplateSummary[], messages: readonly MessageTemplate[], methods: readonly MethodVersionSummary[], max = 8): RecentItem[] {
  const documents = templates
    .filter((t) => !t.archived)
    .map((t): RecentItem => ({ id: `t-${t.id}`, title: t.name, kind: FORMATS[t.format] ?? 'Modèle', draft: t.draftVersion !== null || t.publishedVersion === null, at: t.updatedAt, route: { kind: 'section', key: 'documents', anchor: `fiche-${t.id}` } }));
  const texts = messages
    .filter((m) => !m.archived)
    .map((m): RecentItem => ({ id: `m-${m.id}`, title: m.title, kind: 'Modèle de message', draft: false, at: m.updatedAt, route: { kind: 'section', key: 'documents', anchor: `message-${m.id}` } }));
  // Une méthode publiée ne change plus : seul un brouillon se reprend.
  const drafts = methods
    .filter((m) => m.status === 'draft')
    .map((m): RecentItem => ({ id: `d-${m.key}@${m.version}`, title: `${m.name} v${m.version}`, kind: 'Méthode', draft: true, at: m.createdAt, route: { kind: 'section', key: 'studio', anchor: `${m.key}@${m.version}` } }));
  return [...documents, ...texts, ...drafts].sort((a, b) => b.at.localeCompare(a.at)).slice(0, max);
}
