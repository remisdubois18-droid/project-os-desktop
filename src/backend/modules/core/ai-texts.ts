/** Passages d'une IA gardés par le noyau (D-1249) : titres et textes des propositions que la personne a acceptées. */
import { parseJson } from '../../util/json';
import { textFieldsReader } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';

export function acceptedAiTexts(session: WorkspaceSession): string[] {
  const rows = session.db.all<{ project_id: string; type_key: string; payload: string; kind: string | null; expected: string | null }>(
    "SELECT project_id, target_type_key AS type_key, payload, kind, expected FROM proposals WHERE source_kind = 'ai' AND status = 'accepted'",
  );
  const fieldsOf = textFieldsReader(session);
  return rows.flatMap((r) => {
    const payload = parseJson<{ title?: unknown; fields?: Record<string, unknown> }>(r.payload, {});
    const out: string[] = [];
    // Une modification qui ne touche pas au titre rappelle celui de la personne.
    const titled = (r.kind ?? 'create') === 'create' || (r.kind === 'update' && parseJson<{ title?: unknown }>(r.expected ?? '', {}).title !== undefined);
    if (titled && typeof payload.title === 'string') out.push(payload.title);
    const fields = fieldsOf(r.project_id, r.type_key);
    for (const [key, value] of Object.entries(payload.fields ?? {})) {
      const field = fields.get(key);
      // Une valeur par défaut vient de la méthode, pas de l'IA.
      if (field && typeof value === 'string' && value !== field.defaultValue) out.push(value);
    }
    return out;
  });
}
