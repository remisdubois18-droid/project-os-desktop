/**
 * RESTES-D281, point 5 puis relance 1 (D-267 ; UC-25) — quand le rôle « réserves » n'est pas déclaré dans la configuration qualité,
 * `campaignRestriction` ne rend aucune restriction pour le type des réserves (constat inchangé) ; `pvDialogProps` laisse alors la
 * liste des réserves du modèle **vide** et le dit : aucune réserve d'une autre campagne dans le procès-verbal, même avec une version
 * plus ancienne du modèle. API réelle, base temporaire ; montage repris de `bao14-proces-verbal.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { campaignRestriction, pvDialogProps } from '../../src/core/quality/proces-verbal';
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

describe('rôle « réserves » non déclaré : liste des réserves vide', () => {
  it('campaignRestriction ne rend aucune restriction pour le type des réserves', async () => {
    const def = methodeSansRoleReserves();
    const config = resolveQualityConfig(def).config!;
    expect(config.reserves).toBeUndefined();
    const restriction = campaignRestriction(def, config, await app.call('items.list', { projectId }), ids.c1!);
    expect(restriction.map((r) => r.typeKey)).toEqual(['execution', 'cas_test', 'anomalie']);
    expect(restriction.some((r) => r.typeKey === 'reserve')).toBe(false);
  });

  async function dialogProps() {
    const def = methodeSansRoleReserves();
    const detail = await app.call('documents.getTemplate', { templateId });
    const bindings = detail.versions.find((v) => v.status === 'published')!.bindings;
    const templates = await app.call('documents.listTemplates', { projectId });
    return pvDialogProps({
      def,
      config: resolveQualityConfig(def).config!,
      items: await app.call('items.list', { projectId }),
      campaign: (await app.call('items.list', { projectId })).find((i) => i.id === ids.c1)!,
      templates,
      docTypes: ['document'],
      bindings,
    });
  }

  it('procès-verbal de la campagne 1 : exécutions limitées, aucune réserve de la campagne 2 ; la fenêtre dit la liste vide', async () => {
    const props = await dialogProps();
    expect(props.restrictLists).toContainEqual({ typeKey: 'reserve', itemIds: [] });
    expect(props.restrictNotes.some((n) => /^Liste « .+ » laissée vide/.test(n))).toBe(true);
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV campagne 1', restrictLists: props.restrictLists });
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Exécution C1 a');
    expect(xml).not.toContain('Exécution C2 a');
    expect(xml).not.toContain('Réserve de la campagne 1');
    expect(xml).not.toContain('Réserve de la campagne 2');
  });

  it('version ancienne du modèle (dernière version sans liste des réserves) : la liste reste vide', async () => {
    const detail = await app.call('documents.getTemplate', { templateId });
    const anciennes = detail.versions.find((v) => v.status === 'published')!.bindings;
    const def = methodeSansRoleReserves();
    const props = pvDialogProps({
      def,
      config: resolveQualityConfig(def).config!,
      items: await app.call('items.list', { projectId }),
      campaign: (await app.call('items.list', { projectId })).find((i) => i.id === ids.c1)!,
      templates: await app.call('documents.listTemplates', { projectId }),
      docTypes: ['document'],
      bindings: anciennes.filter((b) => b.kind !== 'list'),
      listBindings: anciennes,
    });
    expect(props.restrictLists).toContainEqual({ typeKey: 'reserve', itemIds: [] });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV ancien', restrictLists: props.restrictLists });
    expect(readPart(g.version.absolutePath)).not.toContain('Réserve de la campagne 2');
  });
});
