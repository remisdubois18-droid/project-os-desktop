/**
 * Objets de projet (actions, décisions, réunions…) : identité stable, référence lisible,
 * valeurs validées selon la méthode, transitions de workflow contrôlées (UC-07, UC-10, UC-16).
 * Toutes les vues lisent et écrivent ces mêmes objets : il n'existe aucune copie par vue.
 */
import { PosError, type Issue } from '../../../core/contracts/errors';
import type { FieldValues, Item, Project, Provenance, TransitionOption, UnreadableItem } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { jsonEqual } from '../../../core/domain/canonical';
import { diffRecords } from '../../../core/domain/diff';
import { outOfLimits, settleComputed, valuesForRules, withoutFields } from '../../../core/domain/computed-limits';
import { applyFormulas } from '../../../core/domain/expressions';
import { applyFieldPatch, missingRequired, withoutToday } from '../../../core/domain/fields';
import { dependentIssues } from '../../../core/domain/field-rules';
import { evaluateRules } from '../../../core/domain/rules';
import { findType, findWorkflow, stateCategory } from '../../../core/domain/method-model';
import { withLastPayment } from '../../../core/procurement/invoice-pay';
import { ProjectMoney } from '../../../core/procurement/passage-warning';
import { futureDecisionWarning } from '../../../core/decisions/future-date';
import { campaignWarning } from '../../../core/quality/campaigns';
import { waveWarning } from '../../../core/rollout/waves';
import { liftedEffects } from '../../../core/visits/lifted';
import { linkedResolver, type LinkedResolver } from '../../../core/domain/conditions';
import { fileLinkId, fileLinkName, linkedIds, mapLinked } from '../../../core/domain/link-fields';
import { transitionOptions } from '../../../core/domain/workflow';
import { isBlankText } from '../../../core/domain/text';
import { parseJson } from '../../util/json';
import { logTech } from '../../app/tech-log';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import type { UndoTarget } from '../types';
import { notFound, requireRev } from './errors';
import { instantOfId, isValidRank, rankForNewItem } from '../../../core/domain/rank';
import { decideCreation, decideTransition, rejectComputedFields } from '../../../core/domain/item-decisions';
import { judgeParentMove, WBS_MAX_DEPTH } from '../../../core/domain/wbs-tree';
import { checkProgress, progressOf } from '../../../core/domain/actual-progress';
import { toIsoDate } from '../../../core/domain/dates';
import { withoutUndoneMoves } from '../../../core/domain/undone-moves';
import { unreadableNames } from '../../../core/domain/unreadable-items';
import type { DayHalves } from '../../../core/domain/day-halves';
import { checkScheduling, schedulingOf, type ConstraintType, type TaskConstraint } from '../../../core/domain/task-constraint';
import { readPauses, writtenPauses, type TaskPause } from '../../../core/domain/task-pauses';
// BAO-8, relance 1 de 4a (D-271, CH-211) : données de l'outil d'une ligne budgétaire (cause, coût, « vu », somme gardée).
// Relance 2 (CH-231) : lecture tolérante (`toolReadFields`) ; (CH-233) : marque « dépassement disparu » à l'écriture.
import { paidOverrunGoneMark } from '../../../core/finance/budget-outlook';
import { toolFields, toolReadFields } from '../../../core/domain/tool-fields';
import { dueOfPassage, passageWhoOf } from './passage-who';
import { ownPersonName, settlePersonFields } from './person-names';

/** Délai pour annuler un changement de statut (D-605). */
export const UNDO_TRANSITION_MS = 10 * 60 * 1000;
const UNDO_CHANGED = 'Le statut ou une valeur a changé depuis : rien n’est annulé.';
const UNDO_NOT_HERE = 'Ce changement de statut a eu d’autres effets : changez le statut dans la fiche.';
const UNDO_TOO_LATE = 'Un changement de statut s’annule dans les dix minutes, par la personne qui l’a fait. Changez le statut dans la fiche.';

type Change = { field: string; before: unknown; after: unknown };
const changesOf = (e: Pick<StateEvent, 'changes'> | undefined): Change[] => (e ? parseJson<Change[]>(e.changes, []) : []);
const stateChange = (e: Pick<StateEvent, 'changes'> | undefined): Change | undefined => changesOf(e).find((c) => c.field === 'state');

interface StateEvent {
  id: string;
  seq: number;
  action: string;
  at: string;
  actor_id: string | null;
  actor_name: string | null;
  changes: string;
  data: string | null;
  correlation_id: string | null;
}

export interface ItemRow {
  id: string;
  project_id: string;
  type_key: string;
  ref: string;
  seq: number;
  title: string;
  state: string | null;
  fields: string;
  origin: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  deleted_at: string | null;
  phase: string | null;
  /** Rang d'ordre manuel (D1A) ; vide : sans rang. */
  rank: string;
  /** Document attendu que porte l'élément (SM-17) ; nul : élément libre. */
  method_element?: string | null;
  /** Parent dans le découpage du projet (BAO-2) ; nul : à la racine. */
  parent_id?: string | null;
  /** Avancement réel (D-333) ; nuls : rien de saisi. */
  percent_complete?: number | null;
  actual_start?: string | null;
  actual_end?: string | null;
  /** Contrainte de date et date limite (D-555) ; nuls : aucune. */
  constraint_type?: string | null;
  constraint_date?: string | null;
  deadline?: string | null;
  /** Place parmi les lignes du planning (D-945) ; nul : celle de la référence. */
  plan_rank?: string | null;
  /** Demi-journées (D-1368) : 1, commence l'après-midi ; 1, finit à midi. */
  start_half?: number | null;
  end_half?: number | null;
  /** Arrêts (D-1555), en JSON ; nul : aucun. */
  pauses?: string | null;
}

export const isFieldValue = (value: unknown): boolean =>
  value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) || (Array.isArray(value) && value.every((v) => typeof v === 'string'));

export const ORIGIN_KINDS: readonly string[] = ['manual', 'proposal', 'import', 'connector'];

/** Ce que la méthode ne sait pas lire dans des valeurs enregistrées ; `null` : elle n'a pas ce type. */
export function fieldIssues(def: MethodDefinition, typeKey: string, fields: Record<string, unknown>): Issue[] | null {
  const type = findType(def, typeKey);
  return type ? applyFieldPatch([...type.fields, ...toolReadFields(def, type.key)], {}, fields).issues : null;
}

export const pausesRead = (raw: string | null | undefined): Pick<Item, 'pauses'> => {
  const pauses = readPauses(raw);
  return pauses ? { pauses } : {};
};

