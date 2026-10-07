/**
 * Précision d'accès L-18 (2) : `documents.exportPlanningPdf` et `documents.exportProjectXml` comme `documents.exportPdf`
 * (lecture du projet de la pièce) : un lecteur du projet exporte ; un compte sans accès au projet est refusé.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

describe('L-18 : exports d’un planning, lecture du projet', () => {
  it('même précision que `exportPdf` ; libellé de `exportView`', () => {
    const pdf = ACCESS_RULES.get('documents.exportPdf')!;
    for (const m of ['documents.exportPlanningPdf', 'documents.exportProjectXml']) {
      const r = ACCESS_RULES.get(m)!;
      expect([r.status, r.nature, r.group, r.target], m).toEqual([pdf.status, pdf.nature, pdf.group, pdf.target]);
    }
    expect(ACCESS_RULES.get('documents.exportView')!.label).toBe('Exporter une vue en classeur ou en PDF');
  });

  it('équipe : un lecteur du projet exporte en XML de projet ; un compte sans accès est refusé, rien d’écrit', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
    const documentId = (await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'planning.mpx'), title: 'Planning' })).item.id;
    const owner = await app.call('access.enableTeam', { confirm: true });
    const lecture = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }] });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    await app.call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'project', projectId } });
    const tiers = await app.call('access.createAccount', { name: 'Tiers' });
    await app.call('access.selectAccount', { accountId: lecteur.id });
    const xml = join(env.root, 'lecteur.xml');
    expect(await app.call('documents.exportProjectXml', { documentId, targetPath: xml })).toMatchObject({ path: xml, tasks: 2 });
    await app.call('access.selectAccount', { accountId: tiers.id });
    const refused = join(env.root, 'tiers.xml');
    await expect(app.call('documents.exportProjectXml', { documentId, targetPath: refused })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('documents.exportPlanningPdf', { documentId, targetPath: join(env.root, 'tiers.pdf') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(refused)).toBe(false);
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
  });
});
