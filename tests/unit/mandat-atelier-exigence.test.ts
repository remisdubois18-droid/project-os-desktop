/**
 * Mandat D-288, tranche atelier-exigence (suite de S16) — une réunion peut proposer une **exigence**, en plus d'une action ou
 * d'une décision. Règle pure du noyau (`src/core/meetings/proposable.ts`), partagée par la partie locale de l'application
 * (`meetings.createProposal`, `meetings.checkProposal`) et l'écran (`ProposalDialog`, panneau des sondages).
 *
 * Le type « exigence » n'est jamais reconnu par son nom : c'est celui que la méthode déclare dans le rôle « Exigences » de
 * « Recette et qualité » (`modules.quality.requirements.typeKey`), comme la matrice de traçabilité. Sans déclaration, rien
 * ne change (actions et décisions seulement).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_16_0 } from '../../src/core/methods/builtin';
import { agilepm_1_3_0, cycleV_2_2_0, cycleV_2_3_0 } from '../../src/core/methods/library';
import { naturesPhrase, offeredNatures, proposableTypes, proposalNatures, requirementTypeKey, reserveTypeKeys } from '../../src/core/meetings/proposable';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const keys = (def: MethodDefinition, natures?: Parameters<typeof proposableTypes>[1]) => proposableTypes(def, natures).map((t) => t.key);
const type = (def: MethodDefinition, key: string) => def.objectTypes.find((t) => t.key === key)!;

describe('atelier-exigence — type des exigences : rôle déclaré par la méthode', () => {
  it('rôle « Exigences » déclaré : son type', () => {
    expect(requirementTypeKey(methodeRecette())).toBe('exigence');
  });

  it('méthodes fournies : Cycle en V 2.3.0 et AgilePM 1.3.0 déclarent le rôle (accord du propriétaire du 2026-12-10)', () => {
    expect(requirementTypeKey(cycleV_2_3_0)).toBe('exigence');
    expect(requirementTypeKey(agilepm_1_3_0)).toBe('exigence');
  });

  it('aucun bloc, bloc sans exigences, ou bloc invalide : aucun type (jamais deviné par le nom « exigence »)', () => {
    expect(requirementTypeKey(cycleVCopie())).toBeNull();
    expect(cycleVCopie().objectTypes.some((t) => t.key === 'exigence')).toBe(true);
    expect(requirementTypeKey(cycleV_2_2_0)).toBeNull();
    expect(requirementTypeKey(methodeRecette('test.r', { requirements: { typeKey: 'inconnu' } }))).toBeNull();
  });

  it('un type d’exigence qui serait une réunion n’est jamais proposable', () => {
    const def = methodeRecette('test.r', { requirements: { typeKey: 'reunion' } });
    expect(requirementTypeKey(def)).toBeNull();
  });
});

describe('atelier-exigence — natures proposables', () => {
  it('sans rôle déclaré : actions, décisions et risques (D-1407), jamais une exigence', () => {
    expect(keys(cycleVCopie()).sort()).toEqual(['action', 'decision', 'risque']);
    expect(keys(cycleV_2_2_0).sort()).toEqual(['action', 'decision', 'risque']);
  });

  it('avec les rôles : l’exigence et la réserve s’ajoutent ; aucun autre type (cas de test, document…)', () => {
    expect(keys(methodeRecette()).sort()).toEqual(['action', 'decision', 'exigence', 'reserve', 'risque']);
  });

  it('rangés par nature : action, décision, exigence, risque, réserve (le type « Exigence » est pourtant le premier de la méthode)', () => {
    expect(cycleV_2_3_0.objectTypes[0]!.key).toBe('exigence');
    expect(keys(cycleV_2_3_0)).toEqual(['action', 'decision', 'exigence', 'risque', 'reserve']);
    expect(keys(cycleV_2_3_0, ['action', 'requirement'])).toEqual(['action', 'exigence']);
  });

  it('un type d’exigence qui serait aussi une décision : offert depuis une note, jamais depuis une synthèse', () => {
    const def = methodeRecette();
    def.objectTypes = def.objectTypes.map((t) => (t.key === 'exigence' ? { ...t, traits: ['decision'] } : t));
    expect(proposalNatures(def, type(def, 'exigence'))).toEqual(['decision', 'requirement']);
    expect(keys(def)).toContain('exigence');
    expect(keys(def, ['action', 'requirement'])).toEqual(['action']);
    expect(offeredNatures(def, ['action', 'requirement'])).toEqual(['action']);
  });

  it('nature de chaque type', () => {
    const def = methodeRecette();
    expect(proposalNatures(def, type(def, 'action'))).toEqual(['action']);
    expect(proposalNatures(def, type(def, 'decision'))).toEqual(['decision']);
    expect(proposalNatures(def, type(def, 'exigence'))).toEqual(['requirement']);
    expect(proposalNatures(def, type(def, 'cas_test'))).toEqual([]);
    expect(proposalNatures(cycleVCopie(), type(cycleVCopie(), 'exigence'))).toEqual([]);
  });

  it('filtre par natures (fenêtre ouverte depuis une synthèse : actions et exigences)', () => {
    expect(keys(methodeRecette(), ['action', 'requirement']).sort()).toEqual(['action', 'exigence']);
    expect(keys(methodeRecette(), ['requirement'])).toEqual(['exigence']);
    expect(keys(cycleVCopie(), ['requirement'])).toEqual([]);
  });

  it('natures offertes : seulement celles qui ont un type dans la méthode', () => {
    expect(offeredNatures(methodeRecette(), ['action', 'requirement'])).toEqual(['action', 'requirement']);
    expect(offeredNatures(cycleVCopie(), ['action', 'requirement'])).toEqual(['action']);
    const sansAction = methodeRecette();
    sansAction.objectTypes = sansAction.objectTypes.map((t) => (t.key === 'action' ? { ...t, traits: [] } : t));
    expect(offeredNatures(sansAction, ['action', 'requirement'])).toEqual(['requirement']);
  });

  it('phrase des natures, pour les boutons', () => {
    expect(naturesPhrase(['action'])).toBe('une action');
    expect(naturesPhrase(['requirement'])).toBe('une exigence');
    expect(naturesPhrase(['action', 'requirement'])).toBe('une action ou une exigence');
    expect(naturesPhrase(['action', 'decision', 'requirement'])).toBe('une action, une décision ou une exigence');
  });
});

describe('D-1407 — risques et réserves proposés depuis une réunion', () => {
  it('le risque vient du trait, la réserve des deux rôles déclarés (visites, recette), jamais du nom du type', () => {
    expect(reserveTypeKeys(methodeRecette())).toEqual(['reserve']);
    expect(reserveTypeKeys(cycleVCopie())).toEqual([]);
    expect(proposalNatures(phasesMethod_1_16_0, type(phasesMethod_1_16_0, 'reserve'))).toEqual(['reserve']);
    expect(naturesPhrase(offeredNatures(phasesMethod_1_16_0, ['decision', 'risk', 'reserve']))).toBe('une décision, un risque ou une réserve');
  });

  it('un type de réserve qui porte aussi une action reste offert depuis une synthèse de sondage', () => {
    const def = methodeRecette();
    def.objectTypes = def.objectTypes.map((t) => (t.key === 'reserve' ? { ...t, traits: ['action'] } : t));
    expect(keys(def, ['action', 'requirement']).sort()).toEqual(['action', 'exigence', 'reserve']);
  });
});
