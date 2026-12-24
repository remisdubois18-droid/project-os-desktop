/** D-613 par l'API réelle : fiches uniques, renommage, fusion, import, désignation et refus comme responsable ou ressource. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { classValuesOf } from '../../src/backend/modules/providers/contexts/classes';
import { normalizeFieldValue } from '../../src/core/domain/fields';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { parseDocumentValue } from '../../src/core/documents/sources';
import { designatedOn } from '../../src/core/people/designation';
import { validateFinanceConfig, resolveFinanceConfig } from '../../src/core/finance/config';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeTotaux } from '../fixtures/totaux';

const CHAMP = { key: 'participants', label: 'Participants', type: 'people' as const };
const methode = (): MethodDefinition => {
  const def = methodeTotaux();
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, CHAMP, { key: 'pilote', label: 'Pilote', type: 'person' as const }], roles: { assignee: 'pilote' } } : t)) };
};
let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methode() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.totaux' })).id;
});
afterEach(() => env.cleanup());

const create = (participants: string[]) => app.call('items.create', { projectId, typeKey: 'action', title: 'Atelier', fields: { participants } });
const cited = async (id: string) => (await app.call('items.get', { id })).fields.participants;

describe('fiches uniques', () => {
  it('inscrit les noms nouveaux, refuse un nom voisin, garde une personne une seule fois', async () => {
    const item = await create(['Alex Durand', ' Sam Petit ', 'Alex Durand']);
    expect(item.fields.participants).toEqual(['Alex Durand', 'Sam Petit']);
    expect((await app.call('people.list')).people.map((p) => p.name).sort()).toEqual(['Alex Durand', 'Sam Petit']);
    await expect(create(['alex durand'])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(create(['Durand, Alex'])).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.update', { id: item.id, rev: item.rev, fields: { participants: [] } })).fields.participants).toBeUndefined();
  });

  it('un renommage suit, une fusion ne laisse pas de doublon, une fiche citée ne se retire pas', async () => {
    const item = await create(['Alex Durand', 'Sam Petit', 'S. Petit-Jean']);
    const people = (await app.call('people.list')).people;
    const alex = people.find((p) => p.name === 'Alex Durand')!;
    await app.call('people.rename', { id: alex.id, name: 'Alex Martin' });
    expect(await cited(item.id)).toEqual(['Alex Martin', 'Sam Petit', 'S. Petit-Jean']);
    await app.call('people.merge', { keep: 'Sam Petit', absorb: 'S. Petit-Jean', confirmed: true });
    expect(await cited(item.id)).toEqual(['Alex Martin', 'Sam Petit']);
    await expect(app.call('people.remove', { id: alex.id })).rejects.toBeTruthy();
    // L'ancienne écriture, choisie à nouveau, devient le nom de la fiche.
    expect((await create(['Alex Durand'])).fields.participants).toEqual(['Alex Martin']);
  });

  it('un fichier importé sépare les noms', async () => {
    const path = join(env.workspacesDir, 'actions.csv');
    writeFileSync(path, 'Titre;Participants\nRevue;Alex Durand | Sam Petit\n');
    const target = { target: { projectId }, sourcePath: path, typeKey: 'action' };
    const p = await app.call('imports.preview', target);
    await app.call('imports.execute', { ...target, fingerprint: p.fingerprint });
    const [item] = await app.call('items.list', { projectId });
    expect(item!.fields.participants).toEqual(['Alex Durand', 'Sam Petit']);
  });
});

describe('ce que le champ change, et ne change pas', () => {
  it('chaque personne citée est désignée ; jamais une personne absente', () => {
    const subject = { typeKey: 'action', subject: { fields: { participants: ['Alex Durand', 'Sam Petit'] } } };
    expect(designatedOn(subject, 'Sam Petit', methode())).toBe(true);
    expect(designatedOn(subject, 'Lou Morel', methode())).toBe(false);
  });
  it('chaque nom est connu avant un envoi à une IA', () => {
    expect(classValuesOf(methode(), 'action', { participants: ['Alex Durand', 'Sam Petit'] }).map((v) => [v.key, v.value])).toEqual([['project.people', 'Alex Durand'], ['project.people', 'Sam Petit']]);
  });
  it('ni responsable, ni ressource de la charge', () => {
    const as = (roles: Record<string, string>): MethodDefinition => ({ ...methode(), objectTypes: methode().objectTypes.map((t) => (t.key === 'action' ? { ...t, roles } : t)) });
    expect(validateMethodDefinition(as({ assignee: 'pilote' })).ok).toBe(true);
    expect(validateMethodDefinition(as({ assignee: 'participants' })).ok).toBe(false);
    const load = (resourceField: string) => ({ workload: { types: [{ typeKey: 'action', loadField: 'cout', resourceField }], period: 'week', unit: 'j' } });
    const issues = (field: string) => JSON.stringify(resolveFinanceConfig({ ...methode(), modules: { finance: load(field) } } as MethodDefinition));
    expect(validateFinanceConfig(load('participants')).config).toBeTruthy();
    expect(issues('participants')).toMatch(/Ressource/);
    expect(issues('pilote')).not.toMatch(/Ressource/);
  });
  it('valeur relue d’un document, et bornes', () => {
    expect(parseDocumentValue(CHAMP, 'Alex Durand, Sam Petit')).toEqual({ value: ['Alex Durand', 'Sam Petit'] });
    expect(normalizeFieldValue(CHAMP, Array.from({ length: 51 }, (_, i) => `P${i}`)).issue).toMatch(/plus de 50/);
    expect(normalizeFieldValue(CHAMP, 12).issue).toBeTruthy();
  });
});
