/** Modèles de page, de rapport, de sondage et de tâche (D-714), lus par la rubrique du Studio, l'accueil et les fenêtres de création. */
import type { WorkTemplateKind } from '../../../core/work-templates/model';
import { plural } from '../../../core/domain/text';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

export const OTHER_TEMPLATES_KEY = 'work-templates';

/** Un modèle changé ici, ou des changements reçus de l'équipe (leur avis ne dit pas lesquels). */
const isTemplateNotice = (n: { entityKind: string; entityId: string }[]) => n.some((x) => x.entityKind === 'work_template' || (x.entityKind === 'project' && x.entityId === 'team'));

export const useWorkTemplates = (kind?: WorkTemplateKind, includeArchived = false) =>
  useQuery(() => call('worktemplate.list', { ...(kind ? { kind } : {}), ...(includeArchived ? { includeArchived } : {}) }), [kind, includeArchived], isTemplateNotice);

const PARTS: Record<WorkTemplateKind, [string, string]> = { page: ['paragraphe', 'paragraphes'], report: ['encart', 'encarts'], survey: ['question', 'questions'], task: ['élément', 'éléments'], abacus: ['taille', 'tailles'] };
/** « 4 questions ». */
export const partsOf = (t: { kind: WorkTemplateKind; parts: number }): string => plural(t.parts, ...PARTS[t.kind]);
/** Sous le nom d'un modèle, dans une fenêtre de création. */
export const templateHint = (t: { kind: WorkTemplateKind; parts: number }): string => `Votre modèle, ${partsOf(t)}.`;
