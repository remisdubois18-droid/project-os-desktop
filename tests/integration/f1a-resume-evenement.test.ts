/**
 * F1A étape 6 (c) (UC-37 ; leçon 1 de l'audit 47) — résumé d'événement. L'espace du receveur passe en équipe après la
 * réception : un compte à lecture partielle ne lit aucun texte de l'événement de réception ni d'un événement repris qui porte
 * sur une carte qu'il ne lit pas ; un compte qui lit le projet entier voit la réception avec son libellé français ; le sujet
 * du Journal et de son export CSV n'est pas l'identifiant brut du projet ; ni le Journal ni l'export anonymisé ne montrent un
 * nom d'espace ou de personne tiré de `data`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { signerOf, hostileKit, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readType = (typeKey: string, projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, projectId } });
const readHistory = (projectId: string): AccessPermission => ({ grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId } });
const readCard = (projectId: string): AccessPermission => ({ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId } });

let kit: Kit;
let env: TestEnv;
let b: BackendApp;
let P: string;
let owner: { id: string };
let tia: { id: string };
let lou: { id: string };
const PW = 'mot-de-passe-de-test';

beforeAll(async () => {
  kit = await hostileKit();
  env = kit.env;
  b = kit.b;
  P = kit.seed.projectId;
  const sha = (await call(b, 'projectfile.inspect', { filePath: kit.goodPath })).bodySha256;
  await call(b, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: sha, signerFingerprint: await signerOf(b, kit.goodPath) } });
  owner = (await call(b, 'access.enableTeam', { confirm: true })).currentAccount;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await call(b, 'access.selectAccount', { accountId: owner.id });
    const acc = await call(b, 'access.createAccount', { name });
    const role = await call(b, 'access.createRole', { name: `Rôle de ${name}`, permissions });
    await call(b, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc as { id: string };
  };
  tia = await member('Tia', [group('portfolio'), readHistory(P), readType('action', P), readCard(P)]);
  lou = await member('Lou', [group('portfolio'), group('projects'), readProject(P), readHistory(P)]);
}, 180_000);
afterAll(() => env?.cleanup());

const asAccount = (id: string) => call(b, 'access.selectAccount', { accountId: id });
const lastActivity = async () => (await call(b, 'portfolio.overview', { today: '2026-10-29' })).rows.find((r: any) => r.projectId === P)?.lastActivity;
const history = () => call(b, 'history.list', { projectId: P, limit: 500 });

describe('F1A — résumé de l’événement de réception, après passage en équipe', () => {
  it('un compte à lecture partielle ne lit aucun texte de la réception, ni dans le portefeuille ni dans l’historique', async () => {
    await asAccount(tia.id);
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à Tia l'événement de réception (`project_file`, de Marie) ; la dernière
    // activité est le dernier événement qu'il lui garde (de Paul), résumé par le libellé neutre de son action.
    const activity = await lastActivity();
    expect(activity).toMatchObject({ summary: 'Création', actorName: 'Paul' });
    expect(JSON.stringify(activity)).not.toContain('Fichier du projet repris');
    const h = await history();
    expect(h.some((e: any) => e.entityKind === 'project_file')).toBe(false);
    expect(JSON.stringify(h)).not.toContain('Fichier du projet repris');
  });

  it('il ne lit pas non plus un événement repris qui porte sur une carte qu’il ne lit pas (la décision)', async () => {
    await asAccount(tia.id);
    const h = await history();
    expect(JSON.stringify(h)).not.toContain('Choisir le déménageur');
    expect(h.every((e: any) => e.entityKind !== 'item' || e.entityId !== kit.seed.items.decision)).toBe(true);
    // Une action qu'il lit reste visible, avec son auteur d'origine.
    expect(h.some((e: any) => e.entityId === kit.seed.items.a1 && e.actorName === 'Paul')).toBe(true);
  });

  it('un compte qui lit le projet entier, et le propriétaire, voient la réception avec son libellé français', async () => {
    for (const id of [lou.id, owner.id]) {
      await asAccount(id);
      expect(await lastActivity()).toMatchObject({ summary: 'Fichier du projet repris dans cet espace.', actorName: 'Marie' });
      const rec = (await history()).find((e: any) => e.entityKind === 'project_file');
      expect(rec).toMatchObject({ action: 'received', actorName: 'Marie' });
      expect(rec.data.summary).toBe('Fichier du projet repris dans cet espace.');
    }
  });
});

describe('F1A — Journal et exports', () => {
  it('le sujet du Journal est le résumé français, jamais l’identifiant brut du projet ; le genre est libellé', async () => {
    await asAccount(owner.id);
    const page = await call(b, 'backup.auditQuery', { projectId: P, limit: 200 });
    const row = page.events.find((r: any) => r.entityKind === 'project_file');
    expect(row).toBeTruthy();
    expect(row.subject).toBe('Fichier du projet repris dans cet espace.');
    expect(row.subject).not.toBe(P);
    expect(row.entityKind).toBe('project_file');
  });

  it('le CSV du Journal : genre et action libellés, élément = résumé ; aucun nom d’espace ni de personne tiré de `data`', async () => {
    await asAccount(owner.id);
    const dest = join(env.root, 'journal.csv');
    await call(b, 'backup.auditExportCsv', { destination: dest, password: PW, projectId: P });
    const text = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const line = text.split(/\r\n/).find((l) => l.includes('received'))!;
    expect(line).toBeTruthy();
    expect(line).toContain('Fichier du projet');
    expect(line).toContain('Fichier du projet reçu');
    expect(line).toContain('Fichier du projet repris dans cet espace.');
    // Colonnes Genre, Type d'objet, Élément, Action : le sujet est le résumé, l'identifiant brut n'est que dans sa colonne.
    expect(line).toContain(';Fichier du projet;;Fichier du projet repris dans cet espace.;Fichier du projet reçu;');
    expect(line).not.toContain('Espace de Paul');
    const data = (await call(b, 'backup.auditQuery', { projectId: P, limit: 200 })).events.find((r: any) => r.entityKind === 'project_file');
    expect(JSON.stringify(data)).not.toContain('Espace de Paul');
  });

  it('l’export anonymisé ne montre aucun nom d’espace tiré de `data`', async () => {
    await asAccount(owner.id);
    const dest = join(env.root, 'export.json');
    await call(b, 'backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Espace de Paul');
    expect(text).toContain('Fichier du projet repris dans cet espace.');
  });
});
