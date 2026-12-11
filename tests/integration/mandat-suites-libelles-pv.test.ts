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
import type { Binding, TemplateDetail } from '../../src/core/contracts/api/documents';
import { proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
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

async function projet(def: MethodDefinition, code = 'SVC') {
  await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: `Messagerie fictive ${code}`, code, methodKey: def.key, methodVersion: def.version })).id;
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

  it('R6 — bon projet : la réserve d’un autre projet n’apparaît pas dans le PV', async () => {
    const projectId = await projet(services_2_3_0);
    await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Délai de bascule trop court' });
    const autre = (await app.call('projects.create', { name: 'Archives fictives', code: 'ARC', methodKey: services_2_3_0.key })).id;
    await app.call('items.create', { projectId: autre, typeKey: 'reserve', title: 'Réserve d’un autre projet' });
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    if (!r.ok) throw new Error('livrable non créé');
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'PV de mise en production' });
    const v1 = await text(g.document.item.id);
    expect(v1).toContain('Délai de bascule trop court');
    expect(v1).not.toContain('Réserve d’un autre projet');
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

describe('relance 1, R1 — copie prête reprise seulement si elle vaut pour la version de méthode du projet', () => {
  const count = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_templates')!.n;

  it('copie préparée en 2.3.0 (liste reliée au type réserve), projet en 2.2.0 : arrêt nommé, rien d’écrit ni généré', async () => {
    await projet(services_2_2_0);
    const p23 = await projet(services_2_3_0, 'SV3');
    await app.call('items.create', { projectId: p23, typeKey: 'reserve', title: 'Délai de bascule trop court' });
    const first = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    expect(first).toMatchObject({ ok: true, reused: false });
    const before = count();
    const again = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    expect(again.ok).toBe(false);
    if (again.ok) return;
    expect(again.message).toMatch(/^« Procès-verbal de mise en production \(modèle générique\) » est déjà prêt pour la version 2\.3\.0 de la méthode, et ses correspondances ne valent pas pour la version 2\.2\.0 de ce projet : /);
    expect(again.message).toContain('Rien n’a été écrit ni généré.');
    // Relance 2 (R1) : la copie publiée a ses liens figés ; le geste qui marche est une nouvelle version du modèle.
    expect(again.message).toContain('Version publiée : ses liens sont figés. Importez une nouvelle version pour les modifier.');
    expect(again.message).toContain('Dans « Modèles de documents », sur « Procès-verbal de mise en production (modèle générique) » : « Récupérer le fichier… », puis « Nouvelle version » ; reliez ces champs, publiez-la, puis relancez « Créer ce livrable ».');
    // Relance 3 : « importez une nouvelle version » une seule fois.
    expect(again.message.match(/importez une nouvelle version/gi)?.length).toBe(1);
    expect(again.message).not.toContain('Reliez ces champs sur');
    // m7 : un compte sans droit d'écrire les modèles n'est pas invité à relier.
    const refus = 'Votre compte ne peut pas modifier les modèles de documents.';
    const sansDroit = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_2_0, docTypeKey: 'document', writeRefusal: refus });
    expect(sansDroit.ok).toBe(false);
    if (!sansDroit.ok) {
      expect(sansDroit.message).toContain('demandez-le à un administrateur');
      // Relance 3 : aucune invitation à importer pour ce compte (casse ignorée), ni les liens figés.
      expect(sansDroit.message).not.toMatch(/importez une nouvelle version/i);
      expect(sansDroit.message).toContain('Rien n’a été écrit ni généré.');
    }
    expect(count()).toBe(before);
    // La copie reste prête pour les projets 2.3.0.
    expect(await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null })).toMatchObject({ ok: true, reused: true });
  });

  it('sens inverse : copie préparée en 2.2.0 (tableau à remplir), reprise telle quelle en 2.3.0 : les réserves ne sont pas reprises', async () => {
    await projet(services_2_2_0);
    const first = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    expect(first).toMatchObject({ ok: true, reused: false });
    const p23 = await projet(services_2_3_0, 'SV3');
    await app.call('items.create', { projectId: p23, typeKey: 'reserve', title: 'Délai de bascule trop court' });
    const again = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    expect(again).toMatchObject({ ok: true, reused: true });
    if (!again.ok) return;
    const g = await app.call('documents.generate', { projectId: p23, templateId: again.templateId, title: 'PV de mise en production' });
    expect(await text(g.document.item.id)).not.toContain('Délai de bascule trop court');
  });

  it('relance 2, m6 — deux copies prêtes : la première ne vaut pas pour 2.2.0, la seconde oui ; la seconde est reprise', async () => {
    await projet(services_2_2_0);
    const p23 = await projet(services_2_3_0, 'SV3');
    await app.call('items.create', { projectId: p23, typeKey: 'reserve', title: 'Délai de bascule trop court' });
    const first = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    if (!first.ok) throw new Error('première copie non préparée');
    // Seconde copie, préparée pour 2.2.0 comme le ferait le geste (tableau à remplir), puis publiée.
    let second: TemplateDetail = await app.call('documents.addFromLibrary', { libraryKey: 'generique.pv_mep' });
    second = await app.call('documents.associateTemplate', { templateId: second.id, methodKey: services_2_2_0.key, typeKey: 'document' });
    const draft = second.versions.find((v) => v.status === 'draft')!;
    const docType = services_2_2_0.objectTypes.find((t) => t.key === 'document')!;
    const plan = proposeDeliverableBindings('generique.pv_mep', draft.slots, [], services_2_2_0, docType);
    await app.call('documents.setBindings', { versionId: draft.id, bindings: plan.bindings as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: draft.id });
    const again = await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    expect(again).toMatchObject({ ok: true, reused: true, templateId: second.id });
    // Pour 2.3.0, la première (dans l'ordre de la liste) vaut aussi : elle est prise.
    expect(await createDeliverable(stepCall, { libraryKey: 'generique.pv_mep', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null })).toMatchObject({ ok: true, reused: true });
  });
});
