/**
 * Revue g36 (SM-19, constats 1 à 3) : un lien modèle ↔ document attendu ne survit ni à l'abandon du modèle, ni à un changement de
 * rattachement ; l'export ne cite que les documents attendus de la version exportée, de la même sorte.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { appel, methodeV2, modelePublie, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeV2() });
});
afterEach(() => env.cleanup());

const lien = (templateId: string | null, o: { methodKey?: string; deliverableId?: string } = {}) =>
  appel(app, 'documents.setDeliverableTemplate', { methodKey: o.methodKey ?? NOTE_METHOD_KEY, deliverableId: o.deliverableId ?? 'doc_note', templateId });
const liens = () => app.requireSession().db.all<any>('SELECT * FROM document_template_links');
const brouillon = async (name = 'Brouillon') => {
  const path = writeDocx(join(env.root, 'brouillon.docx'));
  return app.call('documents.importTemplate', { sourcePath: path, name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
};


const lireAilleurs = async (p: string) => {
  const env2 = testEnv();
  const app2 = env2.makeApp();
  await app2.call('workspace.create', { directory: join(env2.workspacesDir, 'w2'), name: 'W2' });
  const r = await app2.call('studio.readPack', { path: p });
  env2.cleanup();
  return r.issues.map((i: any) => i.message);
};

describe('revue g36 — SM-19', () => {
  it('S1 lien vers un modèle SANS version publiée, puis abandon du brouillon : lien orphelin ou plantage', async () => {
    const t = await brouillon();
    let linkErr: unknown = null;
    try { await lien(t.id); } catch (e) { linkErr = e; }
    void linkErr;
    // si accepté : l'abandon du brouillon supprime le modèle
    let discardErr: unknown = null;
    try { await app.call('documents.discardTemplateDraft', { versionId: t.versions[0]!.id }); } catch (e) { discardErr = e; }
    const orphelins = app.requireSession().db.all<any>('SELECT l.* FROM document_template_links l LEFT JOIN document_templates t ON t.id = l.template_id WHERE t.id IS NULL');
    expect({ discardErr: String(discardErr), orphelins }).toEqual({ discardErr: 'null', orphelins: [] });
  });

  it('S2 dissocier un modèle lié (sans version publiée) laisse le lien et l’affiche', async () => {
    const t = await brouillon();
    try { await lien(t.id); } catch { /* refusé : rien à prouver */ return; }
    await app.call('documents.dissociateTemplate', { templateId: t.id });
    expect(liens()).toEqual([]);
  });

  it('S3 réassocier (autre méthode) un modèle lié garde un lien incohérent', async () => {
    await app.call('methods.importDefinition', { definition: methodeV2('user.autre') });
    const t = await brouillon();
    try { await lien(t.id); } catch { return; }
    await app.call('documents.associateTemplate', { templateId: t.id, methodKey: 'user.autre', typeKey: 'note' });
    expect(liens()).toEqual([]);
  });

  it('S4 export d’une ancienne version : le lien cite un document attendu absent de CETTE version -> fichier incohérent', async () => {
    const t = await modelePublie(app, env.root);
    // v1.1.0 : ajoute doc_neuf (sorte note) ; on relie doc_neuf
    const v11 = methodeV2(NOTE_METHOD_KEY, '1.1.0');
    v11.deliverables = [...v11.deliverables!, { id: 'doc_neuf', label: 'Neuf', phase: null, typeKey: 'note', obligation: 'optional' } as any];
    await app.call('methods.importDefinition', { definition: v11 });
    await lien(t.id, { deliverableId: 'doc_neuf' });
    const p = join(env.root, 'm100.json');
    await app.call('studio.exportPack', { key: NOTE_METHOD_KEY, version: '1.0.0', path: p });
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    expect({ deps: pack.dependencies.map((d: any) => d.deliverable), issues: await lireAilleurs(p) }).toEqual({ deps: [undefined], issues: [] });
  });

  it('S5 document attendu retiré dans une version plus récente : l’export de la nouvelle version cite le retiré', async () => {
    const t = await modelePublie(app, env.root);
    await lien(t.id, { deliverableId: 'doc_note' });
    const v11 = methodeV2(NOTE_METHOD_KEY, '1.1.0');
    v11.deliverables = v11.deliverables!.filter((d) => d.id !== 'doc_note');
    await app.call('methods.importDefinition', { definition: v11 });
    const p = join(env.root, 'm110.json');
    await app.call('studio.exportPack', { key: NOTE_METHOD_KEY, version: '1.1.0', path: p });
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    expect({ deps: pack.dependencies.map((d: any) => d.deliverable), issues: await lireAilleurs(p) }).toEqual({ deps: [undefined], issues: [] });
  });

});
