/**
 * SM-19 (ARB-R-16, STU-5 b) — Lien modèle ↔ document attendu, tenu par le module Documents : jamais dans la définition de méthode ;
 * la clé de méthode et la sorte doivent concorder ; rien n'est copié ni effacé. Vrais espaces.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { appel, comptes, methodeV2, modelePublie, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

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
const resume = async () => (await app.call('documents.listTemplates', {})) as unknown as { id: string; deliverables?: string[] }[];

describe('SM-19 — rattacher un modèle à un document attendu', () => {
  it('rattacher, changer, retirer : le modèle dit ses documents attendus, la définition ne bouge pas', async () => {
    const t = await modelePublie(app, env.root);
    const definitionAvant = JSON.stringify((await app.call('methods.get', { key: NOTE_METHOD_KEY, version: '1.0.0' })).definition);
    const avant = comptes(app);
    await lien(t.id);
    expect((await resume())[0]!.deliverables).toEqual(['doc_note']);
    await lien(null);
    expect((await resume())[0]!.deliverables ?? []).toEqual([]);
    await lien(t.id);
    expect(JSON.stringify((await app.call('methods.get', { key: NOTE_METHOD_KEY, version: '1.0.0' })).definition)).toBe(definitionAvant);
    expect(comptes(app)).toEqual(avant);
  });

  it('un document attendu a au plus un modèle : le second remplace le premier', async () => {
    const a = await modelePublie(app, env.root, { name: 'Note A', file: 'a.docx' });
    const b = await modelePublie(app, env.root, { name: 'Note B', file: 'b.docx' });
    await lien(a.id);
    await lien(b.id);
    const lignes = await resume();
    expect(lignes.find((x) => x.id === a.id)!.deliverables ?? []).toEqual([]);
    expect(lignes.find((x) => x.id === b.id)!.deliverables).toEqual(['doc_note']);
  });

  it('refus : autre méthode, autre sorte, document inconnu, modèle archivé ou sans rattachement ; rien n’est écrit', async () => {
    const t = await modelePublie(app, env.root);
    await app.call('methods.importDefinition', { definition: methodeV2('user.autre') });
    const sansRattachement = await app.call('documents.importTemplate', { sourcePath: join(env.root, 'modele.docx'), name: 'Libre' });
    await expect(lien(t.id, { methodKey: 'user.autre' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(lien(t.id, { deliverableId: 'inconnu' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(lien(sansRattachement.id)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(lien(t.id, { deliverableId: 'doc_action' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('documents.updateTemplate', { templateId: t.id, archived: true });
    await expect(lien(t.id)).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await resume()).every((x) => (x.deliverables ?? []).length === 0)).toBe(true);
  });
});
