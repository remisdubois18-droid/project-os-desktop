/**
 * F1A étape 6 (c) (UC-37) — résumé d'événement. Après la réception d'un fichier de projet : l'événement de réception apparaît
 * dans l'historique et le portefeuille avec son libellé français ; le sujet du Journal et de son export CSV n'est pas
 * l'identifiant brut du projet ; ni le Journal ni l'export anonymisé ne montrent un nom d'espace ou de personne tiré de `data`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { signerOf, hostileKit, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

let kit: Kit;
let env: TestEnv;
let b: BackendApp;
let P: string;
const PW = 'mot-de-passe-de-test';

beforeAll(async () => {
  kit = await hostileKit();
  env = kit.env;
  b = kit.b;
  P = kit.seed.projectId;
  const sha = (await call(b, 'projectfile.inspect', { filePath: kit.goodPath })).bodySha256;
  await call(b, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: sha, signerFingerprint: await signerOf(b, kit.goodPath) } });
}, 180_000);
afterAll(() => env?.cleanup());

const lastActivity = async () => (await call(b, 'portfolio.overview', { today: '2026-10-29' })).rows.find((r: any) => r.projectId === P)?.lastActivity;
const history = () => call(b, 'history.list', { projectId: P, limit: 500 });

describe('F1A — résumé de l’événement de réception', () => {
  it('la réception est visible avec son libellé français, dans le portefeuille et dans l’historique', async () => {
    expect(await lastActivity()).toMatchObject({ summary: 'Fichier du projet repris dans cet Espace de travail.', actorName: 'Marie' });
    const rec = (await history()).find((e: any) => e.entityKind === 'project_file');
    expect(rec).toMatchObject({ action: 'received', actorName: 'Marie' });
    expect(rec.data.summary).toBe('Fichier du projet repris dans cet Espace de travail.');
  });
});

describe('F1A — Journal et exports', () => {
  it('le sujet du Journal est le résumé français, jamais l’identifiant brut du projet ; le genre est libellé', async () => {
    const page = await call(b, 'backup.auditQuery', { projectId: P, limit: 200 });
    const row = page.events.find((r: any) => r.entityKind === 'project_file');
    expect(row).toBeTruthy();
    expect(row.subject).toBe('Fichier du projet repris dans cet Espace de travail.');
    expect(row.subject).not.toBe(P);
    expect(row.entityKind).toBe('project_file');
  });

  it('le CSV du Journal : genre et action libellés, élément = résumé ; aucun nom d’espace ni de personne tiré de `data`', async () => {
    const dest = join(env.root, 'journal.csv');
    await call(b, 'backup.auditExportCsv', { destination: dest, password: PW, projectId: P });
    const text = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const line = text.split(/\r\n/).find((l) => l.includes('received'))!;
    expect(line).toBeTruthy();
    expect(line).toContain('Fichier du projet');
    expect(line).toContain('Fichier du projet reçu');
    expect(line).toContain('Fichier du projet repris dans cet Espace de travail.');
    // Colonnes Genre, Type d'objet, Élément, Action : le sujet est le résumé, l'identifiant brut n'est que dans sa colonne.
    expect(line).toContain(';Fichier du projet;;Fichier du projet repris dans cet Espace de travail.;Fichier du projet reçu;');
    expect(line).not.toContain('Espace de Paul');
    const data = (await call(b, 'backup.auditQuery', { projectId: P, limit: 200 })).events.find((r: any) => r.entityKind === 'project_file');
    expect(JSON.stringify(data)).not.toContain('Espace de Paul');
  });

  it('l’export anonymisé ne montre aucun nom d’espace tiré de `data`', async () => {
    const dest = join(env.root, 'export.json');
    await call(b, 'backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Espace de Paul');
    expect(text).toContain('Fichier du projet repris dans cet Espace de travail.');
  });
});
