/**
 * MANDAT D-288, tranche l3-2 — l'exemple neutre « Intervention réseau » (L3.5-e) et l'essai par scénarios qui le lit (L3.5-a, b, c) :
 * petit projet contre projet critique, rôle qui décide, indicateurs calculables. Noyau pur : rien n'est écrit.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checksumOf } from '../../src/backend/util/hash';
import { methodBoundIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { simulateMethod } from '../../src/core/studio/simulation';
import { compareScenarios, evaluateScenario, scenarioIndicators } from '../../src/core/studio/trial';
import {
  INTERVENTION_RESEAU_EXPORTED_AT,
  interventionReseau_1_0_0,
  interventionReseau_1_1_0,
  SCENARIO_CRITIQUE,
  SCENARIO_PETIT,
} from '../fixtures/methods/intervention-reseau';

const DOSSIER = join(__dirname, '..', 'fixtures', 'methods');

describe('L3.5-e — l’exemple est neutre, valide et importable', () => {
  for (const def of [interventionReseau_1_0_0(), interventionReseau_1_1_0()]) {
    it(`la version ${def.version} est une méthode valide, sans problème bloquant à l’import`, () => {
      expect(validateMethodDefinition(def).issues).toEqual([]);
      expect(methodBoundIssues(def)).toEqual([]);
      // Seule remarque de la simulation : la sorte « Document » de la base n'a pas de vue (simple avertissement).
      expect(simulateMethod(def).findings.map((f) => f.rule)).toEqual(['type_without_view']);
    });
  }
  it('aucun nom d’organisation, aucune règle d’organisation, aucune clé réservée', () => {
    const texte = JSON.stringify([interventionReseau_1_0_0(), interventionReseau_1_1_0()]);
    expect(texte).not.toMatch(/exemplevil|structure|\bDSI\b|commune|ville de/i);
    expect(interventionReseau_1_0_0().key.startsWith('builtin.')).toBe(false);
  });
  it('la version 1.1.0 ne change qu’une chose : le procès-verbal de réception devient obligatoire', () => {
    const v1 = interventionReseau_1_0_0() as unknown as Record<string, unknown>;
    const v2 = interventionReseau_1_1_0() as unknown as Record<string, unknown>;
    const pv = (d: Record<string, unknown>) => (d.deliverables as { id: string; obligation: string }[]).find((x) => x.id === 'doc_pv')!.obligation;
    expect(pv(v1)).toBe('optional');
    expect(pv(v2)).toBe('required');
    const sansPv = (d: Record<string, unknown>) => ({ ...d, version: '', deliverables: (d.deliverables as { id: string }[]).filter((x) => x.id !== 'doc_pv') });
    expect(sansPv(v2)).toEqual(sansPv(v1));
  });
  it('le pack importable du dossier est celui que produit buildPack (aucune dérive)', () => {
    const attendu = serializePack(buildPack(interventionReseau_1_0_0(), { author: '', exportedAt: INTERVENTION_RESEAU_EXPORTED_AT, software: { name: 'Project OS', version: '0' } }, checksumOf));
    expect(readFileSync(join(DOSSIER, 'intervention-reseau-1.0.0.json'), 'utf8')).toBe(attendu);
  });
});

describe('L3.5-a et b — petit projet contre projet critique : étapes, documents exigés, rôle qui décide', () => {
  const def = interventionReseau_1_0_0();
  const petit = evaluateScenario(def, SCENARIO_PETIT);
  const critique = evaluateScenario(def, SCENARIO_CRITIQUE);
  const point = (o: typeof petit, label: string) => o.steps.flatMap((s) => s.points).find((p) => p.label === label);

  it('les mêmes étapes, puis la clôture', () => {
    expect(petit.steps.map((s) => s.label)).toEqual(['Préparation', 'Intervention', 'Clôture du projet']);
    expect(critique.steps.map((s) => s.label)).toEqual(petit.steps.map((s) => s.label));
  });
  it('chaque point dit le rôle qui décide, lu dans la méthode ; la clôture sans rôle le dit aussi', () => {
    expect(point(petit, 'Préparation validée')?.decider).toEqual({ roleKey: 'responsable_technique', label: 'Responsable technique' });
    expect(point(petit, 'Réception de l’intervention')?.decider).toEqual({ roleKey: 'commanditaire', label: 'Commanditaire' });
    expect(point(petit, 'Clôture du projet')?.decider).toBeNull();
    expect(point(petit, 'Revue des risques')).toBeUndefined();
    expect(point(critique, 'Revue des risques')).toMatchObject({ presence: 'required', addedByRule: true, decider: { roleKey: 'commanditaire', label: 'Commanditaire' } });
  });
  it('les écarts : la revue des risques (avec son décideur), le plan de retour arrière et la réunion, par la règle « Projet critique »', () => {
    const diff = compareScenarios(petit, critique);
    expect(diff.map((d) => `${d.kind}:${d.label}:${d.a}>${d.b}`).sort()).toEqual([
      'document:Plan de retour arrière:optional>required',
      'meeting:Réunion de décision d’intervention:optional>required',
      'point:Revue des risques:absent>required',
    ]);
    const de = (kind: string) => diff.find((d) => d.kind === kind)!;
    expect(de('point').decider).toEqual({ roleKey: 'commanditaire', label: 'Commanditaire' });
    expect(de('document').because).toEqual(['Projet critique']);
    expect(de('document').decider).toBeUndefined();
  });
  it('le procès-verbal : facultatif en 1.0.0 dans les deux scénarios, obligatoire en 1.1.0 dans les deux', () => {
    const pv = (o: typeof petit) => o.steps.flatMap((s) => s.documents).find((d) => d.label === 'Procès-verbal de réception')!.required;
    expect([pv(petit), pv(critique)]).toEqual([false, false]);
    const v2 = interventionReseau_1_1_0();
    expect([pv(evaluateScenario(v2, SCENARIO_PETIT)), pv(evaluateScenario(v2, SCENARIO_CRITIQUE))]).toEqual([true, true]);
    expect(evaluateScenario(v2, SCENARIO_PETIT).steps.find((s) => s.key === 'intervention')!.blockers).toContain('Fournir le document « Procès-verbal de réception ».');
  });
});

describe('L3.5-c — indicateurs calculables de ce projet', () => {
  const def = interventionReseau_1_0_0();
  const ind = scenarioIndicators(def, SCENARIO_PETIT);
  const of = (key: string) => ind.indicators.find((i) => i.key === key)!;

  it('chaque indicateur du portefeuille : calculable, ou non applicable avec la raison du portefeuille', () => {
    expect(ind.indicators.map((i) => i.key)).toEqual(['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget']);
    for (const k of ['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions']) expect(of(k)).toMatchObject({ calculable: true, reason: null });
    expect(of('risks')).toEqual({ key: 'risks', calculable: false, reason: 'Sans objet : la méthode n’a pas de registre des risques.' });
    expect(of('budget')).toEqual({ key: 'budget', calculable: false, reason: 'La méthode du projet ne configure pas de budget.' });
  });
  it('les encarts du tableau de bord d’un projet neuf : composition par défaut, chacun dit calculable ou non', () => {
    expect(ind.composedByMethod).toBe(false);
    const labels = ind.dashboard.map((c) => c.label);
    expect(labels).toEqual(expect.arrayContaining(['Avancement', 'En retard', 'Blocages', 'Prochain jalon', 'Décisions attendues', 'Météo du projet']));
    // Ni registre des risques ni budget : leurs encarts ne figurent pas dans un projet neuf de cette méthode.
    expect(labels).not.toContain('Risques principaux');
    expect(labels).not.toContain('Budget');
    expect(ind.dashboard.find((c) => c.label === 'En retard')).toMatchObject({ calculable: true, indicator: 'overdue' });
  });
  it('les indicateurs dépendent de la méthode, pas des réponses : les mêmes pour le petit projet et le projet critique', () => {
    expect(scenarioIndicators(def, SCENARIO_CRITIQUE)).toEqual(ind);
  });
});
