/**
 * COORD-FUITES-D268, relance 1 (UC-08) contre le vrai serveur — refus rendus neutres :
 * - m1 : après deux refus sur deux projets non listés et après deux refus sur deux identifiants de projet inexistants, le numéro
 *   (`seq`) de l'événement suivant avance d'autant ;
 * - m2 : l'avis de changement (`data.changed`) d'un refus rendu neutre est le même pour un projet non listé et pour un fantôme ;
 * - m5 et m6 : un compte qui liste tous les projets garde « Projet introuvable. » et le message exact d'une écriture ;
 * - m10 : `shell.openPath`, `shell.showItemInFolder` et `documents.inspectFile` rendent le même refus que l'élément du chemin
 *   existe (non lu) ou non.
 * Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import type { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
const MASKED = '(projet non visible)';
const NATURE = (nature: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'nature', nature }, scope: WS });

async function team() {
  env = testEnv();
  const a = env.makeApp();
  const directory = join(env.workspacesDir, 'ws');
  await a.call('workspace.create', { directory, name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Bêta secret', methodKey: METHOD.key, fields: {} });
  const gamma = await a.call('projects.create', { name: 'Gamma secret', methodKey: METHOD.key, fields: {} });
  const alphaAction = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
  const alphaDecision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision d’Alpha' });
  const betaAction = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Bêta' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: Scope = WS) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const call = (m: string, p: unknown) => (a.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  const lastSeq = () => a.requireSession().db.get<{ n: number }>('SELECT MAX(seq) AS n FROM events')!.n;
  /** Chemin d'un fichier géré : dossier des documents, puis l'identifiant de l'élément dont il dépend. */
  const fileOf = (id: string) => join(directory, 'files', 'documents', id, 'piece.txt');
  return { a, directory, alpha, beta, gamma, alphaAction, alphaDecision, betaAction, admin, member, call, lastSeq, fileOf };
}

const failure = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('un refus était attendu');
    },
    (e: PosError) => ({ code: e.code, message: e.message, details: e.details }),
  );

