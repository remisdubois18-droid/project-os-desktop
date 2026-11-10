/**
 * SM-15 — la criticité du projet de bout en bout par l'API (critères (1), (2), (6), (8) de la fiche). Application réelle sur un
 * dossier temporaire ; aucun écran. Le format 2 vient en silence de l'enregistrement (forme minimale de SM-13) : le brouillon
 * enregistré avec une criticité est en 2, sans elle il redevient la même v1, à la même empreinte. Aucun niveau n'est imposé : les
 * noms ci-dessous sont des données d'essai.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { criticalityOf, setCriticality } from '../../src/core/studio/criticality';
import { testEnv, type TestEnv } from '../helpers/backend';
import { definitionV2Essai } from '../helpers/journal-technique';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
async function espace(): Promise<BackendApp> {
  env ??= testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}

const NIVEAUX = [
  { key: 'standard', label: 'Standard' },
  { key: 'elevee', label: 'Élevée' },
  { key: 'critique', label: 'Critique' },
];
/** v1 de l'espace, avec une question en liste à trois niveaux : aucune criticité désignée. */
function v1(key = 'user.sm15'): MethodDefinition {
  const d = { ...structuredClone(phasesMethod), key, version: '1.0.0', name: 'Méthode SM-15' } as MethodDefinition;
  d.projectFields.push({ key: 'niveau', label: 'Niveau d’importance', type: 'enum', options: structuredClone(NIVEAUX) } as FieldDef);
  return d;
}

describe('SM-15 (1) : une méthode sans criticité ne change pas', () => {
  it('brouillon v1 sans criticité : enregistré tel quel, en format 1, à la même empreinte', async () => {
    const app = await espace();
    const def = v1();
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    expect(draft.definition).toEqual(def);
    expect(draft.definition.formatVersion).toBe(1);
    expect(draft.checksum).toBe(checksumOf(def));
    const maj = await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: def, baseChecksum: draft.checksum });
    expect(maj.checksum).toBe(draft.checksum);
    expect(criticalityOf(maj.definition)).toBeNull();
  });
});

describe('SM-15 (6) : le format 2 vient en silence, et repart avec la criticité', () => {
  it('criticité désignée puis retirée : format 2 puis format 1, même empreinte qu’avant', async () => {
    const app = await espace();
    const def = v1();
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    const avec = await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: setCriticality(def, 'niveau'), baseChecksum: draft.checksum });
    expect(avec.definition.formatVersion).toBe(2);
    expect(avec.definition.projectCriticality).toEqual({ field: 'niveau' });
    expect(avec.checksum).not.toBe(draft.checksum);
    expect((await app.call('methods.validate', { definition: avec.definition })).issues).toEqual([]);
    const sans = await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: setCriticality(avec.definition, null), baseChecksum: avec.checksum });
    expect(sans.definition.formatVersion).toBe(1);
    expect('projectCriticality' in sans.definition).toBe(false);
    expect(sans.checksum).toBe(draft.checksum);
  });

  it('publiée, la méthode porte la criticité : niveaux lus par le modèle, valeur saisie à la création d’un projet', async () => {
    const app = await espace();
    const def = v1();
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: setCriticality(def, 'niveau') });
    expect(draft.definition.formatVersion).toBe(2);
    await app.call('methods.publish', { key: def.key, version: def.version });
    const modele = app.requireSession().methods.model(def.key, def.version);
    expect(modele.projectCriticality).toEqual({ field: 'niveau' });
    expect(criticalityOf(modele.definition)!.levels.map((n) => n.key)).toEqual(['standard', 'elevee', 'critique']);
    const projet = await app.call('projects.create', { name: 'Projet', methodKey: def.key, fields: { niveau: 'elevee' } });
    expect((await app.call('projects.get', { id: projet.id })).project.fields.niveau).toBe('elevee');
    // La criticité est une question ordinaire : valeur vide permise.
    const libre = await app.call('projects.create', { name: 'Projet libre', methodKey: def.key });
    expect((await app.call('projects.get', { id: libre.id })).project.fields.niveau ?? null).toBeNull();
  });
});

describe('SM-15 (2) : renommer trois niveaux ne casse aucune règle', () => {
  it('libellés changés, clés gardées : la règle « au moins » reste juste, la méthode se vérifie et se publie', async () => {
    const app = await espace();
    const def = definitionV2Essai('user.sm15b') as Souple;
    def.projectFields.find((f: FieldDef) => f.key === 'criticite').options = structuredClone(NIVEAUX);
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    const renommee = structuredClone(draft.definition) as Souple;
    renommee.projectFields.find((f: FieldDef) => f.key === 'criticite').options = NIVEAUX.map((o, i) => ({ ...o, label: ['Courant', 'Sensible', 'Vital'][i]! }));
    const maj = await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: renommee, baseChecksum: draft.checksum });
    expect((await app.call('methods.validate', { definition: maj.definition })).issues).toEqual([]);
    expect(maj.definition.conditionalRules).toEqual(def.conditionalRules);
    expect(criticalityOf(maj.definition)!.levels.map((n) => [n.key, n.label])).toEqual([['standard', 'Courant'], ['elevee', 'Sensible'], ['critique', 'Vital']]);
    const pub = await app.call('methods.publish', { key: def.key, version: def.version });
    expect(pub.status).toBe('published');
  });
});

describe('SM-15 (8) : une grille ou un calcul passent par les formules existantes', () => {
  it('question « niveau » calculée par une table de correspondance sur une autre liste : valeur calculée à la création du projet', async () => {
    const app = await espace();
    const def = v1('user.sm15c') as Souple;
    def.projectFields.push({ key: 'impact', label: 'Impact', type: 'enum', options: [{ key: 'faible_i', label: 'Limité' }, { key: 'fort_i', label: 'Étendu' }] });
    def.projectFields.find((f: FieldDef) => f.key === 'niveau').formula = { op: 'lookup', field: 'impact', table: { faible_i: 'elevee', fort_i: 'critique' }, default: 'standard' };
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: setCriticality(def, 'niveau') });
    expect((await app.call('methods.validate', { definition: draft.definition })).issues).toEqual([]);
    expect(criticalityOf(draft.definition)!.computed).toBe(true);
    await app.call('methods.publish', { key: def.key, version: def.version });
    const fort = await app.call('projects.create', { name: 'Fort', methodKey: def.key, fields: { impact: 'fort_i' } });
    expect((await app.call('projects.get', { id: fort.id })).project.fields.niveau).toBe('critique');
    const faible = await app.call('projects.create', { name: 'Faible', methodKey: def.key, fields: { impact: 'faible_i' } });
    expect((await app.call('projects.get', { id: faible.id })).project.fields.niveau).toBe('elevee');
    const vide = await app.call('projects.create', { name: 'Vide', methodKey: def.key });
    expect((await app.call('projects.get', { id: vide.id })).project.fields.niveau).toBe('standard');
  });
});
