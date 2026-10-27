/**
 * Réponses gardées pour leur seul auteur (UC-41, tranche ap-T6 ; fiche `assistants-projet-admin` v14.2, §2.5, décisions
 * D4 et D-AP-1 = C, règle R-REC). Table `provider_answers`, **propre au poste** (migration `providers.0004_answers`) :
 * aucune clé étrangère, aucune colonne `project_id` — la portée est dans `scope_project_id` (nulle pour l'Administration).
 * Le réalignement ne retire donc jamais la ligne d'un projet perdu : elle est reportée entière, quel que soit le compte.
 *
 * - **Écriture** (`keep`) : après l'envoi réussi, par `ask-service.ts` ; si elle échoue, l'appelant rend la réponse avec
 *   l'avertissement « non gardée » et la trace d'envoi reste (jamais de réponse perdue en silence, plan AP A8).
 * - **Lecture** (`list`) : seulement les réponses du **compte choisi** (`access.status().currentAccount`, jamais un
 *   paramètre : m12), non effacées. Les droits sont **relus à chaque appel**, sans mémoire d'un appel à l'autre : le
 *   projet doit être sur ce poste et lu en entier (`projects.get`), et chaque lecture notée à l'assemblage du contexte est
 *   relue par le contrôle d'accès (`ctx.app.checkAccess`). Sinon la réponse est rendue **masquée** (sans contenu) ; le
 *   refus est inscrit au Journal une fois par minute au plus (déduplication du module `access`).
 * - **Effacement** (`erase`) : auteur seul (autre compte, compte désactivé ou réponse inconnue : `NOT_FOUND`) ; le contenu
 *   est vidé, la ligne reste comme trace. Possible même masquée.
 * - Réponse d'un compte désactivé, ou d'un profil d'avant le passage en équipe (`account_id` nul) : visible de personne,
 *   ni effaçable (limite de l'option A de D4). Les sauvegardes contiennent les réponses de tous les comptes du poste.
 */
import type { AskAnswer, ProviderAnswer } from '../../../core/contracts/api/providers';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import type { AskAssistantKind, AskTaskKey } from '../../../core/providers';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ContextRead } from './contexts/types';

export const ANSWERS_PICK_ACCOUNT = 'Choisissez votre compte pour utiliser l’assistant.';
export const ANSWER_MASKED = 'Réponse masquée : vos droits ont changé depuis cette réponse, ou le projet n’est plus sur ce poste.';
export const ANSWER_NOT_KEPT = 'Réponse non gardée : son enregistrement sur ce poste a échoué. Copiez-la maintenant si vous en avez besoin ; la demande reste tracée.';
const ANSWER_MISSING = 'Réponse introuvable.';

/** Appel d'API par le dispatcher (contrôles et filtres du compte appelant compris). */
export type AnswerCall = (method: string, params: unknown) => Promise<unknown>;
/** Revalidation d'un accès sans exécuter la méthode (`ctx.app.checkAccess`) ; un refus est inscrit au Journal. */
export type AnswerCheck = (method: string, params: unknown) => Promise<void>;

export interface KeepAnswer {
  runId: string;
  /** Projet de la demande ; `null` pour l'assistant Administration. */
  scopeProjectId: string | null;
  /** Compte auteur ; `null` hors équipe. */
  accountId: string | null;
  byName: string;
  assistant: AskAssistantKind;
  task: AskTaskKey;
  question: string;
  answer: AskAnswer;
  warnings: string[];
  /** Lectures faites pour assembler le contexte, relues à chaque lecture de la réponse. */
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
  context_reads: string;
  at: string;
}

interface StoredSources {
  sources: AskAnswer['sources'];
  notices: string[];
}

export class AnswerStore {
  constructor(
    readonly session: WorkspaceSession,
    readonly call: AnswerCall,
    readonly check: AnswerCheck,
  ) {}

