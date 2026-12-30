/** Passages d'une IA gardés par ce module (D-1249) : résumés écrits par une IA dans les comptes rendus, validés ou en brouillon. */
import { AI_SUMMARY_SECTION_KEY } from '../../../core/meetings/spoken';
import type { WorkspaceSession } from '../../workspace/session';

export function summaryAiTexts(session: WorkspaceSession): string[] {
  const bodiesOf = (table: 'meeting_minutes' | 'meeting_minutes_drafts') =>
    session.db
      .all<{ body: unknown }>(
        `SELECT json_extract(s.value, '$.body') AS body FROM ${table} m, json_each(m.sections) s
         WHERE instr(m.sections, ?) > 0 AND json_valid(m.sections) AND json_extract(s.value, '$.key') = ?`,
        AI_SUMMARY_SECTION_KEY,
        AI_SUMMARY_SECTION_KEY,
      )
      .flatMap((r) => (typeof r.body === 'string' ? [r.body] : []));
  return [...bodiesOf('meeting_minutes'), ...bodiesOf('meeting_minutes_drafts')];
}
