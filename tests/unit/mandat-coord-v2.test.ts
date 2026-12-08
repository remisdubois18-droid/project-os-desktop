/**
 * MANDAT-AUTONOMIE, vague 2 — passages de la coordination à l'intégration (CTRL-5) : une seule règle là où deux tranches en
 * avaient chacune une (CH-12), et la preuve exigée au jalon (j2) dite dans la comparaison de deux versions d'une méthode.
 * - `endPassed` (src/core/finance/workload.ts) : règle unique « en retard », employée par la charge et par « À replanifier » ;
 * - `reportStandardCopy` (src/core/communications/library.ts) : copie du texte de comité qui fait foi, pour les exports d'un point
 *   et pour l'onglet « Communications » ouvert sur un point ;
 * - `diffMethods` : « preuve exigée : Déclaration simple → Visas nominatifs ».
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { endPassed } from '../../src/core/finance/workload';
import { lateItems, type ReplanCandidate } from '../../src/core/timesheets/replan';
import { REPORT_STANDARD_KEY, reportStandardCopy } from '../../src/core/communications';
import { diffMethods } from '../../src/core/domain/method-diff';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('règle unique « en retard » (endPassed)', () => {
  it('fin (ou seule date) avant le jour : en retard ; ce jour-là : non ; aucune date : non', () => {
    expect(endPassed('2026-12-01', '2026-12-06', '2026-12-07')).toBe(true);
    expect(endPassed('2026-12-01', '2026-12-07', '2026-12-07')).toBe(false);
    expect(endPassed('2026-12-06', null, '2026-12-07')).toBe(true);
    expect(endPassed(null, '2026-12-08', '2026-12-07')).toBe(false);
    expect(endPassed(null, null, '2026-12-07')).toBe(false);
    // La fin prime sur le début : un début passé avec une fin à venir n'est pas en retard.
    expect(endPassed('2026-11-01', '2026-12-31', '2026-12-07')).toBe(false);
  });

  it('« À replanifier » suit la même règle (ouvert, reste positif, fin passée)', () => {
    const row = (over: Partial<ReplanCandidate>): ReplanCandidate => ({ itemId: 'i', ref: 'A-1', title: 'T', status: 'open', remaining: 2, start: null, end: null, ...over });
    const rows = [
      row({ itemId: 'hier', end: '2026-12-06' }),
      row({ itemId: 'jour', end: '2026-12-07' }),
      row({ itemId: 'seule', start: '2026-12-01' }),
      row({ itemId: 'clos', end: '2026-12-01', status: 'done' }),
      row({ itemId: 'nul', end: '2026-12-01', remaining: 0 }),
    ];
    expect(lateItems(rows, '2026-12-07').map((r) => r.itemId)).toEqual(['hier', 'seule']);
    for (const r of rows) {
      if (r.status === 'open' && (r.remaining ?? 0) > 0) expect(lateItems([r], '2026-12-07').length === 1).toBe(endPassed(r.start, r.end, '2026-12-07'));
    }
  });
});

describe('copie du texte de comité qui fait foi (reportStandardCopy)', () => {
  it('la première non archivée du standard « rapport_comite », sinon aucune', () => {
    const rec = (id: string, standardKey: string | null, archived = false) => ({ id, standardKey, archived });
    expect(REPORT_STANDARD_KEY).toBe('rapport_comite');
    expect(reportStandardCopy([rec('a', 'autre'), rec('b', 'rapport_comite', true), rec('c', 'rapport_comite'), rec('d', 'rapport_comite')])).toMatchObject({ id: 'c' });
    expect(reportStandardCopy([rec('a', null), rec('b', 'rapport_comite', true)])).toBeNull();
    expect(reportStandardCopy([])).toBeNull();
  });
});

describe('comparaison de deux versions d’une méthode : preuve exigée au jalon (j2)', () => {
  const base = (): Souple => {
    const d: Souple = structuredClone(phasesMethod);
    d.formatVersion = 2;
    d.phases = [{ key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie', label: 'Validation', checks: [] } }];
    d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
    d.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
    return d;
  };
  const detailsOf = (before: Souple, after: Souple) => diffMethods(before as MethodDefinition, after as MethodDefinition).changes.find((c) => c.name === 'PV de recette')?.details ?? [];

  it('niveau changé : dit en mots ; absent et « déclaration » : aucune différence', () => {
    const avant = base();
    const apres = base();
    apres.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'] };
    expect(detailsOf(avant, apres)).toContain('preuve exigée : Déclaration simple → Visas nominatifs');
    const declare = base();
    declare.deliverables[0].evidence = { level: 'state' };
    expect(detailsOf(avant, declare).filter((d) => d.startsWith('preuve'))).toEqual(['preuve exigée modifiée']);
    expect(detailsOf(avant, base())).toEqual([]);
  });

  it('même niveau, autres rôles ou autre version visée : « preuve exigée modifiée »', () => {
    const avant = base();
    avant.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'], visaOf: 'current' };
    const apres = base();
    apres.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' };
    expect(detailsOf(avant, apres)).toContain('preuve exigée modifiée');
  });

  it('v4-suites (B, j2b P2) : seule l’option des réserves change : « visa avec réserves : accepté → exclu », et l’inverse', () => {
    const avant = base();
    avant.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'] };
    const apres = base();
    apres.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' };
    expect(detailsOf(avant, apres).filter((d) => d.includes('preuve') || d.includes('réserves'))).toEqual(['visa avec réserves : accepté → exclu']);
    expect(detailsOf(apres, avant).filter((d) => d.includes('preuve') || d.includes('réserves'))).toEqual(['visa avec réserves : exclu → accepté']);
    // « accepted » écrit est le défaut : aucune différence de réserves.
    const ecrit = base();
    ecrit.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor'], reserves: 'accepted' };
    expect(detailsOf(avant, ecrit).filter((d) => d.includes('réserves'))).toEqual([]);
    // Réserves et rôles changés ensemble : la phrase générale reste.
    const deux = base();
    deux.deliverables[0].evidence = { level: 'visa', visaRoles: ['sponsor', 'moa'], reserves: 'excluded' };
    expect(detailsOf(avant, deux)).toContain('preuve exigée modifiée');
    expect(detailsOf(avant, deux).filter((d) => d.includes('réserves'))).toEqual([]);
  });
});
