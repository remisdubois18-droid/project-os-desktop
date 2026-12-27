/**
 * Réponses gardées sur ce poste (table `provider_answers`, propre au poste, sans clé étrangère : la ligne survit au retrait
 * de son projet). Une réponse dont le projet manque est rendue masquée ; effacer vide le contenu et garde la ligne.
 */
import type { AskAnswer, ProviderAnswer } from '../../../core/contracts/api/providers';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import type { AskAssistantKind, AskTaskKey } from '../../../core/providers';
import { parseJson, readJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ContextRead } from './contexts/types';

export const ANSWER_MASKED = 'Réponse masquée : son projet n’est plus sur ce poste, ou n’a pas pu être lu.';
export const ANSWER_NOT_KEPT = 'Réponse non gardée : son enregistrement sur ce poste a échoué. Copiez-la maintenant si vous en avez besoin ; la demande reste tracée.';
const ANSWER_MISSING = 'Réponse introuvable.';

/** Appel d'API par le dispatcher. */
export type AnswerCall = (method: string, params: unknown) => Promise<unknown>;

export interface KeepAnswer {
  runId: string;
  /** Projet de la demande ; `null` pour l'assistant Administration. */
  scopeProjectId: string | null;
  byName: string;
  assistant: AskAssistantKind;
  task: AskTaskKey;
  question: string;
  answer: AskAnswer;
  warnings: string[];
  /** Lectures faites pour assembler le contexte : trace de ce qui a servi à la réponse. */
  reads: ContextRead[];
  at: string;
}

interface AnswerRow {
  id: string;
  run_id: string;
  scope_project_id: string | null;
  assistant: string;
  task: string;
  question: string;
  answer: string;
  sources: string;
  warnings: string;
  at: string;
  /** Changements proposés, lus de la trace de l'envoi ; `NULL` si elle manque. */
  proposal_ids: string | null;
}

interface StoredSources {
  sources: AskAnswer['sources'];
  notices: string[];
}

const strings = (list: unknown): string[] => (Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);

/** Vide le contenu d'une réponse gardée ; la ligne reste comme trace. Rend le nombre de lignes vidées. */
export function emptyAnswer(session: WorkspaceSession, id: string): number {
  return Number(
    session.db.run(
      `UPDATE provider_answers SET question = '', answer = '', sources = '[]', warnings = '[]', context_reads = '[]', deleted_at = ? WHERE id = ? AND deleted_at IS NULL`,
      session.now(),
      id,
    ).changes,
  );
}

export class AnswerStore {
  constructor(
    readonly session: WorkspaceSession,
    readonly call: AnswerCall,
  ) {}

  /** Garde une réponse ; lève si l'écriture échoue (l'appelant rend alors la réponse avec l'avertissement « non gardée »). */
  keep(input: KeepAnswer): string {
    const id = newId();
    const stored: StoredSources = { sources: input.answer.sources, notices: input.answer.notices };
    this.session.db.run(
      `INSERT INTO provider_answers (id, run_id, scope_project_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      id,
      input.runId,
      input.scopeProjectId,
      input.byName,
      input.assistant,
      input.task,
      input.question,
      input.answer.text,
      JSON.stringify(stored),
      JSON.stringify(input.warnings),
      JSON.stringify(input.reads),
      input.at,
    );
    return id;
  }

  /** Réponses gardées sur ce poste, non effacées, de la plus récente à la plus ancienne. */
  async list(filter: { projectId?: string | undefined }): Promise<ProviderAnswer[]> {
    const where = ['a.deleted_at IS NULL'];
    const args: unknown[] = [];
    if (filter.projectId) {
      where.push('a.scope_project_id = ?');
      args.push(filter.projectId);
    }
    const rows = this.session.db.all<AnswerRow>(
      `SELECT a.id, a.run_id, a.scope_project_id, a.assistant, a.task, a.question, a.answer, a.sources, a.warnings, a.at, r.proposal_ids
       FROM provider_answers a LEFT JOIN provider_runs r ON r.id = a.run_id WHERE ${where.join(' AND ')} ORDER BY a.at DESC, a.rowid DESC`,
      ...args,
    );
    // Présence de chaque projet, mémorisée le temps de cet appel seulement.
    const projects = new Map<string, boolean>();
    const projectReadable = async (projectId: string): Promise<boolean> => {
      if (!projects.has(projectId)) {
        let ok = false;
        try {
          await this.call('projects.get', { id: projectId });
          ok = true;
        } catch {
          ok = false;
        }
        projects.set(projectId, ok);
      }
      return projects.get(projectId)!;
    };
    const out: ProviderAnswer[] = [];
    for (const row of rows) out.push(this.#view(row, row.scope_project_id === null || (await projectReadable(row.scope_project_id))));
    return out;
  }

  /** Efface le contenu d'une réponse gardée sur ce poste ; la ligne reste comme trace. */
  erase(id: string): { id: string } {
    const row = this.session.db.get<{ id: string }>('SELECT id FROM provider_answers WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) throw new PosError('NOT_FOUND', ANSWER_MISSING);
    emptyAnswer(this.session, id);
    return { id };
  }

  #view(row: AnswerRow, readable: boolean): ProviderAnswer {
    const base = { id: row.id, runId: row.run_id, projectId: row.scope_project_id, assistant: row.assistant as AskAssistantKind, task: row.task as AskTaskKey, at: row.at };
    if (!readable) return { ...base, masked: true, maskedReason: ANSWER_MASKED, question: null, answer: null, warnings: [], proposalIds: [] };
    const stored = parseJson<Partial<StoredSources>>(row.sources, {});
    return {
      ...base,
      masked: false,
      maskedReason: null,
      question: row.question,
      answer: { text: row.answer, sources: Array.isArray(stored.sources) ? stored.sources : [], notices: Array.isArray(stored.notices) ? stored.notices : [] },
      warnings: strings(parseJson<unknown>(row.warnings, [])),
      // Une trace absente ou illisible ne retire que les changements proposés, jamais les réponses.
      proposalIds: strings(readJson(row.proposal_ids ?? '[]')),
    };
  }
}
