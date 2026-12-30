import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_0_0 } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { brouillon } from '../helpers/sm24-non-vide';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('méthodes fournies et choix de méthode (UC-04)', () => {
  it('installe les méthodes fournies, publiées et immuables', async () => {
    const list = await app.call('methods.list');
    expect(list.map((m) => `${m.key}@${m.version}:${m.status}`).sort()).toEqual([
      'builtin.blank@1.0.0:published',
      'builtin.blank@1.1.0:published',
      'builtin.blank@1.2.0:published',
      'builtin.board@1.0.0:published',
      'builtin.board@1.2.0:published',
      'builtin.board@1.3.0:published',
      'builtin.phases@1.0.0:published',
      'builtin.phases@1.10.0:published', // tri alphabétique : « 1.10.0 » se range après « 1.0.0 »
      'builtin.phases@1.11.0:published',
      'builtin.phases@1.12.0:published',
      'builtin.phases@1.13.0:published',
      'builtin.phases@1.14.0:published',
      'builtin.phases@1.15.0:published',
      'builtin.phases@1.16.0:published',
      'builtin.phases@1.17.0:published',
      'builtin.phases@1.3.0:published',
      'builtin.phases@1.4.0:published',
      'builtin.phases@1.5.0:published',
      'builtin.phases@1.6.0:published',
      'builtin.phases@1.7.0:published',
      'builtin.phases@1.8.0:published',
      'builtin.phases@1.9.0:published',
      'builtin.simple@1.0.0:published',
      'builtin.simple@1.1.0:published',
      'builtin.simple@1.10.0:published', // tri alphabétique : « 1.10.0 » se range après « 1.1.0 »
      'builtin.simple@1.11.0:published',
      'builtin.simple@1.12.0:published',
      'builtin.simple@1.13.0:published',
      'builtin.simple@1.14.0:published',
      'builtin.simple@1.15.0:published',
      'builtin.simple@1.16.0:published',
      'builtin.simple@1.17.0:published',
      'builtin.simple@1.18.0:published',
      'builtin.simple@1.2.0:published',
      'builtin.simple@1.3.0:published',
      'builtin.simple@1.6.0:published',
      'builtin.simple@1.7.0:published',
      'builtin.simple@1.8.0:published',
      'builtin.simple@1.9.0:published',
    ]);
    const db = app.requireSession().db;
    expect(() => db.run(`UPDATE method_versions SET definition = '{}' WHERE method_key = 'builtin.simple'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run(`DELETE FROM method_versions WHERE method_key = 'builtin.simple'`)).toThrow(/IMMUTABLE/);
  });

  it('réouverture : une version déjà là n’est ni contrôlée ni refaite ; une version absente et invalide est refusée en entier (D-668)', () => {
    const { methods, db } = app.requireSession();
    const compte = () => [db.get('SELECT count(*) AS n FROM method_versions')!.n, db.get(`SELECT count(*) AS n FROM events WHERE action = 'installed'`)!.n];
    const avant = compte();
    expect(methods.installBuiltins()).toEqual([]);
    const abimee = { ...simpleMethod_1_0_0, objectTypes: null } as unknown as MethodDefinition;
    expect(methods.installBuiltins([abimee])).toEqual([]);
    expect(() => methods.installBuiltins([{ ...simpleMethod_1_0_0, version: '0.9.0' }, { ...abimee, version: '0.9.1' }])).toThrow(/Méthode fournie invalide builtin\.simple@0\.9\.1/);
    expect(compte()).toEqual(avant);
  });

  it('associe la méthode et sa version au projet ; la méthode vierge reste utilisable', async () => {
    const p = await app.call('projects.create', { name: 'Minimal', methodKey: 'builtin.blank' });
    expect([p.methodKey, p.methodVersion]).toEqual(['builtin.blank', '1.2.0']);
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Première action' });
    const done = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'fait' });
    expect(done.state).toBe('fait');
    const detail = await app.call('projects.get', { id: p.id });
    expect(detail.method.name).toBe('Méthode vierge');
  });

  it('refuse un projet sur une méthode inconnue ou en brouillon', async () => {
    await expect(app.call('projects.create', { name: 'X', methodKey: 'inexistante' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const draft = await brouillon(app, { name: 'Ma méthode' });
    await expect(app.call('projects.create', { name: 'X', methodKey: draft.key, methodVersion: draft.version })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });
});

describe('brouillons et publication versionnée (socle UC-13/UC-14)', () => {
  it('copie une méthode fournie, la publie, puis crée une version 1.1 sans toucher aux projets existants', async () => {
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
    expect(copy.key).toBe('user.methode_simple_copie');
    expect(copy.status).toBe('draft');
    const published = await app.call('methods.publish', { key: copy.key, version: copy.version });
    expect(published.status).toBe('published');
    const project = await app.call('projects.create', { name: 'Sur copie', methodKey: copy.key });
    expect(project.methodVersion).toBe('1.0.0');

    const v11 = await app.call('methods.createDraft', { from: { key: copy.key, version: '1.0.0' } });
    expect(v11.version).toBe('1.1.0');
    const def = structuredClone(v11.definition);
    def.objectTypes[0]!.fields.push({ key: 'charge', label: 'Charge (j)', type: 'number', min: 0 });
    await app.call('methods.updateDraft', { key: v11.key, version: v11.version, definition: def });
    await app.call('methods.publish', { key: v11.key, version: v11.version });

    // Le projet existant reste sur 1.0.0 : le nouveau champ n'y existe pas.
    const again = await app.call('projects.get', { id: project.id });
    expect(again.project.methodVersion).toBe('1.0.0');
    await expect(
      app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'x', fields: { charge: 2 } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un nouveau projet prend la dernière version publiée.
    const p2 = await app.call('projects.create', { name: 'Nouveau', methodKey: copy.key });
    expect(p2.methodVersion).toBe('1.1.0');
    await expect(app.call('items.create', { projectId: p2.id, typeKey: 'action', title: 'x', fields: { charge: 2 } })).resolves.toBeTruthy();
  });

  it('refuse de publier une méthode incohérente et explique les erreurs', async () => {
    const draft = await brouillon(app, { name: 'Incohérente' });
    const def = structuredClone(draft.definition);
    def.objectTypes.push({
      key: 'tache',
      label: 'Tâche',
      pluralLabel: 'Tâches',
      refPrefix: 'T',
      traits: ['action'],
      fields: [{ key: 'niveau', label: 'Niveau', type: 'enum' }],
      workflow: 'absent',
    });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const err = await app.call('methods.publish', { key: draft.key, version: draft.version }).catch((e) => e);
    expect(err.code).toBe('VALIDATION');
    const messages = (err.details as { message: string }[]).map((i) => i.message);
    expect(messages).toContain('Le champ « Niveau » doit proposer au moins une option.');
    expect(messages).toContain('Statuts inconnus pour « Tâche » : absent.');
  });

  it('interdit de modifier une version publiée et de réserver le préfixe builtin', async () => {
    const draft = await brouillon(app, { name: 'M' });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition })).rejects.toMatchObject({
      code: 'IMMUTABLE',
    });
    await expect(app.call('methods.createDraft', { key: 'builtin.pirate' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('import de méthode sans remplacement silencieux (socle UC-13)', () => {
  it('importe une version absente, ignore une version identique, refuse une version divergente', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, key: 'org.partagee', name: 'Partagée' });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });

    // Autre espace : import d'une version absente puis réimport identique.
    const other = env.makeApp();
    await other.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    const first = await other.call('methods.importDefinition', { definition: published.definition });
    expect(first.created).toBe(true);
    expect(first.record).toMatchObject({ key: 'org.partagee', version: '1.0.0', status: 'published', origin: 'imported' });
    const again = await other.call('methods.importDefinition', { definition: published.definition });
    expect(again.created).toBe(false);

    // Même clé et version mais contenu différent : refus explicite.
    const altered = structuredClone(published.definition);
    altered.description = 'Contenu modifié ailleurs';
    await expect(other.call('methods.importDefinition', { definition: altered })).rejects.toMatchObject({ code: 'CONFLICT' });
    const unchanged = await other.call('methods.get', { key: 'org.partagee', version: '1.0.0' });
    expect(unchanged.definition.description).toBe(published.definition.description);
  });

  it('refuse une définition invalide ou usurpant une méthode fournie', async () => {
    await expect(app.call('methods.importDefinition', { definition: { format: 'autre' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const builtin = await app.call('methods.get', { key: 'builtin.simple', version: '1.0.0' });
    const fake = { ...structuredClone(builtin.definition), version: '9.0.0' };
    await expect(app.call('methods.importDefinition', { definition: fake })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Réimporter la méthode fournie identique est sans effet.
    await expect(app.call('methods.importDefinition', { definition: builtin.definition })).resolves.toMatchObject({ created: false });
  });
});

describe('dépréciation d’une version de méthode (demande B-3)', () => {
  async function twoVersions() {
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
    await app.call('methods.publish', { key: copy.key, version: copy.version });
    const v11 = await app.call('methods.createDraft', { from: { key: copy.key, version: '1.0.0' } });
    await app.call('methods.publish', { key: v11.key, version: v11.version });
    return copy.key;
  }

  it('motivée et tracée ; exclue des nouveaux projets et des migrations ; les projets existants continuent', async () => {
    const key = await twoVersions();
    const onV11 = await app.call('projects.create', { name: 'Sur 1.1', methodKey: key });
    const onV10 = await app.call('projects.create', { name: 'Sur 1.0', methodKey: key, methodVersion: '1.0.0' });
    expect(onV11.methodVersion).toBe('1.1.0');

    const dep = await app.call('methods.deprecate', { key, version: '1.1.0', reason: 'Circuit de validation erroné' });
    expect(dep).toMatchObject({ status: 'deprecated', deprecation: { by: expect.any(String), reason: 'Circuit de validation erroné' } });
    // Nouveau projet : la version par défaut devient la dernière version en vigueur ; la version archivée est refusée.
    expect((await app.call('projects.create', { name: 'Nouveau', methodKey: key })).methodVersion).toBe('1.0.0');
    await expect(app.call('projects.create', { name: 'X', methodKey: key, methodVersion: '1.1.0' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('archivée'),
    });
    await expect(app.call('projects.migrationPlan', { id: onV10.id, toVersion: '1.1.0' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Le projet existant sur la version dépréciée reste utilisable.
    await expect(app.call('items.create', { projectId: onV11.id, typeKey: 'action', title: 'Toujours possible' })).resolves.toBeTruthy();
    // Une nouvelle version doit rester supérieure à la version dépréciée.
    await app.call('methods.createDraft', { from: { key, version: '1.0.0' }, key, version: '1.0.5' });
    await expect(app.call('methods.publish', { key, version: '1.0.5' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('1.1.0'),
    });

    const hist = await app.call('history.list', { entityId: `${key}@1.1.0` });
    // SM-11 : l'action s'appelle « archived » (les anciennes lignes « deprecated » du Journal ne changent pas : sm11-versions).
    expect(hist[0]).toMatchObject({ action: 'archived', data: { reason: 'Circuit de validation erroné' } });
  });

  it('réversible : remise en service, et refus des cas incohérents', async () => {
    const key = await twoVersions();
    await expect(app.call('methods.reinstate', { key, version: '1.1.0' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('methods.deprecate', { key, version: '1.1.0', reason: 'Test' });
    await expect(app.call('methods.deprecate', { key, version: '1.1.0', reason: 'Encore' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const back = await app.call('methods.reinstate', { key, version: '1.1.0' });
    expect(back).toMatchObject({ status: 'published', deprecation: null });
    expect((await app.call('projects.create', { name: 'Après', methodKey: key })).methodVersion).toBe('1.1.0');
    // La définition n'a jamais changé (empreinte identique).
    expect(back.checksum).toBe((await app.call('methods.get', { key, version: '1.1.0' })).checksum);
    const draft = await brouillon(app, { name: 'Brouillon' });
    await expect(app.call('methods.deprecate', { key: draft.key, version: draft.version, reason: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const actions = (await app.call('history.list', { entityId: `${key}@1.1.0` })).map((e) => e.action);
    expect(actions.slice(0, 2)).toEqual(['restored', 'archived']);
  });

  it('une méthode fournie peut être dépréciée dans l’espace sans être modifiée', async () => {
    // La méthode vierge a trois versions publiées : elle n'est plus proposée que si les trois sont dépréciées.
    const old = await app.call('methods.deprecate', { key: 'builtin.blank', version: '1.0.0', reason: 'Non utilisée dans notre service' });
    expect(old.status).toBe('deprecated');
    await app.call('methods.deprecate', { key: 'builtin.blank', version: '1.1.0', reason: 'Non utilisée dans notre service' });
    const dep = await app.call('methods.deprecate', { key: 'builtin.blank', version: '1.2.0', reason: 'Non utilisée dans notre service' });
    expect(dep.status).toBe('deprecated');
    await expect(app.call('projects.create', { name: 'X', methodKey: 'builtin.blank' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('blocs de modules contrôlés hors du Studio (écart EC-15, réponse G-1)', () => {
  // Bloc « modules.risks » invalide : échelle sans niveau (le validateur du module Risques le refuse).
  const invalidRisks = { types: [{ typeKey: 'inexistant' }] };

  it('publication refusée tant que le bloc d’un module est invalide ; validation qui le signale', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.blocs', name: 'Blocs' });
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), risks: invalidRisks } };
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });

    const issues = (await app.call('methods.validate', { definition })).issues;
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.path?.startsWith('modules.risks'))).toBe(true);

    const refused = app.call('methods.publish', { key: draft.key, version: draft.version });
    await expect(refused).rejects.toMatchObject({ code: 'VALIDATION', message: 'La configuration d’un module contient des erreurs à corriger avant publication.' });
    await expect(refused).rejects.toMatchObject({ details: expect.arrayContaining([expect.objectContaining({ path: expect.stringMatching(/^modules\.risks/) })]) });
    expect((await app.call('methods.get', { key: draft.key, version: draft.version })).status).toBe('draft');

    // Bloc retiré : publication acceptée.
    const { risks: _risks, ...others } = definition.modules;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...definition, modules: others } });
    expect((await app.call('methods.publish', { key: draft.key, version: draft.version })).status).toBe('published');
  });

  it('import d’une définition au bloc invalide : refusé, rien d’écrit (SM-04, ARB-R-21 ; le relais du fichier du projet garde l’avertissement : sm04-relais) ; bloc valide sans avertissement', async () => {
    const base = (await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' })).definition;
    const before = (await app.call('history.list', { limit: 1000 })).length;
    const refused = app.call('methods.importDefinition', { definition: { ...base, key: 'venue.ailleurs', name: 'Venue d’ailleurs', modules: { risks: invalidRisks } } });
    await expect(refused).rejects.toMatchObject({ code: 'VALIDATION', message: 'Cette méthode contient des erreurs : elle ne peut pas être importée.' });
    await expect(refused).rejects.toMatchObject({ details: expect.arrayContaining([expect.objectContaining({ path: expect.stringMatching(/^modules\.risks/) })]) });
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === 'venue.ailleurs')).toBe(false);
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before);

    const clean = await app.call('methods.importDefinition', { definition: { ...base, key: 'venue.propre', name: 'Propre' } });
    expect(clean.created).toBe(true);
    expect(clean.warnings).toBeUndefined();
  });

  it('bloc d’un module absent de cette installation : conservé sans contrôle', async () => {
    const base = (await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' })).definition;
    const imported = await app.call('methods.importDefinition', { definition: { ...base, key: 'venue.autre', name: 'Autre', modules: { module_futur: { reglage: 1 } } } });
    expect(imported.warnings).toBeUndefined();
    expect(imported.record.definition.modules).toEqual({ module_futur: { reglage: 1 } });
  });
});
