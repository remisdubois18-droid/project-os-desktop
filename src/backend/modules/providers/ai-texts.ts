/** Passages d'une IA gardés par ce module (D-1249) : textes que l'assistant a écrits dans un champ, relus dans l'historique. */
import { parseJson } from '../../util/json';
import { textFieldsReader } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';

export function filledAiTexts(session: WorkspaceSession): string[] {
  const rows = session.db.all<{ project_id: string; type_key: string; field_key: string; changes: string }>(
    `SELECT f.project_id, i.type_key, f.field_key, e.changes FROM provider_fills f
     JOIN items i ON i.id = f.item_id JOIN events e ON e.id = f.event_id
     WHERE f.outcome = 'filled' AND f.undone_at IS NULL`,
  );
  const fieldsOf = textFieldsReader(session);
  return rows.flatMap((r) => {
    if (!fieldsOf(r.project_id, r.type_key).has(r.field_key)) return [];
    const after = parseJson<{ field: string; after?: unknown }[]>(r.changes, []).find((c) => c.field === `fields.${r.field_key}`)?.after;
    return typeof after === 'string' ? [after] : [];
  });
}
