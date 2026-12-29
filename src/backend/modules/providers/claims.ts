/**
 * Relecture d'une réponse contre les éléments qu'elle cite (D-1013) : l'état, le retard, les dates et les montants de chaque élément sont relus sur
 * ce poste, y compris ceux qui ne sont pas partis. Rien n'est envoyé. Un élément qui ne se lit plus n'est pas jugé.
 */
import type { Item, ProjectDetail } from '../../../core/contracts/entities';
import { isIsoDate } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { searchFacts } from '../../../core/domain/search-filters';
import { checkClaims, type ClaimFacts } from '../../../core/providers/check-claims';
import { moneyValues } from '../../../core/providers/known-fields';
import { boardMarks } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';
import { datedMethod, itemDates } from './contexts/item-dates';
import type { ContextCall } from './contexts/types';

interface CitedSource {
  ref: string;
  verified: boolean;
  itemId: string | null;
}

export async function gapsOf(s: WorkspaceSession, call: ContextCall, text: string, sources: readonly CitedSource[], today: string): Promise<Map<string, string[]>> {
  const projects = new Map<string, { detail: ProjectDetail; done: ReadonlySet<string> } | null>();
  const facts: ClaimFacts[] = [];
  for (const source of sources) {
    if (!source.verified || source.itemId === null) continue;
    try {
      const item = (await call('items.get', { id: source.itemId })) as Item;
      if (item.deletedAt) continue;
      if (!projects.has(item.projectId)) {
        projects.set(item.projectId, null);
        const detail = (await call('projects.get', { id: item.projectId })) as ProjectDetail;
        projects.set(item.projectId, { detail, done: boardMarks(s, detail.project).done });
      }
      const project = projects.get(item.projectId);
      if (project) facts.push(factsOf(source.ref, item, project.detail, project.done, today));
    } catch {
      // Un élément illisible ne prive jamais la personne de la réponse.
    }
  }
  try {
    return checkClaims(text, facts);
  } catch {
    return new Map();
  }
}

function factsOf(ref: string, item: Item, detail: ProjectDetail, marked: ReadonlySet<string>, today: string): ClaimFacts {
  const method = detail.method.definition;
  const type = findType(method, item.typeKey);
  const workflow = findWorkflow(method, item.typeKey);
  const state = findState(workflow, item.state);
  const facts = searchFacts(method, item, today, marked.has(item.id));
  const { dates, late } = itemDates(datedMethod(method), item, today);
  const roles = new Set(['échéance', 'à décider avant le']);
  const values = Object.values(item.fields);
  return {
    ref,
    title: item.title,
    state: state ? { label: state.label, category: state.category } : null,
    states: (workflow?.states ?? []).map((x) => ({ label: x.label, category: x.category })),
    done: !facts.open,
    late: facts.open && late,
    dates: [...new Set([...dates.filter((d) => roles.has(d.role)), ...dates].map((d) => d.value).concat(values.filter(isIsoDate)))],
    amounts: type ? moneyValues(method, item.typeKey, type.fields, item.fields) : [],
    texts: [item.title, ...values.filter((v): v is string => typeof v === 'string' && !isIsoDate(v))],
  };
}
