/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) — dans un espace réel, pour chacune des dix clés de la bibliothèque : un projet
 * créé sur la version d'avant ce lot garde sa version et ses mots (« Montant engagé », « Montant réalisé ») ; la version nouvelle
 * est d'abord importée dans l'espace (`methods.importDefinition`), puis le projet est migré par `projects.migrate` (choix d'une
 * personne) : éléments et valeurs gardés sous les mêmes clés, mots nouveaux (« Montant commandé », « Montant payé ») lus par
 * `projects.get`, message nouveau de la condition de « Commander ». Un projet neuf sur la version nouvelle a les mots nouveaux d'emblée.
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
  ['pret.etapes', '2.1.0', '2.2.0'],
  ['pret.cinq_temps', '2.1.0', '2.2.0'],
  ['pret.iterations_courtes', '2.1.0', '2.2.0'],
  ['pret.flux', '2.1.0', '2.2.0'],
  ['pret.cycle_v', '2.1.0', '2.2.0'],
  ['pret.services', '2.1.0', '2.2.0'],
  ['pret.agile', '1.1.0', '1.2.0'],
  ['pret.agilepm', '1.1.0', '1.2.0'],
  ['pret.safe', '1.1.0', '1.2.0'],
  ['pret.hybride', '1.1.0', '1.2.0'],
] as const;

const def = (key: string, version: string): MethodDefinition => {
  const e = METHOD_LIBRARY.find((x) => x.definition.key === key && x.definition.version === version);
  if (!e) throw new Error(`${key}@${version} absente de la bibliothèque`);
  return e.definition;
};

/** Valeur d'exemple valide pour les champs d'un type (même règle que `bibliotheque-registre-documents.test.ts`). */
function sample(d: MethodDefinition, typeKey: string): Record<string, unknown> {
  const type = d.objectTypes.find((t) => t.key === typeKey)!;
  const out: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference') continue;
    if (f.type === 'enum') out[f.key] = f.options![0]!.key;
    else if (f.type === 'number') out[f.key] = 3;
    else if (f.type === 'date') out[f.key] = '2026-11-24';
    else if (f.type === 'person') out[f.key] = 'Alex Durand';
    else if (f.type === 'text' || f.type === 'longtext') out[f.key] = 'Exemple';
  }
  return out;
}

const libelle = (d: MethodDefinition, champ: string) => d.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields.find((f) => f.key === champ)?.label;
/** Messages des conditions des transitions « Commander » et « Payer » du flux `achat`. */
const messages = (d: MethodDefinition) => {
  const flux = d.workflows.find((w) => w.key === 'achat')!;
  const msg = (label: string) => flux.transitions!.find((t) => t.label === label)!.conditions!.map((c) => (c as { message?: string }).message);
  return { commander: msg('Commander'), payer: msg('Payer') };
};

describe('METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) : migration vers la version « mots du budget »', () => {
  for (const [key, avant, apres] of CAS) {
    it(`${key} ${avant} → ${apres} : importée puis migrée ; ligne budgétaire et valeurs gardées, mots nouveaux`, async () => {
      const source = def(key, avant);
      await app.call('methods.importDefinition', { definition: source });
      const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: key, methodVersion: avant });
      const ligne = await app.call('items.create', {
        projectId: p0.id, typeKey: 'ligne_budgetaire', title: 'Achat de licences',
        fields: { ...sample(source, 'ligne_budgetaire'), montant_engage: 6000, montant_realise: 3000 } as never,
      });
      const itemsAvant = await app.call('items.list', { projectId: p0.id });

      // Le projet existant garde sa version et ses mots d'avant.
      const g0 = await app.call('projects.get', { id: p0.id });
      expect(g0.project.methodVersion).toBe(avant);
      expect(libelle(g0.method.definition, 'montant_engage')).toBe('Montant engagé');
      expect(libelle(g0.method.definition, 'montant_realise')).toBe('Montant réalisé');
      expect(messages(g0.method.definition).commander).toEqual(['Renseignez le montant engagé.']);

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
      expect(libelle(g1.method.definition, 'montant_engage')).toBe('Montant commandé');
      expect(libelle(g1.method.definition, 'montant_realise')).toBe('Montant payé');
      expect(messages(g1.method.definition)).toEqual({ commander: ['Renseignez le montant commandé.'], payer: ['Renseignez le montant payé.'] });
      expect(JSON.stringify(g1.method.definition)).not.toMatch(/Montant engagé|Montant réalisé|montant engagé|montant réalisé|engagée puis réalisée/);

      // Éléments et valeurs gardés sous les mêmes clés : commandé 6 000, payé 3 000.
      const apresItems = await app.call('items.list', { projectId: p0.id });
      const strip = (items: typeof itemsAvant) => items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, state: i.state, fields: i.fields }));
      expect(strip(apresItems)).toEqual(strip(itemsAvant));
      const gardee = apresItems.find((i) => i.id === ligne.id)!;
      expect(gardee.fields).toMatchObject({ montant_engage: 6000, montant_realise: 3000 });

      // Un projet neuf sur la version nouvelle a les mots nouveaux d'emblée ; la version source reste disponible, avec ses mots.
      const p1 = await app.call('projects.create', { name: 'Neuf', methodKey: key, methodVersion: apres });
      expect(libelle((await app.call('projects.get', { id: p1.id })).method.definition, 'montant_engage')).toBe('Montant commandé');
      const p2 = await app.call('projects.create', { name: 'Resté', methodKey: key, methodVersion: avant });
      expect(libelle((await app.call('projects.get', { id: p2.id })).method.definition, 'montant_engage')).toBe('Montant engagé');
    });
  }
});
