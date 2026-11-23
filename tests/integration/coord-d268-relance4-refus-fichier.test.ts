/**
 * COORD-FUITES-D268, relance 4, point B1 (UC-08 ; règle des fuites de D-267) contre le vrai serveur — la clé de dédoublonnage des
 * refus répétés (60 s) ne dépend plus de l'existence de l'élément du chemin : deux refus sur **deux fichiers du même dossier**
 * inscrivent le même nombre d'avis `data.changed` et d'événements, et font avancer d'autant le numéro (`seq`) de l'événement
 * suivant, que le dossier soit celui d'un élément existant non lu ou d'un identifiant inexistant. Attendus écrits en dur.
 */
import { dirname, join } from 'node:path';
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
const code = (p: Promise<unknown>) =>
  p.then(
    () => 'OK',
    (e: PosError) => e.code as string,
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
  const acc = await a.call('access.createAccount', { name: 'Wes' });
  // Wes liste Alpha et n'y lit que les actions : ni le document d'Alpha (projet listé), ni celui de Bêta (projet non listé).
  const permissions: AccessPermission[] = [
    { grant: { kind: 'capability', method: 'backup.inspect' }, scope: WS },
    { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: alpha.id } },
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
  ];
  const role = await a.call('access.createRole', { name: 'Rôle de Wes', permissions });
  await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await a.call('access.selectAccount', { accountId: acc.id });
  const call = (m: string, p: unknown) => (a.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  const lastSeq = () => a.requireSession().db.get<{ n: number }>('SELECT MAX(seq) AS n FROM events')!.n;
  const denials = () => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
  return { a, directory, alpha, beta, admin, wes: acc, alphaDir: dirname(alphaDoc.versions[0]!.absolutePath), betaDir: dirname(betaDoc.versions[0]!.absolutePath), call, lastSeq, denials };
}

/** Deux refus sur deux fichiers du même dossier : avis reçus, événements inscrits, avance du numéro de l'événement suivant. */
async function twoFiles(s: Awaited<ReturnType<typeof team>>, method: string, dir: string) {
  const notices: ChangeNotice[] = [];
  const stop = s.a.onChange((n) => notices.push(...n));
  const before = { seq: s.lastSeq(), denials: s.denials() };
  expect(await code(s.call(method, { path: join(dir, 'a.docx') }))).toBe('FORBIDDEN');
  expect(await code(s.call(method, { path: join(dir, 'b.docx') }))).toBe('FORBIDDEN');
  stop();
  return { avis: notices.filter((n) => n.action === 'access.denied').length, evenements: s.denials() - before.denials, avanceDuNumero: s.lastSeq() - before.seq };
}

describe('B1 (relance 4) — deux fichiers du même dossier : le compte des avis et des événements ne dit pas si l’élément existe', () => {
  it.each(['backup.inspect', 'shell.openPath'])('%s : élément existant non lu (projet listé, projet non listé), identifiant inexistant → mêmes comptes', async (method) => {
    const s = await team();
    const same = { avis: 2, evenements: 2, avanceDuNumero: 2 };
    expect(await twoFiles(s, method, s.alphaDir)).toEqual(same);
    expect(await twoFiles(s, method, s.betaDir)).toEqual(same);
    expect(await twoFiles(s, method, join(s.directory, 'files', 'documents', newId()))).toEqual(same);
  }, 60_000);

  it('le même fichier demandé deux fois reste dédoublonné (un avis, un événement), existant ou non', async () => {
    const s = await team();
    const twice = async (path: string) => {
      const before = s.denials();
      expect(await code(s.call('backup.inspect', { path }))).toBe('FORBIDDEN');
      expect(await code(s.call('backup.inspect', { path }))).toBe('FORBIDDEN');
      return s.denials() - before;
    };
    expect(await twice(join(s.alphaDir, 'a.docx'))).toBe(1);
    expect(await twice(join(s.directory, 'files', 'documents', newId(), 'a.docx'))).toBe(1);
  }, 60_000);
});
