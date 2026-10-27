/**
 * DOC-1b-réduit, point 1 — droit retiré entre le geste et l'envoi, document archivé ou supprimé au point pendant que le poste
 * est hors ligne, projet clôturé : le point refuse proprement, l'auteur ne perd ni son fichier ni sa version, le message est
 * clair (UC-42, UC-27, UC-25). Postes simulés (point + A + poste de Lou).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { app, BOOT, banc, bytesOf, dirOf, filesWithDigest, generated, montage, nettoyer, rows, settle, sha, sync, variant, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

const READ_ALL: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }];
const WRITE_NOTE: AccessPermission[] = [{ grant: { kind: 'capability', method: 'documents.importVersion' }, scope: { kind: 'type', typeKey: 'note' } }];

/** Poste de Lou : lecture du projet Alpha et le droit d'enregistrer une version de note ; `assignmentId` pour le lui retirer. */
async function avecLou() {
  const m = await montage();
  const lou = await m.a.call('access.createAccount', { name: 'Lou' });
  const lecture = await m.a.call('access.createRole', { name: 'Lecture', permissions: READ_ALL });
  const ecriture = await m.a.call('access.createRole', { name: 'Écriture note', permissions: WRITE_NOTE });
  await m.a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: m.projectId } });
  const writing = await m.a.call('access.assign', { accountId: lou.id, roleId: ecriture.id, scope: { kind: 'project', projectId: m.projectId } });
  await sync(m.a);
  const tokenLou = (await m.a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const l: BackendApp = app('Lou');
  await l.call('sync.join', { url: m.url, profile: 'poste', token: tokenLou, directory: join(banc.env.root, 'espaces', 'Lou') });
  await l.call('access.selectAccount', { accountId: lou.id });
  return { ...m, l, writingId: writing.id, louId: lou.id };
}

describe('DOC-1b — droit retiré entre le geste et l’envoi (point 1)', () => {
  it('Lou enregistre une version, son droit d’écriture est retiré avant l’envoi : refus clair, son fichier et sa version restent chez lui', async () => {
    const { a, l, projectId, templateId, writingId, louId } = await avecLou();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, l);
    const mine = variant('Lou-V2.docx', 'Version de Lou');
    const digest = sha(readFileSync(mine));
    await l.call('documents.importVersion', { documentId, sourcePath: mine, note: 'Lou' });
    // Le droit est retiré (et connu du point) avant que le poste de Lou ne soit en ligne.
    await a.call('access.unassign', { id: writingId });
    await sync(a);
    const r = await l.call('sync.syncNow');
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    // Le point ne reçoit pas le fichier d'un compte qui n'écrit plus dans ce projet : l'écriture reste à envoyer (retenue,
    // jamais perdue), et le cycle le dit en français clair.
    expect((r as { message: string }).message).toContain('le compte « Lou » n’écrit pas dans ce projet au point');
    const journal = await l.call('sync.journal');
    expect(journal.entries.filter((e) => e.method === 'documents.recordVersion').map((e) => e.state)).toEqual(['pending']);
    // Le point n'a rien accepté ; Lou ne perd pas son travail : le fichier existe encore dans son espace.
    await sync(a, l);
    expect(versionsOf(a, documentId).map((v) => v.version)).toEqual([1]);
    expect(filesWithDigest(dirOf(l), digest).length).toBeGreaterThan(0);
    const detail = await l.call('documents.get', { documentId });
    expect(detail.versions.map((v) => v.version)).toEqual([1, 2]);
    // Le droit rendu : la même écriture part, sans rien refaire, et le point l'accepte.
    const ecriture = (await a.call('access.roles')).find((x) => x.name === 'Écriture note')!;
    await a.call('access.assign', { accountId: louId, roleId: ecriture.id, scope: { kind: 'project', projectId } });
    await settle(a, l);
    expect(versionsOf(a, documentId).map((v) => `${v.version}:${v.created_by}`)).toEqual(['1:Camille', '2:Lou']);
    expect(bytesOf(a, versionsOf(a, documentId)[1]!.relative_path)).toEqual(readFileSync(mine));
  });
});

describe('DOC-1b — document archivé, supprimé ou projet clôturé pendant que le poste est hors ligne (point 1)', () => {
  it('archivé au point : la version de B est refusée (« archivé »), le fichier de B est conservé', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.setArchived', { documentId, archived: true });
    await sync(a);
    const mine = variant('B-V2.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await b.call('sync.syncNow');
    const refused = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion' && e.state === 'refused');
    expect((refused as { error: { message: string } }).error.message).toContain('archivé');
    await settle(a, b);
    expect(filesWithDigest(dirOf(b), sha(readFileSync(mine))).length).toBeGreaterThan(0);
    // Après convergence, B garde son travail visible (version cédée ou copie de travail), le point n'a toujours qu'une version.
    expect(versionsOf(a, documentId)).toHaveLength(1);
  });

  it('supprimé au point : la version de B est refusée (« supprimé ») et le fichier de B est conservé', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('items.delete', { id: documentId, rev: (await a.call('items.get', { id: documentId })).rev });
    await sync(a);
    const mine = variant('B-V2.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await b.call('sync.syncNow');
    const refused = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion' && e.state === 'refused');
    expect(refused, 'refusée').toBeTruthy();
    expect((refused as { error: { message: string } }).error.message).toMatch(/supprimé|archivé/);
    await settle(a, b);
    expect(filesWithDigest(dirOf(b), sha(readFileSync(mine))).length).toBeGreaterThan(0);
  });

  it('projet clôturé au point : la version de B est refusée (« clôturé »), le fichier de B est conservé', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('projects.close', { id: projectId, rev: (await a.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    await sync(a);
    const mine = variant('B-V2.docx', 'Version de B');
    // Le poste B n'a pas encore reçu la clôture : son geste est permis localement.
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await b.call('sync.syncNow');
    const refused = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion' && e.state === 'refused');
    expect(refused, 'refusée').toBeTruthy();
    expect((refused as { error: { message: string } }).error.message).toContain('clôturé');
    await settle(a, b);
    expect(filesWithDigest(dirOf(b), sha(readFileSync(mine))).length).toBeGreaterThan(0);
  });
});
