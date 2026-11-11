/**
 * SM-36 — AgilePM et SAFe sur de vrais espaces : barre de publication (0 bloquant), ajout sur demande, copie publiable,
 * export puis import dans un espace vide (même empreinte), projet d’essai créé sur chaque méthode.
 * Postes simulés (une application, des espaces), jamais deux PC ; rien n’est vu par une personne.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

const KEYS = ['pret.agilepm', 'pret.safe'] as const;
const defOf = (key: string): MethodDefinition => {
  const e = METHOD_LIBRARY.find((x) => x.definition.key === key && x.definition.version === '1.0.0');
  expect(e, `${key}@1.0.0 est fournie par la bibliothèque`).toBeDefined();
  return e!.definition;
};

async function espace(nom: string, app?: BackendApp): Promise<BackendApp> {
  env ??= testEnv();
  const a = app ?? env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, nom), name: nom });
  return a;
}

describe('SM-36 critère (1) — la barre de publication ne trouve aucun bloquant', () => {
  for (const key of KEYS) {
    it(`${key} : methods.validate sans problème ; ajout sur demande sans avertissement ; une copie se publie`, async () => {
      const def = defOf(key);
      const app = await espace('barre');
      expect(await app.call('methods.validate', { definition: def as never })).toEqual({ issues: [] });
      const ajout = await app.call('methods.importDefinition', { definition: def });
      expect(ajout.created).toBe(true);
      expect(ajout.warnings).toBeUndefined();
      expect(ajout.record).toMatchObject({ key, version: '1.0.0', status: 'published', origin: 'imported' });
      const copie = await app.call('methods.createDraft', { from: { key, version: '1.0.0' } });
      expect(copie.key.startsWith('user.')).toBe(true);
      const publiee = await app.call('methods.publish', { key: copie.key, version: copie.version });
      expect(publiee.status).toBe('published');
      expect(copie.name).not.toMatch(/inspirée/);
    });
  }
});

describe('SM-36 critère (2) — export puis import dans un espace vide : même empreinte', () => {
  for (const key of KEYS) {
    it(`${key} : exportPack → readPack → importPack dans un autre espace, empreinte identique à celle de la bibliothèque`, async () => {
      const def = defOf(key);
      const app = await espace('source');
      await app.call('methods.importDefinition', { definition: def });
      const fichier = join(env!.root, `${key}.json`);
      const source = await app.call('methods.get', { key, version: '1.0.0' });
      expect(source.checksum).toBe(checksumOf(def));
      await app.call('studio.exportPack', { key, version: '1.0.0', path: fichier });
      expect(JSON.parse(readFileSync(fichier, 'utf8')).methodChecksum).toBe(source.checksum);
      await app.call('workspace.close');
      await espace('vide', app);
      expect(await app.call('methods.list', {})).not.toEqual(expect.arrayContaining([expect.objectContaining({ key })]));
      const apercu = await app.call('studio.readPack', { path: fichier });
      const importee = await app.call('studio.importPack', { path: fichier, checksum: apercu.checksum });
      expect(importee.record.checksum).toBe(checksumOf(def));
      const relue = await app.call('methods.get', { key: importee.record.key, version: '1.0.0' });
      expect(relue.checksum).toBe(checksumOf(def));
      expect(checksumOf(relue.definition)).toBe(checksumOf(def));
    });
  }
});

describe('SM-36 — un projet d’essai sur chaque méthode', () => {
  for (const key of KEYS) {
    it(`${key} : le projet se crée, la première étape est active, ses prérequis sont ceux de la méthode et celui des documents obligatoires`, async () => {
      const def = defOf(key);
      const app = await espace('projet');
      await app.call('methods.importDefinition', { definition: def });
      const projet = await app.call('projects.create', { name: 'Essai SM-36', methodKey: key, fields: { enveloppe_budgetaire: 10000 } });
      const apercu = await app.call('phases.overview', { projectId: projet.id });
      expect(apercu.current).toBe(def.phases[0]!.key);
      // Les prérequis écrits dans la méthode, plus le prérequis calculé « Documents obligatoires fournis » (SM-17) : la première étape a un document obligatoire.
      expect(apercu.checks.length).toBe(def.phases[0]!.exit!.checks.length + 1);
      expect(apercu.canApprove, 'projet vide : la première étape n’est pas validable directement').toBe(false);
      expect(apercu.checks.map((c) => c.message).join(' | ')).toMatch(/Documents obligatoires fournis/);
    });
  }
});
