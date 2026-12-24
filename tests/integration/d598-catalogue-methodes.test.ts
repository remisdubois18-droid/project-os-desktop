/** D-598 par l'API réelle : méthode tirée d'un projet, passage à une version nouvelle, fiche écrite dans un fichier. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { methodFromProject } from '../../src/core/studio/from-project';
import { methodUses, latestPublished, moveObstacles } from '../../src/core/studio/method-projects';
import { starterItems, starterRequest } from '../../src/core/studio/starter-items';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeIncident() });
});
afterEach(() => env.cleanup());

const project = (name: string) => app.call('projects.create', { name, methodKey: 'essai.incidents' });

describe('méthode tirée d’un projet', () => {
  it('brouillon écrit d’un coup, publié, puis un projet reçoit les éléments', async () => {
    const p = await project('Accueil');
    await app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'Écran noir', fields: { domaine: 'materiel', cause: 'panne', clos_par: 'Dana' } });
    const [detail, items] = await Promise.all([app.call('projects.get', { id: p.id }), app.call('items.list', { projectId: p.id })]);
    const r = methodFromProject(detail.method.definition, items, { typeKeys: ['incident'], withValues: true });
    const draft = await app.call('methods.createDraft', { from: { key: detail.method.key, version: detail.method.version }, key: 'user.accueil', version: '1.0.0', name: 'Accueil type', definition: r.definition });
    expect(draft).toMatchObject({ status: 'draft', name: 'Accueil type', derivedFromKey: 'essai.incidents' });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const next = await app.call('projects.create', { name: 'Suivant', methodKey: 'user.accueil' });
    const def = (await app.call('projects.get', { id: next.id })).method.definition;
    const request = starterRequest(def, starterItems(def)[0]!, next.id);
    const made = await app.call('items.create', request.params as never);
    expect(made).toMatchObject({ title: 'Écran noir', fields: { domaine: 'materiel', cause: 'panne' } });
    // Le projet de départ n'a pas changé.
    expect((await app.call('projects.get', { id: p.id })).project.rev).toBe(detail.project.rev);
  });
});

describe('projets d’une méthode', () => {
  it('un projet sans choix à faire passe, l’autre dit pourquoi il s’examine', async () => {
    const simple = await project('Sans incident');
    const busy = await project('Avec incident');
    await app.call('items.create', { projectId: busy.id, typeKey: 'incident', title: 'Lenteur', fields: { avis: 3 } });
    const v2 = methodeIncident();
    v2.version = '1.1.0';
    v2.objectTypes[0]!.fields = v2.objectTypes[0]!.fields.filter((f) => f.key !== 'avis');
    await app.call('methods.importDefinition', { definition: v2 });
    const uses = async () => methodUses(await app.call('projects.list', {}), 'essai.incidents', latestPublished(await app.call('methods.list', {}), 'essai.incidents'));
    expect((await uses()).map((u) => [u.project.name, u.newer])).toEqual([['Avec incident', '1.1.0'], ['Sans incident', '1.1.0']]);
    expect(moveObstacles(await app.call('projects.migrationPlan', { id: busy.id, toVersion: '1.1.0' }))).toEqual(['1 valeur serait retirée']);
    expect(moveObstacles(await app.call('projects.migrationPlan', { id: simple.id, toVersion: '1.1.0' }))).toEqual([]);
    await app.call('projects.migrate', { id: simple.id, rev: simple.rev, toVersion: '1.1.0' });
    expect((await uses()).map((u) => [u.project.name, u.newer])).toEqual([['Avec incident', '1.1.0'], ['Sans incident', null]]);
  });
});

describe('fiche de la méthode', () => {
  it('PDF et classeur écrits, remplacement seulement confirmé', async () => {
    const at = (format: 'pdf' | 'xlsx', overwrite = false) => app.call('documents.exportMethod', { key: 'essai.incidents', version: '1.0.0', format, targetPath: join(env.root, `fiche.${format}`), overwrite });
    const pdf = await at('pdf');
    expect(pdf).toMatchObject({ format: 'pdf', replaced: false, truncated: 0 });
    expect(printer.calls[0]!.html).toContain('Incidents : statuts');
    const xlsx = await at('xlsx');
    expect(existsSync(xlsx.path)).toBe(true);
    await expect(at('pdf')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await at('pdf', true)).toMatchObject({ replaced: true });
  });
  it('version inconnue : rien n’est écrit', async () => {
    const targetPath = join(env.root, 'absente.pdf');
    await expect(app.call('documents.exportMethod', { key: 'essai.incidents', version: '9.9.9', format: 'pdf', targetPath })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(targetPath)).toBe(false);
  });
});
