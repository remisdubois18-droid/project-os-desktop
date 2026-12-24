/**
 * Consommation de l'assistant IA (D-582) : ce que les services ont dit avoir compté, additionné depuis les traces d'envoi
 * du mois en cours. Aucun prix n'est calculé (R-27) ; une demande sans indication est comptée à part, jamais estimée.
 */
import type { ProviderUsage } from '../../../core/contracts/api/providers';
import { toIsoDate } from '../../../core/domain/dates';
import type { WorkspaceSession } from '../../workspace/session';

export function providerUsage(s: WorkspaceSession): ProviderUsage[] {
  // Mois de la personne (heure du poste), comparé aux traces gardées en temps universel.
  const now = new Date(s.clockNow());
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const since = toIsoDate(first);
  return s.db
    .all<{ config_id: string; requests: number; input: number | null; output: number | null; unknown: number | null }>(
      `SELECT config_id, COUNT(*) AS requests,
              SUM(json_extract(usage, '$.inputTokens')) AS input,
              SUM(json_extract(usage, '$.outputTokens')) AS output,
              SUM(CASE WHEN json_extract(usage, '$.inputTokens') IS NULL OR json_extract(usage, '$.outputTokens') IS NULL THEN 1 ELSE 0 END) AS unknown
       FROM provider_runs WHERE at >= ? GROUP BY config_id ORDER BY config_id`,
      first.toISOString(),
    )
    .map((r) => ({ configId: r.config_id, since, requests: Number(r.requests), inputTokens: Number(r.input ?? 0), outputTokens: Number(r.output ?? 0), unknown: Number(r.unknown ?? 0) }));
}
