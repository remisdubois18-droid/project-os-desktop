/** D-595 et D-596 par l'API réelle : création, modification, changement de statut, Journal et fiche du projet. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeIncident } from '../fixtures/champs-sous-condition';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeIncident() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.incidents' })).id;
});
afterEach(() => env.cleanup());

const create = (fields: Record<string, string | number | boolean>) => app.call('items.create', { projectId, typeKey: 'incident', title: 'Écran noir', fields });

describe('champs sous condition (D-595)', () => {
  it('exigé seulement quand ses conditions sont vraies, à la création comme à la modification', async () => {
    await expect(create({ urgent: true, domaine: 'materiel' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const item = await create({ urgent: true, domaine: 'logiciel', cause: 'bogue' });
    await expect(app.call('items.update', { id: item.id, rev: item.rev, fields: { domaine: 'materiel' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const updated = await app.call('items.update', { id: item.id, rev: item.rev, fields: { domaine: 'materiel', motif_urgence: 'Accueil fermé' } });
    // La cause « Bogue » n'allait plus avec « Matériel ».
    expect(updated.fields).toEqual({ urgent: true, domaine: 'materiel', motif_urgence: 'Accueil fermé' });
  });

  it('refuse un choix qui ne va pas avec la liste dont il dépend', async () => {
    await expect(create({ domaine: 'logiciel', cause: 'panne' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('fiche du projet : le montant n’est demandé que si le budget est suivi', async () => {
    const p = (await app.call('projects.get', { id: projectId })).project;
    await expect(app.call('projects.update', { id: projectId, rev: p.rev, fields: { budget: true } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('projects.update', { id: projectId, rev: p.rev, fields: { budget: true, montant: 1000 } })).fields).toMatchObject({ budget: true, montant: 1000 });
  });
});

describe('import d’un fichier (D-595, D-596)', () => {
  const importer = async (content: string) => {
    const path = join(env.workspacesDir, 'incidents.csv');
    writeFileSync(path, content);
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'incident' });
    return { p, run: () => app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'incident', fingerprint: p.fingerprint }) };
  };
  it('l’aperçu dit le choix vidé, et annuler le rend', async () => {
    const item = await create({ domaine: 'materiel', cause: 'panne' });
    const { p, run } = await importer(`Référence;Titre;Domaine\n${item.ref};Écran noir;Logiciel\n`);
    expect(p.rows[0]!.changes).toEqual([
      { label: 'Domaine', before: 'Matériel', after: 'Logiciel' },
      { label: 'Cause', before: 'Panne', after: '' },
    ]);
    const batch = await run();
    expect((await app.call('items.get', { id: item.id })).fields).toEqual({ domaine: 'logiciel' });
    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect((await app.call('items.get', { id: item.id })).fields).toEqual({ domaine: 'materiel', cause: 'panne' });
  });
  it('signale une option qui n’est plus proposée', async () => {
    const { p } = await importer('Titre;Domaine\nFax en panne;Télécopie\n');
    expect(p.rows[0]!.warnings).toEqual(['« Domaine » : l’option « Télécopie » n’est plus proposée.']);
  });
});

describe('changement de statut (D-596)', () => {
  it('écrit le statut, les réponses et les mises à jour en une fois, avec une seule ligne au Journal', async () => {
    const item = await create({ domaine: 'logiciel' });
    const options = await app.call('items.availableTransitions', { id: item.id });
    expect(options[0]).toMatchObject({ to: 'resolu', allowed: true, ask: [{ field: 'solution', required: true }, { field: 'cout', required: false }] });

    await expect(app.call('items.transition', { id: item.id, rev: item.rev, to: 'resolu' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    expect(await app.call('items.get', { id: item.id })).toMatchObject({ state: 'ouvert', rev: item.rev });

    const done = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'resolu', fields: { solution: 'Version corrigée', cout: 0 } });
    expect(done).toMatchObject({ state: 'resolu', rev: item.rev + 1, fields: { solution: 'Version corrigée', cout: 0, urgent: false } });
    expect(done.fields.cloture).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(done.fields.clos_par).toBeTruthy();

    const back = await app.call('items.transition', { id: item.id, rev: done.rev, to: 'ouvert' });
    expect(back.fields.cloture).toBeUndefined();
    expect(back.fields.solution).toBe('Version corrigée');
  });

  it('un champ non demandé ne passe pas par le changement de statut', async () => {
    const item = await create({});
    await expect(app.call('items.transition', { id: item.id, rev: item.rev, to: 'resolu', fields: { solution: 'ok', contact: 'a@exemple.fr' } })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
  });
});
