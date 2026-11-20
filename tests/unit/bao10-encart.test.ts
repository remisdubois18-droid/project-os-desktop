/**
 * BAO-10, demande reçue BAO-16-R3 — chiffres de l'encart « Marchés et achats » du tableau de bord lisibles par une aide du
 * noyau (`procurementCockpitFigures`, `src/core/procurement/screen.ts`) : l'encart et l'export du tableau de bord (BAO-16 E4)
 * lisent la même règle (CH-12). Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { ProcurementAlert, ProcurementSummary } from '../../src/core/contracts/api/procurement';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeProcurement, procurementCockpitFigures, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

const TODAY = '2026-11-19';
const def: MethodDefinition = withRecommendedProcurement({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' });

let seq = 0;
function item(typeKey: string, fields: FieldValues, st = 'en_cours'): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `X-${seq}`, title: `Objet ${seq}`, state: st, fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
}

function summary(): ProcurementSummary {
  seq = 0;
  const m1 = item('marche', { montant_initial: 100, plafond: 100 });
  const m2 = item('marche', { montant_initial: 1000 });
  const m3 = item('marche', { montant_initial: 1000 }, 'solde');
  const list = [
    m1,
    m2,
    m3,
    item('commande', { marche: m1.id, montant: 120.1 }), // dépasse le plafond (alerte « danger »)
    item('facture', { marche: m1.id, montant: 0.2 }),
    item('commande', { marche: m2.id, montant: 0.1 }),
    item('facture', { marche: m2.id, montant: 50 }),
    item('commande', { marche: m3.id, montant: 900 }), // marché soldé : hors des sommes
    item('facture', { marche: m3.id, montant: 900 }),
  ];
  return computeProcurement(def, resolveProcurementConfig(def), list, TODAY);
}

describe('procurementCockpitFigures', () => {
  it('marchés ouverts, consommé et facturé des marchés ouverts (arrondis), devise', () => {
    const f = procurementCockpitFigures(summary());
    // m1 : consommé max(120,1 ; 0,2) = 120,1 ; facturé 0,2. m2 : consommé max(0,1 ; 50) = 50 ; facturé 50.
    expect(f).toMatchObject({ openContracts: 2, consumed: 170.1, invoiced: 50.2, currency: '€' });
  });

  it('alertes : « danger » d’abord, ordre gardé sinon ; ton de l’encart', () => {
    const s = summary();
    const w = (n: number): ProcurementAlert => ({ level: 'warning', kind: 'threshold', itemId: `w${n}`, message: `w${n}` });
    const d = (n: number): ProcurementAlert => ({ level: 'danger', kind: 'ceiling', itemId: `d${n}`, message: `d${n}` });
    const f = procurementCockpitFigures({ ...s, alerts: [w(1), d(1), w(2), d(2)] });
    expect(f.alerts.map((a) => a.itemId)).toEqual(['d1', 'd2', 'w1', 'w2']);
    expect([f.alertCount, f.tone]).toEqual([4, 'danger']);
    expect(procurementCockpitFigures({ ...s, alerts: [w(1)] }).tone).toBe('warning');
    expect(procurementCockpitFigures({ ...s, alerts: [] })).toMatchObject({ alertCount: 0, tone: null, alerts: [] });
  });

  it('le calcul réel : l’alerte de plafond de m1 est rendue', () => {
    const f = procurementCockpitFigures(summary());
    expect(f.alerts.filter((a) => a.kind === 'ceiling').map((a) => [a.level, a.itemId])).toEqual([['danger', 'id-1']]);
    expect(f.tone).toBe('danger');
  });
});
