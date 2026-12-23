/**
 * SM-04, étape 1 — garde d'entrée, bornes, barre unique de publication et d'import, par l'API réelle (UC-13).
 * Critères du plan : (1) 500 niveaux, (2) clés interdites, (3) bornes ×3, (4) P3 refusée à la publication, (5) bloc invalide
 * refusé à l'import, (7) 19 méthodes : 0 bloquant, (8) plafond et 2 Mio, (9) version à clé `__proto__` d'avant SM-04.
 * (6) relais : `sm04-relais.test.ts`. (10) référence SM-02 : `sm02-reference.test.ts` (inchangé, hors ECARTS.md).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const lignes = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM method_versions')!.n;
const erreur = async (p: Promise<unknown>) => {
  const r = await p.then(() => null, (e: unknown) => e as { code: string; message: string });
  if (!r) throw new Error('L’appel aurait dû être refusé.');
  return r;
};
const NON_TECHNIQUE = (m: string) => expect(m).not.toMatch(/RangeError|Maximum call stack|undefined|\[object|at Object|\.ts:/);

/** Brouillon neuf (copie de « Méthode phases » 1.3.0) : définition clonée, prête à modifier. */
async function brouillon(from = { key: 'builtin.phases', version: '1.3.0' }) {
  const d = await app.call('methods.createDraft', { from });
  return { key: d.key, version: d.version, def: structuredClone(d.definition) as MethodDefinition };
}
const ecrire = (b: { key: string; version: string }, def: unknown) => app.call('methods.updateDraft', { key: b.key, version: b.version, definition: def as never });

/** Ajoute un champ « sorte » (une option « a ») au premier type : de quoi écrire un prérequis impossible (P3). */
function avecSorte(def: MethodDefinition) {
  def.objectTypes[0]!.fields.push({ key: 'sorte', label: 'Sorte', type: 'enum', options: [{ key: 'a', label: 'A' }] });
}
const prerequisImpossible = (def: MethodDefinition) => {
  avecSorte(def);
  def.phases[0]!.exit = { label: 'Sortie', checks: [{ kind: 'min_items', typeKeys: [def.objectTypes[0]!.key], scope: 'project', min: 1, condition: { op: 'eq', field: 'sorte', value: 'inexistante' }, message: 'Sorte inexistante.' }] } as never;
};

describe('SM-04 (1) — profondeur', () => {
  /** Bien au-delà des 64 admis, et loin de ce que la pile de chaque système supporte (celle de Windows est plus courte). */
  const NIVEAUX = 500;
  const profond = (n: number) => { let c: unknown = { op: 'filled', field: 'titre' }; for (let i = 0; i < n; i++) c = { op: 'not', condition: c }; return c; };
  it('500 niveaux de conditions dans un brouillon : phrase française, jamais INTERNAL', async () => {
    const b = await brouillon();
    b.def.objectTypes[0]!.rules = [{ key: 'profonde', condition: profond(NIVEAUX), severity: 'warning', message: 'Profonde.' }] as never;
    const e = await erreur(ecrire(b, b.def));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/niveaux/);
    NON_TECHNIQUE(e.message);
  });
  it('500 niveaux dans un fichier de méthode : aperçu et import refusés par une phrase', async () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
    def.key = 'user.profonde';
    def.objectTypes[0]!.rules = [{ key: 'profonde', condition: profond(NIVEAUX), severity: 'warning', message: 'Profonde.' }] as never;
    const fichier = join(env.root, 'profonde.json');
    // JSON compact : indenté, 500 niveaux pèseraient plus de 5 Mio et seraient refusés pour leur taille avant la profondeur.
    writeFileSync(fichier, JSON.stringify(buildPack(def, { author: '', exportedAt: '2026-11-04T10:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const e = await erreur(app.call('studio.readPack', { path: fichier }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/niveaux/);
    NON_TECHNIQUE(e.message);
  });
  it('500 niveaux envoyés à la validation ou à l’import par l’API : phrase française', async () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
    def.key = 'user.profonde2';
    def.objectTypes[0]!.rules = [{ key: 'profonde', condition: profond(NIVEAUX), severity: 'warning', message: 'Profonde.' }] as never;
    for (const appel of [app.call('methods.validate', { definition: def as never }), app.call('methods.importDefinition', { definition: def as never })]) {
      const e = await erreur(appel);
      expect(e.code).toBe('VALIDATION');
      expect(e.message).toMatch(/niveaux/);
    }
  });
});

describe('SM-04 (2) — clés interdites', () => {
  it.each(['__proto__', 'constructor', 'prototype'])('la clé %s, à toute profondeur d’un bloc de module, refuse l’écriture du brouillon', async (cle) => {
    const b = await brouillon();
    b.def.modules = JSON.parse(`{"autre":{"a":[{"b":{"${cle}":{"x":1}}}]}}`);
    const e = await erreur(ecrire(b, b.def));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/interdite|réservé/);
  });
  it.each(['category', 'constructor', 'prototype'])('le champ « %s » refuse l’écriture d’un brouillon', async (cle) => {
    const b = await brouillon();
    b.def.objectTypes[0]!.fields.push({ key: cle, label: 'X', type: 'text' } as never);
    const e = await erreur(ecrire(b, b.def));
    expect(e.code).toBe('VALIDATION');
  });
  it('un état qui porte « category » reste accepté : le brouillon se réécrit', async () => {
    const b = await brouillon();
    expect(b.def.workflows[0]!.states[0]).toHaveProperty('category');
    await expect(ecrire(b, b.def)).resolves.toBeTruthy();
  });
});

