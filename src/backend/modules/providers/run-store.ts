/**
 * Envois à une IA gardés dans l'espace (`provider_runs`) : ce qui est parti, vers où, et comment cela a fini ; jamais le texte envoyé. Tiré de `service.ts`,
 * arrivé à la limite de taille d'un fichier (D-1449), sans rien y changer.
 */
import type { AssistantRun } from '../../../core/contracts/api/providers';
import type { AssistantErrorKind, AssistantKind } from '../../../core/providers';
import { parseJson } from '../../util/json';
import type { Db } from '../../db/sqlite';
import type { LedgerRunRow, RunRow } from './service-support';

export function insertRun(db: Db, r: LedgerRunRow): void {
  db.run(
    `INSERT INTO provider_runs (id, config_id, project_id, assistant, task, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id,
    r.config_id,
    r.project_id,
    r.assistant,
    r.task,
    r.at,
    r.by_name,
    r.destination,
    r.model,
    r.sent_chars,
    r.sent_sha256,
    r.outcome,
    r.error,
    r.error_kind,
    r.proposal_ids,
    r.warnings,
    r.usage,
  );
}

function toRun(db: Db, r: RunRow): AssistantRun {
  const label = db.get<{ label: string }>('SELECT label FROM provider_configs WHERE id = ?', r.config_id)?.label ?? r.config_id;
  return {
    id: r.id,
    configId: r.config_id,
    configLabel: label,
    projectId: r.project_id,
    assistant: r.assistant as AssistantKind,
    at: r.at,
    by: r.by_name,
    destination: r.destination,
    model: r.model,
    sentChars: Number(r.sent_chars),
    outcome: r.outcome,
    error: r.error,
    errorKind: (r.error_kind as AssistantErrorKind | null) ?? null,
    proposalIds: parseJson(r.proposal_ids, []),
    warnings: parseJson(r.warnings, []),
    usage: parseJson(r.usage ?? 'null', null),
  };
}

export function readRun(db: Db, id: string): AssistantRun {
  return toRun(db, db.get<RunRow>('SELECT * FROM provider_runs WHERE id = ?', id)!);
}

export function listRuns(db: Db, p: { projectId?: string | undefined; configId?: string | undefined }): AssistantRun[] {
  return db
    .all<RunRow>(
      // Envois de `providers.run` seulement : les demandes de `providers.ask` (tâche non nulle) n'y figurent jamais
      // (elles sont listées par `providers.askRuns`, sans contenu).
      'SELECT * FROM provider_runs WHERE task IS NULL AND (? IS NULL OR project_id = ?) AND (? IS NULL OR config_id = ?) ORDER BY at DESC, rowid DESC',
      p.projectId ?? null,
      p.projectId ?? null,
      p.configId ?? null,
      p.configId ?? null,
    )
    .map((r) => toRun(db, r));
}
