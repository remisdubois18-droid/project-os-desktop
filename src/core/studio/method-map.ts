/**
 * Schéma de la méthode (D-763) : ce que chaque étape demande (documents, réunions, validations), dans l'ordre où on le lit, et les cases que
 * l'on peut choisir pour les régler. Fonctions pures sur la définition ; aucune place n'est calculée ici ni enregistrée dans la méthode.
 */
import { STARTER_MODULE_ID, type MethodDefinition, type MilestoneDef } from '../contracts/method';
import type { Deliverable, ExitPoint, ExpectedMeeting } from '../contracts/method-v2';
import { EVIDENCE_LABELS, evidenceOf } from '../domain/obligations';
import { deliverablesAt, updateDeliverable } from './deliverable-editing';
import { meetingsAt, updateMeeting } from './meeting-editing';
import { rulesOf } from './rule-editing';

/** Case du schéma. `end` : la colonne « Fin du projet » ; `rules`, `roles` et `workflow` valent pour toute la méthode. */
export type MapItem =
  | { kind: 'step'; key: string }
  | { kind: 'document' | 'meeting'; id: string }
  | { kind: 'point'; step: string; id: string }
  | { kind: 'exit'; step: string }
  | { kind: 'end' | 'closure' | 'rules' | 'roles' }
  | { kind: 'workflow'; index: number };

export interface MapCard {
  item: MapItem;
  label: string;
  /** Obligatoire (trait plein) ou facultatif, pour information, libre (tirets). */
  firm: boolean;
  /** Ce qu'on lit sous le nom, du plus important au moins important. */
  notes: string[];
  /** Point qui demande ce document ou cette réunion : les deux cases s'éclairent ensemble. */
  asks?: string | undefined;
}

export interface MapColumn {
  /** Clé de l'étape ; `null` : la fin du projet. */
  key: string | null;
  documents: MapCard[];
  meetings: MapCard[];
  points: MapCard[];
  /** Sortie de l'étape, ou clôture du projet. */
  gate: MapCard;
  /** Éléments attendus par leur sorte et éléments créés au départ du projet, déjà en mots. */
  others: string[];
}

export const FREE_GATE = 'Passage libre';
export const FREE_CLOSURE = 'Clôture libre';
export const AUTO_CREATED = 'créé d’office';
export const BY_CASE = 'selon le cas';

/** Identité d'une case, en un texte. */
export const itemKey = (item: MapItem): string => [item.kind, ...('step' in item ? [item.step] : []), 'id' in item ? item.id : 'key' in item ? item.key : 'index' in item ? item.index : ''].join(' ');
export const sameItem = (a: MapItem | null, b: MapItem | null): boolean => a !== null && b !== null && itemKey(a) === itemKey(b);

/** Le jalon ne porte rien : une simple décision, sans prérequis ni décideur. */
const isFree = (m: MilestoneDef | undefined): boolean => !m || (m.checks.length === 0 && !m.label && !m.deciderRole);

/** Éléments qu'une règle « Si… alors… » vise : leur obligation dépend du projet. */
function ruledIds(def: MethodDefinition): Set<string> {
  return new Set(rulesOf(def).flatMap((r) => r.then.filter((e) => e.target.kind !== 'projectField').map((e) => `${e.target.kind}:${e.target.id}`)));
}

function milestoneNotes(def: MethodDefinition, m: MilestoneDef): string[] {
  const decider = m.deciderRole ? (def.projectRoles?.find((r) => r.key === m.deciderRole)?.label ?? 'rôle absent de la méthode') : null;
  return [
    ...(decider ? [`${m.strict === true ? 'seul à décider :' : m.approval === 'reserved' ? 'réservé à' : 'décide :'} ${decider}`] : []),
    ...(m.checks.length > 0 ? [`${m.checks.length} prérequis`] : []),
    ...(m.derogable ? ['exception possible'] : []),
  ];
}

function gateCard(def: MethodDefinition, m: ExitPoint | undefined, item: MapItem, named: string, free: string): MapCard {
  if (!m || isFree(m)) return { item, label: free, firm: false, notes: ['une simple décision'], asks: m?.id };
  return { item, label: m.label ?? named, firm: true, notes: milestoneNotes(def, m), asks: m.id };
}

