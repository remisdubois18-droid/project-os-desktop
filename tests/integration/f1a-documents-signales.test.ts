/**
 * F1A étape 6 (a) (UC-25, UC-27, UC-42 partiel) — les documents et les pièces ne voyagent pas : ils sont inventoriés et
 * signalés, jamais perdus en silence, jamais joints. Un Dossier des documents partagé (même dossier chez l'auteur et chez le
 * receveur) : « dossier partagé » et « retrouvé » ; sans lui : avertissement « ne sont que sur ce poste » avec les noms, et
 * « introuvable » chez le receveur, dont les documents s'affichent « manquant » sans erreur ; dossier injoignable : jamais
 * « introuvable » ; aucun fichier créé ni supprimé.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { poste, testEnv, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let env: TestEnv;
afterEach(() => env?.cleanup());

const tree = (dir: string): string[] => (readdirSync(dir, { recursive: true, withFileTypes: false }) as string[]).map(String).filter((f) => !/\.(sqlite|db)(-journal|-wal|-shm)?$/.test(f) && !f.startsWith('.')).sort();

async function world(opts: { sharedForAuthor: boolean }) {
  env = testEnv();
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const pa = await poste(env, 'Paul');
  const pb = await poste(env, 'Marie');
  // Réglé avant tout document : le dossier est vide, l'auteur et le receveur partagent le même.
  await call(pb.app, 'documents.setFolder', { folderPath: shared });
  if (opts.sharedForAuthor) await call(pa.app, 'documents.setFolder', { folderPath: shared });
  const project = await call(pa.app, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'exemple.demenagement' });
  const src = join(env.root, 'sources');
  mkdirSync(src);
  writeFileSync(join(src, 'plan.txt'), 'Plan du camion\n');
  writeFileSync(join(src, 'plan2.txt'), 'Plan du camion, version deux\n');
  writeFileSync(join(src, 'cartons.txt'), 'cartons\n');
  const doc = await call(pa.app, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: join(src, 'plan.txt'), title: 'Plan du camion' });
  const docId = doc.item.id as string;
  await call(pa.app, 'documents.importVersion', { documentId: docId, sourcePath: join(src, 'plan2.txt') });
  const meeting = (await call(pa.app, 'meetings.schedule', { projectId: project.id, title: 'Point', date: '2026-11-03' })).meeting.id as string;
  await call(pa.app, 'meetings.addAttachment', { meetingId: meeting, sourcePath: join(src, 'cartons.txt') });
  const card = (await call(pa.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Cartons' })).id as string;
  await call(pa.app, 'cardfile.add', { itemId: card, sourcePath: join(src, 'cartons.txt') });
  const file = join(env.root, 'projet.posprojet');
  const built = await call(pa.app, 'projectfile.build', { projectId: project.id, filePath: file, plain: true });
  return { a: pa.app, b: pb.app, dirA: pa.directory, dirB: pb.directory, shared, project, docId, file, built };
}

describe('F1A — documents et pièces signalés', () => {
  it('Dossier des documents partagé chez les deux : « dossier partagé » à l’origine, « retrouvé » chez le receveur ; pièces de réunion et de carte seulement sur le poste', async () => {
    const w = await world({ sharedForAuthor: true });
    const insp = await call(w.b, 'projectfile.inspect', { filePath: w.file });
    const versions = insp.files.filter((f: any) => f.table === 'document_versions');
    expect(versions).toHaveLength(2);
    expect(versions.every((f: any) => f.location === 'shared' && f.presentAtOrigin === 'found' && f.state === 'found')).toBe(true);
    const local = insp.files.filter((f: any) => f.table !== 'document_versions');
    expect(local.map((f: any) => f.table).sort()).toEqual(['card_files', 'meeting_attachments']);
    expect(local.every((f: any) => f.location === 'workspace' && f.state === 'missing')).toBe(true);
    // F2 (constat 9) : une pièce de réunion ou de carte ne se range pas dans le Dossier des documents : phrase « pièces jointes », aucun conseil impossible.
    expect(w.built.warnings.join(' ')).toMatch(/2 pièces jointes restent sur ce poste \([^)]*cartons\.txt[^)]*\) : elles ne voyagent pas avec le projet/);
    expect(w.built.warnings.join(' ')).not.toMatch(/rangez/);
    // Appliqué : les documents du receveur s'ouvrent depuis le dossier partagé.
    await call(w.b, 'projectfile.apply', { filePath: w.file, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const doc = await call(w.b, 'documents.get', { documentId: w.docId });
    expect(doc.currentVersion).toBe(2);
    expect(doc.workingCopy).not.toBe('missing');
  });

  it('documents dans l’espace de l’auteur : avertissement avec les noms ; « introuvable » chez le receveur, documents « manquants » sans erreur', async () => {
    const w = await world({ sharedForAuthor: false });
    // F2 (constat 9) : deux phrases distinctes ; seul le conseil sur les documents est réalisable.
    expect(w.built.warnings.join(' ')).toMatch(/1 document n’est que sur ce poste \(dans l’Espace de travail : DOC-1 Plan du camion\) : .*ne le retrouvera pas ; rangez-le dans le Dossier des documents partagé/);
    expect(w.built.warnings.join(' ')).toMatch(/2 pièces jointes restent sur ce poste/);
    const insp = await call(w.b, 'projectfile.inspect', { filePath: w.file });
    expect(insp.files.map((f: any) => f.state)).toEqual(['missing', 'missing', 'missing', 'missing']);
    expect(insp.files.filter((f: any) => f.table === 'document_versions').every((f: any) => f.location === 'workspace')).toBe(true);
    expect(insp.warnings.join(' ')).toMatch(/4 fichiers du projet ne sont pas retrouvés sur ce poste/);
    await call(w.b, 'projectfile.apply', { filePath: w.file, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const doc = await call(w.b, 'documents.get', { documentId: w.docId });
    expect(doc.workingCopy).toBe('missing'); // « manquant », pas une erreur
    expect((await call(w.b, 'documents.list', { projectId: w.project.id })).length).toBe(1);
    // Rouvert sans erreur d'intégrité alors que les fichiers manquent : un Dossier des documents est réglé.
    await call(w.b, 'workspace.close');
    await call(w.b, 'workspace.open', { directory: w.dirB });
    expect((await call(w.b, 'projects.get', { id: w.project.id })).project.name).toBe('Déménagement');
  });

  it('document ajouté avant le choix du dossier partagé : gardé par l’application et présent dans le dossier, aucun avertissement ; retiré du dossier, l’avertissement revient', async () => {
    const w = await world({ sharedForAuthor: false });
    await call(w.a, 'documents.setFolder', { folderPath: w.shared });
    const again = await call(w.a, 'projectfile.build', { projectId: w.project.id, filePath: join(env.root, 'apres.posprojet'), plain: true });
    expect(again.warnings.join(' ')).not.toMatch(/rangez/);
    const insp = await call(w.b, 'projectfile.inspect', { filePath: join(env.root, 'apres.posprojet') });
    const versions = insp.files.filter((f: any) => f.table === 'document_versions');
    expect(versions.map((f: any) => [f.location, f.state])).toEqual([['shared', 'found'], ['shared', 'found']]);
    for (const name of readdirSync(w.shared)) rmSync(join(w.shared, name), { recursive: true });
    const without = await call(w.a, 'projectfile.build', { projectId: w.project.id, filePath: join(env.root, 'sans.posprojet'), plain: true });
    expect(without.warnings.join(' ')).toMatch(/1 document n’est que sur ce poste/);
  });

  it('Dossier des documents du receveur injoignable : « dossier injoignable », jamais « introuvable »', async () => {
    const w = await world({ sharedForAuthor: true });
    rmSync(w.shared, { recursive: true, force: true });
    const insp = await call(w.b, 'projectfile.inspect', { filePath: w.file });
    const versions = insp.files.filter((f: any) => f.table === 'document_versions');
    expect(versions.map((f: any) => f.state)).toEqual(['unreachable', 'unreachable']);
    expect(insp.files.filter((f: any) => f.table !== 'document_versions').every((f: any) => f.state === 'missing')).toBe(true);
  });

  it('aucun fichier n’est créé ni supprimé : espaces et dossier partagé identiques avant et après fabrication, aperçu et application', async () => {
    const w = await world({ sharedForAuthor: true });
    const before = { a: tree(w.dirA), b: tree(w.dirB), shared: tree(w.shared) };
    await call(w.a, 'projectfile.build', { projectId: w.project.id, filePath: join(env.root, 'second.posprojet'), plain: true });
    const insp = await call(w.b, 'projectfile.inspect', { filePath: w.file });
    expect({ a: tree(w.dirA), b: tree(w.dirB), shared: tree(w.shared) }).toEqual(before);
    await call(w.b, 'projectfile.apply', { filePath: w.file, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect({ a: tree(w.dirA), b: tree(w.dirB), shared: tree(w.shared) }).toEqual(before);
    expect(readdirSync(env.root).filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
  });
});
