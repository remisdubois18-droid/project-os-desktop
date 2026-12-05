/**
 * SEC-4A (UC-06, UC-08 ; passage CH-307) — R1 : le compte rendu CSV d'un lot (`imports.exportReport`) est écrit depuis
 * le détail lu par l'appel filtré (`imports.get` en appel imbriqué : contrôles, garde « lit tout le projet » et filtre
 * des droits), jamais depuis la lecture interne du module. Un compte qui ne lit pas tout le projet reçoit la réponse
 * d'un identifiant inconnu et aucun fichier n'est écrit ; la destination reste contrôlée avant la lecture du lot.
 * Témoins : mode individuel, administrateur, lecteur de tout : même fichier, octet pour octet.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return { resolved: true };
  } catch (e) {
    const err = e as { code?: string; message?: string; details?: unknown };
    return { code: err.code, message: err.message, details: err.details };
  }
};

async function world() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const sourcePath = join(env.root, 'actions-confidentielles.csv');
  writeFileSync(sourcePath, 'Titre;Échéance\nAction SECRET;15/10/2026\nAction SECRET-ERREUR;pas une date\n');
  const input = { target: { projectId: alpha.id }, sourcePath, typeKey: 'action' };
  const prev = await app.call('imports.preview', input);
  const batch = await app.call('imports.execute', { ...input, fingerprint: prev.fingerprint });
  const ref = batch.rows.find((r) => r.itemId)!.ref!;
  await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision lue' });
  let n = 0;
  /** Export vers un fichier neuf hors de l'espace : réponse (ou refus) et octets écrits (`null` : aucun fichier). */
  const exportTo = async (id: string) => {
    const targetPath = join(env.root, `rapport-${++n}.csv`);
    const answer: unknown = await app.call('imports.exportReport', { id, targetPath }).then(
      (r) => ({ ...r, path: r.path === targetPath }),
      (e: { code?: string; message?: string; details?: unknown }) => ({ code: e.code, message: e.message, details: e.details }),
    );
    // Le refus « introuvable » répète l'identifiant demandé : remplacé par « <id> » pour comparer deux réponses.
    return { answer: JSON.parse(JSON.stringify(answer).replaceAll(id, '<id>')) as unknown, bytes: existsSync(targetPath) ? readFileSync(targetPath).toString('hex') : null };
  };
  const individual = await exportTo(batch.id);
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, dir, alpha, batch, ref, exportTo, individual, owner, member };
}

describe('SEC-4A R1 : compte rendu d’import écrit depuis le détail filtré', () => {
  it('sonde de départ : en mode individuel, le fichier porte la référence, le titre et le message de chaque ligne', async () => {
    const w = await world();
    const text = Buffer.from(w.individual.bytes!, 'hex').toString('utf8');
    expect(w.individual.answer).toEqual({ path: true, replaced: false });
    expect(['Action SECRET', 'Action SECRET-ERREUR', w.ref, 'actions-confidentielles.csv'].filter((x) => !text.includes(x))).toEqual([]);
  }, 120_000);

  it('Dora ne lit que les décisions d’Alpha : export refusé comme pour un identifiant inconnu, aucun fichier écrit', async () => {
    const w = await world();
    await w.member('Dora', [group('projects'), group('imports'), readType('decision')]);
    const unknown = await w.exportTo(newId());
    const seen = await w.exportTo(w.batch.id);
    expect(unknown.answer).toEqual({ code: 'NOT_FOUND', message: 'Lot d’import introuvable : <id>' });
    for (const x of ['SECRET', w.batch.id, w.alpha.id, w.ref]) expect(JSON.stringify(seen)).not.toContain(x);
    expect(seen).toEqual({ answer: unknown.answer, bytes: null });
    expect(unknown.bytes).toBeNull();
  }, 120_000);

  it('rôle de Pia limité au projet Alpha : export d’un lot caché refusé comme celui d’un identifiant inconnu (refus de l’export, pas de la lecture)', async () => {
    const w = await world();
    await w.member('Pia', [group('projects'), group('imports'), readType('decision')], { kind: 'project', projectId: w.alpha.id });
    const unknown = await w.exportTo(newId());
    expect(unknown).toMatchObject({ answer: { code: 'FORBIDDEN', details: { capability: 'imports.exportReport', projectId: null } }, bytes: null });
    const seen = await w.exportTo(w.batch.id);
    for (const x of ['SECRET', w.batch.id, w.alpha.id, w.ref]) expect(JSON.stringify(seen)).not.toContain(x);
    expect(seen).toEqual(unknown);
    // Destination dans l'espace : même réponse pour le lot caché et pour un identifiant inconnu.
    const inside = join(w.dir, 'files', 'documents', 'x.csv');
    const tryInside = async (id: string) => JSON.parse(JSON.stringify(await failure(w.app.call('imports.exportReport', { id, targetPath: inside }))).replaceAll(id, '<id>')) as unknown;
    expect(await tryInside(w.batch.id)).toEqual(await tryInside(newId()));
  }, 120_000);

  it('destination contrôlée avant la lecture du lot : dans l’espace, même refus pour un lot caché, un lot inconnu et un lot lu', async () => {
    const w = await world();
    const inside = join(w.dir, 'files', 'documents', 'x.csv');
    const tryInside = (id: string) => failure(w.app.call('imports.exportReport', { id, targetPath: inside }));
    const read = await tryInside(w.batch.id);
    expect(read).toMatchObject({ code: 'VALIDATION' });
    expect(await tryInside(newId())).toEqual(read);
    await w.member('Dora', [group('projects'), group('imports'), readType('decision')]);
    expect(await tryInside(w.batch.id)).toEqual(read);
    expect(await tryInside(newId())).toEqual(read);
    expect(existsSync(inside)).toBe(false);
  }, 120_000);

  it('rôle qui a « imports.exportReport » sans « imports.get » (il lit pourtant tout le projet) : refusé, aucun fichier', async () => {
    const w = await world();
    await w.member('Max', [group('projects'), READ].map((x) => ('scope' in x ? x : { grant: x, scope: { kind: 'type' as const, typeKey: 'decision' } })).concat([capability('items.get'), capability('items.list'), capability('imports.exportReport')]));
    expect((await w.app.call('items.list', { projectId: w.alpha.id })).map((i) => i.title).sort()).toEqual(['Action SECRET', 'Décision lue']);
    const seen = await w.exportTo(w.batch.id);
    expect(seen.answer).toMatchObject({ code: 'FORBIDDEN' });
    expect(JSON.stringify(seen)).not.toContain('SECRET');
    expect(seen.bytes).toBeNull();
  }, 120_000);

  it('témoins : administrateur, lecteur de tout l’espace : même réponse et même fichier que le mode individuel, octet pour octet', async () => {
    const w = await world();
    expect(await w.exportTo(w.batch.id)).toEqual(w.individual);
    await w.member('Lou', [ALL]);
    expect(await w.exportTo(w.batch.id)).toEqual(w.individual);
    // Remplacement confirmé seulement (inchangé).
    const targetPath = join(env.root, 'rapport-1.csv');
    expect(await failure(w.app.call('imports.exportReport', { id: w.batch.id, targetPath }))).toMatchObject({ code: 'CONFLICT' });
    expect(await w.app.call('imports.exportReport', { id: w.batch.id, targetPath, overwrite: true })).toEqual({ path: targetPath, replaced: true });
    expect(readFileSync(targetPath).toString('hex')).toBe(w.individual.bytes);
  }, 120_000);
});
