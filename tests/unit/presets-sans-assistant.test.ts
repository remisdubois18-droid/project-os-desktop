/**
 * Q-AP-8 « Rien » (T8a, UC-36, UC-41) : Contributeur, Valideur et Observateur n'ont ni assistant, ni aperçu, ni
 * historique des demandes ; Administrateur et Responsable de projet les gardent.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { ACCESS_PRESETS, buildRules, selectorCovers } from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
// AP-T15 (D-253, relance 1) : la lecture du réglage des données envoyées à l'IA suit l'assistant (groupe de l'IA), en attendant
// la réponse du propriétaire à sa question 5 ; Contributeur, Valideur et Observateur ne la lisent donc pas.
const ASSISTANT_READS = ['providers.preview', 'providers.runs', 'providers.askPreview', 'providers.askRuns', 'assistantSettings.dataClasses', 'assistantFill.preview', 'assistantFill.marks'];

const covered = (key: string): Set<string> => {
  const preset = ACCESS_PRESETS.find((p) => p.key === key)!;
  return new Set([...RULES.values()].filter((rule) => preset.permissions.some((p) => p.scope.kind === 'workspace' && !p.rule && selectorCovers(p.grant, rule))).map((r) => r.method));
};

describe('préréglages sans assistant (Q-AP-8)', () => {
  it.each(['contributeur', 'valideur', 'observateur'])('%s : aucun droit d’aperçu, d’historique ni de question à un assistant', (key) => {
    const methods = covered(key);
    for (const m of [...ASSISTANT_READS, 'providers.run', 'providers.ask']) expect(methods.has(m), m).toBe(false);
  });

  it.each(['contributeur', 'valideur', 'observateur'])('%s : toutes les autres lectures restent accordées, y compris la lecture des fournisseurs', (key) => {
    const methods = covered(key);
    // `providers.answers` (T6) est « toujours permise » et ne rend que les réponses du compte choisi : un préréglage sans assistant
    // ne la couvre pas et n'en a pas besoin.
    const otherReads = [...RULES.values()].filter((r) => r.status !== 'default' && r.nature === 'read' && !ASSISTANT_READS.includes(r.method) && r.method !== 'providers.answers');
    expect(otherReads.length).toBeGreaterThan(100);
    expect(otherReads.filter((r) => !methods.has(r.method)).map((r) => r.method)).toEqual([]);
    for (const m of ['providers.catalog', 'providers.list', 'providers.get']) expect(methods.has(m), m).toBe(true);
  });

  it.each(['administrateur', 'responsable-projet'])('%s garde l’assistant', (key) => {
    const methods = covered(key);
    for (const m of ASSISTANT_READS) expect(methods.has(m), m).toBe(true);
  });
});
