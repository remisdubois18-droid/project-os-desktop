/**
 * Mandat D-288, tranche suites-libelles, point 3 (L2.3-c) — par l'API réelle (base temporaire) : « Créer ce livrable » du
 * procès-verbal de mise en production sur Services 2.3.0 (type « Réserve » suivie) relie `reserves_suivies` aux réserves ; la
 * génération écrit une ligne par réserve du projet, avec son statut ; aucune valeur absente pour cette liste. Sur Services 2.2.0
 * (aucun type réserve), le tableau reste à remplir, sans ligne (comportement d'avant).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

async function projet(def: MethodDefinition) {
  await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: def.key })).id;
}

describe('suites-libelles, point 3 — PV de mise en production avec les réserves suivies', () => {
  it('Services 2.3.0 : liste reliée aux réserves, une ligne par réserve avec son statut, rien d’autre', async () => {
    const projectId = await projet(services_2_3_0);
    const rs1 = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Délai de bascule trop court' });
    await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Sauvegarde non vérifiée' });
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lever la réserve : délai de bascule' });
    await app.call('links.create', { projectId, fromId: a1.id, toId: rs1.id, kind: 'relates' });
    await app.call('items.transition', { id: rs1.id, rev: rs1.rev, to: 'bloquante' });

    const r = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    const b = t.versions[0]!.bindings.find((x) => x.slot === 'reserves_suivies')!;
    expect(b).toMatchObject({ kind: 'list', typeKey: 'reserve', filter: 'all' });

    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'PV de mise en production' });
    expect(g.report.missing.filter((m) => m.slot === 'reserves_suivies')).toEqual([]);
    const v1 = await text(g.document.item.id);
    expect(v1).toMatch(/RS-1[\s\S]*Délai de bascule trop court[\s\S]*Bloquante/);
    expect(v1).toMatch(/RS-2[\s\S]*Sauvegarde non vérifiée[\s\S]*Ouverte/);
    expect(v1).not.toContain('Lever la réserve : délai de bascule');
  });

  it('Services 2.2.0 (aucun type réserve) : tableau à remplir, sans ligne, comme avant', async () => {
    const projectId = await projet(services_2_2_0);
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    expect(t.versions[0]!.bindings.find((x) => x.slot === 'reserves_suivies')).toMatchObject({ typeKey: '@a_remplir' });
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'PV de mise en production' });
    expect(await text(g.document.item.id)).not.toContain('RS-');
  });
});
