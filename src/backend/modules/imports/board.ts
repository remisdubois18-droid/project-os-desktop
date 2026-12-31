/**
 * Reprise d'un tableau entier de Trello ou de Planner (D-1530 à D-1534 ; FN-07, MC-13).
 *
 * L'aperçu et l'exécution passent par le même chemin (`run`) : tout est écrit dans une transaction, par les services du noyau et des modules,
 * puis l'aperçu l'annule. Ce que l'aperçu annonce est donc ce que l'exécution fait ; si leurs empreintes diffèrent, rien n'est gardé. La reprise
 * est un lot d'import ordinaire : elle se lit et s'annule dans la rubrique « Imports ».
 */
import { basename, extname } from 'node:path';
import type { BoardImportPerson, BoardImportPreview, BoardImportRow, BoardImportSettings, BoardImportTarget, ImportedBoard } from '../../../core/contracts/api/imports-board';
import { IMPORT_APPLY_LIMITS, type ImportBatchDetail, type ImportTarget } from '../../../core/contracts/api/imports';
import type { Item, ProjectBoard } from '../../../core/contracts/entities';
import { errorMessages, PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../../../core/contracts/method';
import { BOARD_LABEL_MAX, BOARD_MAX_COLUMNS } from '../../../core/domain/board';
import { newId } from '../../../core/domain/ids';
import { LABELS_PER_CARD_MAX } from '../../../core/domain/labels';
import { findWorkflow } from '../../../core/domain/method-model';
import { cutText, foldText, plural } from '../../../core/domain/text';
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { pushTo } from '../../../core/domain/grouping';
import { boardCardTypes, cardFields, doneState, planCard, START_STATE, suggestState, type CardPlan } from '../../../core/imports/board-plan';
import { BOARD_IMPORT_MAX_TAKEN, BOARD_TOOLS, type SourceBoard, type SourceCard } from '../../../core/imports/board-source';
import { autoMatch } from '../../../core/imports/convert';
import { statePath } from '../../../core/imports/mapping';
import { closeNames, type PeopleDirectory } from '../../../core/people';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../core/people/fields';
import { checksumOf, sha256 } from '../../util/hash';
import { keepContent } from '../../workspace/keep-content';
import { addBoard, archiveCards, boardOfEarlierImport, columnRoom, labelsOn, markDone, placeCards, putLabel, takeColumns, takeLabels, writeDetails } from './board-write';
import { readBoardFile } from './board-read';
import { ImportSources } from './service-sources';
import { IMPORT_ENTITY, RollbackSignal, safeFileName } from './service-support';

export interface BoardParams {
  target: BoardImportTarget;
  sourcePath: string;
  typeKey?: string | undefined;
  settings?: BoardImportSettings | undefined;
}

const NOT_TAKEN: Record<SourceBoard['tool'], string[]> = {
  trello: ['L’heure des échéances (le jour est gardé), les votes, les images de couverture et le journal des actions.', 'Le contenu des pièces jointes : leur nom et leur adresse sont écrits dans un commentaire.'],
  planner: ['Les commentaires et les pièces jointes : Planner ne les met pas dans son fichier.', 'Les couleurs des étiquettes, la date de création et son auteur.'],
};

/** Carte lue et ce qu'elle devient. */
interface Taken {
  card: SourceCard;
  /** Élément déjà repris d'une fois précédente. */
  known: { id: string; ref: string } | null;
  item: Item | null;
  messages: string[];
  failed: boolean;
}
interface Context {
  def: MethodDefinition;
  type: ObjectTypeDef;
  workflow: WorkflowDef | undefined;
  isNew: boolean;
  projectName: string;
  target: ImportTarget;
}
interface Outcome {
  preview: BoardImportPreview;
  projectId: string;
  taken: Taken[];
  imported: ImportedBoard | null;
}

export class BoardImportService extends ImportSources {
  previewBoard(p: BoardParams): BoardImportPreview {
    const source = this.boardSource(p);
    let outcome: Outcome | null = null;
    try {
      this.asImport(newId(), () =>
        this.s.tx(() => {
          outcome = this.run(p, source, newId());
          throw new RollbackSignal();
        }),
      );
    } catch (e) {
      if (!(e instanceof RollbackSignal)) throw e;
    }
    return outcome!.preview;
  }

  executeBoard(p: BoardParams & { fingerprint: string }): ImportBatchDetail {
    const source = this.boardSource(p);
    const batchId = newId();
    this.s.atInstant(this.s.now(), () =>
      this.asImport(batchId, () =>
        this.s.tx(() => {
          const o = this.run(p, source, batchId);
          if (o.preview.problems.length) throw new PosError('VALIDATION', 'Ce tableau ne peut pas être repris.', o.preview.problems.map((message) => ({ message })));
          if (o.preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Le fichier ou le projet a changé depuis l’aperçu : rien n’a été repris. Vérifiez le nouvel aperçu puis confirmez à nouveau.');
          if (o.preview.counts.create === 0) throw new PosError('VALIDATION', 'Il n’y a rien à reprendre : aucune carte nouvelle dans ce fichier.');
          this.recordBatch(source, o, batchId);
        }),
      ),
    );
    return this.get(batchId);
  }

  private boardSource(p: BoardParams): { board: SourceBoard; content: Uint8Array; fileName: string; size: number; sha256: string } {
    const { content, size } = this.readSource(p.sourcePath);
    const fileName = basename(p.sourcePath);
    const fallback = fileName.slice(0, fileName.length - extname(fileName).length).trim() || 'Tableau repris';
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return { board: readBoardFile(content, fallback, timeZone, p.settings?.dateOrder), content, fileName, size, sha256: sha256(content) };
  }

  private boardContext(p: BoardParams, board: SourceBoard): Context {
    let def: MethodDefinition;
    let target: ImportTarget;
    let projectName: string;
    if ('projectId' in p.target) {
      const project = this.s.projects.get(p.target.projectId);
      if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : aucun tableau ne peut y être repris.');
      def = this.s.projects.methodOf(project);
      target = p.target;
      projectName = project.name;
    } else {
      const { methodKey } = p.target.newProject;
      const version = p.target.newProject.methodVersion ?? this.s.methods.latestPublished(methodKey);
      if (!version) throw new PosError('VALIDATION', 'Aucune version publiée de cette méthode n’est disponible.');
      def = this.s.methods.get(methodKey, version).definition;
      projectName = cutText(p.target.newProject.name || board.name, 200);
      target = { newProject: { name: projectName, methodKey, methodVersion: version } };
    }
    const types = boardCardTypes(def);
    if (types.length === 0) throw new PosError('VALIDATION', 'La méthode de ce projet n’a aucun type d’élément qui va dans un tableau.');
    const type = p.typeKey === undefined ? types[0]! : types.find((t) => t.key === p.typeKey);
    if (!type) throw new PosError('VALIDATION', 'Ce type d’élément ne va pas dans un tableau de ce projet.');
    return { def, type, workflow: findWorkflow(def, type.key), isNew: !('projectId' in target), projectName, target };
  }

  /** Écrit toute la reprise dans la transaction de l'appelant et rend ce qui a été fait. */
  private run(p: BoardParams, source: ReturnType<BoardImportService['boardSource']>, batchId: string): Outcome {
    const { board } = source;
    const c = this.boardContext(p, board);
    const settings = p.settings ?? {};
    const tool = BOARD_TOOLS[board.tool];
    const warnings = [...board.warnings];
    const problems: string[] = [];

    const archivedCards = board.cards.filter((x) => x.archived).length;
    const cards = board.cards.filter((x) => settings.archived || !x.archived);
    if (cards.length > BOARD_IMPORT_MAX_TAKEN) problems.push(`Ce tableau compte ${cards.length.toLocaleString('fr-FR')} cartes à reprendre : ${BOARD_IMPORT_MAX_TAKEN.toLocaleString('fr-FR')} au plus en une fois. Archivez dans ${tool.label} celles qui sont finies, puis exportez de nouveau.`);
    if (cards.length === 0) problems.push(board.cards.length ? 'Toutes les cartes de ce tableau sont archivées : cochez « Reprendre aussi les cartes archivées ».' : 'Ce tableau n’a aucune carte.');

    const progress = this.progressChoices(board, cards, c.workflow, settings);
    const stateOf = new Map(progress.map((x) => [x.key, x.state] as const));
    const done = doneState(c.workflow);
    const doneCards = board.tool === 'trello' ? cards.filter((x) => x.done).length : 0;

    const projectId = this.boardProject(c, problems);
    const stop = projectId === null || problems.length > 0;
    const known = stop ? new Map<string, { id: string; ref: string }>() : this.knownCards(projectId, tool.source);
    const taken = (stop ? [] : cards).map((card): Taken => ({ card, known: card.key ? (known.get(card.key) ?? null) : null, item: null, messages: [], failed: false }));
    const fresh = taken.filter((t) => !t.known);
    if (fresh.some((t) => t.card.key === null)) warnings.push('Ce fichier ne donne pas l’identifiant des tâches : les reprendre une seconde fois créerait des doublons.');

    const registry = this.s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
    const fiches = registry.directory();
    const people = this.peopleChoices(stop ? cards : fresh.map((t) => t.card), fiches, settings.people ?? {});
    const nameOf = new Map(people.map((x) => [x.raw, x.name] as const));

    const counts = { create: 0, known: taken.length - fresh.length, error: 0, archived: archivedCards, labels: 0, lists: 0, entries: 0, comments: 0 };
    let imported: ImportedBoard | null = null;
    let shown: BoardImportPreview['board'] = { name: board.name, reused: false, label: null };
    let columns: BoardImportPreview['columns'] = [];

    if (projectId !== null && !stop) {
      // Une écriture voisine d'une fiche, dite une autre personne, s'inscrit d'abord : le champ la refuserait.
      const others = people.filter((x) => x.near.length > 0 && x.status === 'new').map((x) => x.name);
      if (others.length) registry.register(others);

      const earlier = boardOfEarlierImport(this.s, projectId, board.tool, sourceKeyOf(board), c.type.key);
      const apart = !earlier && this.s.db.get('SELECT 1 FROM items WHERE project_id = ? AND type_key = ? AND deleted_at IS NULL LIMIT 1', projectId, c.type.key) !== undefined;
      // Les étiquettes du fichier d'abord : celle qui tient le tableau à part prend un autre nom que les leurs.
      const labels = takeLabels(this.s, projectId, board.labels, new Set(fresh.flatMap((t) => t.card.labels)), { reserve: apart ? 1 : 0, boardLabelId: earlier?.labelId ?? null });
      if (labels.renamed.size) warnings.push(`${plural(labels.renamed.size, 'étiquette change', 'étiquettes changent')} un peu de nom ici (40 signes au plus, un nom par étiquette) : ${[...labels.renamed.values()].map((n) => `« ${n} »`).join(', ')}. Chaque élément concerné garde le nom entier dans un commentaire.`);
      const place = this.placeBoard(c, projectId, board, fresh.map((t) => t.card), progress, warnings, earlier, apart);
      shown = { name: place.board.name, reused: !place.created, label: place.labelName };
      const missing = fresh.reduce((n, t) => n + t.card.missingComments, 0);
      if (missing > 0) warnings.push(`Trello n’a mis dans son export que ses 1 000 dernières actions : ${plural(missing, 'commentaire plus ancien manque', 'commentaires plus anciens manquent')}. Chaque élément concerné le dit.`);
      if (labels.refused.length) warnings.push(`Un projet garde 30 étiquettes au plus : ${labels.refused.map((n) => `« ${n} »`).join(', ')} ${labels.refused.length > 1 ? 'ne sont pas créées' : 'n’est pas créée'}. Chaque élément concerné les cite dans un commentaire.`);
      imported = { tool: board.tool, sourceKey: sourceKeyOf(board), name: board.name, boardId: place.board.id, created: place.created, labelIds: [...labels.created, ...(place.newLabelId ? [place.newLabelId] : [])] };

      const fields = cardFields(c.def, c.type);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const columnName = new Map(board.columns.map((x) => [x.key, x.name] as const));
      const written: { t: Taken; plan: CardPlan; item: Item }[] = [];
      for (const t of fresh) {
        const extras = [...t.card.extras, ...t.card.labels.flatMap((k) => (labels.renamed.has(k) && labels.idOf.has(k) ? [`Étiquette dans ${tool.label} : ${labels.renamed.get(k)}`] : [])), ...(place.lost.has(t.card.column) ? [`Colonne dans ${tool.label} : ${columnName.get(t.card.column) ?? ''}`] : [])];
        const plan = planCard({ ...t.card, extras }, { board, fields, people: nameOf, labels: new Set(labels.idOf.keys()), labelRoom: LABELS_PER_CARD_MAX - (place.labelId ? 1 : 0), timeZone });
        const wanted = t.card.done && board.tool === 'trello' && done && !settings.keepColumnOfDone && !this.isOver(c.workflow, stateOf.get(t.card.progress)) ? done : (stateOf.get(t.card.progress) ?? START_STATE);
        try {
          const label = `${tool.label}, tableau « ${board.name} », colonne « ${columnName.get(t.card.column) ?? ''} »`;
          const item = this.s.tx(() => this.writeCard(projectId, c, t, plan, wanted, batchId, tool, cutText(label, IMPORT_APPLY_LIMITS.sourceLabel)));
          t.item = item;
          written.push({ t, plan, item });
        } catch (e) {
          t.failed = true;
          t.messages = errorMessages(e);
        }
      }
      counts.create = written.length;
      counts.error = fresh.length - written.length;
      this.writeAround(projectId, place, written, labels.idOf);
      const directory = registry.directory().people;
      for (const { plan, item } of written) {
        writeDetails(this.s, item.id, plan, directory);
        counts.lists += plan.checklists.length;
        counts.entries += plan.checklists.reduce((n, l) => n + l.entries.length, 0);
        counts.comments += plan.comments.length;
      }
      counts.labels = labels.idOf.size;
      columns = place.columns.map((x) => ({ name: x.name, cards: written.filter((w) => place.idOf.get(w.t.card.column) === x.id && !w.t.card.archived).length }));
    }

    const rows = taken.map((t): BoardImportRow => ({
      line: t.card.line,
      title: t.item?.title ?? (t.card.title || 'Sans titre'),
      column: board.columns.find((x) => x.key === t.card.column)?.name ?? '',
      status: t.known ? 'known' : t.failed ? 'error' : 'create',
      ref: t.known?.ref ?? null,
      messages: t.messages,
    }));
    const preview: Omit<BoardImportPreview, 'fingerprint'> = {
      tool: board.tool,
      toolLabel: tool.label,
      source: { fileName: source.fileName, size: source.size, sha256: source.sha256 },
      project: { id: 'projectId' in c.target ? c.target.projectId : null, name: c.projectName, isNew: c.isNew },
      board: shown,
      type: { key: c.type.key, label: c.type.label, plural: c.type.pluralLabel },
      types: boardCardTypes(c.def).map((t) => ({ key: t.key, label: t.pluralLabel })),
      columns,
      progress,
      states: (c.workflow?.states ?? []).map((s) => ({ key: s.key, label: s.label })),
      doneCards: doneCards > 0 && done ? { count: doneCards, stateLabel: c.workflow!.states.find((s) => s.key === done)!.label } : null,
      counts,
      people,
      fiches: fiches.people.map((x) => x.name).sort((a, b) => a.localeCompare(b, 'fr')),
      dateOrder: board.dateOrder,
      warnings,
      notTaken: NOT_TAKEN[board.tool],
      rows,
      problems,
    };
    const fingerprint = checksumOf({ preview, settings, target: c.target });
    return { preview: { ...preview, fingerprint }, projectId: projectId ?? '', taken, imported };
  }

  /** Projet cible ; un refus est un problème de l'aperçu, pas une erreur. */
  private boardProject(c: Context, problems: string[]): string | null {
    try {
      if ('projectId' in c.target) {
        this.s.projects.assertWritable(this.s.projects.get(c.target.projectId), c.type.key);
        return c.target.projectId;
      }
      return this.s.projects.create(c.target.newProject).id;
    } catch (e) {
      problems.push(...errorMessages(e));
      return null;
    }
  }

  private isOver(workflow: WorkflowDef | undefined, state: string | undefined): boolean {
    const category = workflow?.states.find((s) => s.key === state)?.category;
    return category === 'done' || category === 'cancelled';
  }

  private progressChoices(board: SourceBoard, cards: readonly SourceCard[], workflow: WorkflowDef | undefined, settings: BoardImportSettings): BoardImportPreview['progress'] {
    if (!workflow) return [];
    return board.progress.flatMap((x) => {
      const n = cards.filter((card) => card.progress === x.key).length;
      const archived = board.columns.find((col) => col.key === x.key)?.archived === true;
      if (n === 0 && (archived || board.tool === 'planner')) return [];
      const suggested = suggestState(workflow, x.name);
      const chosen = settings.states && Object.hasOwn(settings.states, x.key) ? settings.states[x.key]! : suggested;
      const state = chosen === START_STATE || workflow.states.some((s) => s.key === chosen) ? chosen : suggested;
      return [{ key: x.key, name: x.name, cards: n, state, suggested }];
    });
  }

  /** Éléments déjà repris de cet outil dans ce projet, corbeille à part : un élément supprimé peut être repris de nouveau. */
  private knownCards(projectId: string, source: string): Map<string, { id: string; ref: string }> {
    const rows = this.s.db.all<{ id: string; ref: string; key: string | null }>(
      "SELECT id, ref, json_extract(origin, '$.externalKey') AS key FROM items WHERE project_id = ? AND deleted_at IS NULL AND json_extract(origin, '$.externalSource') = ?",
      projectId,
      source,
    );
    return new Map(rows.flatMap((r) => (r.key === null ? [] : [[String(r.key), { id: r.id, ref: r.ref }] as const])));
  }

  /** Personnes du fichier : une fiche existante, une écriture voisine d'une fiche (proposée), ou une fiche à créer. */
  private peopleChoices(cards: readonly SourceCard[], directory: PeopleDirectory, chosen: Record<string, string>): BoardImportPerson[] {
    const uses = new Map<string, number>();
    const seen = (raw: string): void => void uses.set(raw, (uses.get(raw) ?? 0) + 1);
    for (const card of cards) {
      card.people.forEach(seen);
      for (const l of card.checklists) for (const e of l.entries) if (e.assignee !== null) seen(e.assignee);
    }
    const added: string[] = [];
    return [...uses]
      .sort(([a], [b]) => a.localeCompare(b, 'fr'))
      .map(([raw, n]): BoardImportPerson => {
        const own = Object.hasOwn(chosen, raw) ? chosen[raw]!.trim() : null;
        const settle = (wanted: string): Pick<BoardImportPerson, 'status' | 'name' | 'near'> => {
          const exact = directory.people.find((x) => sameName(x.name, wanted)) ?? directory.people.find((x) => x.aliases.some((a) => sameName(a, wanted)));
          if (exact) return { status: 'known', name: normalizeName(exact.name), near: [] };
          const name = normalizeName(wanted);
          const near = [...directory.people.map((x) => normalizeName(x.name)), ...added].filter((x) => sameName(x, name) || closeNames(x, name) === 'writing');
          const twin = near.find((x) => sameName(x, name));
          if (twin) return { status: 'new', name: twin, near: [] };
          if (near.length && own !== raw) return { status: 'near', name: near[0]!, near };
          added.push(name);
          return { status: 'new', name, near };
        };
        return own === '' ? { raw, uses: n, status: 'left', name: '', near: [] } : { raw, uses: n, ...settle(own ?? raw) };
      });
  }

  /** Tableau du projet, ses colonnes, et où va chaque colonne du fichier. */
  private placeBoard(c: Context, projectId: string, board: SourceBoard, cards: readonly SourceCard[], progress: BoardImportPreview['progress'], warnings: string[], earlier: ProjectBoard | null, apart: boolean): Place {
    let target: ProjectBoard;
    let newLabelId: string | null = null;
    if (earlier) target = earlier;
    else {
      const added = addBoard(this.s, projectId, board.name, c.type.key, apart);
      target = added.board;
      newLabelId = added.labelId;
      if (added.noRoom) warnings.push('Ce projet a déjà ses 30 étiquettes : le tableau repris montrera aussi les autres éléments du projet.');
    }
    // Une colonne archivée n'est pas refaite ; au-delà de la borne d'un tableau, les colonnes vides cèdent leur place.
    const filled = new Set(cards.map((x) => x.column));
    let columns = board.columns.filter((x) => !x.archived);
    if (columns.length === 0) columns = [{ key: '', name: 'Cartes reprises', archived: false }];
    const room = columnRoom(this.s, projectId, target.viewKey);
    const there = new Set(room.names.map(foldText));
    const nameOf = (x: { name: string }): string => cutText(x.name, BOARD_LABEL_MAX).trim() || 'Sans nom';
    const fresh = columns.filter((x) => !there.has(foldText(nameOf(x))));
    if (fresh.length > room.free) {
      const taken = new Set([...fresh].sort((a, b) => Number(filled.has(b.key)) - Number(filled.has(a.key))).slice(0, room.free).map((x) => x.key));
      const over = fresh.filter((x) => !taken.has(x.key));
      columns = columns.filter((x) => !over.includes(x));
      if (columns.length === 0) columns = [{ key: '', name: room.names.at(-1) ?? 'Cartes reprises', archived: false }];
      warnings.push(`Un tableau compte ${BOARD_MAX_COLUMNS} colonnes au plus : ${plural(over.length, 'colonne n’est pas reprise', 'colonnes ne sont pas reprises')}${over.some((x) => filled.has(x.key)) ? ', et leurs cartes vont dans la dernière' : ''}.`);
    }
    const states = this.columnStates(c.workflow, board.tool === 'trello' ? columns : [], progress);
    const ids = takeColumns(this.s, projectId, target.viewKey, columns.map((x) => ({ label: nameOf(x), stateKey: states.get(x.key) ?? null })));
    const idOf = new Map(columns.map((x, i) => [x.key, ids[i]!] as const));
    const lost = new Set(board.columns.filter((x) => !idOf.has(x.key)).map((x) => x.key));
    for (const key of lost) idOf.set(key, ids.at(-1)!);
    const labelName = target.labelId ? (this.s.db.get<{ name: string }>('SELECT name FROM labels WHERE id = ?', target.labelId)?.name ?? null) : null;
    return { board: target, created: !earlier, newLabelId, labelId: target.labelId, labelName, columns: columns.map((x, i) => ({ id: ids[i]!, name: x.name })), idOf, lost };
  }

  /** Colonne qui tient chaque statut : d'abord celle qui en porte le nom, puis la première qui le donne, enfin celle des cartes sans statut choisi. */
  private columnStates(workflow: WorkflowDef | undefined, columns: readonly { key: string; name: string }[], progress: BoardImportPreview['progress']): Map<string, string> {
    const out = new Map<string, string>();
    if (!workflow) return out;
    const labels = workflow.states.map((s) => ({ key: s.key, label: s.label }));
    const stateOf = new Map(progress.map((x) => [x.key, x.state] as const));
    const taken = new Set<string>();
    const claim = (test: (col: { key: string; name: string }, state: string) => boolean, of: (state: string) => string): void => {
      for (const col of columns) {
        const chosen = stateOf.get(col.key);
        if (chosen === undefined || out.has(col.key) || !test(col, chosen)) continue;
        const state = of(chosen);
        if (taken.has(state)) continue;
        taken.add(state);
        out.set(col.key, state);
      }
    };
    claim((col, state) => state !== START_STATE && autoMatch(labels, col.name) === state, (s) => s);
    claim((_col, state) => state !== START_STATE, (s) => s);
    claim((_col, state) => state === START_STATE, () => workflow.initial);
    return out;
  }

  /** Une carte devient un élément ; un statut que la méthode refuse laisse l'élément au dernier statut atteint, et le dit. */
  private writeCard(projectId: string, c: Context, t: Taken, plan: CardPlan, wanted: string, batchId: string, tool: { source: string; tool: string; label: string }, sourceLabel: string): Item {
    let item = this.s.items.create({
      projectId,
      typeKey: c.type.key,
      title: plan.title,
      fields: plan.fields,
      origin: { kind: 'import', importId: batchId, sourceLabel, ...(t.card.key ? { externalKey: t.card.key, externalSource: tool.source } : {}), tool: tool.tool },
      correlationId: batchId,
    });
    if (c.workflow && wanted !== START_STATE && item.state !== wanted) {
      const labelOf = (state: string | null): string => c.workflow!.states.find((s) => s.key === state)?.label ?? '';
      const path = statePath(c.workflow, item.state, wanted);
      try {
        if (path === null) throw new PosError('VALIDATION', 'la méthode ne prévoit pas ce passage');
        for (const to of path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Statut repris de ${tool.label}`, correlationId: batchId });
      } catch (e) {
        if (!PosError.is(e)) throw e;
        t.messages.push(`Reste au statut « ${labelOf(item.state)} » : « ${labelOf(wanted)} » est refusé (${errorMessages(e).join(' ; ')}).`);
      }
    }
    return item;
  }

  /** Colonnes, étiquettes, cartes faites et archives, une fois tous les éléments créés. */
  private writeAround(projectId: string, place: Place, written: readonly { t: Taken; plan: CardPlan; item: Item }[], labelIds: ReadonlyMap<string, string>): void {
    if (written.length === 0) return;
    const viewKey = place.board.viewKey;
    placeCards(this.s, projectId, viewKey, written.map(({ t, item }) => ({ itemId: item.id, columnId: place.idOf.get(t.card.column) ?? place.columns[0]!.id, rank: item.rank ?? '' })));
    const labelled = new Map<string, string[]>();
    const add = (labelId: string, itemId: string): void => void pushTo(labelled, labelId, itemId);
    if (place.labelId) for (const { item } of written) add(place.labelId, item.id);
    for (const w of written) {
      // Un automatisme du projet a pu poser une étiquette à la création : jamais plus que la borne d'une carte.
      const room = LABELS_PER_CARD_MAX - labelsOn(this.s, w.item.id) - (place.labelId ? 1 : 0);
      for (const id of new Set(w.plan.labels.slice(0, Math.max(0, room)).map((k) => labelIds.get(k)!))) if (id !== place.labelId) add(id, w.item.id);
    }
    for (const [labelId, itemIds] of labelled) putLabel(this.s, projectId, labelId, itemIds);
    for (const { t, item } of written) if (t.card.done && item.state === null) markDone(this.s, item.id);
    const archived = written.filter(({ t }) => t.card.archived).map(({ item }) => item.id);
    if (archived.length) archiveCards(this.s, projectId, viewKey, archived);
  }

  private recordBatch(source: ReturnType<BoardImportService['boardSource']>, o: Outcome, batchId: string): void {
    const { preview } = o;
    try {
      keepContent(this.s, { sha256: source.sha256, size: source.size }, { bytes: Buffer.from(source.content.buffer, source.content.byteOffset, source.content.byteLength) });
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', 'L’écriture du fichier a échoué ; rien n’a été enregistré.', { message: e instanceof Error ? e.message : String(e) });
    }
    const counts = { created: preview.counts.create, updated: 0, unchanged: preview.counts.known, skipped: 0, error: preview.counts.error };
    const now = this.s.now();
    this.s.db.run(
      `INSERT INTO import_batches (id, project_id, kind, type_key, file_name, file_sha256, size, encoding, delimiter, stored_path, settings, counts, created_at, created_by, decision_confirmation, links)
       VALUES (?, ?, 'items', ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, NULL, NULL)`,
      batchId,
      o.projectId,
      preview.type.key,
      source.fileName,
      source.sha256,
      source.size,
      `files/imports/${batchId}/${safeFileName(source.fileName)}`,
      JSON.stringify({ board: o.imported }),
      JSON.stringify(counts),
      now,
      this.s.actor.name,
    );
    o.taken.forEach((t, i) => {
      // Révision d'après toutes les écritures : c'est elle qui dira si quelqu'un a changé l'élément depuis.
      const written = t.item ? this.s.items.get(t.item.id) : null;
      this.insertRow({
        batch_id: batchId,
        row_index: i,
        line: t.card.line,
        outcome: t.known ? 'unchanged' : t.failed ? 'error' : 'created',
        item_id: t.known?.id ?? written?.id ?? null,
        item_ref: t.known?.ref ?? written?.ref ?? null,
        item_rev: written?.rev ?? null,
        title: written?.title ?? (t.card.title || 'Sans titre'),
        message: (t.known ? 'Déjà reprise une fois précédente.' : t.messages.join(' ')).slice(0, IMPORT_APPLY_LIMITS.message) || null,
        before: null,
        ...(t.card.key && !t.failed ? { external_key: t.card.key, external_source: BOARD_TOOLS[preview.tool].source } : {}),
      });
    });
    this.s.record({
      projectId: o.projectId,
      entityKind: IMPORT_ENTITY,
      entityId: batchId,
      action: 'created',
      data: { ref: 'Import', title: source.fileName, summary: `Tableau ${preview.toolLabel} « ${o.imported?.name ?? ''} » repris dans « ${preview.board.name} » : ${this.countsText(counts)}`, sha256: source.sha256, counts },
      correlationId: batchId,
    });
  }
}

interface Place {
  board: ProjectBoard;
  created: boolean;
  /** Étiquette du tableau, née de cette reprise. */
  newLabelId: string | null;
  labelId: string | null;
  labelName: string | null;
  columns: { id: string; name: string }[];
  /** Colonne du projet pour chaque colonne du fichier. */
  idOf: Map<string, string>;
  /** Colonnes du fichier sans la leur : le nom part dans un commentaire. */
  lost: Set<string>;
}

const sourceKeyOf = (board: SourceBoard): string => board.id ?? `nom:${foldText(board.name)}`;