  /** Compte choisi sur ce poste (équipe) ; `null` hors équipe. Sans compte choisi en équipe : refus, rien n'est lu. */
  async #actor(): Promise<string | null> {
    const status = (await this.call('access.status', undefined)) as { team: boolean; currentAccount: { id: string } | null };
    if (!status.team) return null;
    if (!status.currentAccount) throw new PosError('FORBIDDEN', ANSWERS_PICK_ACCOUNT);
    return status.currentAccount.id;
  }

  /** Garde une réponse ; lève si l'écriture échoue (l'appelant rend alors la réponse avec l'avertissement « non gardée »). */
  keep(input: KeepAnswer): string {
    const id = newId();
    const stored: StoredSources = { sources: input.answer.sources, notices: input.answer.notices };
    this.session.db.run(
      `INSERT INTO provider_answers (id, run_id, scope_project_id, account_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      id,
      input.runId,
      input.scopeProjectId,
      input.accountId,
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

  /** Réponses du compte choisi, non effacées, de la plus récente à la plus ancienne ; droits relus à chaque appel. */
  async list(filter: { projectId?: string | undefined }): Promise<ProviderAnswer[]> {
    const accountId = await this.#actor();
    const where = ['deleted_at IS NULL', 'account_id IS ?'];
    const args: unknown[] = [accountId];
    if (filter.projectId) {
      where.push('scope_project_id = ?');
      args.push(filter.projectId);
    }
    const rows = this.session.db.all<AnswerRow>(
      `SELECT id, run_id, scope_project_id, assistant, task, question, answer, sources, warnings, context_reads, at
       FROM provider_answers WHERE ${where.join(' AND ')} ORDER BY at DESC, rowid DESC`,
      ...args,
    );
    // Décisions mémorisées le temps de cet appel seulement (jamais d'un appel à l'autre).
    const projects = new Map<string, boolean>();
    const reads = new Map<string, boolean>();
    const projectReadable = async (projectId: string): Promise<boolean> => {
      if (!projects.has(projectId)) {
        let ok = false;
        try {
          const detail = (await this.call('projects.get', { id: projectId })) as { project: { copy?: boolean } };
          ok = !detail.project.copy;
        } catch {
          ok = false;
        }
        projects.set(projectId, ok);
      }
      return projects.get(projectId)!;
    };
    const readAllowed = async (r: ContextRead): Promise<boolean> => {
      const key = `${r.method}|${JSON.stringify(r.params)}`;
      if (!reads.has(key)) {
        let ok = false;
        try {
          await this.check(r.method, r.params);
          ok = true;
        } catch {
          ok = false;
        }
        reads.set(key, ok);
      }
      return reads.get(key)!;
    };
    const out: ProviderAnswer[] = [];
    for (const row of rows) {
      let readable = true;
      if (row.scope_project_id !== null) readable = await projectReadable(row.scope_project_id);
      if (readable) {
        const noted = parseJson<unknown>(row.context_reads, null);
        if (!Array.isArray(noted)) readable = false;
        else {
          for (const r of noted as ContextRead[]) {
            if (typeof r?.method !== 'string' || (r.method === 'projects.get' && row.scope_project_id !== null)) continue;
            if (!(await readAllowed(r))) {
              readable = false;
              break;
            }
          }
        }
      }
      out.push(this.#view(row, readable));
    }
    return out;
  }

  /** Efface le contenu d'une réponse de l'auteur ; la ligne reste comme trace. */
  async erase(id: string): Promise<{ id: string }> {
    const accountId = await this.#actor();
    const row = this.session.db.get<{ id: string }>('SELECT id FROM provider_answers WHERE id = ? AND account_id IS ? AND deleted_at IS NULL', id, accountId);
    if (!row) throw new PosError('NOT_FOUND', ANSWER_MISSING);
    this.session.db.run(
      `UPDATE provider_answers SET question = '', answer = '', sources = '[]', warnings = '[]', context_reads = '[]', deleted_at = ? WHERE id = ? AND account_id IS ? AND deleted_at IS NULL`,
      this.session.now(),
      id,
      accountId,
    );
    return { id };
  }

  #view(row: AnswerRow, readable: boolean): ProviderAnswer {
    const base = { id: row.id, runId: row.run_id, projectId: row.scope_project_id, assistant: row.assistant as AskAssistantKind, task: row.task as AskTaskKey, at: row.at };
    if (!readable) return { ...base, masked: true, maskedReason: ANSWER_MASKED, question: null, answer: null, warnings: [] };
    const stored = parseJson<Partial<StoredSources>>(row.sources, {});
    const warnings = parseJson<unknown>(row.warnings, []);
    return {
      ...base,
      masked: false,
      maskedReason: null,
      question: row.question,
      answer: { text: row.answer, sources: Array.isArray(stored.sources) ? stored.sources : [], notices: Array.isArray(stored.notices) ? stored.notices : [] },
      warnings: Array.isArray(warnings) ? warnings.filter((w): w is string => typeof w === 'string') : [],
    };
  }
}
