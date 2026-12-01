/**
 * EQUIPE-DROITS, étape 3b (UC-36, UC-08 ; n° 27 seconde moitié, demande W3-5-A) contre le vrai serveur — le texte d'un refus
 * montré à la personne ne contient plus de nom de méthode ni de paramètre ; il garde le libellé du catalogue entre guillemets.
 * Le nom reste dans `details.capability` et dans le résumé du Journal (lu par l'administratrice). Les refus neutres (D-267)
 * restent identiques entre « existe sans être lu » et « n'existe pas ». Mots seulement : aucune décision ne change.
 * Données fictives ; attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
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
/** Un nom de méthode (« items.create ») ou de paramètre pointé : jamais dans un refus montré à la personne. */
const METHOD_NAME = /\b[a-z]+\.[a-zA-Z]+\b/;
const failure = (p: Promise<unknown>) =>
  p.then(
    (): { code: string; message: string; details: unknown } => ({ code: 'OK', message: '', details: null }),
    (e: PosError) => ({ code: e.code as string, message: e.message, details: e.details as unknown }),
  );

async function world() {
  env = testEnv();
  const a = env.makeApp();
  const directory = join(env.workspacesDir, 'ws');
  await a.call('workspace.create', { directory, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_documents' });
  const beta = await a.call('projects.create', { name: 'Bêta', methodKey: 'exemple.simple_documents' });
  const outside = writeDocx(join(env.root, 'externe.docx'), para('Externe {{titre}}'));
  const betaDoc = await a.call('documents.importFile', { projectId: beta.id, typeKey: 'document', sourcePath: outside, title: 'Document de Bêta' });
  const betaItem = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Bêta' });
  const nadia = (await a.call('access.enableTeam', { confirm: true, accountName: 'Nadia' })).currentAccount!;
  const marc = await a.call('access.createAccount', { name: 'Marc' });
  await a.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: marc.id, formerAccess: 'none', motif: 'Marc porte Alpha' });
  const tom = await a.call('access.createAccount', { name: 'Tom' });
  await a.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
  // Tom peut examiner une sauvegarde (lecture de fichier choisi) : le contrôle du fichier source s'applique alors.
  const inspect = await a.call('access.createRole', { name: 'Examen des sauvegardes', permissions: [{ grant: { kind: 'capability', method: 'backup.inspect' }, scope: WS }] });
  await a.call('access.assign', { accountId: tom.id, roleId: inspect.id, scope: WS });
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const riskOnly: AccessPermission[] = [
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } },
    { grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'risque', projectId: alpha.id } },
  ];
  const paulRole = await a.call('access.createRole', { name: 'Saisie des risques', permissions: riskOnly });
  await a.call('access.assign', { accountId: paul.id, roleId: paulRole.id, scope: WS });
  const as = (id: string) => a.call('access.selectAccount', { accountId: id });
  return { a, directory, alpha, beta, betaFile: betaDoc.versions[0]!.absolutePath, betaItem, nadia, marc, tom, paul, as, s: a.requireSession() };
}

describe('EQUIPE-DROITS 3b — refus sans nom de méthode', () => {
  it('Tom (Lecture) crée une action dans Alpha : refusé, « Créer un objet » sans nom de méthode ; le nom reste dans les détails et au Journal', async () => {
    const w = await world();
    await w.as(w.tom.id);
    const refused = await failure(w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Refusée' }));
    expect(refused.code).toBe('FORBIDDEN');
    expect(refused.message).toBe(
      'Opération refusée : le compte « Tom » n’a pas la permission « Créer un objet » sur le projet « Alpha » (type « action ») — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
    );
    expect(refused.message).not.toMatch(METHOD_NAME);
    expect(refused.message).not.toContain('(items.create)');
    expect((refused.details as { capability: string }).capability).toBe('items.create');

    // Nadia (administratrice) lit le Journal : le résumé du refus garde le nom de méthode, mot pour mot.
    await w.as(w.nadia.id);
    const audit = await w.a.call('backup.auditQuery', { limit: 200 });
    const denial = audit.events.filter((e) => e.entityKind === 'access_denial').map((e) => e.subject);
    expect(denial).toContain('Refus : « Créer un objet » (items.create) pour le compte « Tom »');
  }, 60_000);

  it('Tom lit un élément de Bêta (non partagé), puis un identifiant inexistant : deux textes égaux, sans nom de méthode', async () => {
    const w = await world();
    await w.as(w.tom.id);
    const existing = await failure(w.a.call('items.get', { id: w.betaItem.id }));
    const ghost = await failure(w.a.call('items.get', { id: newId() }));
    expect(existing.code).toBe('FORBIDDEN');
    expect(existing.message).toBe(ghost.message);
    expect(existing.message).toBe(
      'Opération refusée : « Lire un objet » — élément introuvable, ou que le compte « Tom » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.',
    );
    expect(existing.message).not.toMatch(METHOD_NAME);
    expect((existing.details as { capability: string }).capability).toBe('items.get');
  }, 60_000);

  it('Tom ouvre un fichier source d’un document de Bêta : texte sans nom de paramètre, égal à celui d’un chemin inexistant', async () => {
    const w = await world();
    await w.as(w.tom.id);
    const existing = await failure(w.a.call('backup.inspect', { path: w.betaFile }));
    const ghost = await failure(w.a.call('backup.inspect', { path: join(w.directory, 'files', 'documents', newId(), 'piece.docx') }));
    expect(existing.code).toBe('FORBIDDEN');
    expect(existing).toEqual(ghost);
    expect(existing.message).toBe(
      'Opération refusée : le fichier source dépend d’un élément introuvable, ou que le compte « Tom » ne lit pas : aucune de ses lectures ne le couvre. Demandez la lecture à une personne qui gère les droits de l’espace.',
    );
    expect(existing.message).not.toContain('(path)');
    expect(existing.message).not.toMatch(METHOD_NAME);
  }, 60_000);

  it('import de Paul sur une ligne refusée : « Écriture refusée pendant l’import : … » sans nom de méthode', async () => {
    const w = await world();
    await w.as(w.nadia.id);
    const op = { kind: 'import' as const, operationId: newId(), accountId: w.paul.id, accountName: 'Paul' };
    const r = w.s.checkServiceWrite({ operation: op, action: 'create', method: 'items.create', target: { projectId: w.alpha.id, typeKey: 'action', subject: { title: 'Ligne 2', state: null, fields: {} } } });
    expect(r).toEqual({
      allowed: false,
      message:
        'Écriture refusée pendant l’import : le compte « Paul » n’a pas la permission « Créer un objet » sur le projet « Alpha » (type « action ») — accordée seulement sur les objets de type « risque » du projet « Alpha ». Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'items.create', account: { id: w.paul.id, name: 'Paul' }, operation: 'import' },
    });
    expect((r as { message: string }).message).not.toMatch(METHOD_NAME);
  }, 60_000);
});