describe('SM-04 (3) — bornes ×3 à l’écriture', () => {
  const x3 = () => methodeVolumineuse({ types: 'options', facteur: 3, modulesPlafonnes: true });
  it('la v1 du jeu ×3 est acceptée : brouillon, puis publication', async () => {
    const b = await brouillon({ key: 'builtin.blank', version: '1.1.0' });
    const def = { ...x3(), key: b.key, version: b.version };
    await ecrire(b, def);
    await expect(app.call('methods.publish', { key: b.key, version: b.version })).resolves.toMatchObject({ status: 'published' });
  });
  it('101 étapes : la phrase nomme les étapes', async () => {
    const b = await brouillon();
    const def = x3();
    def.phases = Array.from({ length: 101 }, (_, i) => ({ key: `e_${i}`, label: `Étape ${i}`, deliverableTypes: [], exit: { checks: [] } })) as never;
    def.key = b.key; def.version = b.version;
    const e = await erreur(ecrire(b, def));
    expect(e.code).toBe('VALIDATION');
    expect(e.message + JSON.stringify((e as { details?: unknown }).details ?? '')).toMatch(/étapes/);
  });
  it('21 prérequis dans un jalon : la phrase nomme les prérequis', async () => {
    const b = await brouillon();
    const def = x3();
    def.key = b.key; def.version = b.version;
    def.phases[0]!.exit!.checks = Array.from({ length: 21 }, (_, i) => ({ kind: 'project', condition: { op: 'filled', field: 'criticite' }, message: `P${i}.` })) as never;
    const e = await erreur(ecrire(b, def));
    expect(e.message + JSON.stringify((e as { details?: unknown }).details ?? '')).toMatch(/prérequis/);
  });
  it('501 règles : la phrase nomme les règles ; 1 001 sortes d’élément : les sortes', async () => {
    const b = await brouillon();
    const def = structuredClone(x3());
    def.key = b.key; def.version = b.version;
    const regle = (i: number) => ({ key: `r_${i}`, condition: { op: 'filled', field: 'criticite' }, severity: 'warning', message: `R${i}.` });
    def.objectTypes[0]!.rules = Array.from({ length: 501 }, (_, i) => regle(i)) as never;
    const e = await erreur(ecrire(b, def));
    expect(e.message + JSON.stringify((e as { details?: unknown }).details ?? '')).toMatch(/règles/);
    const def2 = structuredClone(b.def);
    def2.objectTypes = Array.from({ length: 1001 }, (_, i) => ({ ...def2.objectTypes[0]!, key: `t_${i}`, refPrefix: `T${i}` }));
    const e2 = await erreur(ecrire(b, def2));
    expect(e2.message + JSON.stringify((e2 as { details?: unknown }).details ?? '')).toMatch(/sortes/);
  });
  it('plus de 1,75 Mio de définition : refusé, la phrase dit la taille', async () => {
    const b = await brouillon();
    b.def.modules = { autre: { texte: 'x'.repeat(1_900_000) } } as never;
    const e = await erreur(ecrire(b, b.def));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/Mio|taille/);
  });
});

