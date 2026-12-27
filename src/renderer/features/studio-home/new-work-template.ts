/** Points de départ d'un modèle de page, de rapport, de sondage ou de tâche créé dans « Modèles » (D-736), sans passer par un projet. */
import { PAGE_STARTERS } from '../../../core/documents/page-docx';
import type { MethodDefinition } from '../../../core/contracts/method';
import { copyableTypes } from '../../../core/domain/project-copy';
import { emptyReport, REPORT_TEMPLATES } from '../../../core/portfolio/report-templates';
import { addItem, emptyProjectTemplate } from '../../../core/project-templates';
import { fromTemplate, newQuestion, SURVEY_TEMPLATES } from '../../../core/surveys';
import type { WorkTemplateContent, WorkTemplateKind } from '../../../core/work-templates/model';

export type WrittenKind = Exclude<WorkTemplateKind, 'task'>;
export interface Starter {
  key: string;
  label: string;
  hint: string;
  content: (title: string) => WorkTemplateContent;
}

export const STARTERS: Record<WrittenKind, readonly Starter[]> = {
  page: PAGE_STARTERS.map((s) => ({ key: s.key, label: s.label, hint: s.hint, content: () => ({ kind: 'page', blocks: s.blocks.flatMap((b) => (b.kind === 'keep' ? [] : [b])) }) as WorkTemplateContent })),
  report: [
    { key: 'vide', label: 'Rapport vide', hint: 'Vous choisissez chaque encart.', content: () => ({ kind: 'report', definition: emptyReport('€') }) },
    ...REPORT_TEMPLATES.map((t) => ({ key: t.key, label: t.name, hint: t.hint, content: (): WorkTemplateContent => ({ kind: 'report', definition: emptyReport('€', t.widgets) }) })),
  ],
  survey: [
    { key: 'vide', label: 'Une seule question', hint: 'Vous écrivez toutes les autres.', content: (title) => ({ kind: 'survey', questionnaire: { title: title.slice(0, 200), intro: '', info: '', questions: [newQuestion([], 'Votre première question', 'text')] } }) },
    ...SURVEY_TEMPLATES.map((t) => ({ key: t.key, label: t.label, hint: t.description, content: (): WorkTemplateContent => ({ kind: 'survey', questionnaire: fromTemplate(t.key) }) })),
  ],
};

/** Une tâche seule, d'un jour : ses sous-tâches s'ajoutent dans l'éditeur. */
export function newTaskTemplate(method: { key: string; version: string; name: string; definition: MethodDefinition }, typeKey: string, title: string): WorkTemplateContent {
  const type = method.definition.objectTypes.find((t) => t.key === typeKey)!;
  return { kind: 'task', task: addItem(emptyProjectTemplate(method), type, title, null).content };
}
/** Sortes d'élément proposées : une tâche d'abord. */
export const taskTypes = (def: MethodDefinition) => [...copyableTypes(def.objectTypes)].sort((a, b) => Number(b.traits.includes('action')) - Number(a.traits.includes('action')));