/** Points de l'étape par identifiant, avec leur nom : un document dit la validation qui le demande. */
function askedBy(def: MethodDefinition, element: Pick<Deliverable | ExpectedMeeting, 'phase' | 'point'>): string[] {
  const step = def.phases.find((p) => p.key === element.phase);
  const point = element.point === undefined ? undefined : step?.points?.find((p) => p.id === element.point);
  return point ? [`pour « ${point.label} »`] : [];
}

/** Le projet crée l'élément lui-même (D-767). */
const onItsOwn = (element: Pick<Deliverable | ExpectedMeeting, 'autoCreate'>): string[] => (element.autoCreate === undefined ? [] : [AUTO_CREATED]);

const obligation = (required: boolean, byCase: boolean, feminine: boolean): string[] => [required ? 'obligatoire' : feminine ? 'facultative' : 'facultatif', ...(byCase ? [BY_CASE] : [])];

function othersAt(def: MethodDefinition, key: string): string[] {
  const kinds = (def.phases.find((p) => p.key === key)?.deliverableTypes ?? []).flatMap((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? []);
  const block = def.modules?.[STARTER_MODULE_ID] as { items?: unknown } | undefined;
  const starters = (Array.isArray(block?.items) ? (block.items as { title?: unknown; phase?: unknown }[]) : []).filter((i) => i && i.phase === key && typeof i.title === 'string');
  return [
    ...(kinds.length > 0 ? [`À prévoir : ${kinds.join(', ')}`] : []),
    ...(starters.length > 0 ? [`${starters.length === 1 ? 'Créé' : 'Créés'} au départ : ${starters.map((s) => s.title as string).join(', ')}`] : []),
  ];
}

function columnAt(def: MethodDefinition, key: string | null, ruled: ReadonlySet<string>): MapColumn {
  const step = key === null ? undefined : def.phases.find((p) => p.key === key);
  return {
    key,
    documents: deliverablesAt(def, key).map((d) => {
      const evidence = evidenceOf(d).level;
      return {
        item: { kind: 'document', id: d.id },
        label: d.label,
        firm: d.obligation === 'required',
        notes: [...obligation(d.obligation === 'required', d.appliesByDefault === false || ruled.has(`deliverable:${d.id}`), false), ...onItsOwn(d), ...askedBy(def, d), ...(evidence === 'state' ? [] : [`preuve : ${EVIDENCE_LABELS[evidence].toLowerCase()}`])],
        asks: d.point,
      };
    }),
    meetings: meetingsAt(def, key).map((m) => ({
      item: { kind: 'meeting', id: m.id },
      label: m.label,
      firm: m.obligation === 'required',
      notes: [...obligation(m.obligation === 'required', m.appliesByDefault === false || ruled.has(`meeting:${m.id}`), true), ...onItsOwn(m), ...askedBy(def, m)],
      asks: m.point,
    })),
    points: (step?.points ?? []).map((p) => ({
      item: { kind: 'point', step: step!.key, id: p.id },
      label: p.label,
      firm: p.level === 'required',
      notes: [p.level === 'required' ? 'obligatoire' : 'pour information', ...(p.appliesByDefault === false || ruled.has(`point:${p.id}`) ? [BY_CASE] : []), ...milestoneNotes(def, p)],
      asks: p.id,
    })),
    gate: step ? gateCard(def, step.exit, { kind: 'exit', step: step.key }, 'Fin de l’étape', FREE_GATE) : gateCard(def, def.closure, { kind: 'closure' }, 'Clôture du projet', FREE_CLOSURE),
    others: key === null ? [] : othersAt(def, key),
  };
}

/** Colonnes du schéma : une par étape, puis la fin du projet. */
export function methodColumns(def: MethodDefinition): MapColumn[] {
  const ruled = ruledIds(def);
  return [...def.phases.map((p) => columnAt(def, p.key, ruled)), columnAt(def, null, ruled)];
}

/** Étape qui porte la case ; `null` : la fin du projet ou toute la méthode ; `undefined` : la case n'existe plus. */
export function stepOfItem(def: MethodDefinition, item: MapItem): string | null | undefined {
  const step = (key: string) => def.phases.find((p) => p.key === key);
  switch (item.kind) {
    case 'step':
      return step(item.key)?.key;
    case 'exit':
      return step(item.step)?.key;
    case 'point':
      return step(item.step)?.points?.some((p) => p.id === item.id) ? item.step : undefined;
    case 'document':
      return def.deliverables?.find((d) => d.id === item.id)?.phase;
    case 'meeting':
      return def.expectedMeetings?.find((m) => m.id === item.id)?.phase;
    case 'workflow':
      // Une méthode sans statuts garde une case, pour en ajouter.
      return def.workflows[item.index] || (item.index === 0 && def.workflows.length === 0) ? null : undefined;
    default:
      return null;
  }
}

/** Case que vise un chemin de la méthode (un problème à corriger) ; `null` : ce réglage n'est pas dans le schéma. */
export function itemAtPath(def: MethodDefinition, path: string | undefined): MapItem | null {
  const [root, rank, part, sub] = (path ?? '').replace(/\[(\d+)\]/g, '.$1').split('.');
  const at = Number(rank);
  if (root === 'deliverables' && def.deliverables?.[at]) return { kind: 'document', id: def.deliverables[at].id };
  if (root === 'expectedMeetings' && def.expectedMeetings?.[at]) return { kind: 'meeting', id: def.expectedMeetings[at].id };
  if (root === 'closure') return { kind: 'closure' };
  const step = root === 'phases' ? def.phases[at] : undefined;
  if (step && part === 'exit') return { kind: 'exit', step: step.key };
  const point = part === 'points' && sub !== undefined ? step?.points?.[Number(sub)] : undefined;
  return step && point ? { kind: 'point', step: step.key, id: point.id } : null;
}

type Edit = { def: MethodDefinition } | { refused: string };

/** Nom de la sortie d'une étape ou de la clôture, comme sur sa case. */
export const gateLabel = (def: MethodDefinition, step: string | null): string => methodColumns(def).find((c) => c.key === step)?.gate.label ?? FREE_GATE;

/**
 * Range un document ou une réunion dans une autre étape (`null` : la fin du projet). Le point qui le demandait reste dans son étape :
 * l'élément est alors contrôlé à la sortie de la nouvelle, et `detached` le dit. À la même place, la méthode est rendue telle quelle.
 */
export function moveElement(def: MethodDefinition, item: { kind: 'document' | 'meeting'; id: string }, phase: string | null): { def: MethodDefinition; detached?: string } | { refused: string } {
  if (phase !== null && !def.phases.some((p) => p.key === phase)) return { refused: 'Cette étape n’existe plus.' };
  const now = (item.kind === 'document' ? def.deliverables : def.expectedMeetings)?.find((e) => e.id === item.id);
  if (!now) return { refused: 'Cet élément n’existe plus.' };
  if (now.phase === phase) return { def };
  const asked = def.phases.find((p) => p.key === now.phase)?.points?.find((p) => p.id === now.point);
  const place = <E extends { id: string; phase: string | null; point?: string | undefined }>(list: readonly E[] | undefined): E[] =>
    (list ?? []).map((e) => {
      if (e.id !== item.id || e.phase === phase) return e;
      const { point: _p, ...rest } = e;
      return { ...rest, phase } as E;
    });
  return {
    def: item.kind === 'document' ? { ...def, deliverables: place(def.deliverables) } : { ...def, expectedMeetings: place(def.expectedMeetings) },
    ...(asked ? { detached: `« ${now.label} » a changé d’étape : la validation « ${asked.label} » ne le demande plus.` } : {}),
  };
}

/** Rattache un document ou une réunion à une validation, au besoin en le changeant d'étape. */
export function askElementFor(def: MethodDefinition, item: { kind: 'document' | 'meeting'; id: string }, target: MapItem): Edit {
  const phase = stepOfItem(def, target);
  if (phase === undefined) return { refused: 'Cette validation n’existe plus.' };
  const moved = moveElement(def, item, phase);
  if ('refused' in moved) return moved;
  const wanted = target.kind === 'point' ? target.id : undefined;
  if (moved.def === def && (item.kind === 'document' ? def.deliverables : def.expectedMeetings)?.find((e) => e.id === item.id)?.point === wanted) return { def };
  const patch = { point: wanted ?? null };
  return item.kind === 'document' ? updateDeliverable(moved.def, item.id, patch) : updateMeeting(moved.def, item.id, patch);
}
