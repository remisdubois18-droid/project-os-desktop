/**
 * Reprise d'un tableau entier (D-1530) : ce qui s'écrit autour des éléments (tableau, colonnes, étiquettes, cases, commentaires), par les
 * services de chaque module et dans la transaction de l'appelant. Aucune règle n'est recopiée ici.
 */
import { COMMENT_TEXT_MAX, normalizeCommentText } from '../../../core/domain/card-notes';
import { ARCHIVE_MAX_CARDS } from '../../../core/domain/board-archive';
import { LABEL_NAME_MAX, LABELS_PER_PROJECT_MAX, type LabelRecord } from '../../../core/domain/labels';
import { PROJECT_BOARD_NAME_MAX } from '../../../core/domain/project-boards';
import { cutText, foldText } from '../../../core/domain/text';
import { PosError } from '../../../core/contracts/errors';
import type { ImportedBoard } from '../../../core/contracts/api/imports-board';
import type { ProjectBoard } from '../../../core/contracts/entities';
import { boardLabelName, type CardPlan } from '../../../core/imports/board-plan';
import type { SourceBoard } from '../../../core/imports/board-source';
import { findMentions, type MentionPerson } from '../../../core/mentions';
import type { WorkspaceSession } from '../../workspace/session';
import { parseJson } from '../../util/json';
import { BoardArchiveService } from '../boards/archive';
import { ProjectBoardService } from '../boards/extra';
import { BoardService } from '../boards/service';
import { ChecklistService } from '../checklists/service';
import { CommentService } from '../comments/service';
import { LabelService } from '../labels/service';

const boardsOf = (s: WorkspaceSession): BoardService => s.service('boards', (x) => new BoardService(x));
const archiveOf = (s: WorkspaceSession): BoardArchiveService => s.service('boards.archive', (x) => new BoardArchiveService(x));
const extraOf = (s: WorkspaceSession): ProjectBoardService => s.service('boards.extra', (x) => new ProjectBoardService(x));
const labelsOf = (s: WorkspaceSession): LabelService => s.service('labels', (x) => new LabelService(x));
const checklistsOf = (s: WorkspaceSession): ChecklistService => s.service('checklists', (x) => new ChecklistService(x));
const commentsOf = (s: WorkspaceSession): CommentService => s.service('comments', (x) => new CommentService(x));

/** Nom libre : « Déménagement », puis « Déménagement (2) »… */
export function freeName(wanted: string, taken: readonly string[], max: number): string {
  const used = new Set(taken.map(foldText));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : ` (${n})`;
    const name = Array.from(wanted).slice(0, max - suffix.length).join('').trim() + suffix;
    if (!used.has(foldText(name))) return name;
  }
}

/** Tableau d'une reprise d'avant, encore en service, du même tableau d'origine ; `null` : aucun. */
export function boardOfEarlierImport(s: WorkspaceSession, projectId: string, tool: string, sourceKey: string, typeKey: string): ProjectBoard | null {
  const inService = s.projects.boards(projectId).filter((b) => b.retiredAt === null && b.typeKeys.includes(typeKey));
  const rows = s.db.all<{ settings: string }>("SELECT settings FROM import_batches WHERE project_id = ? AND kind = 'items' AND reverted_at IS NULL ORDER BY created_at DESC, id DESC", projectId);
  for (const r of rows) {
    const kept = importedBoardOf(r.settings);
    if (kept?.tool !== tool || kept.sourceKey !== sourceKey) continue;
    const board = inService.find((b) => b.id === kept.boardId);
    if (board) return board;
  }
  return null;
}

/** Tableau repris par un lot, lu dans ses réglages ; une forme inattendue compte comme absente. */
export function importedBoardOf(settings: string): ImportedBoard | null {
  const b = parseJson<{ board?: Partial<ImportedBoard> } | null>(settings, null)?.board;
  if (!b || typeof b.boardId !== 'string' || typeof b.sourceKey !== 'string' || (b.tool !== 'trello' && b.tool !== 'planner')) return null;
  return { tool: b.tool, sourceKey: b.sourceKey, name: typeof b.name === 'string' ? b.name : '', boardId: b.boardId, created: b.created === true, labelIds: Array.isArray(b.labelIds) ? b.labelIds.filter((x) => typeof x === 'string') : [] };
}

