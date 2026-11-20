/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) — dans un espace réel, pour chacune des dix clés de la bibliothèque :
 * un projet créé sur la version la plus récente d'avant ce lot garde sa version (vue « Documents ») ; la version nouvelle est
 * d'abord importée dans l'espace (`methods.importDefinition`), puis le projet est migré par `projects.migrate` (choix d'une
 * personne) : éléments gardés, vue `documents` gardée (même clé, mêmes colonnes), libellé « Registre des documents » lu par
 * `projects.get`. Un projet neuf sur la version nouvelle a la vue nouvelle d'emblée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const CAS = [
  ['pret.etapes', '2.0.0', '2.1.0'],
  ['pret.cinq_temps', '2.0.0', '2.1.0'],
  ['pret.iterations_courtes', '2.0.0', '2.1.0'],
  ['pret.flux', '2.0.0', '2.1.0'],
  ['pret.cycle_v', '2.0.0', '2.1.0'],
  ['pret.services', '2.0.0', '2.1.0'],
  ['pret.agile', '1.0.0', '1.1.0'],
  ['pret.agilepm', '1.0.0', '1.1.0'],
  ['pret.safe', '1.0.0', '1.1.0'],
  ['pret.hybride', '1.0.0', '1.1.0'],
] as const;

const def = (key: string, version: string): MethodDefinition => {
  const e = METHOD_LIBRARY.find((x) => x.definition.key === key && x.definition.version === version);
  if (!e) throw new Error(`${key}@${version} absente de la bibliothèque`);
  return e.definition;
};

/** Valeur d'exemple valide pour les champs d'un type (même règle que `stu-bibliotheque.test.ts`). */
function sample(d: MethodDefinition, typeKey: string): Record<string, unknown> {
  const type = d.objectTypes.find((t) => t.key === typeKey)!;
  const out: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference') continue;
    if (f.type === 'enum') out[f.key] = f.options![0]!.key;
    else if (f.type === 'number') out[f.key] = 3;
    else if (f.type === 'date') out[f.key] = '2026-11-20';
    else if (f.type === 'person') out[f.key] = 'Alex Durand';
    else if (f.type === 'text' || f.type === 'longtext') out[f.key] = 'Exemple';
  }
  return out;
}

const vueDocuments = (d: { views: { key: string; label: string; columns?: unknown }[] }) => d.views.find((v) => v.key === 'documents');

describe('METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS : migration vers la version « Registre des documents »', () => {
  for (const [key, avant, apres] of CAS) {
    it(`${key} ${avant} → ${apres} : importée puis migrée ; éléments et vue gardés, libellé nouveau`, async () => {
      const source = def(key, avant);
      await app.call('methods.importDefinition', { definition: source });
      const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: key, methodVersion: avant });
      const docType = source.objectTypes.find((t) => t.traits.includes('document'))!.key;
      const actType = source.objectTypes.find((t) => t.traits.includes('action'))!.key;
      await app.call('items.create', { projectId: p0.id, typeKey: docType, title: 'Note de cadrage', fields: sample(source, docType) as never });
      await app.call('items.create', { projectId: p0.id, typeKey: actType, title: 'Action', fields: sample(source, actType) as never });
      const itemsAvant = await app.call('items.list', { projectId: p0.id });

      // Le projet existant garde sa version, et la vue « Documents ».
      const g0 = await app.call('projects.get', { id: p0.id });
      expect(g0.project.methodVersion).toBe(avant);
      expect(vueDocuments(g0.method.definition)?.label).toBe('Documents');

      // Sans import préalable, la version nouvelle n'est pas une cible.
      await expect(app.call('projects.migrate', { id: p0.id, rev: g0.project.rev, toVersion: apres })).rejects.toBeDefined();
      expect((await app.call('projects.get', { id: p0.id })).project.methodVersion).toBe(avant);

      const ajout = await app.call('methods.importDefinition', { definition: def(key, apres) });
      expect(ajout.created).toBe(true);
      expect(ajout.record).toMatchObject({ key, version: apres, status: 'published' });

      // Toujours rien de changé tant que personne ne migre.
      expect((await app.call('projects.get', { id: p0.id })).project.methodVersion).toBe(avant);
      const plan = await app.call('projects.migrationPlan', { id: p0.id, toVersion: apres });
      expect(plan.blocking).toEqual([]);
      expect(plan.dataLoss).toEqual([]);

      const { project } = await app.call('projects.migrate', { id: p0.id, rev: (await app.call('projects.get', { id: p0.id })).project.rev, toVersion: apres });
      expect(project.methodVersion).toBe(apres);
      const g1 = await app.call('projects.get', { id: p0.id });
      expect(g1.method.version).toBe(apres);
      const vue = vueDocuments(g1.method.definition);
      expect(vue?.label).toBe('Registre des documents');
      expect(vue?.columns).toEqual(vueDocuments(source)?.columns);
      expect(g1.method.definition.views.filter((v) => v.label === 'Documents')).toEqual([]);
      expect(g1.method.definition.views.map((v) => v.key)).toEqual(source.views.map((v) => v.key));
      const strip = (items: typeof itemsAvant) => items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, state: i.state, fields: i.fields }));
      expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsAvant));

      // Un projet neuf sur la version nouvelle a la vue nouvelle d'emblée ; la version source reste disponible.
      const p1 = await app.call('projects.create', { name: 'Neuf', methodKey: key, methodVersion: apres });
      expect(vueDocuments((await app.call('projects.get', { id: p1.id })).method.definition)?.label).toBe('Registre des documents');
      const p2 = await app.call('projects.create', { name: 'Resté', methodKey: key, methodVersion: avant });
      expect(vueDocuments((await app.call('projects.get', { id: p2.id })).method.definition)?.label).toBe('Documents');
    });
  }
});
