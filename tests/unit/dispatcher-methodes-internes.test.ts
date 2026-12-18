/**
 * D-460 (suite de D-428, lot 3) : les anciennes méthodes internes de rejeu (`imports.apply`, `baselines.apply`,
 * `documents.record*`, `packs.record`, `survey.recordClosing`, `report.record`) sont retirées du contrat et des modules. Leur
 * nom est désormais une méthode inconnue : le répartiteur refuse l'appel (`UNSUPPORTED`, « Opération inconnue ») sans
 * atteindre aucun gestionnaire, qu'il vienne de l'écran ou d'un autre gestionnaire (appel imbriqué) ; aucun module ne peut
 * plus inscrire de gestionnaire sous un tel nom (méthode absente du contrat).
 * Remplace `dispatcher-journaliser-sous.test.ts` (mécanisme « journaliser sous » retiré).
 */
import { describe, expect, it } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';

const FORMER_INTERNAL = [
  'imports.apply',
  'baselines.apply',
  'documents.recordCreation',
  'documents.recordVersion',
  'documents.recordTemplate',
  'documents.recordTemplateVersion',
  'packs.record',
  'survey.recordClosing',
  'report.record',
] as const;


describe('anciennes méthodes internes : méthodes inconnues, refusées', () => {
  it('aucune n’a plus de contrat', () => {
    for (const m of FORMER_INTERNAL) expect(API_PARAM_SCHEMAS[m], m).toBeUndefined();
  });

  it('aucun module ne peut inscrire de gestionnaire sous leur nom', () => {
    const d = new ApiDispatcher();
    for (const m of FORMER_INTERNAL) expect(() => d.register({ [m]: () => null } as never, { module: 'imports' }), m).toThrow(/absente du contrat/);
  });

  it('un appel d’écran est refusé (UNSUPPORTED, « Opération inconnue »)', async () => {
    const d = new ApiDispatcher();
    for (const m of FORMER_INTERNAL) {
      const r = await d.invoke(m, {});
      expect(r.ok, m).toBe(false);
      if (!r.ok) expect(r.error, m).toEqual({ code: 'UNSUPPORTED', message: `Opération inconnue : ${m}.` });
    }
  });

  it('un appel imbriqué depuis un gestionnaire est refusé de même', async () => {
    let nested: Awaited<ReturnType<ApiDispatcher['invoke']>> | undefined;
    const d = new ApiDispatcher();
    d.register(
      {
        'imports.list': async () => {
          nested = await d.invoke('imports.apply', {});
          return [];
        },
      } as never,
      { module: 'imports' },
    );
    const outer = await d.invoke('imports.list', { projectId: '01890000-0000-7000-8000-000000000001' });
    expect(outer.ok).toBe(true);
    expect(nested).toEqual({ ok: false, error: { code: 'UNSUPPORTED', message: 'Opération inconnue : imports.apply.' } });
  });
});