export interface LabelsTaken {
  /** Étiquette du projet pour chaque étiquette du fichier. */
  idOf: Map<string, string>;
  created: string[];
  /** Noms qui dépassent la borne du projet. */
  refused: string[];
  /** Nom entier des étiquettes dont le nom est raccourci ou complété d'un numéro. */
  renamed: Map<string, string>;
}

/**
 * Étiquettes du fichier dans le projet : celle du même nom est reprise, les autres sont créées tant qu'il reste de la place. Deux noms longs
 * qui se confondent une fois coupés restent deux étiquettes ; celle qui tient un tableau (`boardLabelId`) n'est jamais prise pour une autre.
 */
export function takeLabels(s: WorkspaceSession, projectId: string, all: SourceBoard['labels'], used: ReadonlySet<string>, o: { reserve: number; boardLabelId: string | null }): LabelsTaken {
  const service = labelsOf(s);
  let known: LabelRecord[] = service.get(projectId).labels;
  const boardLabel = known.find((l) => l.id === o.boardLabelId);
  const names = boardLabel ? [boardLabel.name] : [];
  const out: LabelsTaken = { idOf: new Map(), created: [], refused: [], renamed: new Map() };
  for (const l of all) {
    const name = freeName(boardLabelName(l.name), names, LABEL_NAME_MAX);
    names.push(name);
    if (!used.has(l.key)) continue;
    if (name !== l.name) out.renamed.set(l.key, l.name);
    const same = (list: LabelRecord[]): LabelRecord | undefined => list.find((k) => foldText(k.name) === foldText(name));
    let found = same(known);
    if (!found) {
      if (known.length + o.reserve >= LABELS_PER_PROJECT_MAX) {
        out.refused.push(l.name);
        continue;
      }
      known = service.create({ projectId, name, color: l.color }).labels;
      found = same(known)!;
      out.created.push(found.id);
    }
    out.idOf.set(l.key, found.id);
  }
  return out;
}

export interface NewBoard {
  board: ProjectBoard;
  /** Étiquette qui réunit les cartes, créée avec lui ; `null` : le tableau montre toutes celles de son type. */
  labelId: string | null;
  /** Le projet n'a plus de place pour cette étiquette. */
  noRoom: boolean;
}

/** Tableau ajouté au projet, au nom d'origine. `apart` : le projet a déjà des éléments de ce type, une étiquette tient les cartes reprises à part. */
export function addBoard(s: WorkspaceSession, projectId: string, sourceName: string, typeKey: string, apart: boolean): NewBoard {
  const project = s.projects.get(projectId);
  const taken = [...s.projects.methodOf(project).views.map((v) => v.label), ...s.projects.boards(projectId).filter((b) => b.retiredAt === null).map((b) => b.name)];
  const name = freeName(sourceName, taken, PROJECT_BOARD_NAME_MAX);
  let labelId: string | null = null;
  let noRoom = false;
  if (apart) {
    const known = labelsOf(s).get(projectId).labels;
    noRoom = known.length >= LABELS_PER_PROJECT_MAX;
    if (!noRoom) {
      const labelName = freeName(name, known.map((l) => l.name), PROJECT_BOARD_NAME_MAX);
      labelId = labelsOf(s).create({ projectId, name: labelName, color: 'gris' }).labels.find((l) => l.name === labelName)!.id;
    }
  }
  return { board: extraOf(s).add({ projectId, name, typeKeys: [typeKey], labelId, statusColumns: false }), labelId, noRoom };
}

export const columnRoom = (s: WorkspaceSession, projectId: string, viewKey: string): { names: string[]; free: number } => boardsOf(s).columnRoom(projectId, viewKey);
export const takeColumns = (s: WorkspaceSession, projectId: string, viewKey: string, columns: readonly { label: string; stateKey: string | null }[]): string[] => boardsOf(s).takeColumns({ projectId, viewKey, columns });

