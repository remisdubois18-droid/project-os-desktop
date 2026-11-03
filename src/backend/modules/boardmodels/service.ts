/**
 * Service du module « boardmodels » (T9b) : modèles de tableau du poste et du compte. Aucune lecture ni écriture d'un projet : l'écran envoie le
 * contenu (lu avec ses droits), le service le valide et le borne. Aucun événement. La clé du compte vient de la session, jamais d'un paramètre.
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardModelRecord, BoardModelsState } from '../../../core/contracts/api/boardmodels';
import { boardContentProblem, contentBytes, modelContentProblem, modelNameProblem, MODELS_PER_ACCOUNT_MAX, MODEL_CONTENT_MAX_BYTES, type BoardContent } from '../../../core/domain/board-model';
import type { ModuleContext } from '../types';

interface Row {
  id: string;
  name: string;
  data: string;
  created_at: string;
  archived_at: string | null;
}

export const NO_ACCOUNT = 'Choisissez votre compte pour garder des modèles de tableau.';
export const UNKNOWN_MODEL = 'Ce modèle de tableau n’existe pas : rouvrez la liste et recommencez.';

export class BoardModelService {
  constructor(private readonly ctx: ModuleContext) {}

  private get s() {
    return this.ctx.requireSession();
  }

  /** Clé du compte : `local` en espace individuel, identifiant du compte en équipe, `null` sans compte choisi. */
  private async key(): Promise<string | null> {
    const status = await this.ctx.app.call('access.status');
    if (!status.team) return 'local';
    return status.currentAccount?.id ?? null;
  }

  private async requireKey(): Promise<string> {
    const key = await this.key();
    if (!key) throw new PosError('FORBIDDEN', NO_ACCOUNT);
    return key;
  }

  /** Lecture défensive : un contenu stocké qui ne passe plus la validation est rendu illisible (`null`), jamais une exception. */
  private record(row: Row): BoardModelRecord {
    let content: BoardContent | null = null;
    try {
      const parsed: unknown = JSON.parse(row.data);
      if (boardContentProblem(parsed) === null) content = parsed as BoardContent;
    } catch {
      content = null;
    }
    return { id: row.id, name: row.name, createdAt: row.created_at, archivedAt: row.archived_at, content };
  }

  async list(): Promise<BoardModelsState> {
    const key = await this.key();
    if (!key) return { available: false, models: [] };
    const rows = this.s.db.all<Row>('SELECT id, name, data, created_at, archived_at FROM board_models WHERE account_key = ? ORDER BY created_at, id', key);
    return { available: true, models: rows.map((r) => this.record(r)) };
  }

  async save(p: { name: string; content: unknown }): Promise<{ id: string }> {
    const key = await this.requireKey();
    const name = modelNameProblem(p.name);
    if (name) throw new PosError('VALIDATION', name);
    const problem = modelContentProblem(p.content);
    if (problem) throw new PosError('VALIDATION', problem);
    if (contentBytes(p.content) > MODEL_CONTENT_MAX_BYTES) throw new PosError('VALIDATION', 'Ce modèle est trop gros (256 Kio au plus).');
    return this.s.tx(() => {
      const active = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_models WHERE account_key = ? AND archived_at IS NULL', key)?.n ?? 0;
      if (active >= MODELS_PER_ACCOUNT_MAX) throw new PosError('VALIDATION', `Vous gardez déjà ${MODELS_PER_ACCOUNT_MAX} modèles de tableau : archivez-en un avant d’en garder un autre.`);
      const id = this.s.newEntityId();
      this.s.db.run('INSERT INTO board_models (id, account_key, name, data, created_at, archived_at) VALUES (?, ?, ?, ?, ?, NULL)', id, key, p.name, JSON.stringify(p.content), this.s.now());
      return { id };
    });
  }

  private async setArchived(id: string, archived: boolean): Promise<{ changed: boolean }> {
    const key = await this.requireKey();
    return this.s.tx(() => {
      const row = this.s.db.get<{ archived_at: string | null }>('SELECT archived_at FROM board_models WHERE id = ? AND account_key = ?', id, key);
      // Un modèle d'un autre compte ou inconnu : même phrase, on ne dit pas s'il existe.
      if (!row) throw new PosError('NOT_FOUND', UNKNOWN_MODEL);
      if ((row.archived_at !== null) === archived) return { changed: false };
      this.s.db.run('UPDATE board_models SET archived_at = ? WHERE id = ? AND account_key = ?', archived ? this.s.now() : null, id, key);
      return { changed: true };
    });
  }

  archive(id: string): Promise<{ changed: boolean }> {
    return this.setArchived(id, true);
  }

  restore(id: string): Promise<{ changed: boolean }> {
    return this.setArchived(id, false);
  }
}
