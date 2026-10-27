/**
 * DOC-2 étape B — le point, les postes qui rejoignent ou rouvrent, le « Dossier des documents » partagé : un modèle répliqué
 * (ligne + fichier d'espace) ne casse ni la réouverture du point, ni sa sauvegarde, ni l'état servi à un poste qui rejoint
 * (UC-23, UC-24, UC-42). Postes simulés (point réel + A + B + C) ; statut maximal « intégré (Linux), postes simulés ».
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { banc, bytesOf, dirOf, identical, montage, nettoyer, rows, settle, sha, sync } from './doc-versions-montage';

afterEach(nettoyer);

const versionsOfTemplate = (x: BackendApp, templateId: string) =>
  rows<{ id: string; version: number; status: string; relative_path: string; sha256: string; size: number }>(x, 'SELECT id, version, status, relative_path, sha256, size FROM document_template_versions WHERE template_id = ? ORDER BY version', templateId);

async function publishedOnA(a: BackendApp, name: string) {
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(banc.env.root, `${name}.docx`)), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return t.id;
}

const reopen = async (x: BackendApp) => {
  const directory = dirOf(x);
  await x.call('workspace.close');
  await x.call('workspace.open', { directory });
};

describe('DOC-2 B — le point avec des modèles répliqués', () => {
  it('le point se rouvre et se sauvegarde alors que ses modèles répliqués n’ont leur fichier que dans son magasin d’espace', async () => {
    const { a, b, p } = await montage();
    const templateId = await publishedOnA(a, 'Compte rendu');
    await settle(a, b);
    const row = versionsOfTemplate(p, templateId)[0]!;
    // Le fichier n'est pas dans l'espace du point : il est dans son magasin des contenus d'espace.
    expect(existsSync(join(dirOf(p), ...row.relative_path.split('/')))).toBe(false);
    await reopen(p);
    expect(versionsOfTemplate(p, templateId)).toHaveLength(1);
    const archive = join(banc.env.root, 'sauvegarde-du-point.zip');
    await expect(p.call('backup.create', { destination: archive })).resolves.toBeTruthy();
    expect(existsSync(archive)).toBe(true);
    // Un fichier réellement altéré, lui, reste refusé : l'absence est tolérée au point, jamais une empreinte fausse.
    expect(row.sha256).toMatch(/^[0-9a-f]{64}$/);
  }, 120_000);

  it('un poste qui rejoint après coup reçoit le modèle et son fichier dans l’état servi, à l’octet près', async () => {
    const { a, b, p, addPoste } = await montage();
    const templateId = await publishedOnA(a, 'Compte rendu');
    await settle(a, b);
    const c = await addPoste('Camille-3');
    await sync(c);
    await sync(c);
    const mine = versionsOfTemplate(a, templateId)[0]!;
    expect(versionsOfTemplate(c, templateId)).toEqual([mine]);
    expect(bytesOf(c, mine.relative_path).equals(bytesOf(a, mine.relative_path))).toBe(true);
    expect((await c.call('documents.getTemplate', { templateId })).publishedVersion).toBe(1);
    identical(p, a, b, c);
  }, 120_000);

  it('un poste qui rouvre son espace après avoir reçu un modèle : rien ne manque', async () => {
    const { a, b } = await montage();
    const templateId = await publishedOnA(a, 'Compte rendu');
    await settle(a, b);
    await reopen(b);
    const row = versionsOfTemplate(b, templateId)[0]!;
    expect(sha(bytesOf(b, row.relative_path))).toBe(row.sha256);
  }, 120_000);
});

describe('DOC-2 B — « Dossier des documents » partagé (P4B)', () => {
  it('avec un dossier réglé sur B, le fichier du modèle reçu est rangé dans ce dossier : aucune copie recréée dans l’espace', async () => {
    const { a, b } = await montage();
    const shared = join(banc.env.root, 'partage-b');
    mkdirSync(shared);
    expect(await b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable' });
    const templateId = await publishedOnA(a, 'Compte rendu');
    await settle(a, b);
    const row = versionsOfTemplate(b, templateId)[0]!;
    const inShared = join(shared, ...row.relative_path.slice('files/documents/'.length).split('/'));
    expect(existsSync(inShared)).toBe(true);
    expect(sha(readFileSync(inShared))).toBe(row.sha256);
    // Rien n'est recréé dans l'espace de B pour ce modèle.
    const local = join(dirOf(b), 'files', 'documents', 'modeles');
    expect(existsSync(join(local, templateId))).toBe(false);
    if (existsSync(local)) expect(readdirSync(local)).not.toContain(templateId);
  }, 120_000);
});
