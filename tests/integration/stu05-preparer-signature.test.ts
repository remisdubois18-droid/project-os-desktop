/**
 * STU-05 (audit du 21/12/2026, D-470) — toute méthode créée ou reprise dans le Studio se signe : création au format 2 (page vide, copie,
 * assistant, nouvelle version), brouillon d'avant repris ou publié tel quel, version publiée jamais touchée, projet en cours inchangé
 * jusqu'au changement de version, fichier au format 1 toujours importable. Deux postes simulés (deux espaces, deux coffres).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { emptyAnswers } from '../../src/core/studio/guided';
import { buildGuidedDraft } from '../../src/core/studio/guided';
import { simpleMethod } from '../../src/core/methods/builtin';
import { checksumOf } from '../../src/backend/util/hash';
import { call } from './f3-montage';
import { signStation, type SignStation } from './f1b-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'user.stu05';
let env: TestEnv;
let paul: SignStation;
beforeEach(async () => {
  env = testEnv();
  paul = await signStation(env, 'Paul', '2026-12-22T09:00:00.000Z');
});
afterEach(() => env.cleanup());

const v1 = (version = '1.0.0'): MethodDefinition => ({ ...structuredClone(simpleMethod), key: KEY, version, name: 'Méthode du service' });
/** Brouillon tel qu'une version précédente de l'application l'a écrit : au format 1, sans passer par l'API. */
const brouillonDAvant = (def: MethodDefinition): string => {
  const checksum = checksumOf(def);
  paul.app.requireSession().db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by)
     VALUES (?, ?, 'draft', 'user', ?, ?, ?, ?, '2026-12-01T00:00:00.000Z', 'Paul')`,
    def.key, def.version, def.name, def.description, JSON.stringify(def), checksum,
  );
  return checksum;
};
const signer = async (key: string, version: string, nom: string): Promise<Record<string, any>> => {
  const path = join(env.root, nom);
  await call(paul.app, 'studio.exportPack', { key, version, path, sign: true });
  return JSON.parse(readFileSync(path, 'utf8')) as Record<string, any>;
};

describe('STU-05 : les nouvelles méthodes se signent', () => {
  it('page vide, copie d’une méthode fournie et assistant : brouillon au format 2 ; la copie se publie et se signe', async () => {
    const vide = await call(paul.app, 'methods.createDraft', { key: 'user.vide', name: 'Vide' });
    expect(vide.definition.formatVersion).toBe(2);
    const reponses = { ...emptyAnswers(), name: 'Assistée', genres: ['action' as const], views: ['list' as const] };
    const assistee = await call(paul.app, 'methods.createDraft', { key: 'user.assistee', name: 'Assistée', definition: buildGuidedDraft(reponses) });
    expect(assistee.definition.formatVersion).toBe(2);
    const copie = await call(paul.app, 'methods.createDraft', { from: { key: 'builtin.simple', version: simpleMethod.version }, key: 'user.copie' });
    expect(copie.definition.formatVersion).toBe(2);
    await call(paul.app, 'methods.publish', { key: 'user.copie', version: copie.version });
    expect((await signer('user.copie', copie.version, 'copie.json')).signature).toBeDefined();
  });
});

describe('STU-05 : « Préparer pour la signature »', () => {
  it('méthode au format 1 déjà publiée : refus de signer, puis nouvelle version de même contenu, signée ; l’ancienne version et le projet ne bougent pas', async () => {
    await call(paul.app, 'methods.importDefinition', { definition: v1() });
    const projet = await call(paul.app, 'projects.create', { name: 'En cours', methodKey: KEY });
    const action = await call(paul.app, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger la note' });
    const avant = await call(paul.app, 'methods.get', { key: KEY, version: '1.0.0' });
    expect(avant.definition.formatVersion).toBe(1);
    await expect(signer(KEY, '1.0.0', 'refuse.json')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'refuse.json'))).toBe(false);

    const d = await call(paul.app, 'methods.createDraft', { from: { key: KEY, version: '1.0.0' } });
    expect(d).toMatchObject({ version: '1.1.0', status: 'draft' });
    expect(d.definition).toEqual({ ...avant.definition, version: '1.1.0', formatVersion: 2 });
    const pub = await call(paul.app, 'methods.publish', { key: KEY, version: '1.1.0', checksum: d.checksum });
    expect(pub.checksum).toBe(d.checksum);
    expect((await signer(KEY, '1.1.0', 'signe.json')).signature).toBeDefined();

    const apres = await call(paul.app, 'methods.get', { key: KEY, version: '1.0.0' });
    expect([apres.checksum, apres.definition]).toEqual([avant.checksum, avant.definition]);
    expect((await call(paul.app, 'projects.get', { id: projet.id })).project.methodVersion).toBe('1.0.0');
    // Le projet y passe par le geste existant, sans rien perdre.
    const plan = await call(paul.app, 'projects.migrationPlan', { id: projet.id, toVersion: '1.1.0' });
    const { blocking, lostTraits, fields, stateMappings, ruleViolations, dataLoss, toVerify = [], leftBehind = [] } = plan;
    expect({ blocking, lostTraits, fields, stateMappings, ruleViolations, dataLoss, toVerify, leftBehind }).toEqual({
      blocking: [], lostTraits: [], fields: [], stateMappings: [], ruleViolations: [], dataLoss: [], toVerify: [], leftBehind: [],
    });
    expect(plan.types.filter((t: { change: string }) => t.change !== 'kept')).toEqual([]);
    const { project } = await call(paul.app, 'projects.get', { id: projet.id });
    await call(paul.app, 'projects.migrate', { id: projet.id, rev: project.rev, toVersion: '1.1.0' });
    expect((await call(paul.app, 'projects.get', { id: projet.id })).project.methodVersion).toBe('1.1.0');
    const relue = await call(paul.app, 'items.get', { id: action.id });
    expect([(relue.item ?? relue).title, (relue.item ?? relue).state, (relue.item ?? relue).fields]).toEqual([action.title, action.state, action.fields]);

    // Un autre poste, qui a déjà la 1.0.0 (fichier au format 1), reçoit la version signée comme une nouvelle version.
    const marie = await signStation(env, 'Marie', '2026-12-22T09:00:00.000Z');
    const ancien = join(env.root, 'format-1.json');
    await call(paul.app, 'studio.exportPack', { key: KEY, version: '1.0.0', path: ancien });
    expect(JSON.parse(readFileSync(ancien, 'utf8')).formatVersion).toBe(1);
    const a1 = await call(marie.app, 'studio.readPack', { path: ancien });
    const r1 = await call(marie.app, 'studio.importPack', { path: ancien, checksum: a1.checksum });
    expect(r1.record.checksum).toBe(avant.checksum);
    const a2 = await call(marie.app, 'studio.readPack', { path: join(env.root, 'signe.json') });
    expect(a2).toMatchObject({ install: 'absent', issues: [], previous: '1.0.0', signature: { state: 'unknown' } });
    expect(a2.changes?.changes).toEqual([]);
    const r2 = await call(marie.app, 'studio.importPack', { path: join(env.root, 'signe.json'), checksum: a2.checksum });
    expect(r2.record.checksum).toBe(pub.checksum);
  });
});

describe('STU-05 : brouillon commencé avant ce changement', () => {
  it('réenregistré : au format 2, même contenu', async () => {
    const base = brouillonDAvant(v1());
    expect((await call(paul.app, 'methods.get', { key: KEY, version: '1.0.0' })).definition.formatVersion).toBe(1);
    const maj = await call(paul.app, 'methods.updateDraft', { key: KEY, version: '1.0.0', definition: { ...v1(), description: 'Reprise' }, baseChecksum: base });
    expect(maj.definition).toEqual({ ...v1(), description: 'Reprise', formatVersion: 2 });
  });

  it('publié sans retouche : figé au format 2, même contenu, empreinte juste, signable, relu après réouverture', async () => {
    const lu = brouillonDAvant(v1());
    const pub = await call(paul.app, 'methods.publish', { key: KEY, version: '1.0.0', checksum: lu });
    expect(pub.status).toBe('published');
    expect(pub.definition).toEqual({ ...v1(), formatVersion: 2 });
    expect(pub.checksum).toBe(checksumOf(pub.definition));
    const evenement = (await call(paul.app, 'history.list', { entityId: `${KEY}@1.0.0` })).find((e: { action: string }) => e.action === 'published');
    expect(evenement?.data).toEqual({ checksum: pub.checksum });
    expect((await signer(KEY, '1.0.0', 'signe.json')).signature).toBeDefined();
    const directory = paul.app.requireSession().info.directory;
    await paul.app.call('workspace.close');
    await paul.app.call('workspace.open', { directory });
    expect((await call(paul.app, 'methods.get', { key: KEY, version: '1.0.0' })).checksum).toBe(pub.checksum);
  });

  it('publication refusée : le brouillon reste tel quel', async () => {
    const lu = brouillonDAvant(v1());
    await expect(call(paul.app, 'methods.publish', { key: KEY, version: '1.0.0', checksum: 'f'.repeat(64) })).rejects.toMatchObject({ code: 'CONFLICT' });
    const d = await call(paul.app, 'methods.get', { key: KEY, version: '1.0.0' });
    expect([d.status, d.checksum, d.definition.formatVersion]).toEqual(['draft', lu, 1]);
  });
});