const chunks = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Range les cartes dans leur colonne, dans l'ordre du tableau d'origine (celui de leur création). */
export function placeCards(s: WorkspaceSession, projectId: string, viewKey: string, cards: readonly { itemId: string; columnId: string; rank: string }[]): void {
  for (const part of chunks(cards, ARCHIVE_MAX_CARDS)) archiveOf(s).moveCards({ projectId, viewKey, cards: part });
}
export function archiveCards(s: WorkspaceSession, projectId: string, viewKey: string, itemIds: readonly string[]): void {
  for (const part of chunks(itemIds, ARCHIVE_MAX_CARDS)) archiveOf(s).archiveCards({ projectId, viewKey, itemIds: part });
}
export function putLabel(s: WorkspaceSession, projectId: string, labelId: string, itemIds: readonly string[]): void {
  for (const part of chunks(itemIds, ARCHIVE_MAX_CARDS)) labelsOf(s).setOnCards({ projectId, labelId, itemIds: part, attached: true });
}
export const labelsOn = (s: WorkspaceSession, itemId: string): number => Number(s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM label_assignments WHERE item_id = ?', itemId)?.n ?? 0);
export const markDone = (s: WorkspaceSession, itemId: string): void => void boardsOf(s).setDone({ itemId, done: true });

/** Listes à cocher, puis commentaires d'un élément. Un « @nom » du texte d'origine perd son « @ » : il ne doit prévenir personne ici. */
export function writeDetails(s: WorkspaceSession, itemId: string, plan: Pick<CardPlan, 'checklists' | 'comments'>, people: readonly MentionPerson[]): void {
  const texts = [...plan.comments];
  if (plan.checklists.length) {
    try {
      s.tx(() => checklistsOf(s).takeLists(itemId, plan.checklists));
    } catch (e) {
      // Un nom que la liste des personnes refuse ne fait pas perdre les cases : elles restent sans responsable, et le disent.
      const held = plan.checklists.flatMap((l) => l.entries.filter((x) => x.assignee !== null).map((x) => `- ${x.text} : ${x.assignee}`));
      if (!PosError.is(e) || held.length === 0) throw e;
      checklistsOf(s).takeLists(itemId, plan.checklists.map((l) => ({ ...l, entries: l.entries.map((x) => ({ ...x, assignee: null })) })));
      texts.push(cutText(`Cases confiées à une personne dont le nom est refusé ici :\n${held.join('\n')}`, COMMENT_TEXT_MAX));
    }
  }
  for (const text of texts) commentsOf(s).write(itemId, withoutMentions(normalizeCommentText(text), people));
}

export function withoutMentions(text: string, people: readonly MentionPerson[]): string {
  let out = text;
  for (const m of [...findMentions(text, people)].reverse()) out = out.slice(0, m.start) + out.slice(m.start + 1);
  return out;
}

/** Annulation d'un lot : son tableau quitte le menu et ses étiquettes partent, sauf ce qui sert encore à une autre carte ou à un autre tableau. */
export function removeImportedBoard(s: WorkspaceSession, projectId: string, batchId: string, settings: string): { board: string | null; labels: number } {
  const kept = importedBoardOf(settings);
  if (!kept) return { board: null, labels: 0 };
  let retired: string | null = null;
  const board = s.projects.boards(projectId).find((b) => b.id === kept.boardId && b.retiredAt === null);
  // Le premier lot a pu être annulé avant celui-ci sans rien retirer : ce qu'il avait créé part avec le dernier qui s'en sert.
  const lots = s.db
    .all<{ settings: string; live: number }>('SELECT settings, reverted_at IS NULL AND id <> ? AS live FROM import_batches WHERE project_id = ?', batchId, projectId)
    .flatMap((r) => {
      const b = importedBoardOf(r.settings);
      return b?.boardId === kept.boardId ? [{ ...b, live: Number(r.live) === 1 }] : [];
    });
  const inUse = board && s.db.get(
    `SELECT 1 FROM board_placements p JOIN items i ON i.id = p.item_id WHERE p.project_id = ? AND p.view_key = ? AND i.deleted_at IS NULL LIMIT 1`,
    projectId,
    board.viewKey,
  );
  if (board && lots.some((l) => l.created) && !inUse && !lots.some((l) => l.live)) {
    extraOf(s).retire(projectId, board.id);
    retired = board.name;
  }
  let removed = 0;
  const held = new Set(s.projects.boards(projectId).filter((b) => b.retiredAt === null).map((b) => b.labelId));
  for (const id of new Set(lots.flatMap((l) => l.labelIds))) {
    if (held.has(id) || !s.db.get('SELECT 1 FROM labels WHERE id = ? AND project_id = ?', id, projectId)) continue;
    if (s.db.get('SELECT 1 FROM label_assignments a JOIN items i ON i.id = a.item_id WHERE a.label_id = ? AND i.deleted_at IS NULL LIMIT 1', id)) continue;
    labelsOf(s).remove({ projectId, id });
    removed++;
  }
  return { board: retired, labels: removed };
}
