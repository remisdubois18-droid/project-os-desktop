/**
 * COORD-FUITES-D268, relance 2, point D7 (UC-08 ; règle des fuites de D-267) contre le vrai serveur — le refus « fichier source »
 * d'une méthode qui copie ou lit un fichier choisi (`check`, paramètres `sources`) ne dit plus si l'élément du chemin existe :
 * une seule réponse (code, message, détails) pour un fichier d'un élément existant non lu (projet listé, projet non listé),
 * d'un identifiant inexistant, et d'un dossier de l'espace sans identifiant. Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import type { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const METHODS: Record<string, { label: string; param: string; params: (path: string) => unknown }> = {
  'backup.inspect': { label: 'Examiner une sauvegarde', param: 'path', params: (path) => ({ path }) },
  'studio.readPack': { label: 'Lire un pack de méthode', param: 'path', params: (path) => ({ path }) },
  'documents.importTemplate': { label: 'Importer un modèle de document', param: 'sourcePath', params: (sourcePath) => ({ sourcePath, name: 'Modèle' }) },
};
const failure = (p: Promise<unknown>) =>
  p.then(
    (): { code: string; message: string; details: unknown } => ({ code: 'OK', message: '', details: null }),
    (e: PosError) => ({ code: e.code as string, message: e.message, details: e.details as unknown }),
  );

async function team() {
  env = testEnv();
  const a = env.makeApp();
  const directory = join(env.workspacesDir, 'ws');
  await a.call('workspace.create', { directory, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_documents' });
  const beta = await a.call('projects.create', { name: 'Bêta secret', methodKey: 'exemple.simple_documents' });
  const outside = writeDocx(join(env.root, 'externe.docx'), para('Externe {{titre}}'));
  const alphaDoc = await a.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: outside, title: 'Document d’Alpha' });
  const betaDoc = await a.call('documents.importFile', { projectId: beta.id, typeKey: 'document', sourcePath: outside, title: 'Secret B' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const call = (m: string, p: unknown) => (a.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  return { a, directory, alpha, beta, outside, alphaFile: alphaDoc.versions[0]!.absolutePath, betaFile: betaDoc.versions[0]!.absolutePath, alphaDoc, betaDoc, admin, member, call };
}
const granted = (): AccessPermission[] => Object.keys(METHODS).map((method): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS }));

describe('D7 — refus « fichier source » : même réponse que l’élément du chemin existe ou non', () => {
  it.each(Object.keys(METHODS))('%s : élément existant non lu (projet listé, projet non listé), identifiant inexistant, dossier sans identifiant → une seule réponse', async (method) => {
    const s = await team();
    // Wes liste Alpha et n'y lit que les actions : le document d'Alpha (projet listé) et celui de Bêta (projet non listé) ne sont pas lus.
    const wes = await s.member('Wes', [...granted(), { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: s.alpha.id } }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: s.alpha.id } }]);
    const m = METHODS[method]!;
    const neutral = {
      code: 'FORBIDDEN',
      message: `Opération refusée : le fichier source (${m.param}) dépend d’un élément introuvable, ou que le compte « Wes » ne lit pas : aucune de ses lectures ne le couvre. Demandez la lecture à une personne qui gère les droits de l’espace.`,
      details: { capability: method, label: m.label, account: { id: wes.id, name: 'Wes' }, projectId: null },
    };
    expect(await failure(s.call(method, m.params(s.betaFile)))).toEqual(neutral);
    expect(await failure(s.call(method, m.params(s.alphaFile)))).toEqual(neutral);
    expect(await failure(s.call(method, m.params(join(s.directory, 'files', 'documents', newId(), 'piece.docx'))))).toEqual(neutral);
    expect(await failure(s.call(method, m.params(join(s.directory, 'files', 'divers', 'piece.docx'))))).toEqual(neutral);
    // Témoin : un fichier hors de l'espace n'est jamais refusé par ce contrôle.
    expect((await failure(s.call(method, m.params(s.outside)))).code).not.toBe('FORBIDDEN');
  }, 60_000);

  it('trace et avis : même avis de changement, sans projet, dans les quatre cas ; l’administrateur garde la cible réelle et le vrai motif', async () => {
    const s = await team();
    const wes = await s.member('Wes', [...granted(), { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: s.alpha.id } }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: s.alpha.id } }]);
    const notices: ChangeNotice[] = [];
    const stop = s.a.onChange((n) => notices.push(...n));
    const noticesOf = async (path: string) => {
      notices.length = 0;
      expect((await failure(s.call('backup.inspect', { path }))).code).toBe('FORBIDDEN');
      return notices.map((n) => ({ ...n }));
    };
    const neutral = [{ entityKind: 'access_denial', entityId: 'backup.inspect', projectId: null, action: 'access.denied' }];
    expect(await noticesOf(s.alphaFile)).toEqual(neutral);
    expect(await noticesOf(s.betaFile)).toEqual(neutral);
    expect(await noticesOf(join(s.directory, 'files', 'documents', newId(), 'piece.docx'))).toEqual(neutral);
    expect(await noticesOf(join(s.directory, 'files', 'divers', 'piece.docx'))).toEqual(neutral);
    stop();
    // La trace garde la cible réelle et le vrai motif : l'administrateur les lit.
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    const denial = (await s.a.call('history.list', { projectId: s.alpha.id })).find((e) => e.action === 'access.denied' && e.actorId === wes.id)!;
    expect(denial).toBeDefined();
    expect(denial.projectId).toBe(s.alpha.id);
    expect(JSON.stringify(denial)).toContain('le projet « Alpha »');
    expect(JSON.stringify(denial)).toContain(s.alphaDoc.item.id);
  }, 60_000);

  it('témoin : un compte qui lit le document garde l’accès à son fichier (aucun refus du contrôle)', async () => {
    const s = await team();
    await s.member('Dan', [...granted(), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.alpha.id } }]);
    expect((await failure(s.call('backup.inspect', { path: s.alphaFile }))).code).not.toBe('FORBIDDEN');
    expect((await failure(s.call('backup.inspect', { path: s.betaFile }))).code).toBe('FORBIDDEN');
  }, 60_000);
});