export function toItem(r: ItemRow): Item {
  const fields = parseJson<FieldValues>(r.fields, {});
  if (!Object.values(fields).every(isFieldValue)) {
    throw new PosError('WORKSPACE_INVALID', 'Les champs enregistrés de cet élément sont invalides. Rien n’a été modifié : conservez une copie de l’Espace de travail pour sa récupération.', { entityId: r.id, column: 'fields' });
  }
  const origin = parseJson<Provenance>(r.origin, { kind: 'manual' });
  if (!ORIGIN_KINDS.includes(origin.kind)) {
    throw new PosError('WORKSPACE_INVALID', 'La provenance enregistrée de cet élément est invalide. Rien n’a été modifié.', { entityId: r.id, column: 'origin' });
  }
  return {
    id: r.id,
    projectId: r.project_id,
    typeKey: r.type_key,
    ref: r.ref,
    title: r.title,
    state: r.state,
    fields,
    phase: r.phase ?? null,
    origin,
    createdAt: r.created_at,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
    rev: Number(r.rev),
    deletedAt: r.deleted_at,
    ...(r.rank ? { rank: r.rank } : {}),
    ...(r.method_element ? { methodElement: r.method_element } : {}),
    ...(r.parent_id ? { parentId: r.parent_id } : {}),
    ...(r.percent_complete !== null && r.percent_complete !== undefined && Number(r.percent_complete) !== 0 ? { percentComplete: Number(r.percent_complete) } : {}),
    ...(r.actual_start ? { actualStart: r.actual_start } : {}),
    ...(r.actual_end ? { actualEnd: r.actual_end } : {}),
    ...(r.constraint_type ? { constraintType: r.constraint_type as ConstraintType } : {}),
    ...(r.constraint_type && r.constraint_date ? { constraintDate: r.constraint_date } : {}),
    ...(r.deadline ? { deadline: r.deadline } : {}),
    ...(r.plan_rank ? { planRank: r.plan_rank } : {}),
    ...(r.start_half ? { startHalf: true as const } : {}),
    ...(r.end_half ? { endHalf: true as const } : {}),
    ...pausesRead(r.pauses),
  };
}

/**
 * Objets liés à `item` pour les conditions `linked` des transitions (fiche SCR-A1) : règle unique, utilisée par
 * `items.transition`, `items.availableTransitions` et la synchronisation. Chargement à la demande (seulement si une
 * condition `linked` est évaluée). Les objets supprimés sont ignorés ; tous les autres comptent.
 */
export function itemLinkedResolver(s: WorkspaceSession, def: MethodDefinition, item: { id: string; projectId: string }): LinkedResolver {
  return (q) => {
    const items = s.items.list({ projectId: item.projectId, typeKeys: [q.typeKey] });
    const links = 'link' in q.via ? s.links.list({ projectId: item.projectId, itemId: item.id, kind: q.via.link, includeIncoming: true }) : undefined;
    return linkedResolver(def, item.id, { items, links })(q);
  };
}

interface ListParams {
  projectId: string;
  typeKeys?: string[] | undefined;
  ids?: string[] | undefined;
  includeDeleted?: boolean | undefined;
}

export class ItemService {
  constructor(private readonly s: WorkspaceSession) {}

  get(id: string): Item {
    const row = this.s.db.get<ItemRow>('SELECT * FROM items WHERE id = ?', id);
    if (!row) throw notFound('Élément', id);
    return this.readItem(row);
  }

  /** Refuse un projet qui a une fiche abîmée : à qui réécrit, fige, décide ou envoie, il ne doit rien manquer sans le savoir. */
  list(params: ListParams): Item[] {
    return this.rowsOf(params, (row, definition) => [this.readItem(row, definition)]);
  }

  /**
   * Même liste, pour montrer : une fiche abîmée ne ferme pas celle des autres. Elle s'y montre sans les valeurs que l'application ne sait pas lire, ou
   * n'y est pas si rien ne la rend lisible. `get` la refuse toujours : rien ne s'enregistre par-dessus.
   */
  listReadable(params: ListParams): Item[] {
    return this.rowsOf(params, (row, definition) => this.readListed(row, definition));
  }

  /** Fiches abîmées, hors corbeille sauf demande : absentes de `listReadable`, ou montrées sans ce qui ne se lit pas. `get` les refuse toutes. */
  unreadable(params: ListParams): UnreadableItem[] {
    return this.rowsOf(params, (row, definition) => {
      try {
        this.readItem(row, definition);
        return [];
      } catch (e) {
        if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') throw e;
        return [
          {
            id: row.id,
            ref: row.ref,
            title: row.title,
            reason: findType(definition, row.type_key) ? 'values' : 'type',
            shown: this.readListed(row, definition).length > 0,
            ...(row.deleted_at ? { deleted: true as const } : {}),
          },
        ];
      }
    });
  }

  /** `list`, dont le refus nomme les fiches abîmées : pour ce qui fige ou écrit dans un fichier. */
  whole(params: ListParams): Item[] {
    try {
      return this.list(params);
    } catch (e) {
      const damaged = PosError.is(e) && e.code === 'WORKSPACE_INVALID' ? this.unreadable(params) : [];
      if (damaged.length === 0) throw e;
      const [who, forget] = damaged.length > 1 ? ['ces fiches ne se lisent pas', 'les oublier'] : ['cette fiche ne se lit pas', 'l’oublier'];
      throw new PosError(
        'WORKSPACE_INVALID',
        `Projet « ${this.s.projects.get(params.projectId).name} », ${who} : ${unreadableNames(damaged)}. Rien n’a été écrit, pour ne pas ${forget} sans le dire.`,
        { entityIds: damaged.map((i) => i.id) },
      );
    }
  }

  /** Avant de figer ou d'écrire dans un fichier ce que l'API a rendu (`items.list`, qui montre) : refuse si une fiche abîmée y manquerait. */
  requireWhole(projectId: string): void {
    this.whole({ projectId });
  }

  private rowsOf<T>(params: ListParams, read: (row: ItemRow, definition: MethodDefinition) => T[]): T[] {
    const project = this.s.projects.get(params.projectId);
    const definition = this.s.projects.methodOf(project);
    const { typeKeys } = params;
    const ids = params.ids && new Set(params.ids);
    // Les types demandés sont choisis par la base : les autres fiches ne sont pas lues pour rien sur un gros projet.
    const rows = this.s.db.all<ItemRow>(
      `SELECT * FROM items WHERE project_id = ? AND (? = 1 OR deleted_at IS NULL)${typeKeys ? ' AND type_key IN (SELECT value FROM json_each(?))' : ''} ORDER BY type_key, seq`,
      params.projectId,
      params.includeDeleted ? 1 : 0,
      ...(typeKeys ? [JSON.stringify(typeKeys)] : []),
    );
    return rows.filter((r) => !ids || ids.has(r.id)).flatMap((row) => read(row, definition));
  }

  private readListed(row: ItemRow, definition: MethodDefinition): Item[] {
    try {
      return [this.readItem(row, definition)];
    } catch (e) {
      if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') throw e;
      if (!this.reported.has(row.id)) logTech({ code: 'ITEM_UNREADABLE', ref: row.id });
      this.reported.add(row.id);
    }
    try {
      const shaped = Object.entries(parseJson<Record<string, unknown>>(row.fields, {})).filter(([, v]) => isFieldValue(v));
      const unknown = new Set(fieldIssues(definition, row.type_key, Object.fromEntries(shaped))?.map((i) => i.path));
      return [this.readItem({ ...row, fields: JSON.stringify(Object.fromEntries(shaped.filter(([k]) => !unknown.has(`fields.${k}`)))) }, definition)];
    } catch (e) {
      if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') throw e;
      return [];
    }
  }
  /** Fiches abîmées déjà notées au journal technique du poste. */
  private readonly reported = new Set<string>();

