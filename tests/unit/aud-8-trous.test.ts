/**
 * AUD-8 — trous d’essais du domaine « coque et interface commune », relevés par mutation : chaque cas ci-dessous passait aussi
 * quand la fonction était cassée (le changement est dit à chaque cas). Les essais existants ne sont ni modifiés ni affaiblis.
 */
import { describe, expect, it } from 'vitest';
import { REMINDER_COUNT_MAX } from '../../src/core/contracts/api/shell';
import { applyOverlay } from '../../src/core/ui/dashboard';
import type { DashboardOverlay } from '../../src/core/ui/layout';
import { existedBeforeModule } from '../../src/backend/modules/ui/service';
import { exportResultView } from '../../src/renderer/components/export-project-messages';
import { boundedCounts } from '../../src/renderer/shell/launch-reminder';

const overlay = (over: Partial<DashboardOverlay>): DashboardOverlay => ({
  format: 'project-os/ui-dashboard',
  version: 1,
  methodKey: 'user.m',
  seenMethodVersion: '1.0.0',
  order: [],
  hidden: [],
  known: [],
  ...over,
});

describe('AUD-8 — trous relevés par mutation', () => {
  it('surcouche sans liste des encarts connus : aucun encart n’est dit « nouveau » (mutation : tout devenait nouveau)', () => {
    const r = applyOverlay(['builtin:avancement', 'builtin:retards'], overlay({ order: ['builtin:retards', 'builtin:avancement'] }), '1.0.0');
    expect(r.added).toEqual([]);
    expect(r.shown).toEqual(['builtin:retards', 'builtin:avancement']);
    // Avec une liste connue, l’encart qui n’y est pas est nouveau.
    expect(applyOverlay(['builtin:avancement', 'builtin:retards'], overlay({ known: ['builtin:avancement'] }), '1.0.0').added).toEqual(['builtin:retards']);
  });

  it('un espace créé 60 secondes avant le module n’« existait » pas avant lui, 60,001 secondes si (mutation : borne comprise)', () => {
    const created = '2026-01-01T00:00:00.000Z';
    expect(existedBeforeModule(created, '2026-01-01T00:01:00.000Z')).toBe(false);
    expect(existedBeforeModule(created, '2026-01-01T00:01:00.001Z')).toBe(true);
  });

  it('export du projet : un genre à zéro élément non emporté n’ajoute aucune phrase (mutation : une phrase « 0 … » apparaissait)', () => {
    const base = { path: '/p/x.posprojet', counts: { items: 3 }, events: 2, warnings: [] };
    const sans = exportResultView({ ...base, notCarried: {} }, 'Projet');
    const zero = exportResultView({ ...base, notCarried: { documents: 0 } }, 'Projet');
    expect(zero.lines).toEqual(sans.lines);
    const avec = exportResultView({ ...base, notCarried: { documents: 2 } }, 'Projet');
    expect(avec.lines.length).toBe(sans.lines.length + 1);
  });

  it('rappel de bureau : les nombres sont bornés au contrat, jamais négatifs (mutation : plafond retiré)', () => {
    const r = boundedCounts({ overdue: REMINDER_COUNT_MAX + 50, soon: -3, milestones: 2, meetings: 0, decisions: REMINDER_COUNT_MAX });
    expect(r).toEqual({ overdue: REMINDER_COUNT_MAX, soon: 0, milestones: 2, meetings: 0, decisions: REMINDER_COUNT_MAX });
  });
});