describe('COORD-FUITES-D268, relance 1, m1 — le numéro `seq` ne distingue pas un projet non listé d’un fantôme', () => {
  it('deux refus sur deux projets non listés, puis sur deux identifiants inexistants : l’événement suivant du compte avance d’autant', async () => {
    const s = await team();
    await s.member('Bob', [NATURE('read'), NATURE('write')], { kind: 'project', projectId: s.alpha.id });
    const step = async (first: string, second: string) => {
      const before = s.lastSeq();
      expect((await failure(s.call('finance.budget', { projectId: first }))).code).toBe('FORBIDDEN');
      expect((await failure(s.call('finance.budget', { projectId: second }))).code).toBe('FORBIDDEN');
      const item = await s.a.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Suite' });
      // Numéro que le compte lit lui-même dans l'historique de son élément.
      const seen = await s.a.call('history.list', { entityId: item.id, limit: 1 });
      return seen[0]!.seq - before;
    };
    const unlisted = await step(s.beta.id, s.gamma.id);
    const ghosts = await step(newId(), newId());
    expect(unlisted).toBe(3);
    expect(ghosts).toBe(unlisted);
  }, 60_000);

  it('même identifiant refusé deux fois de suite : un seul événement dans les deux cas (dédoublonnage gardé)', async () => {
    const s = await team();
    await s.member('Bob', [NATURE('read')], { kind: 'project', projectId: s.alpha.id });
    const twice = async (projectId: string) => {
      const before = s.lastSeq();
      await failure(s.call('finance.budget', { projectId }));
      await failure(s.call('finance.budget', { projectId }));
      return s.lastSeq() - before;
    };
    expect(await twice(s.beta.id)).toBe(1);
    expect(await twice(newId())).toBe(1);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, m2 — avis de changement d’un refus rendu neutre', () => {
  it('projet non listé et fantôme, élément non lu et identifiant inexistant : mêmes avis, sans projet ; refus ordinaire : projet gardé', async () => {
    const s = await team();
    await s.member('Bob', [NATURE('read')], { kind: 'project', projectId: s.alpha.id });
    const notices: ChangeNotice[] = [];
    const stop = s.a.onChange((n) => notices.push(...n));
    const noticesOf = async (method: string, params: unknown) => {
      notices.length = 0;
      expect((await failure(s.call(method, params))).code).toBe('FORBIDDEN');
      return notices.map((n) => ({ ...n }));
    };
    // Fuite 2 : projet non listé contre identifiant de projet inexistant.
    const unlisted = await noticesOf('finance.budget', { projectId: s.beta.id });
    expect(unlisted).toEqual([{ entityKind: 'access_denial', entityId: 'finance.budget', projectId: null, action: 'access.denied' }]);
    expect(await noticesOf('finance.budget', { projectId: newId() })).toEqual(unlisted);
    // Fuite 4 : élément existant non lu contre identifiant inexistant.
    const unread = await noticesOf('items.get', { id: s.betaAction.id });
    expect(unread).toEqual([{ entityKind: 'access_denial', entityId: 'items.get', projectId: null, action: 'access.denied' }]);
    expect(await noticesOf('items.get', { id: newId() })).toEqual(unread);
    // Témoin : un refus ordinaire (élément lu, écriture non permise) garde le projet dans son avis.
    expect(await noticesOf('items.update', { id: s.alphaAction.id, rev: s.alphaAction.rev, title: 'X' })).toEqual([
      { entityKind: 'access_denial', entityId: 'items.update', projectId: s.alpha.id, action: 'access.denied' },
    ]);
    stop();
    // La trace, elle, garde le projet réel (l'administrateur la lit).
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    const traces = (await s.a.call('history.list', { limit: 200 })).filter((e) => e.entityKind === 'access_denial' && e.entityId === 'finance.budget');
    expect(traces.map((e) => e.projectId).sort()).toEqual([s.beta.id, null].sort());
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, m5 et m6 — un compte qui liste tous les projets garde le message exact', () => {
  it('administrateur et lecteur de tout l’espace : aperçu de soi sur un identifiant inexistant → « Projet introuvable. »', async () => {
    const s = await team();
    const ghost = newId();
    const notFound = { code: 'NOT_FOUND', message: 'Projet introuvable.', details: undefined };
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    expect(await failure(s.a.call('access.effective', { accountId: s.admin.id, projectId: ghost }))).toEqual(notFound);
    expect(await failure(s.a.call('access.myPermissions', { projectId: ghost }))).toEqual(notFound);
    const paul = await s.member('Paul', [NATURE('read')]);
    expect(await failure(s.a.call('access.myPermissions', { projectId: ghost }))).toEqual(notFound);
    // Écriture sur un projet inexistant : message exact (il liste tous les projets : aucun projet ne lui est caché).
    expect(await failure(s.call('finance.setCapacity', { projectId: ghost, resource: 'Marie Durand', capacity: 5 }))).toEqual({
      code: 'FORBIDDEN',
      message:
        'Opération refusée : le compte « Paul » n’a pas la permission « Modifier une capacité du projet » (finance.setCapacity) sur l’espace (élément introuvable : seule une permission sur tout l’espace s’applique) — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'finance.setCapacity', label: 'Modifier une capacité du projet', account: { id: paul.id, name: 'Paul' }, projectId: null },
    });
    // Projet existant : il le liste, nom réel.
    expect((await failure(s.call('finance.setCapacity', { projectId: s.beta.id, resource: 'Marie Durand', capacity: 5 }))).message).toContain('sur le projet « Bêta secret »');
  }, 60_000);

  it('témoin : un compte qui ne liste pas tous les projets garde la réponse du projet fantôme (fuite 2)', async () => {
    const s = await team();
    await s.member('Bob', [NATURE('read')], { kind: 'project', projectId: s.alpha.id });
    const ghost = newId();
    const unlisted = await s.a.call('access.myPermissions', { projectId: s.beta.id });
    const missing = await s.a.call('access.myPermissions', { projectId: ghost });
    expect(JSON.parse(JSON.stringify(missing).split(ghost).join(s.beta.id))).toEqual(unlisted);
    expect(JSON.stringify(unlisted)).toContain(MASKED);
    const refused = await failure(s.call('finance.setCapacity', { projectId: ghost, resource: 'Marie Durand', capacity: 5 }));
    expect(refused).toEqual(await failure(s.call('finance.setCapacity', { projectId: s.beta.id, resource: 'Marie Durand', capacity: 5 })));
    expect(refused.message).toContain(`sur le projet « ${MASKED} »`);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 1, m10 — refus sur un chemin de fichier : même texte que l’élément existe ou non', () => {
  const LABELS: Record<string, string> = {
    'shell.openPath': 'Ouvrir un fichier de l’espace',
    'shell.showItemInFolder': 'Montrer un fichier de l’espace',
    'documents.inspectFile': 'Examiner un fichier de document',
  };
  const paramsOf = (method: string, path: string) => (method === 'documents.inspectFile' ? { sourcePath: path } : { path });

  it.each(Object.keys(LABELS))('%s : élément existant non lu (projet non listé, projet listé) et identifiant inexistant → une seule réponse neutre', async (method) => {
    const s = await team();
    // Cléo ne lit que les actions d'Alpha : la décision d'Alpha (projet listé) et l'action de Bêta (projet non listé) ne sont pas lues.
    const cleo = await s.member('Cléo', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: s.alpha.id } }]);
    const neutral = {
      code: 'FORBIDDEN',
      message: `Opération refusée : « ${LABELS[method]} » (${method}) — élément introuvable, ou que le compte « Cléo » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.`,
      details: { capability: method, label: LABELS[method], account: { id: cleo.id, name: 'Cléo' }, projectId: null },
    };
    expect(await failure(s.call(method, paramsOf(method, s.fileOf(s.betaAction.id))))).toEqual(neutral);
    expect(await failure(s.call(method, paramsOf(method, s.fileOf(s.alphaDecision.id))))).toEqual(neutral);
    expect(await failure(s.call(method, paramsOf(method, s.fileOf(newId()))))).toEqual(neutral);
    // Dossier d'un projet non listé, et dossier de l'espace sans identifiant : même réponse.
    expect(await failure(s.call(method, paramsOf(method, s.fileOf(s.beta.id))))).toEqual(neutral);
    expect(await failure(s.call(method, paramsOf(method, join(s.directory, 'files', 'divers', 'piece.txt'))))).toEqual(neutral);
  }, 60_000);

  it('témoin : un compte qui lit l’élément du chemin garde le message actuel, projet nommé', async () => {
    const s = await team();
    // Dan lit les éléments d'Alpha (groupe « Éléments »), sans le groupe des fichiers.
    const dan = await s.member('Dan', [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }], { kind: 'project', projectId: s.alpha.id });
    expect((await s.a.call('items.get', { id: s.alphaAction.id })).title).toBe('Action d’Alpha');
    const refused = await failure(s.call('shell.openPath', { path: s.fileOf(s.alphaAction.id) }));
    expect(refused.code).toBe('FORBIDDEN');
    expect(refused.message).toContain('« Ouvrir un fichier de l’espace » (shell.openPath) sur le projet « Alpha »');
    expect(refused.details).toMatchObject({ projectId: s.alpha.id, account: { id: dan.id, name: 'Dan' } });
  }, 60_000);
});
