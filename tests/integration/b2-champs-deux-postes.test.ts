/**
 * B2 (UC-25, UC-42) — deux postes sur un point réel : un document généré avec les valeurs de ses champs arrive sur B
 * avec les mêmes valeurs, la même référence et un fichier identique à l'octet. Montage commun `doc-versions-montage.ts`
 * (importé en lecture). Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY, writeChampsDocx } from '../fixtures/modeles-champs/method';
import { testEnv } from '../helpers/backend';
import { app, banc, BOOT, bytesOf, identical, nettoyer, rows, settle, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

/**
 * Montage du chantier : même séquence que `montage()` de `doc-versions-montage.ts` (point réel, poste A inscrit, poste B joint),
 * mais la méthode à champs obligatoires, le projet et le modèle existent **avant** l'activation de l'équipe, comme dans
 * `documents-replication-deux-postes.test.ts` (ce qui est créé après n'est pas versé à l'état initial du point).
 */
async function montageChamps() {
  banc.env = testEnv();
  banc.contexts.clear();
  const env = banc.env;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: champsMethod() });
  const projectId = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeChampsDocx(join(env.root, 'Note champs.docx')), name: 'Note champs', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: CHAMPS_BINDINGS });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  banc.authority = new PointAuthority(p, pointDir);
  banc.server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: banc.authority });
  await new Promise<void>((r) => banc.server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(banc.server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, p, projectId, templateId: t.id };
}

describe('B2 étape 1 — document généré avec ses champs, sur deux postes', () => {
  it('mêmes valeurs, même référence, fichier identique à l’octet ; trois espaces identiques', async () => {
    const { a, b, p, projectId, templateId } = await montageChamps();
    const fields = { nature: 'decision', confidentiel: false, montant: 0, echeance: '2026-12-01', redacteur: 'Camille' };
    const g = await a.call('documents.generate', { projectId, templateId, title: 'Décision', fields });
    await settle(a, b);
    const id = g.document.item.id;
    const itemA = rows<{ ref: string; fields: string }>(a as BackendApp, 'SELECT ref, fields FROM items WHERE id = ?', id);
    const itemB = rows<{ ref: string; fields: string }>(b as BackendApp, 'SELECT ref, fields FROM items WHERE id = ?', id);
    expect(itemB).toEqual(itemA);
    expect(JSON.parse(itemB[0]!.fields)).toMatchObject(fields);
    const va = versionsOf(a, id);
    const vb = versionsOf(b, id);
    expect(vb).toEqual(va);
    expect(bytesOf(b, vb[0]!.relative_path)).toEqual(bytesOf(a, va[0]!.relative_path));
    identical(p, a, b);
  });
});
