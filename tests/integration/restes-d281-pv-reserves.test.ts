/**
 * RESTES-D281, point 5 (D1 de SD-LIAISONS-SANS-EMPLACEMENT, BAO-14 ; UC-25) — ESSAI QUI CONSTATE le comportement d'aujourd'hui, sans le
 * juger : quand le rôle « réserves » n'est pas déclaré dans la configuration qualité, `campaignRestriction` ne rend aucune restriction
 * pour le type des réserves ; un procès-verbal généré pour une campagne, avec un modèle qui liste les réserves, liste-t-il alors les
 * réserves d'autres campagnes ? La décision (garder, ou restreindre à vide) revient à la coordination (moment C). `proces-verbal.ts`
 * n'est pas modifié. API réelle, base temporaire ; montage repris de `bao14-proces-verbal.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';
import { readPart } from '../fixtures/documents/docx-builder';
import { BLOC_RECETTE, methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
const ids: Record<string, string> = {};
const KEY = 'test.recette';

async function create(typeKey: string, title: string, fields: Record<string, unknown> = {}): Promise<string> {
  return (await app.call('items.create', { projectId, typeKey, title, fields: fields as never })).id;
}

/** Méthode de recette dont le bloc qualité ne déclare PAS le rôle « réserves » (le type `reserve` existe, le modèle de document le liste). */
function methodeSansRoleReserves() {
  const def = methodePV(KEY);
  const { reserves: _retiré, ...sansReserves } = BLOC_RECETTE;
  def.modules = { ...(def.modules ?? {}), quality: structuredClone(sansReserves) };
  return def;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeSansRoleReserves() });
  projectId = (await app.call('projects.create', { name: 'Recette Paie', code: 'PAI', methodKey: KEY })).id;
  const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: PV_BINDINGS as unknown as Binding[] });
  templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
  ids.c1 = await create('campagne', 'Campagne 1');
  ids.c2 = await create('campagne', 'Campagne 2');
  ids.t1 = await create('cas_test', 'Cas 1', { niveau: 'validation' });
  ids.e1 = await create('execution', 'Exécution C1 a', { cas_test: ids.t1, campagne: ids.c1 });
  ids.e2 = await create('execution', 'Exécution C2 a', { cas_test: ids.t1, campagne: ids.c2 });
  ids.r1 = await create('reserve', 'Réserve de la campagne 1', { campagne: ids.c1 });
  ids.r2 = await create('reserve', 'Réserve de la campagne 2', { campagne: ids.c2 });
});
afterEach(() => env.cleanup());

describe('rôle « réserves » non déclaré : constat du comportement d’aujourd’hui', () => {
  it('campaignRestriction ne rend aucune restriction pour le type des réserves', async () => {
    const def = methodeSansRoleReserves();
    const config = resolveQualityConfig(def).config!;
    expect(config.reserves).toBeUndefined();
    const restriction = campaignRestriction(def, config, await app.call('items.list', { projectId }), ids.c1!);
    expect(restriction.map((r) => r.typeKey)).toEqual(['execution', 'cas_test', 'anomalie']);
    expect(restriction.some((r) => r.typeKey === 'reserve')).toBe(false);
  });

  it('procès-verbal de la campagne 1 : les exécutions sont limitées, les réserves de la campagne 2 sont listées aussi', async () => {
    const def = methodeSansRoleReserves();
    const restrictLists = campaignRestriction(def, resolveQualityConfig(def).config!, await app.call('items.list', { projectId }), ids.c1!);
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV campagne 1', restrictLists });
    const xml = readPart(g.version.absolutePath);
    // Exécutions : restreintes à la campagne 1.
    expect(xml).toContain('Exécution C1 a');
    expect(xml).not.toContain('Exécution C2 a');
    // Réserves : aucune restriction reçue pour ce type, donc la liste du projet entière (constat).
    expect(xml).toContain('Réserve de la campagne 1');
    expect(xml).toContain('Réserve de la campagne 2');
  });
});
