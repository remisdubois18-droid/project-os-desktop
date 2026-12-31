/**
 * Relecture d'une réponse contre les éléments qu'elle cite (D-1013) : l'état, le retard, les dates et les montants de chaque élément sont relus sur
 * ce poste, y compris ceux qui ne sont pas partis. Rien n'est envoyé. Un élément qui ne se lit plus n'est pas jugé.
 */
import type { Item, ProjectDetail } from '../../../core/contracts/entities';
import { isIsoDate } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { searchFacts } from '../../../core/domain/search-filters';
import { isSetAside, type BoardMarks } from '../../../core/domain/work-due';
import { checkClaims, type ClaimFacts } from '../../../core/providers/check-claims';
import { moneyValues } from '../../../core/providers/known-fields';
import { vatOf } from '../../../core/vat/convert';
import { parentsIn } from '../../../core/vat/items';
import { shownOf } from '../../../core/vat/shown';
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
  const projects = new Map<string, { detail: ProjectDetail; marks: BoardMarks; items: readonly Item[] } | null>();
  const facts: ClaimFacts[] = [];
  for (const source of sources) {
    if (!source.verified || source.itemId === null) continue;
    try {
      const item = (await call('items.get', { id: source.itemId })) as Item;
      if (item.deletedAt) continue;
      if (!projects.has(item.projectId)) {
        projects.set(item.projectId, null);
        const detail = (await call('projects.get', { id: item.projectId })) as ProjectDetail;
        // TVA gérée (D-1151) : le taux d'une pièce peut venir d'une autre fiche du projet.
        const items = vatOf(detail.project.fields) ? s.items.list({ projectId: item.projectId }) : [];
        projects.set(item.projectId, { detail, marks: boardMarks(s, detail.project), items });
      }
      const project = projects.get(item.projectId);
      if (project) facts.push(factsOf(source.ref, item, project, today));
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

function factsOf(ref: string, item: Item, { detail, marks, items }: { detail: ProjectDetail; marks: BoardMarks; items: readonly Item[] }, today: string): ClaimFacts {
  const method = detail.method.definition;
  const type = findType(method, item.typeKey);
  const workflow = findWorkflow(method, item.typeKey);
  const state = findState(workflow, item.state);
  const facts = searchFacts(method, item, today, isSetAside(method, item, marks));
  const { dates, late } = itemDates(datedMethod(method), item, today);
  const roles = new Set(['échéance', 'à décider avant le']);
  const values = Object.values(item.fields);
  const vat = vatOf(detail.project.fields);
  const written = type ? moneyValues(method, item.typeKey, type.fields, item.fields) : [];
  return {
    ref,
    title: item.title,
    state: state ? { label: state.label, category: state.category } : null,
    states: (workflow?.states ?? []).map((x) => ({ label: x.label, category: x.category })),
    done: !facts.open,
    late: facts.open && late,
    dates: [...new Set([...dates.filter((d) => roles.has(d.role)), ...dates].map((d) => d.value).concat(values.filter(isIsoDate)))],
    // Le même montant en HT, en TTC, ou sa TVA, n'est pas un écart.
    amounts: vat && written.length > 0 ? [...new Set([...written, ...(shownOf(method, vat, item, parentsIn(items))?.amounts ?? [])])] : written,
    texts: [item.title, ...values.filter((v): v is string => typeof v === 'string' && !isIsoDate(v))],
  };
}
