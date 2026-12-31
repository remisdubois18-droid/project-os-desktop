/**
 * Essai d'un automatisme (D-980) : quels éléments il toucherait, et ce qu'il y changerait. Chaque geste est vraiment fait, avec les contrôles
 * de la méthode et les droits de la personne, puis annulé (`session.rehearse`) : l'essai dit donc aussi les refus.
 *
 * Une échéance ou une heure fixe s'essaie au jour où elle agirait. Un geste (création, statut, champ, sous-éléments) n'est pas encore arrivé :
 * il s'essaie sur les éléments ouverts, comme s'il venait de leur arriver.
 */
import { FLOW_TRIAL_LEFT, FLOW_TRIAL_SHOWN, type FlowAction, type FlowSpec, type FlowTrial, type FlowTrialChange, type FlowTrialEntry } from '../../../core/contracts/api/flows';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { applyFormulas } from '../../../core/domain/expressions';
import { displayValue } from '../../../core/domain/fields';
import { actsOnce, dueActsOn, dueOf, FLOW_CAP } from '../../../core/domain/flows';
import { nextTime } from '../../../core/domain/flow-times';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { dueField, isClosedItem, isSetAside } from '../../../core/domain/work-due';
import { applyTransitionEffects, matchingTransitions, transitionAsks, withEffects } from '../../../core/domain/workflow';
import { liftedEffects } from '../../../core/visits/lifted';
import { assigneeOf } from '../../../core/reminders/work';
import { localDay } from '../../../core/reminders/personal';
import { boardMarks } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';
import { dueOfPassage } from '../core/passage-who';
import { ownPersonName } from '../core/person-names';
import { changedKeys, type Effect } from './undo';

export type Heard = (kind: 'comment' | 'remind' | 'message', text: string) => void;

/** Ce que le moteur prête à l'essai : ses propres règles et ses propres gestes. */
export interface TrialEngine {
  since: string;
  /** « élément échéance » déjà traités. */
  seen: ReadonlySet<string>;
  /** Heure du poste, à la minute. */
  minute: string;
  partOf(item: Item): 'then' | 'otherwise' | null;
  act(a: FlowAction, itemId: string | null, heard: Heard): Effect[];
  reasonOf(e: unknown): string;
}

/** Un élément et le moment où l'automatisme agirait, en AAAA-MM-JJTHH:MM ; `null` : maintenant. */
interface Candidate {
  item: Item;
  at: string | null;
}

const named = ({ id, ref, title }: Item) => ({ id, ref, title });

export function tryFlow(s: WorkspaceSession, project: Project, def: MethodDefinition, spec: FlowSpec, engine: TrialEngine): FlowTrial {
  const today = s.today();
  const { when } = spec;
  const next = when.kind === 'schedule' ? nextTime(when.every, when.at, engine.minute) : null;
  const timed = when.kind === 'due' || when.kind === 'schedule';
  const at = <T>(moment: string | null, fn: () => T): T => (moment === null ? fn() : s.atInstant(new Date(moment).toISOString(), fn));

  return s.rehearse(() => {
    if (actsOnce(spec)) {
      const entry = at(next, () => tryOn(s, def, spec, 'then', null, next?.slice(0, 10) ?? null, engine));
      return { total: 1, then: 1, otherwise: 0, aside: 0, entries: [entry], left: [], asked: [], next, overCap: false };
    }
    const asked = new Set<string>();
    const me = ownPersonName(s);
    const judged = candidates(s, project, def, spec, engine, next, today).map((c) => {
      const item = asIfHappened(s, def, spec, c.item, me, asked);
      return { ...c, item, part: at(c.at, () => engine.partOf(item)) };
    });
    const acting = judged.flatMap((c) => (c.part === null ? [] : [{ ...c, part: c.part }]));
    const left = judged.filter((c) => c.part === null);
    const perDay = new Map<string, number>();
    if (timed) for (const c of acting) perDay.set(c.at?.slice(0, 10) ?? today, (perDay.get(c.at?.slice(0, 10) ?? today) ?? 0) + 1);
    return {
      total: judged.length,
      then: acting.filter((c) => c.part === 'then').length,
      otherwise: acting.filter((c) => c.part === 'otherwise').length,
      aside: left.length,
      entries: acting.slice(0, FLOW_TRIAL_SHOWN).map((c) => at(c.at, () => tryOn(s, def, spec, c.part, c.item, timed ? (c.at?.slice(0, 10) ?? today) : null, engine))),
      left: left.slice(0, FLOW_TRIAL_LEFT).map((c) => named(c.item)),
      asked: [...asked],
      next,
      overCap: Math.max(0, ...perDay.values()) > FLOW_CAP,
    };
  });
}

