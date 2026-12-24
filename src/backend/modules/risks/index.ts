/**
 * Module backend « risks » — responsable : Chantier E — Risques (UC-17).
 * Migrations : identifiants `risks.NNNN_nom`. Méthodes d'API : `risks.*` (contrat : src/core/contracts/api/risks.ts).
 * Le module ne stocke rien : un risque est un objet du noyau ; registre et matrice sont calculés à la lecture.
 */
import type { RisksApi } from '../../../core/contracts/api';
import type { HistoryEvent } from '../../../core/contracts/entities';
import { resolveRaidConfig } from '../../../core/raid/config';
import { computeRiskRegister, computeRiskTrend, resolveRisksConfig, trendDates, validateRisksBlock } from '../../../core/risks';
import type { WorkspaceSession } from '../../workspace/session';
import { RISK_LEVEL_COLUMN, riskLevelCells } from '../../../core/risks/columns';
import type { BackendModule, Handlers, ModuleContext } from '../types';

function createRisksHandlers(ctx: ModuleContext): Handlers<keyof RisksApi & string> {
  const methodOf = (projectId: string) => {
    const s = ctx.requireSession();
    return s.projects.methodOf(s.projects.get(projectId));
  };
  return {
    'risks.config': (p) => resolveRisksConfig(methodOf(p.projectId)),
    'risks.validateConfig': (p) => ({ issues: validateRisksBlock(p.block, p.definition) }),
    'risks.register': (p) => {
      const def = methodOf(p.projectId);
      const items = ctx.requireSession().items.listReadable({ projectId: p.projectId });
      return computeRiskRegister(def, resolveRisksConfig(def), items, { typeKey: p.typeKey, scope: p.scope });
    },
    'risks.trend': (p) => {
      const s = ctx.requireSession();
      const def = methodOf(p.projectId);
      const { config } = resolveRisksConfig(def);
      if (!config) return [];
      const types = new Set(config.types.map((t) => t.typeKey));
      const items = s.items.listReadable({ projectId: p.projectId, includeDeleted: true }).filter((i) => types.has(i.typeKey));
      if (items.length === 0) return [];
      return computeRiskTrend({
        def,
        risks: config,
        raid: resolveRaidConfig(def).config,
        items,
        events: itemEvents(s, p.projectId, new Set(items.map((i) => i.id))),
        dates: trendDates(p.today, p.months),
        // Fin de la journée au fuseau du poste, comme les dates affichées à l'écran.
        endOf: (d) => new Date(`${d}T23:59:59.999`).toISOString(),
      });
    },
  };
}

/** Tous les événements des éléments donnés, du plus récent au plus ancien, lus par pages. */
function itemEvents(s: WorkspaceSession, projectId: string, ids: ReadonlySet<string>): HistoryEvent[] {
  const PAGE = 1000;
  const out: HistoryEvent[] = [];
  let beforeSeq: number | undefined;
  for (;;) {
    const page = s.history.list({ projectId, kinds: ['item'], limit: PAGE, beforeSeq });
    out.push(...page.filter((e) => ids.has(e.entityId)));
    if (page.length < PAGE) return out;
    beforeSeq = page.at(-1)!.seq;
  }
}

export const risksModule: BackendModule = {
  id: 'risks',
  validateMethodBlock: (block, definition) => validateRisksBlock(block, definition),
  // Colonne « Niveau de risque » des vues génériques (EC-09) : règle du registre, sans copie.
  viewColumnValues: (session, project, definition, column) =>
    column === RISK_LEVEL_COLUMN ? riskLevelCells(definition, session.items.listReadable({ projectId: project.id })) : {},
  migrations: [],
  createHandlers: createRisksHandlers,
};