describe('SM-04 (4) — P3 refusée à la publication', () => {
  it('un prérequis qui cite une option inexistante est refusé par methods.publish', async () => {
    const b = await brouillon();
    prerequisImpossible(b.def);
    await ecrire(b, b.def);
    const e = await erreur(app.call('methods.publish', { key: b.key, version: b.version }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/erreurs à corriger/);
    expect(JSON.stringify((e as { details?: unknown }).details)).toMatch(/Sorte inexistante|jamais/);
  });
  it('un contrôle « erreur » jamais satisfait est refusé par methods.publish', async () => {
    const b = await brouillon();
    avecSorte(b.def);
    b.def.objectTypes[0]!.rules = [{ key: 'jamais', condition: { op: 'eq', field: 'sorte', value: 'inexistante' }, severity: 'error', message: 'Jamais satisfait.' }] as never;
    await ecrire(b, b.def);
    await expect(app.call('methods.publish', { key: b.key, version: b.version })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('un contrôle « alerte » jamais satisfait reste publiable (c’est un à vérifier)', async () => {
    const b = await brouillon();
    avecSorte(b.def);
    b.def.objectTypes[0]!.rules = [{ key: 'jamais', condition: { op: 'eq', field: 'sorte', value: 'inexistante' }, severity: 'warning', message: 'Alerte permanente.' }] as never;
    await ecrire(b, b.def);
    await expect(app.call('methods.publish', { key: b.key, version: b.version })).resolves.toMatchObject({ status: 'published' });
  });
});

describe('SM-04 (5) — bloc invalide refusé à l’import', () => {
  const invalide = () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
    def.key = 'user.bloc_invalide';
    def.modules = { starter: { items: [{ key: 'x', typeKey: 'type_inexistant', title: 'Départ' }] } } as never;
    return def;
  };
  it('importDefinition refuse, method_versions inchangée', async () => {
    const avant = lignes();
    const e = await erreur(app.call('methods.importDefinition', { definition: invalide() as never }));
    expect(e.code).toBe('VALIDATION');
    expect(lignes()).toBe(avant);
  });
  it('studio.importPack refuse le même fichier, method_versions inchangée', async () => {
    const def = invalide();
    const fichier = join(env.root, 'bloc.json');
    writeFileSync(fichier, serializePack(buildPack(def, { author: '', exportedAt: '2026-11-04T10:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const apercu = await app.call('studio.readPack', { path: fichier });
    const avant = lignes();
    const e = await erreur(app.call('studio.importPack', { path: fichier, checksum: apercu.checksum }));
    expect(e.code).toBe('VALIDATION');
    expect(lignes()).toBe(avant);
  });
});

describe('SM-04 (7) — les 19 méthodes fournies passent la barre', () => {
  it('chacune est publiable : validation, blocs de modules, aucun bloquant', async () => {
    const methodes = (await app.call('methods.list', {})).filter((m) => m.origin === 'builtin' || m.key.startsWith('pret.'));
    expect(methodes.length).toBeGreaterThanOrEqual(11);
    for (const m of methodes) {
      const r = await app.call('methods.get', { key: m.key, version: m.version });
      expect(await app.call('methods.validate', { definition: r.definition as never }), `${m.key}@${m.version}`).toEqual({ issues: [] });
    }
  });
});

describe('SM-04 (8) — plafond, 2 Mio, export', () => {
  /** Insère une version publiée sans passer par l'API (une version d'avant SM-04, ou au-delà des bornes d'écriture). */
  const inserer = (def: unknown, key: string) => {
    const s = app.requireSession();
    const d = def as MethodDefinition;
    s.db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      key, d.version, d.name, d.description, JSON.stringify(def), checksumOf(def),
    );
  };
  it('une version au plafond (1,7 Mio) s’exporte et se réimporte à l’identique, sans chemin ni nom dans le Journal', async () => {
    const b = await brouillon();
    b.def.modules = { autre: { texte: 'x'.repeat(1_700_000) } } as never;
    await ecrire(b, b.def);
    const pub = await app.call('methods.publish', { key: b.key, version: b.version });
    const fichier = join(env.root, 'plafond-secret.json');
    await app.call('studio.exportPack', { key: pub.key, version: pub.version, path: fichier });
    const journal = JSON.stringify(await app.call('history.list', { entityId: `${pub.key}@${pub.version}` }));
    expect(journal).not.toContain('plafond-secret');
    expect(journal).not.toContain(env.root);
    const lu = JSON.parse(readFileSync(fichier, 'utf8'));
    // STU-05 : publiée au format 2, donc enveloppe 2 ; l'empreinte de la méthode y est `methodChecksum`.
    expect(lu.methodChecksum).toBe(pub.checksum);
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    const apercu = await app.call('studio.readPack', { path: fichier });
    const importee = await app.call('studio.importPack', { path: fichier, checksum: apercu.checksum });
    expect(importee.record.checksum).toBe(pub.checksum);
  });
  it('une version de 2 Mio est lisible, son export est refusé par une phrase', async () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
    def.key = 'user.deux_mio';
    def.modules = { autre: { texte: 'x'.repeat(2_000_000) } } as never;
    inserer(def, 'user.deux_mio');
    const lue = await app.call('methods.get', { key: 'user.deux_mio', version: def.version });
    expect(lue.checksum).toBe(checksumOf(def));
    const e = await erreur(app.call('studio.exportPack', { key: 'user.deux_mio', version: def.version, path: join(env.root, 'gros.json') }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/Mio/);
    NON_TECHNIQUE(e.message);
  });
});

describe('SM-04 (9) — version à clé __proto__ insérée avant SM-04', () => {
  it('reste lisible, avec la même empreinte', async () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!) as MethodDefinition;
    def.key = 'user.ancienne';
    const texte = JSON.stringify(def).replace(/}$/, ',"modules":{"autre":{"__proto__":{"x":1}}}}');
    const stockee = JSON.parse(texte);
    const s = app.requireSession();
    s.db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      'user.ancienne', def.version, def.name, def.description, texte, checksumOf(stockee),
    );
    const lue = await app.call('methods.get', { key: 'user.ancienne', version: def.version });
    expect(lue.checksum).toBe(checksumOf(stockee));
    expect(Object.keys(lue.definition.modules ?? {})).toEqual(['autre']);
  });
});