  private readItem(row: ItemRow, definition?: MethodDefinition): Item {
    const item = toItem(row);
    const def = definition ?? this.context(item.projectId, item.typeKey).def;
    let issues = fieldIssues(def, item.typeKey, item.fields);
    if (issues?.length) {
      // D-619 : un calcul enregistré hors des limites de son champ est laissé vide ; une valeur saisie qui ne se lit pas ferme la fiche.
      item.fields = withoutFields(item.fields, outOfLimits(findType(def, item.typeKey)!.fields, item.fields).map((i) => i.field));
      issues = fieldIssues(def, item.typeKey, item.fields);
    }
    if (!issues) throw new PosError('WORKSPACE_INVALID', 'Le type enregistré de cet élément est absent de sa méthode. Rien n’a été modifié.', { entityId: item.id });
    if (issues.length) throw new PosError('WORKSPACE_INVALID', 'Les valeurs enregistrées ne correspondent plus à la méthode de cet élément. Rien n’a été modifié : conservez une copie de l’Espace de travail pour sa récupération.', { entityId: item.id, issues });
    return item;
  }

  private context(projectId: string, typeKey: string): { project: Project; def: MethodDefinition; type: ObjectTypeDef } {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode du projet.`);
    return { project, def, type };
  }

  /**
   * Vérifie les champs qui désignent autre chose : élément existant, du bon type, dans le même projet ; pièce jointe à cet élément (D-731).
   * Dans une liste (D-732), seuls les éléments ajoutés se jugent : un ancien, parti à la corbeille, n'empêche pas d'écrire le reste.
   * `undo` : « Annuler » remet une liste telle qu'elle était, même si l'un de ses éléments est à la corbeille. Une référence simple, elle, est refusée.
   */
  private checkReferences(type: ObjectTypeDef, projectId: string, values: FieldValues, current?: Pick<Item, 'id' | 'fields'>, undo = false): Issue[] {
    const selfId = current?.id;
    const issues: Issue[] = [];
    for (const f of type.fields.filter((x) => x.type === 'reference')) {
      const target = values[f.key];
      if (typeof target !== 'string') continue;
      const row = this.s.db.get<{ project_id: string; type_key: string; deleted_at: string | null }>(
        'SELECT project_id, type_key, deleted_at FROM items WHERE id = ?',
        target,
      );
      if (!row || row.project_id !== projectId || row.deleted_at || target === selfId) {
        issues.push({ path: `fields.${f.key}`, message: `« ${f.label} » référence un élément introuvable.` });
      } else if (f.refType && row.type_key !== f.refType) {
        issues.push({ path: `fields.${f.key}`, message: `« ${f.label} » doit référencer un élément du type attendu.` });
      }
    }
    for (const f of type.fields) {
      if (f.type !== 'references' && f.type !== 'file') continue;
      const known = new Set(linkedIds(current?.fields[f.key]));
      const added = linkedIds(values[f.key]).filter((v) => !known.has(v));
      if (added.length === 0) continue;
      const wrong = f.type === 'file' ? added.filter((v) => !this.isOwnFile(selfId, v)) : added.filter((id) => !this.isCitable(projectId, f.refType, id, selfId, undo));
      if (wrong.length === 0) continue;
      const message = f.type === 'file' ? `« ${f.label} » désigne un fichier qui n’est pas joint à cet élément.` : `« ${f.label} » désigne un élément introuvable ou d’un autre type.`;
      issues.push({ path: `fields.${f.key}`, message });
    }
    return issues;
  }

  private isCitable(projectId: string, refType: string | undefined, id: string, selfId: string | undefined, undo: boolean): boolean {
    const row = this.s.db.get<{ type_key: string; deleted_at: string | null }>('SELECT type_key, deleted_at FROM items WHERE id = ? AND project_id = ?', id, projectId);
    return row !== undefined && (row.deleted_at === null || undo) && id !== selfId && (!refType || row.type_key === refType);
  }

  private isOwnFile(itemId: string | undefined, link: string): boolean {
    const row = itemId === undefined ? undefined : this.s.db.get<{ file_name: string }>('SELECT file_name FROM card_files WHERE id = ? AND item_id = ?', fileLinkId(link), itemId);
    return row?.file_name === fileLinkName(link);
  }

  /** Une pièce jointe est retirée : les champs « Fichier ou image » de son élément ne la désignent plus (D-731). Dans la transaction du retrait. */
  forgetFile(itemId: string, fileId: string): void {
    const current = this.get(itemId);
    const { project, def, type } = this.context(current.projectId, current.typeKey);
    const fields = { ...current.fields };
    for (const f of type.fields) {
      if (f.type === 'file') fields[f.key] = mapLinked(fields[f.key] ?? null, (v) => (fileLinkId(v) === fileId ? null : v));
    }
    if (diffRecords(current.fields, fields).length === 0) return;
    const defs = [...type.fields, ...toolFields(def, type.key)];
    const { values } = settleComputed(defs, current, applyFormulas(defs, fields, current.title));
    this.s.db.run('UPDATE items SET fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(values), this.s.now(), this.s.actor.name, itemId);
    this.s.record({ projectId: project.id, entityKind: 'item', entityId: itemId, action: 'updated', changes: diffRecords(current.fields, values, 'fields.'), data: { ref: current.ref } });
    for (const hook of this.s.itemHooks.updated) hook(this.s, { item: this.get(itemId), before: current, undo: false });
  }

  /** Phase de rattachement : explicite, sinon phase courante du projet ; contrôlée contre la méthode. */
  private resolvePhase(def: MethodDefinition, project: Project, requested: string | null | undefined): { phase: string | null; issues: Issue[] } {
    if (def.phases.length === 0) {
      return requested ? { phase: null, issues: [{ path: 'phase', message: 'La méthode du projet ne définit pas d’étapes.' }] } : { phase: null, issues: [] };
    }
    const phase = requested === undefined ? project.currentPhase : requested;
    if (phase !== null && !def.phases.some((p) => p.key === phase)) {
      return { phase: null, issues: [{ path: 'phase', message: `Étape inconnue : ${phase}.` }] };
    }
    return { phase, issues: [] };
  }

  /** Refuse la saisie directe d'un champ calculé. */
  private rejectComputed(type: ObjectTypeDef, patch: Record<string, unknown> | undefined): Issue[] {
    return rejectComputedFields(type, patch);
  }

  private nextRef(projectId: string, prefix: string): { ref: string; seq: number } {
    const row = this.s.db.get<{ next: number }>('SELECT next FROM ref_counters WHERE project_id = ? AND prefix = ?', projectId, prefix);
    const seq = row ? Number(row.next) : 1;
    if (row) this.s.db.run('UPDATE ref_counters SET next = ? WHERE project_id = ? AND prefix = ?', seq + 1, projectId, prefix);
    else this.s.db.run('INSERT INTO ref_counters (project_id, prefix, next) VALUES (?, ?, ?)', projectId, prefix, seq + 1);
    return { ref: `${prefix}-${seq}`, seq };
  }

  create(params: {
    projectId: string;
    typeKey: string;
    title: string;
    fields?: FieldValues | undefined;
    phase?: string | null | undefined;
    /** Document ou réunion attendu de la méthode du projet que porte l'élément (SM-17 « Créer ce document », SM-20 « Planifier cette réunion »). */
    methodElement?: string | undefined;
    /** Parent dans le découpage du projet (BAO-2) : élément du même projet, non supprimé, profondeur bornée. */
    parentId?: string | undefined;
    origin?: Provenance;
    correlationId?: string;
  }): Item {
    return this.s.tx(() => {
      const { project, def, type } = this.context(params.projectId, params.typeKey);
      this.s.projects.assertWritable(project, type.key);
      // Document attendu (SM-17) ou réunion attendue (SM-20) : la méthode du projet doit le demander, avec une sorte d'élément qui convient ; l'étape par défaut est la sienne.
      let requestedPhase = params.phase;
      if (params.methodElement !== undefined) {
        const model = this.s.methods.model(project.methodKey, project.methodVersion);
        const expected = model.deliverables.find((d) => d.id === params.methodElement);
        const meeting = expected ? undefined : model.expectedMeetings.find((m) => m.id === params.methodElement);
        if (!expected && !meeting) throw new PosError('VALIDATION', 'La méthode de ce projet ne demande pas ce document ni cette réunion.');
        if (expected && expected.typeKey !== type.key) {
          throw new PosError('VALIDATION', `Ce document se crée avec un élément de type « ${findType(def, expected.typeKey)?.label ?? expected.typeKey} ».`);
        }
        if (meeting && !type.traits.includes('meeting')) throw new PosError('VALIDATION', 'Cette réunion se crée avec un élément de type réunion.');
        const phase = (expected ?? meeting)!.phase;
        if (requestedPhase === undefined && phase !== null) requestedPhase = phase;
      }
      const resolved = this.resolvePhase(def, project, requestedPhase);
      const { title, state, values: decided, issues } = decideCreation({
        // Les données de l'outil peuvent naître avec l'élément : TVA d'une commande tirée d'un devis (D-1152), avoir (D-1215), déplacement (D-1217).
        type: { ...type, fields: [...type.fields, ...toolFields(def, type.key)] },
        workflow: findWorkflow(def, type.key),
        title: params.title,
        fields: params.origin?.kind === 'import' || params.origin?.kind === 'connector' ? withoutToday(type.fields, params.fields) : params.fields,
        references: (v) => this.checkReferences(type, project.id, v),
        phaseIssues: resolved.issues,
      });
      if (isBlankText(params.title) && !issues.some((i) => i.path === 'title')) issues.push({ path: 'title', message: 'Le titre est obligatoire.' });
      if (issues.length) throw new PosError('VALIDATION', 'Certaines valeurs sont invalides.', issues);
      // Fiches de personnes uniques (D-319) : un champ « personne » porte le nom exact d'une fiche ; une nouvelle fiche est inscrite ici.
      const values = settlePersonFields(this.s, type.fields, {}, decided);
      // BAO-2 : parent contrôlé, comme le document attendu. Un élément à créer n'a pas d'enfant (hauteur 1).
      if (params.parentId !== undefined) this.checkParent(project.id, { id: '', ref: 'le nouvel élément' }, params.parentId, 1);

      const { ref, seq } = this.nextRef(project.id, type.refPrefix);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      const origin: Provenance = params.origin ?? { kind: 'manual' };
      this.s.db.run(
        `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, phase, origin, created_at, created_by, updated_at, updated_by, rev, rank, method_element, parent_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        id,
        project.id,
        type.key,
        ref,
        seq,
        title,
        state,
        JSON.stringify(values),
        resolved.phase,
        JSON.stringify(origin),
        now,
        who,
        now,
        who,
        // Rang de création : instant de l'identifiant (créé par l'origine, imposé au rejeu : identique partout ; l'heure d'écriture
        // d'un rejeu diffère de quelques ms de celle de l'origine) + numéro de séquence, jamais calculé sur l'état du poste.
        rankForNewItem(instantOfId(id) ?? Date.parse(now), seq),
        params.methodElement ?? null,
        params.parentId ?? null,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: id,
        action: 'created',
        data: { ref, typeKey: type.key, title, state, fields: values, phase: resolved.phase, origin, ...(params.methodElement ? { methodElement: params.methodElement } : {}), ...(params.parentId ? { parentId: params.parentId } : {}) },
        correlationId: params.correlationId ?? null,
      });
      const created = this.get(id);
      for (const hook of this.s.itemHooks.created) hook(this.s, { item: created });
      return this.get(id); // relu : un automatisme a pu le compléter (D-603)
    });
  }

  /**
   * `correlationId` : option de service (hors API publique) qui relie l'événement à une opération d'ensemble, par
   * exemple un lot d'import (demande H-4).
   */
  update(params: {
    id: string;
    rev: number;
    title?: string | undefined;
    fields?: FieldValues | undefined;
    phase?: string | null | undefined;
    undo?: boolean | undefined;
    correlationId?: string | undefined;
    /** Valeur prise telle quelle, sans régler les données de l'outil qui en dépendent. */
    asWritten?: boolean | undefined;
  }): Item {
    return this.s.tx(() => {
      const current = this.target(params, { fields: params.fields ?? {} });
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de le modifier.');
      const { project, def, type } = this.context(current.projectId, current.typeKey);
      this.s.projects.assertWritable(project, type.key);
      const title = params.title === undefined ? current.title : params.title.trim();
      const resolved = params.phase === undefined ? { phase: current.phase, issues: [] as Issue[] } : this.resolvePhase(def, project, params.phase);
      const defs = [...type.fields, ...toolFields(def, type.key)];
      const patched = params.fields ? applyFieldPatch(defs, current.fields, params.fields) : { values: current.fields, issues: [] as Issue[] };
      // Le dernier paiement d'une facture suit sa date (D-1455) ; dans « À vérifier », la date et la somme se choisissent chacune à part.
      if (params.fields && !params.asWritten) patched.values = withLastPayment(def, type.key, current.fields, patched.values);
      const issues = [...this.rejectComputed(type, params.fields), ...patched.issues];
      const { values: computed, issues: overLimits } = settleComputed(defs, current, applyFormulas(defs, patched.values, title));
      issues.push(...overLimits);
      // BAO-8, relances 2 et 3 de 4a (CH-233) : marque « dépassement disparu » posée ou retirée par l'outil dans la même opération.
      const marked = params.fields ? paidOverrunGoneMark(def, type.key, current.fields, computed, params.fields) : computed;
      // Fiches de personnes uniques (D-319) : valeurs changées réglées (refus d'un nom voisin, nouvelle fiche inscrite).
      const values = params.fields && !patched.issues.length ? settlePersonFields(this.s, type.fields, current.fields, marked) : marked;
      if (!title || isBlankText(title)) issues.push({ path: 'title', message: 'Le titre est obligatoire.' });
      const judged = valuesForRules(type.fields, values, title);
      issues.push(
        ...missingRequired(type.fields, judged, { title, state: current.state }),
        ...dependentIssues(type.fields, values, Object.keys(params.fields ?? {})),
        ...this.checkReferences(type, project.id, values, current, params.undo === true),
        ...resolved.issues,
      );
      if (issues.length === 0) issues.push(...evaluateRules(type, { title, state: current.state, fields: judged }).errors);
      if (issues.length) throw new PosError('VALIDATION', 'Certaines valeurs sont invalides.', issues);
      const changes = [
        ...diffRecords({ title: current.title }, { title }),
        ...diffRecords({ phase: current.phase }, { phase: resolved.phase }),
        ...diffRecords(current.fields, values, 'fields.'),
      ];
      if (changes.length === 0) return current;
      this.s.db.run(
        'UPDATE items SET title = ?, phase = ?, fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        title,
        resolved.phase,
        JSON.stringify(values),
        this.s.now(),
        this.s.actor.name,
        current.id,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'updated',
        changes,
        data: { ref: current.ref },
        correlationId: params.correlationId ?? null,
      });
      const updated = this.get(current.id);
      for (const hook of this.s.itemHooks.updated) hook(this.s, { item: updated, before: current, undo: params.undo === true });
      return this.get(current.id);
    });
  }

  /** `money` : calculs partagés entre les éléments d'une même demande, par projet. */
  availableTransitions(id: string, money = new Map<string, ProjectMoney>()): TransitionOption[] {
    const item = this.get(id);
    const { project, def, type } = this.context(item.projectId, item.typeKey);
    const workflow = findWorkflow(def, type.key);
    if (!workflow || item.deletedAt) return [];
    const options = transitionOptions(workflow, item, type.fields, type.key, itemLinkedResolver(this.s, def, item), passageWhoOf(this.s, def, item.projectId, () => this.lastStateAuthor(item)));
    // Une vague ou une campagne se termine quand même avec des lignes ouvertes, des tests en échec… ; une décision se prend avec une date à venir. La personne le sait avant (D-864, D-1379, D-1384).
    const items = () => this.listReadable({ projectId: item.projectId });
    const warning = waveWarning(def, item, items) ?? campaignWarning(def, item, items) ?? futureDecisionWarning(def, item, toIsoDate(new Date(this.s.now())));
    // De l'argent déjà payé quitte les totaux avec ce qui est annulé, et une facture se paie parfois deux fois (D-1456, D-1461).
    const sums = money.get(item.projectId) ?? new ProjectMoney(def, project.fields, toIsoDate(new Date(this.s.now())), (typeKeys) => this.listReadable({ projectId: item.projectId, typeKeys }));
    money.set(item.projectId, sums);
    return options.map((o) => {
      const to = stateCategory(def, type.key, o.to);
      const told = (to === 'done' ? warning : null) ?? sums.warning(item, to);
      return told === null ? o : { ...o, warning: told };
    });
  }

  listTransitions(ids: readonly string[]): { id: string; options: TransitionOption[] }[] {
    const money = new Map<string, ProjectMoney>();
    return [...new Set(ids)].flatMap((id) => {
      try {
        return [{ id, options: this.availableTransitions(id, money) }];
      } catch (e) {
        // Une ligne disparue ne prive pas les autres de leurs boutons : l'écran la redemande seule, et dit son refus.
        if (e instanceof PosError) return [];
        throw e;
      }
    });
  }

  /** L'élément à écrire, sa révision vérifiée. Pour une annulation, les modules ont d'abord défait ce qu'ils avaient fait à cause du geste. */
  private target(p: { id: string; rev: number; undo?: boolean | undefined }, to: UndoTarget): Item {
    const item = this.get(p.id);
    requireRev(item.rev, p.rev);
    if (!p.undo || item.deletedAt) return item;
    // Une suite s'écrit encore après la clôture (D-794), mais une annulation déferait d'autres éléments du projet : jamais dans un projet terminé.
    this.s.projects.assertWritable(this.s.projects.get(item.projectId));
    for (const hook of this.s.itemHooks.undoing) hook(this.s, { item, to });
    return this.get(p.id);
  }

  /** `correlationId` : option de service, hors API publique (voir `update`). */
  transition(params: {
    id: string;
    rev: number;
    to: string;
    comment?: string | undefined;
    derogation?: { reason: string } | undefined;
    /** Réponses aux champs demandés par le passage (D-596). */
    fields?: FieldValues | undefined;
    /** Place de la carte dans sa nouvelle colonne (D1A) ; absent : elle garde son rang. */
    rank?: string | undefined;
    undo?: boolean | undefined;
    correlationId?: string | undefined;
    /** Hors API publique : le statut est repris d'un fichier ou d'un autre outil. La réserve n'a pas été levée aujourd'hui (D-1497). */
    takenOver?: boolean | undefined;
  }): Item {
    return this.s.tx(() => {
      const current = this.target(params, { state: params.to });
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé.');
      if (params.rank !== undefined) this.assertRank(params.rank);
      const { project, def, type } = this.context(current.projectId, current.typeKey);
      this.s.projects.assertWritable(project, type.key);
      const workflow = findWorkflow(def, type.key);
      if (!workflow) throw new PosError('TRANSITION_BLOCKED', `Le type « ${type.label} » n’a pas de statuts.`, { reasons: [] });
      const decision = decideTransition({
        workflow,
        type,
        item: current,
        to: params.to,
        comment: params.comment,
        derogation: params.derogation,
        linked: itemLinkedResolver(this.s, def, current),
        fields: params.fields,
        references: (v) => this.checkReferences(type, project.id, v, current),
        today: toIsoDate(new Date(this.s.now())),
        me: ownPersonName(this.s),
        due: dueOfPassage(this.s, def, project.id, type.key),
        also: liftedEffects(def, type.key, current.state, params.to).filter((e) => !params.takenOver || e.to !== 'today'),
        who: passageWhoOf(this.s, def, project.id, () => this.lastStateAuthor(current)),
      });
      if (!decision.allowed) throw new PosError('TRANSITION_BLOCKED', decision.message, { reasons: decision.reasons, derogable: decision.derogable });
      const { comment, derogation } = decision;
      // Réponses et mises à jour automatiques (D-596) : écrites avec le statut, dans le même événement.
      const values = decision.values ? settlePersonFields(this.s, type.fields, current.fields, paidOverrunGoneMark(def, type.key, current.fields, withLastPayment(def, type.key, current.fields, decision.values, true), {})) : current.fields;
      this.s.db.run(
        'UPDATE items SET state = ?, fields = COALESCE(?, fields), updated_at = ?, updated_by = ?, rev = rev + 1, rank = COALESCE(?, rank) WHERE id = ?',
        params.to,
        values === current.fields ? null : JSON.stringify(values),
        this.s.now(),
        this.s.actor.name,
        params.rank ?? null,
        current.id,
      );
      // Le retour au statut d'avant annule le passage qui tenait encore : le suivant annulé retrouve celui d'avant (`lastTransition`).
      const back = params.undo ? stateChange(this.lastTransition(project.id, current.id)) : undefined;
      const undo = back?.after === current.state && back.before === params.to;
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'transitioned',
        // Le statut d'abord : les lectures du Journal prennent la première ligne.
        changes: [{ field: 'state', before: current.state, after: params.to }, ...diffRecords(current.fields, values, 'fields.')],
        data: { ref: current.ref, comment, ...(undo ? { undo } : {}), ...(derogation ? { derogation } : {}), ...(decision.reserved ? { reserved: decision.reserved } : {}), ...Object.assign({}, ...this.s.itemTransitionFacts.map((facts) => facts(this.s, current) ?? {})) },
        correlationId: params.correlationId ?? null,
      });
      const updated = this.get(current.id);
      for (const hook of this.s.itemTransitionHooks.values()) hook(this.s, { item: updated, before: current, from: current.state, to: params.to, undo: params.undo === true });
      return this.get(current.id);
    });
  }

  /**
   * Annule le dernier changement de statut (D-605) : un geste de trop sur le tableau, défait par la même personne. Le statut d'avant était
   * permis : ses conditions ne sont pas rejugées, et la méthode n'a pas à prévoir le chemin du retour. Refusé pour un document ou une
   * réunion, dont le passage a pu valider un livrable ou écrire un compte rendu, et pour un passage qui vient d'un import ou d'une proposition.
   * `correlationId` (hors API publique) : l'opération d'ensemble qui avait fait ce passage défait le sien, sans
   * limite de temps : elle suit le geste qu'on annule.
   */
  undoTransition(params: { id: string; rev: number; to?: string | undefined; correlationId?: string }): Item {
    return this.s.tx(() => {
      const current = this.target({ ...params, undo: params.correlationId === undefined }, null);
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé.');
      const { project, def, type } = this.context(current.projectId, current.typeKey);
      this.s.projects.assertWritable(project);
      const last = this.lastTransition(project.id, current.id);
      const changes = changesOf(last);
      const change = stateChange(last);
      const known = typeof change?.before === 'string' && findWorkflow(def, type.key)?.states.some((st) => st.key === change.before);
      if (!last || !known || last.action !== 'transitioned' || change.after !== current.state || (params.to !== undefined && change.before !== params.to)) {
        throw new PosError('CONFLICT', UNDO_CHANGED);
      }
      if (type.traits.includes('document') || type.traits.includes('meeting') || last.correlation_id !== (params.correlationId ?? null)) throw new PosError('FORBIDDEN', UNDO_NOT_HERE);
      const age = Date.parse(this.s.now()) - Date.parse(last.at);
      if (last.actor_id !== this.s.actor.id || last.actor_name !== this.s.actor.name || (params.correlationId === undefined && !(age >= 0 && age <= UNDO_TRANSITION_MS))) throw new PosError('FORBIDDEN', UNDO_TOO_LATE);
      const before = change.before as string;
      // Champs demandés ou mis à jour par le passage (D-596) : ils reviennent avec le statut, sauf si l'un d'eux a changé depuis.
      const fields = { ...current.fields };
      for (const c of changes) {
        if (!c.field.startsWith('fields.')) continue;
        const key = c.field.slice('fields.'.length);
        if (!jsonEqual(current.fields[key] ?? null, c.after ?? null)) throw new PosError('CONFLICT', UNDO_CHANGED);
        if (c.before === null || c.before === undefined) delete fields[key];
        else fields[key] = c.before as FieldValues[string];
      }
      // Un autre champ changé depuis peut rendre obligatoire celui que l'annulation viderait : rien n'est annulé à moitié.
      const missing = (values: FieldValues) => missingRequired(type.fields, values, { title: current.title, state: before }).length;
      if (missing(fields) > missing(current.fields) && this.s.db.get("SELECT 1 AS x FROM events WHERE project_id = ? AND entity_kind = 'item' AND entity_id = ? AND action = 'updated' AND seq > ?", project.id, current.id, last.seq)) {
        throw new PosError('CONFLICT', UNDO_CHANGED);
      }
      this.s.db.run('UPDATE items SET state = ?, fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', before, JSON.stringify(fields), this.s.now(), this.s.actor.name, current.id);
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'transitioned',
        changes: [{ field: 'state', before: current.state, after: before }, ...diffRecords(current.fields, fields, 'fields.')],
        data: { ref: current.ref, comment: 'Déplacement annulé', undo: true },
        correlationId: params.correlationId ?? null,
      });
      // Une date que le passage avait changée revient : ce qui l'avait suivie revient aussi, comme pour une saisie annulée (D-862).
      if (!jsonEqual(current.fields, fields)) for (const hook of this.s.itemHooks.updated) hook(this.s, { item: this.get(current.id), before: current, undo: true });
      return this.get(current.id);
    });
  }

  /**
   * Qui a fait le changement de statut qui tient encore, sinon qui a créé l'élément (D-631). Deux collègues l'ont fait chacun de leur côté : le numéro
   * d'un événement dit quand il est arrivé ici, pas quand il a été fait. L'heure départage, la même sur tous les ordinateurs (D-661).
   */
  lastStateAuthor(item: Pick<Item, 'id' | 'projectId' | 'createdBy' | 'state'>): { name: string; created: boolean } {
    // Un changement de version de la méthode renomme un statut : personne n'a fait avancer l'élément.
    const all = this.standingTransitions(item.projectId, item.id, true);
    // Du plus récent au plus ancien : une migration dit sous quel nom chercher le passage d'avant.
    let state: unknown = item.state;
    let last: (typeof all)[number] | undefined;
    for (const e of all) {
      const change = stateChange(e);
      if (change?.after !== state) continue;
      if (e.action === 'transitioned' || e.action === 'created') {
        last = e;
        break;
      }
      state = change?.before;
    }
    last ??= all.find((e) => e.action === 'transitioned' || e.action === 'created');
    return last?.actor_name ? { name: last.actor_name, created: last.action === 'created' } : { name: item.createdBy, created: true };
  }

  /** Dernier changement de statut qui tient encore : un passage déjà annulé est sauté avec son annulation. */
  private lastTransition(projectId: string, itemId: string): Omit<StateEvent, 'data'> | undefined {
    return this.standingTransitions(projectId, itemId)[0];
  }

  /** Du plus récent au plus ancien, par ordre d'arrivée ici ou, `byTime`, par l'heure du geste. */
  private standingTransitions(projectId: string, itemId: string, byTime = false): Omit<StateEvent, 'data'>[] {
    const events = this.s.db.all<StateEvent>(
      `SELECT id, seq, action, at, actor_id, actor_name, changes, data, correlation_id FROM events
       WHERE project_id = ? AND entity_kind = 'item' AND entity_id = ? AND changes LIKE '%"state"%' AND ${liveEvent(this.s.db, 'events')} ORDER BY ${byTime ? 'at DESC, id' : 'seq'} DESC LIMIT 100`,
      projectId,
      itemId,
    );
    return withoutUndoneMoves(events.map((e, i) => ({ ...e, seq: byTime ? -i : e.seq, entityId: itemId, data: parseJson<unknown>(e.data ?? 'null', null) })));
  }

  private assertRank(rank: string): void {
    if (!isValidRank(rank)) {
      throw new PosError('VALIDATION', 'La place de la carte est invalide.', [{ path: 'rank', message: 'La place de la carte doit compter de 1 à 128 chiffres ou lettres non accentuées.' }]);
    }
  }

  /**
   * Change la place d'une carte (D1A, UC-16, UC-42) : un rangement, pas un contenu. Ni `rev`, ni `updated_at`, ni
   * `updated_by` ne changent (une collègue qui déplace une carte ne fait pas échouer l'enregistrement d'une fiche ouverte
   * ailleurs). Le rang vient de l'écran, en valeur absolue : le service ne le calcule jamais et ne relit pas les voisines,
   * donc le rejeu est identique sur tous les postes. Rang identique : aucune écriture, aucun événement. L'événement ne porte
   * pas la valeur du rang (ni dans `changes`, que le Journal imprime, ni dans `data`). Aucune opération de service ne
   * déplace une carte : seul l'appel direct, jugé par le répartiteur, arrive ici.
   */
  reorder(params: { id: string; rank: string; correlationId?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé.');
      this.assertRank(params.rank);
      this.s.projects.assertWritable(this.s.projects.get(current.projectId));
      if ((current.rank ?? '') === params.rank) return current;
      this.s.db.run('UPDATE items SET rank = ? WHERE id = ?', params.rank, current.id);
      this.s.record({
        projectId: current.projectId,
        entityKind: 'item',
        entityId: current.id,
        action: 'reordered',
        data: { ref: current.ref },
        correlationId: params.correlationId ?? null,
      });
      return this.get(current.id);
    });
  }

  /**
   * Ancêtres de `parentId`, du plus proche au plus lointain, sans lui (BAO-2) : toutes les lignes, supprimées comprises. Au plus
   * `WBS_MAX_DEPTH` tours (une chaîne plus longue dit déjà que la profondeur est dépassée) ; arrêt sur un identifiant déjà vu.
   */
  private ancestorsOf(parentId: string): string[] {
    const chain: string[] = [];
    const seen = new Set([parentId]);
    let current = parentId;
    for (let turn = 0; turn < WBS_MAX_DEPTH; turn++) {
      const next = this.s.db.get<{ parent_id: string | null }>('SELECT parent_id FROM items WHERE id = ?', current)?.parent_id;
      if (!next || seen.has(next)) break;
      chain.push(next);
      seen.add(next);
      current = next;
    }
    return chain;
  }

  /** Hauteur du sous-arbre de `itemId`, lui compris (BAO-2) : toutes les lignes, supprimées comprises ; bornée à `WBS_MAX_DEPTH + 1`. */
  private subtreeHeight(projectId: string, itemId: string): number {
    const seen = new Set([itemId]);
    let frontier = [itemId];
    let height = 1;
    while (height <= WBS_MAX_DEPTH) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const r of this.s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND parent_id = ?', projectId, id)) {
          if (!seen.has(r.id)) {
            seen.add(r.id);
            next.push(r.id);
          }
        }
      }
      if (next.length === 0) break;
      height += 1;
      frontier = next;
    }
    return height;
  }

  /** Contrôles d'un parent (BAO-2) : existant, du même projet, non supprimé (sauf au rejeu) ; ni cycle ni profondeur au-delà de la borne. Rend sa référence. */
  private checkParent(projectId: string, item: { id: string; ref: string }, parentId: string, subtreeHeight: number): string {
    const refuse = (message: string): never => {
      throw new PosError('VALIDATION', message, [{ path: 'parentId', message }]);
    };
    const row = this.s.db.get<{ project_id: string; ref: string; deleted_at: string | null }>('SELECT project_id, ref, deleted_at FROM items WHERE id = ?', parentId);
    if (!row) return refuse('Le parent choisi est introuvable.');
    if (row.project_id !== projectId) return refuse('Le parent doit appartenir au même projet.');
    // Au rejeu (relance 1), un parent supprimé entre-temps sur un autre poste est accepté : refuser ferait diverger les postes
    // (l'élément existe là où il a été créé). L'arbre le montre « parent supprimé » ; cycle et profondeur restent contrôlés.
    if (row.deleted_at) return refuse(`Le parent choisi (${row.ref}) est supprimé : restaurez-le d’abord.`);
    const verdict = judgeParentMove({
      itemId: item.id,
      itemRef: item.ref,
      parentId,
      parentRef: row.ref,
      ancestorsOfParent: this.ancestorsOf(parentId),
      subtreeHeight,
    });
    if (!verdict.ok) return refuse(verdict.message);
    return row.ref;
  }

  /**
   * Change le parent d'un élément dans le découpage du projet (BAO-2, D-259, UC-16) : un rangement, comme `reorder`. Ni `rev`,
   * ni `updated_at`, ni `updated_by` ne changent (une fiche ouverte ailleurs s'enregistre encore). `parentId: null` remet
   * l'élément à la racine ; même parent : rien d'écrit, rien d'inscrit. Cycle et profondeur sont refaits au rejeu : de deux
   * déplacements croisés, le second est refusé. L'événement porte les identifiants (`changes`) et les références (`data`).
   */
  setParent(params: { id: string; parentId: string | null; correlationId?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de le déplacer.');
      const project = this.s.projects.get(current.projectId);
      this.s.projects.assertWritable(project);
      const before = current.parentId ?? null;
      if (before === params.parentId) return current;
      const afterRef = params.parentId === null ? null : this.checkParent(project.id, current, params.parentId, this.subtreeHeight(project.id, current.id));
      const beforeRef = before === null ? null : (this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', before)?.ref ?? null);
      this.s.db.run('UPDATE items SET parent_id = ? WHERE id = ?', params.parentId, current.id);
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'updated',
        changes: [{ field: 'parentId', before, after: params.parentId }],
        data: { ref: current.ref, parentRefs: { before: beforeRef, after: afterRef } },
        correlationId: params.correlationId ?? null,
      });
      return this.get(current.id);
    });
  }

  /**
   * Place d'un élément parmi les lignes du planning (D-945) : son parent (par `setParent`, mêmes refus) et son rang, ensemble ou pas du tout. Un
   * rangement, comme `reorder` : ni `rev`, ni dates, ni auteur de la fiche. `planRank: null` : la place que lui donne sa référence.
   */
  setPlanPlace(params: { id: string; parentId?: string | null | undefined; planRank: string | null; correlationId?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = params.parentId === undefined ? this.get(params.id) : this.setParent({ id: params.id, parentId: params.parentId, correlationId: params.correlationId });
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé.');
      if (params.planRank !== null) this.assertRank(params.planRank);
      this.s.projects.assertWritable(this.s.projects.get(current.projectId));
      if ((current.planRank ?? null) === params.planRank) return current;
      this.s.db.run('UPDATE items SET plan_rank = ? WHERE id = ?', params.planRank, current.id);
      this.s.record({ projectId: current.projectId, entityKind: 'item', entityId: current.id, action: 'reordered', data: { ref: current.ref, place: 'planning' }, correlationId: params.correlationId ?? null });
      return this.get(current.id);
    });
  }

  /**
   * Avancement réel d'un élément (D-333, comme le suivi de Microsoft Project) : pourcentage achevé, début réel, fin réelle, écrits ensemble. Comme
   * `setParent`, ni `rev`, ni `updated_at`, ni `updated_by` ne changent (une fiche ouverte ailleurs s'enregistre encore) ; mêmes valeurs : rien
   * d'écrit, rien d'inscrit. Règles du noyau (`checkProgress`), au jour **local** du poste ; refus `VALIDATION` sur le champ visé, jamais corrigé.
   * Une tâche récapitulative (qui a des sous-éléments) est refusée : son avancement se calcule depuis ses sous-tâches. L'événement porte les trois
   * changements (`percentComplete`, `actualStart`, `actualEnd`) et la référence.
   */
  setProgress(params: { id: string; percentComplete: number; actualStart: string | null; actualEnd: string | null; correlationId?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de saisir son avancement.');
      const project = this.s.projects.get(current.projectId);
      this.s.projects.assertWritable(project);
      const wanted = { percentComplete: params.percentComplete, actualStart: params.actualStart, actualEnd: params.actualEnd };
      const verdict = checkProgress(wanted, toIsoDate(new Date(this.s.now())));
      if (!verdict.ok) throw new PosError('VALIDATION', verdict.message, [{ path: verdict.field, message: verdict.message }]);
      const before = progressOf(current);
      if (before.percentComplete === wanted.percentComplete && before.actualStart === wanted.actualStart && before.actualEnd === wanted.actualEnd) return current;
      // Tâche parente : refusée, sauf pour tout vider (un avancement saisi avant qu'elle ait des sous-éléments s'efface ; relecture D-333).
      const clearing = wanted.percentComplete === 0 && wanted.actualStart === null && wanted.actualEnd === null;
      const child = clearing ? undefined : this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE project_id = ? AND parent_id = ? AND deleted_at IS NULL LIMIT 1', project.id, current.id);
      if (child) {
        const message = `L’avancement de ${current.ref} se calcule depuis ses sous-éléments (dont ${child.ref}) : saisissez-le sur chacun d’eux.`;
        throw new PosError('VALIDATION', message, [{ path: 'percentComplete', message }]);
      }
      this.s.db.run(
        'UPDATE items SET percent_complete = ?, actual_start = ?, actual_end = ? WHERE id = ?',
        wanted.percentComplete === 0 ? null : wanted.percentComplete,
        wanted.actualStart,
        wanted.actualEnd,
        current.id,
      );
      const changes = (['percentComplete', 'actualStart', 'actualEnd'] as const)
        .filter((k) => before[k] !== wanted[k])
        .map((k) => ({ field: k, before: before[k], after: wanted[k] }));
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'updated',
        changes,
        data: { ref: current.ref },
        correlationId: params.correlationId ?? null,
      });
      return this.get(current.id);
    });
  }

  /**
   * Contrainte de date, date limite (D-555), demi-journées (D-1368) et arrêts (D-1555) ; une valeur absente reste. Comme `setProgress` : ni `rev`, ni dates, ni auteur
   * de la fiche ; mêmes valeurs : rien d'écrit, rien d'inscrit. Aucune date de la tâche ne bouge : c'est « Recalculer le planning… » qui les applique, après accord.
   */
  setScheduling(params: { id: string; constraint?: TaskConstraint | null | undefined; deadline?: string | null | undefined; halves?: DayHalves | undefined; pauses?: readonly TaskPause[] | undefined; correlationId?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      if (current.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de changer ses contraintes de date.');
      const project = this.s.projects.get(current.projectId);
      this.s.projects.assertWritable(project);
      const was = schedulingOf(current);
      const { constraint = was.constraint, deadline = was.deadline, halves = was.halves, pauses = was.pauses } = params;
      const verdict = checkScheduling({ constraint, deadline, pauses: [...(pauses ?? [])] });
      if (!verdict.ok) throw new PosError('VALIDATION', verdict.message, [{ path: verdict.field, message: verdict.message }]);
      const valuesOf = (c: TaskConstraint | null, limit: string | null, h: DayHalves | undefined, p: readonly TaskPause[] | undefined) => ({
        constraintType: c?.type ?? null,
        constraintDate: c?.date ?? null,
        deadline: limit,
        startHalf: h?.start ? true : null,
        endHalf: h?.end ? true : null,
        pauses: writtenPauses(p),
      });
      const before = valuesOf(was.constraint, was.deadline, was.halves, was.pauses);
      const wanted = valuesOf(constraint, deadline, halves, pauses);
      const changes = (['constraintType', 'constraintDate', 'deadline', 'startHalf', 'endHalf', 'pauses'] as const).filter((k) => before[k] !== wanted[k]).map((k) => ({ field: k, before: before[k], after: wanted[k] }));
      if (changes.length === 0) return current;
      // Tâche parente : sa barre suit ses sous-éléments, une contrainte ou un arrêt n'y aurait aucun effet (le retirer reste permis).
      const constrained = wanted.constraintType !== null && changes.some((c) => c.field === 'constraintType' || c.field === 'constraintDate');
      const paused = wanted.pauses !== null && changes.some((c) => c.field === 'pauses');
      const child =
        constrained || paused
          ? this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE project_id = ? AND parent_id = ? AND deleted_at IS NULL LIMIT 1', project.id, current.id)
          : undefined;
      if (child) {
        const message = `Les dates de ${current.ref} suivent ses sous-éléments (dont ${child.ref}) : posez ${constrained ? 'la contrainte' : 'l’interruption'} sur l’un d’eux.`;
        throw new PosError('VALIDATION', message, [{ path: constrained ? 'constraint' : 'pauses', message }]);
      }
      this.s.db.run(
        'UPDATE items SET constraint_type = ?, constraint_date = ?, deadline = ?, start_half = ?, end_half = ?, pauses = ? WHERE id = ?',
        wanted.constraintType,
        wanted.constraintDate,
        wanted.deadline,
        wanted.startHalf ? 1 : null,
        wanted.endHalf ? 1 : null,
        wanted.pauses,
        current.id,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'item',
        entityId: current.id,
        action: 'updated',
        changes,
        data: { ref: current.ref },
        correlationId: params.correlationId ?? null,
      });
      return this.get(current.id);
    });
  }

  /** `correlationId` : option de service, hors API publique (voir `update`). `kept` : fiche en double gardée à la place de celle-ci (D-1481). */
  delete(params: { id: string; rev: number; correlationId?: string | undefined; kept?: string | undefined }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      if (current.deletedAt) return current;
      this.s.projects.assertWritable(this.s.projects.get(current.projectId));
      this.s.db.run('UPDATE items SET deleted_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, current.id);
      this.s.record({
        projectId: current.projectId,
        entityKind: 'item',
        entityId: current.id,
        action: 'deleted',
        data: { ref: current.ref, title: current.title, ...(params.kept === undefined ? {} : { kept: params.kept }) },
        correlationId: params.correlationId ?? null,
      });
      return this.get(current.id);
    });
  }

  restore(params: { id: string; rev: number }): Item {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      if (!current.deletedAt) return current;
      this.s.projects.assertWritable(this.s.projects.get(current.projectId));
      this.s.db.run('UPDATE items SET deleted_at = NULL, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, current.id);
      this.s.record({ projectId: current.projectId, entityKind: 'item', entityId: current.id, action: 'restored', data: { ref: current.ref } });
      return this.get(current.id);
    });
  }
}
