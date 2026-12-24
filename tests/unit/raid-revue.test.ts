/**
 * BAO-11, étape 2 — revue des risques : criticité et niveau résiduels par la règle du registre (`cellScore`, `levelOf`),
 * revues « à planifier », « à faire » (dans `SOON_DAYS` jours de travail), « en retard », comptées par `reminderWork`
 * avec le calendrier des rappels (personne en charge, sinon l'équipe ; mention quand aucun ne se lit). Valeurs à la main.
 * Aujourd'hui : jeudi 2026-11-19 ; calendrier de départ (lundi à vendredi, fériés).
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveRaidConfig } from '../../src/core/raid/config';
import { computeRiskReviews, markReviewedFields, residualOf, suggestNextReview, residualText } from '../../src/core/raid/review';
import { departureCalendarOf, SOON_DAYS } from '../../src/core/reminders/compute';
import { resolveRisksConfig } from '../../src/core/risks/config';
import { raidItems, raidMethod } from '../fixtures/raid/projet';

const TODAY = '2026-11-19';
const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue', residualProbabilityField: 'probabilite_residuelle', residualImpactField: 'impact_residuel', reviewEveryDays: 30 };
const def = raidMethod({ riskReviews: [REVIEW] });
const risks = () => resolveRisksConfig(def).config!;
const raid = () => resolveRaidConfig(def).config!;
const rq = (fields: Record<string, unknown>): Item => ({ ...raidItems()[0]!, fields: { ...raidItems()[0]!.fields, ...fields } as Item['fields'] });

describe('résiduel', () => {
  it('avec formule de criticité : Possible × Modéré = 2 × 2 = 4 → « Moyen »', () => {
    expect(resolveRaidConfig(def).issues).toEqual([]);
    const r = residualOf(def, risks(), raid().riskReviews![0]!, rq({ probabilite_residuelle: 'possible', impact_residuel: 'modere' }));
    expect(r).toMatchObject({ status: 'rated', score: 4, level: { key: 'moyen', label: 'Moyen' }, probability: { key: 'possible', rank: 2 }, impact: { key: 'modere', rank: 2 } });
    expect(residualText(r)).toBe('4 · Moyen');
  });

  it('sans formule (produit des rangs) : Probable × Fort = 3 × 3 = 9 → « Élevé »', () => {
    const d = structuredClone(def);
    delete (d.modules!.risks as { types: { scoreField?: string }[] }).types[0]!.scoreField;
    const r = residualOf(d, resolveRisksConfig(d).config!, REVIEW, rq({ probabilite_residuelle: 'probable', impact_residuel: 'fort' }));
    expect(r).toMatchObject({ status: 'rated', score: 9, level: { label: 'Élevé' } });
  });

  it('valeur résiduelle absente : « non coté »', () => {
    const r = residualOf(def, risks(), REVIEW, rq({ probabilite_residuelle: 'possible' }));
    expect(r).toMatchObject({ status: 'unrated', score: null, level: null });
    expect(residualText(r)).toBe('non coté');
  });

  it('criticité saisie sans formule : « non coté (criticité saisie, sans formule) », aucune formule de repli', () => {
    const d: MethodDefinition = structuredClone(def);
    delete d.objectTypes.find((t) => t.key === 'risque')!.fields.find((f) => f.key === 'criticite')!.formula;
    const r = residualOf(d, resolveRisksConfig(d).config!, REVIEW, rq({ probabilite_residuelle: 'rare', impact_residuel: 'faible', criticite: 1 }));
    expect(r).toMatchObject({ status: 'no-formula', score: null, level: null });
    expect(residualText(r)).toBe('non coté (criticité saisie, sans formule)');
  });

  it('le résiduel ne reprend jamais la criticité brute stockée', () => {
    const r = residualOf(def, risks(), REVIEW, rq({ criticite: 9, probabilite_residuelle: 'rare', impact_residuel: 'faible' }));
    expect(r.score).toBe(1);
  });

  it('échelle résiduelle différente de l’échelle brute → problème de configuration', () => {
    const d = raidMethod({ riskReviews: [REVIEW] });
    d.objectTypes.find((t) => t.key === 'risque')!.fields.find((f) => f.key === 'impact_residuel')!.options!.reverse();
    expect(resolveRaidConfig(d).issues).toEqual([
      {
        path: 'modules.raid.riskReviews.0.residualImpactField',
        message: 'Échelle résiduelle différente de l’échelle brute : « Impact résiduel » doit avoir les mêmes options, dans le même ordre, que « Impact ».',
      },
    ]);
    const solo = raidMethod({ riskReviews: [{ ...REVIEW, residualImpactField: undefined }] });
    expect(resolveRaidConfig(solo).issues.map((i) => i.message)).toEqual(['La probabilité et l’impact après traitement se règlent ensemble.']);
    const same = raidMethod({ riskReviews: [{ ...REVIEW, residualProbabilityField: 'probabilite' }] });
    expect(resolveRaidConfig(same).issues.map((i) => i.message)).toEqual(['Le champ résiduel de probabilité doit être distinct du champ brut « Probabilité ».']);
  });
});

describe('revues', () => {
  const items = (): Item[] => {
    const all = raidItems();
    const set = (ref: string, f: Record<string, unknown>) => Object.assign(all.find((i) => i.ref === ref)!.fields, f);
    set('RQ-1', { prochaine_revue: '2026-11-24', derniere_revue: '2026-10-20' }); // mardi : 3 jours de travail après aujourd'hui → à faire
    set('RQ-2', { prochaine_revue: '2026-11-18' }); // hier → en retard
    set('RQ-3', { prochaine_revue: '2026-11-01' }); // clos : jamais rappelé
    return all; // RQ-4 : sans date → à planifier
  };

  it('à planifier, à faire, en retard ; compte en jours de travail (calendrier de départ)', () => {
    expect(SOON_DAYS).toBe(3);
    const r = computeRiskReviews(def, raid(), risks(), items(), TODAY, departureCalendarOf);
    expect(r.rows.map((x) => [x.ref, x.status, x.next, x.last])).toEqual([
      ['RQ-2', 'late', '2026-11-18', null],
      ['RQ-1', 'due', '2026-11-24', '2026-10-20'],
      ['RQ-4', 'unplanned', null, null],
    ]);
    expect(r.counts).toEqual({ unplanned: 1, due: 1, late: 1 });
    expect(r.rows[0]!.work).toMatchObject({ late: true, count: 1 });
    expect(r.rows[1]!.work).toMatchObject({ late: false, after: 3, count: 4 });
    expect(r.calendarNote).toBeNull();
  });

  it('mercredi 25 : 4 jours de travail après aujourd’hui → plus tard, hors des revues à faire', () => {
    const all = items();
    all.find((i) => i.ref === 'RQ-1')!.fields.prochaine_revue = '2026-11-25';
    const r = computeRiskReviews(def, raid(), risks(), all, TODAY, departureCalendarOf);
    expect(r.rows.find((x) => x.ref === 'RQ-1')).toMatchObject({ status: 'later', work: { after: 4 } });
    expect(r.counts).toEqual({ unplanned: 1, due: 0, late: 1 });
  });

  it('calendrier demandé pour la personne en charge de chaque revue datée ; origine dite par ligne', () => {
    const asked: (string | null)[] = [];
    const spy = (who: string | null) => {
      asked.push(who);
      return departureCalendarOf(null);
    };
    computeRiskReviews(def, raid(), risks(), items(), TODAY, spy, (who) => (who === 'Alice' ? 'person' : 'team'));
    expect(asked).toEqual(['Alice', 'Bob']);
    const r = computeRiskReviews(def, raid(), risks(), items(), TODAY, departureCalendarOf, (who) => (who === 'Alice' ? 'person' : 'team'));
    expect(r.rows.map((x) => [x.ref, x.calendar])).toEqual([
      ['RQ-2', 'team'],
      ['RQ-1', 'person'],
      ['RQ-4', null],
    ]);
  });

  it('aucun calendrier lu : jours du calendrier, mention écrite', () => {
    const all = items();
    all.find((i) => i.ref === 'RQ-1')!.fields.prochaine_revue = '2026-11-22'; // dimanche : 3 jours du calendrier → à faire
    const r = computeRiskReviews(def, raid(), risks(), all, TODAY, null);
    expect(r.rows.find((x) => x.ref === 'RQ-1')).toMatchObject({ status: 'due', days: 3 });
    expect(r.rows.find((x) => x.ref === 'RQ-1')!.work).toBeUndefined();
    expect(r.calendarNote).toBe('Aucun calendrier de travail ne se lit : les écarts sont comptés en jours du calendrier.');
  });

  it('sans bloc ou sans revue configurée : aucune ligne', () => {
    expect(computeRiskReviews(def, null, risks(), items(), TODAY, departureCalendarOf).rows).toEqual([]);
    expect(computeRiskReviews(def, raid(), null, items(), TODAY, departureCalendarOf).rows).toEqual([]);
  });

  it('élément supprimé ou copié exclu', () => {
    const all = items();
    all.find((i) => i.ref === 'RQ-2')!.deletedAt = '2026-11-02T00:00:00.000Z';
    all.find((i) => i.ref === 'RQ-1')!.copy = true;
    expect(computeRiskReviews(def, raid(), risks(), all, TODAY, departureCalendarOf).rows.map((x) => x.ref)).toEqual(['RQ-4']);
  });
});

describe('« Marquer revu »', () => {
  it('prochaine date proposée par l’écart du bloc (jamais imposée) ; sans écart, aucune proposition', () => {
    expect(suggestNextReview(TODAY, REVIEW)).toBe('2026-12-19');
    expect(suggestNextReview(TODAY, { ...REVIEW, reviewEveryDays: undefined })).toBeNull();
  });

  it('champs écrits : dernière revue = aujourd’hui, prochaine = date choisie ; date passée ou invalide refusée', () => {
    expect(markReviewedFields(REVIEW, TODAY, '2027-01-05')).toEqual({ ok: true, fields: { derniere_revue: TODAY, prochaine_revue: '2027-01-05' } });
    expect(markReviewedFields({ ...REVIEW, lastReviewField: undefined }, TODAY, '2027-01-05')).toEqual({ ok: true, fields: { prochaine_revue: '2027-01-05' } });
    expect(markReviewedFields(REVIEW, TODAY, '2026-11-18')).toEqual({ ok: false, message: 'La prochaine revue doit être aujourd’hui ou plus tard.' });
    expect(markReviewedFields(REVIEW, TODAY, '')).toEqual({ ok: false, message: 'Choisissez la date de la prochaine revue.' });
  });
});