/** Éléments ouverts que ce départ peut concerner : les échéances les plus proches d'abord, sinon les derniers créés. */
function candidates(s: WorkspaceSession, project: Project, def: MethodDefinition, spec: FlowSpec, engine: TrialEngine, next: string | null, today: string): Candidate[] {
  const { when } = spec;
  const type = findType(def, spec.typeKey);
  const marks = boardMarks(s, project);
  // Une fiche abîmée ne fait pas échouer l'essai des autres.
  const open = s.items.listReadable({ projectId: project.id, typeKeys: [spec.typeKey] }).filter((i) => !isClosedItem(def, i, marks.done.has(i.id)) && !isSetAside(def, i, marks));
  if (when.kind === 'due') {
    return open
      .flatMap((item) => {
        const due = dueOf(type, item);
        if (due === null || Number.isNaN(Date.parse(due)) || engine.seen.has(`${item.id} ${due}`)) return [];
        const created = localDay(new Date(item.createdAt));
        const on = dueActsOn(when.days, due, today, created > engine.since ? created : engine.since);
        return on === null ? [] : [{ item, on }];
      })
      .sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))
      .map(({ item, on }) => ({ item, at: on === today ? null : `${on}T12:00` }));
  }
  if (when.kind === 'schedule') return open.map((item) => ({ item, at: next }));
  if (when.kind !== 'children') return open.reverse().map((item) => ({ item, at: null }));
  const parents = new Set(s.db.all<{ id: string }>('SELECT DISTINCT parent_id AS id FROM items WHERE project_id = ? AND parent_id IS NOT NULL AND deleted_at IS NULL', project.id).map((r) => r.id));
  return open.reverse().filter((i) => parents.has(i.id)).map((item) => ({ item, at: null }));
}

/**
 * « Quand il passe à … » : l'élément y est déjà passé, avec les champs que ce passage met à jour (D-596). Écrit tel quel, sans les contrôles du
 * passage : c'est à la personne de le faire. `asked` reçoit les champs qu'il lui demandera : l'essai ne connaît pas la réponse.
 */
function asIfHappened(s: WorkspaceSession, def: MethodDefinition, spec: FlowSpec, item: Item, me: string, asked: Set<string>): Item {
  const { when } = spec;
  const type = findType(def, item.typeKey);
  const workflow = findWorkflow(def, item.typeKey);
  if (when.kind !== 'state' || when.to === null || item.state === when.to || !type || !workflow) return item;
  const passage = matchingTransitions(workflow, item.state, when.to, type.key)[0] ?? null;
  for (const { field } of transitionAsks(passage, item, when.to, type.fields)) asked.add(type.fields.find((f) => f.key === field)?.label ?? field);
  const written = applyTransitionEffects(type.fields, withEffects(passage, liftedEffects(def, type.key, item.state, when.to)), item.fields, { today: s.today(), me, due: dueOfPassage(s, def, item.projectId, type.key) });
  const fields = written === item.fields ? written : applyFormulas(type.fields, written, item.title);
  s.db.run('UPDATE items SET state = ?, fields = ? WHERE id = ?', when.to, JSON.stringify(fields), item.id);
  return { ...item, state: when.to, fields };
}

/** Fait les gestes sur un élément, note ce qui a changé, puis annule : le suivant part de l'état d'aujourd'hui. */
function tryOn(s: WorkspaceSession, def: MethodDefinition, spec: FlowSpec, part: 'then' | 'otherwise', item: Item | null, on: string | null, engine: TrialEngine): FlowTrialEntry {
  const entry = { item: item && named(item), on, part };
  try {
    const changes = s.rehearse(() => {
      const before = item && s.items.get(item.id);
      const made: FlowTrialChange[] = [];
      for (const a of spec[part] ?? []) {
        for (const e of engine.act(a, item?.id ?? null, (kind, text) => made.push({ kind, text }))) {
          if (e.kind !== 'create') continue;
          const created = s.items.get(e.item);
          const due = created.fields[dueField(def, created.typeKey)?.key ?? ''];
          made.push({ kind: 'create', type: findType(def, created.typeKey)?.label ?? '', title: created.title, person: assigneeOf(def, created) ?? '', due: typeof due === 'string' ? due : null, child: !!created.parentId });
        }
      }
      // Les champs ensemble, du départ à l'arrivée : ce que la personne trouverait dans la fiche.
      return [...(before ? differences(def, before, s.items.get(before.id)) : []), ...made];
    });
    return { ...entry, status: changes.length > 0 ? 'acts' : 'same', changes, why: '' };
  } catch (e) {
    return { ...entry, status: 'refused', changes: [], why: engine.reasonOf(e) };
  }
}

function differences(def: MethodDefinition, before: Item, after: Item): FlowTrialChange[] {
  const type = findType(def, before.typeKey);
  const workflow = findWorkflow(def, before.typeKey);
  const state = (i: Item) => (i.state === null ? '' : (findState(workflow, i.state)?.label ?? i.state));
  return [
    ...(before.state === after.state ? [] : [{ kind: 'field' as const, label: 'Statut', before: state(before), after: state(after) }]),
    ...changedKeys(after.fields, before.fields).flatMap((key) => {
      const field = type?.fields.find((f) => f.key === key);
      return field ? [{ kind: 'field' as const, label: field.label, before: displayValue(field, before.fields[key]), after: displayValue(field, after.fields[key]) }] : [];
    }),
  ];
}
