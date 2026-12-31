/** D-1229 (FO-05) : la date montrée pour un site à déployer est celle qui le met en retard ; et aucune lecture directe de l'échéance ne revient sans raison. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { closureTodo } from '../../src/core/domain/closure-remaining';
import { computeCockpit, type CockpitEntry } from '../../src/core/domain/cockpit';
import { dueShown } from '../../src/core/domain/work-due';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { friseRows } from '../../src/renderer/features/projects/DashboardFrise';
import type { ProjectContext } from '../../src/renderer/features/types';

const def = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === 'pret.deploiement').at(-1)! as MethodDefinition;
const TODAY = '2026-12-30';
const site = (fields: FieldValues): Item => ({ id: 's', projectId: 'p', typeKey: 'site_a_deployer', ref: 'S-1', title: 'Site A', state: def.workflows.find((w) => w.key === 'cycle_deploiement')!.initial, fields, phase: null, createdAt: '', rev: 1, deletedAt: null }) as unknown as Item;

describe('D-1229 — la date qui met en retard est celle qui est montrée', () => {
  for (const [what, end] of [['avec une date finale à venir', '2027-01-29'], ['sans date finale', null]] as const) {
    it(what, () => {
      const item = site({ preparation_prevu: '2026-12-20', ...(end ? { mise_en_service_prevu: end } : {}) });
      const entries: CockpitEntry[] = computeCockpit(def, [item], TODAY).overdue;
      expect(entries.map((e) => e.date)).toEqual(['2026-12-20']);
      const ctx = { items: [item], method: { definition: def } } as unknown as ProjectContext;
      expect(friseRows(ctx, entries, new Set())[0]!.span?.due).toBe('2026-12-20');
      expect(closureTodo(def, [item], TODAY).flatMap((g) => g.rows).map((r) => [r.due, r.late])).toEqual([['2026-12-20', true]]);
      expect(dueShown(def, item)).toBe('2026-12-20');
    });
  }
});

/**
 * Lectures directes du rôle « échéance » gardées, par fichier : leur nombre et leur raison. Pour dire si un élément est en retard, quand il est dû ou
 * dans quel ordre le traiter, la règle est `dueOr`, `dueDate` ou `dueShown` (work-due.ts), qui connaît les étapes d'un site à déployer (D-863).
 */
const KEPT: Record<string, [number, string]> = {
  'backend/modules/connectors/agenda/service.ts': [1, 'agenda relié : la date écrite dans l’agenda et reprise de lui est un champ de la fiche'],
  'core/agile/burndown.ts': [1, 'fin d’un sprint'],
  'core/agile/sprints.ts': [1, 'fin d’un sprint'],
  'core/agile/versions.ts': [1, 'date d’une version livrée'],
  'core/changes/actual-ends.ts': [1, 'planning : fin prévue avant recalcul'],
  'core/compliance/compute.ts': [1, 'contrôle d’exigence, jamais suivi par étapes'],
  'core/connectors/calendar.ts': [1, 'fichier d’agenda : la même date que l’agenda relié'],
  'core/connectors/channels/content.ts': [1, 'annonce d’une réunion ou d’un jalon'],
  'core/decisions/follow-up.ts': [1, 'décision à prendre'],
  'core/deliverables/follow-up.ts': [1, 'livrable'],
  'core/deliverables/to-accept.ts': [1, 'livrable'],
  'core/domain/baselines.ts': [2, 'planning de référence'],
  'core/domain/calendar-spans.ts': [1, 'jour où la barre se pose dans le calendrier'],
  'core/domain/card-dates.ts': [1, 'carte libre, sans statut'],
  'core/domain/cockpit.ts': [2, 'décisions à prendre, réunions et jalons'],
  'core/domain/flows.ts': [1, 'date surveillée par un automatisme (limite de D-863)'],
  'core/domain/workday-spans.ts': [3, 'planning : durée en jours de travail'],
  'core/finance/budget-outlook.ts': [1, 'mois d’une dépense'],
  'core/followups/compute.ts': [2, 'suite ou réserve après la clôture'],
  'core/meetings/preparation.ts': [2, 'point de l’ordre du jour : le champ est cité par son nom'],
  'core/portfolio/dependencies.ts': [1, 'planning : fin de l’élément attendu'],
  'core/portfolio/indicators.ts': [2, 'décisions, réunions et jalons'],
  'core/portfolio/roadmap.ts': [1, 'jalon de la feuille de route'],
  'core/quality/campaigns.ts': [1, 'fin d’une campagne'],
  'core/quality/traceability.ts': [1, 'fin d’une campagne'],
  'core/raid/decisions.ts': [2, 'date d’une réunion ou d’un jalon'],
  'core/raid/overview.ts': [2, 'risque, problème ou décision'],
  'core/reminders/compute.ts': [1, 'réunions et jalons'],
  'core/reports/follow-page.ts': [1, 'page de suivi : la fin d’un site, jamais sa prochaine étape'],
  'core/rollout/compute.ts': [1, 'fin d’une vague'],
  'core/rollout/waves.ts': [1, 'fin d’une vague'],
  'core/stakeholders/plan.ts': [1, 'action de communication'],
  'core/visits/compute.ts': [3, 'constat de visite et action qui le lève'],
  'renderer/features/bookings/index.tsx': [2, 'période proposée pour une réservation'],
  'renderer/features/projects/views/CalendarGrid.tsx': [1, 'jour où la barre se pose dans le calendrier'],
  'renderer/features/runsheets/ItemRunsheets.tsx': [2, 'jour proposé pour un déroulé'],
};

it('D-1229 — aucune lecture directe de l’échéance hors de cette liste', () => {
  const root = join(__dirname, '../../src');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  const found: Record<string, number> = {};
  for (const f of files) {
    const path = relative(root, join(root, f)).replaceAll('\\', '/');
    if (path === 'core/domain/work-due.ts') continue;
    const code = readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const direct = code
      .split('\n')
      .map((line) => line.replace(/^\s*\/\/.*/, ''))
      .filter((line) => !/\bdue(Or|Date|Shown)\(/.test(line))
      .reduce((n, line) => n + (line.match(/\b(?:roleDate|roleDateOf|roleValue|dateOf)\((?:[^()]|\([^()]*\))*'due'/g)?.length ?? 0), 0);
    if (direct > 0) found[path] = direct;
  }
  expect(found).toEqual(Object.fromEntries(Object.entries(KEPT).map(([f, [n]]) => [f, n])));
});
