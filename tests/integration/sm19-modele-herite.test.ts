/**
 * SM-19 (STU-5 b, ARB-E-06, UC-14, UC-25) — Un projet passé à une copie de sa méthode génère ses documents avec le modèle de la
 * méthode d'origine ; sans filiation, le refus reste celui d'aujourd'hui ; rien n'est copié ni effacé. Essai d'intégration
 * avant/après sur de vrais espaces : « avant » = refus (essais rouges sur la tête de départ), « après » = génération.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { appel, comptes, copiePubliee, methodeV2, modelePublie, NOTE_METHOD_KEY, passerALaCopie } from '../helpers/sm19-modeles';
import { join } from 'node:path';

let env: TestEnv;
let app: BackendApp;
const REFUS_AUTRE_METHODE = 'Le modèle « Note de lancement » est rattaché à une autre méthode que celle du projet.';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeV2() });
});
afterEach(() => env.cleanup());

const projet = async (methodKey: string, name = 'Projet') => (await app.call('projects.create', { name, methodKey, fields: { objectif: 'Moderniser' } })).id;

describe('SM-19 — projet passé à une copie de sa méthode', () => {
  it('(1) génération avec le modèle d’origine ; (4) rien n’est copié ni effacé', async () => {
    const t = await modelePublie(app, env.root);
    await copiePubliee(app, { key: NOTE_METHOD_KEY, version: '1.0.0' }, 'user.copie', 'Copie de la méthode');
    const id = await projet(NOTE_METHOD_KEY);
    await passerALaCopie(app, id, 'user.copie');
    const avant = comptes(app);

    const apercu = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId: id });
    expect(apercu.mode).toBe('project');
    const g = await app.call('documents.generate', { projectId: id, templateId: t.id, title: 'Note de lancement', fields: { redacteur: 'Camille' } });
    expect(g.document.templateName).toBe('Note de lancement');
    expect(g.document.item.typeKey).toBe('note');
    expect(comptes(app)).toEqual(avant);
    expect(avant.modeles).toBe(1);
  });

  it('la génération suivante du même document (régénération) et la reprise des valeurs passent aussi', async () => {
    const t = await modelePublie(app, env.root);
    await copiePubliee(app, { key: NOTE_METHOD_KEY, version: '1.0.0' }, 'user.copie', 'Copie de la méthode');
    const id = await projet(NOTE_METHOD_KEY);
    await passerALaCopie(app, id, 'user.copie');
    const g = await app.call('documents.generate', { projectId: id, templateId: t.id, title: 'Note', fields: { redacteur: 'Camille' } });
    const doc = g.document.item.id;
    const g2 = await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: doc });
    expect(g2.document.currentVersion).toBeGreaterThanOrEqual(1);
    const plan = await app.call('documents.reusePlan', { projectId: id, templateId: t.id, documentId: doc, fromDocumentId: doc });
    expect(plan.mode).toBeDefined();
  });

  it('l’écran de génération liste le modèle d’origine et dit d’où il vient', async () => {
    const t = await modelePublie(app, env.root);
    await copiePubliee(app, { key: NOTE_METHOD_KEY, version: '1.0.0' }, 'user.copie', 'Copie de la méthode');
    const id = await projet(NOTE_METHOD_KEY);
    await passerALaCopie(app, id, 'user.copie');
    const pour = await appel(app, 'documents.listTemplates', { projectId: id });
    expect(pour.map((x: { id: string }) => x.id)).toEqual([t.id]);
    expect(pour[0].inheritedFrom).toEqual({ key: NOTE_METHOD_KEY, name: 'Méthode de test documentaire' });
    // La liste d’une méthode reste celle de sa clé : la copie n’a aucun modèle à elle.
    expect(await app.call('documents.listTemplates', { methodKey: 'user.copie' })).toEqual([]);
    // Un projet resté sur la méthode d’origine voit son modèle, sans « d’origine ».
    const restant = await projet(NOTE_METHOD_KEY, 'Resté');
    const siens = await appel(app, 'documents.listTemplates', { projectId: restant });
    expect(siens).toHaveLength(1);
    expect(siens[0].inheritedFrom).toBeUndefined();
  });

  it('une copie de copie : le modèle de la racine sert encore', async () => {
    const t = await modelePublie(app, env.root);
    await copiePubliee(app, { key: NOTE_METHOD_KEY, version: '1.0.0' }, 'user.fille', 'Fille');
    await copiePubliee(app, { key: 'user.fille', version: '1.0.0' }, 'user.petite_fille', 'Petite-fille');
    const id = await projet(NOTE_METHOD_KEY);
    await passerALaCopie(app, id, 'user.petite_fille');
    const g = await app.call('documents.generate', { projectId: id, templateId: t.id, title: 'Note', fields: { redacteur: 'Camille' } });
    expect(g.document.item.typeKey).toBe('note');
  });
});

describe('SM-19 — sans filiation : le refus d’aujourd’hui', () => {
  it('(2) une méthode sans parenté avec celle du modèle : mêmes mots, aucun document écrit', async () => {
    const t = await modelePublie(app, env.root);
    await app.call('methods.importDefinition', { definition: methodeV2('user.sans_parente') });
    const id = await projet('user.sans_parente');
    const avant = comptes(app);
    await expect(app.call('documents.generate', { projectId: id, templateId: t.id, title: 'Note', fields: {} })).rejects.toMatchObject({ code: 'VALIDATION', message: REFUS_AUTRE_METHODE });
    await expect(app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId: id })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce modèle n’est pas rattaché à la méthode de ce projet.' });
    expect(comptes(app)).toEqual(avant);
    expect((await app.call('documents.list', { projectId: id })).length).toBe(0);
  });

  it('la liste des modèles d’un projet sans parenté est vide', async () => {
    await modelePublie(app, env.root);
    await app.call('methods.importDefinition', { definition: methodeV2('user.sans_parente') });
    const id = await projet('user.sans_parente');
    expect(await appel(app, 'documents.listTemplates', { projectId: id })).toEqual([]);
  });

  it('une copie fille ne sert pas sa méthode d’origine', async () => {
    await copiePubliee(app, { key: NOTE_METHOD_KEY, version: '1.0.0' }, 'user.fille', 'Fille');
    const modeleFille = await modelePublie(app, env.root, { name: 'Note de lancement', methodKey: 'user.fille', file: 'fille.docx' });
    const id = await projet(NOTE_METHOD_KEY);
    await expect(app.call('documents.generate', { projectId: id, templateId: modeleFille.id, title: 'Note', fields: {} })).rejects.toMatchObject({ code: 'VALIDATION', message: REFUS_AUTRE_METHODE });
  });
});
