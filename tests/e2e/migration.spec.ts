/**
 * UC-14 — migration d'un projet vers une nouvelle version de sa méthode, puis retour arrière ; impact documentaire (D-3) ;
 * usage retiré d'un type signalé sans blocage (EC-22).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { chantier, sans } from '../fixtures/chantier-type';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod, noteMethodRenamed } from '../fixtures/documents/method';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { fermerFiche } from './helpers/fiche';

test('examiner, accepter puis annuler une migration de méthode', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Migration');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Migration'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Projet volontairement créé sur l'ancienne version 1.0.0 (paramètres avancés).
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet ancien');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Version de la méthode').selectOption('1.0.0');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.0.0.')).toBeVisible();

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer le marché');
  await dialog.getByLabel('Début').fill(today);
  await dialog.getByLabel('Échéance').fill(addDays(today, 9));
  await expect(dialog.locator('#item-f-duree')).toHaveCount(0); // pas de durée en 1.0.0
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Examen de l'impact puis migration.
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.2.0' }).click();
  await expect(dialog).toContainText('Durée (jours calendaires)');
  await expect(dialog).toContainText('Nouveau champ');
  await shot(page, '11-migration-impact');
  await dialog.getByRole('button', { name: 'Passer à la version 1.2.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.2.0.')).toBeVisible();

  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Préparer le marché' }).click();
  await expect(dialog.locator('#item-f-duree')).toContainText('10');
  await fermerFiche(dialog);

  // Retour arrière : le projet revient en 1.0.0, la durée disparaît.
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
  // W4-4 : la confirmation est la fenêtre de l'application (jamais la boîte du système).
  await page.getByRole('dialog', { name: 'Annuler le changement de version ?' }).getByRole('button', { name: 'Annuler le changement de version' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.0.0.')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('annulée le');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('changement de version de la méthode');
  await app.close();
});

test('impact documentaire de la version cible affiché avant la migration (D-3)', async () => {
  const s = sandbox();
  const template = writeDocx(join(s.root, 'Note de lancement.docx'));
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Migration documents');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Migration documents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Migration documents');

  // Méthode 1.0.0, projet, modèle publié relié à ses champs, puis version 1.1.0 qui renomme et supprime des champs.
  await page.evaluate(
    async ({ v1, v11, path, bindings, key }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const call = async <T,>(method: string, params: unknown): Promise<T> => {
        const r = await b.invoke(method as never, params as never);
        if (!r.ok) throw new Error(r.error.message);
        return r.data as T;
      };
      await call('methods.importDefinition', { definition: v1 });
      await call('projects.create', { name: 'Refonte intranet', methodKey: key });
      const t = await call<{ versions: { id: string }[] }>('documents.importTemplate', { sourcePath: path, name: 'Note de lancement', methodKey: key, typeKey: 'note' });
      await call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
      await call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
      await call('methods.importDefinition', { definition: v11 });
    },
    { v1: noteMethod(), v11: noteMethodRenamed(), path: template, bindings: NOTE_BINDINGS, key: NOTE_METHOD_KEY },
  );
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
  const impact = page.getByRole('dialog').locator('[data-migration="documents"]');
  await expect(impact).toContainText('Modèles de documents à revoir');
  await expect(impact).toContainText('Note de lancement');
  await expect(impact).toContainText('suggestion');
  await app.close();
});

test('usage retiré d’un type utilisé : signalé sans blocage, éléments conservés (EC-22)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Migration usages');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Migration usages'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Migration usages');

  // Méthode 1.0.0 copiée de la méthode simple, projet et réunion ; version 1.1.0 où le type « Réunion » perd son usage.
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async <T,>(method: string, params: unknown): Promise<T> => {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const v1 = await call<{ key: string; version: string }>('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'org.usages', name: 'Méthode à usages' });
    await call('methods.publish', { key: v1.key, version: v1.version });
    const p = await call<{ id: string }>('projects.create', { name: 'Suivi des usages', methodKey: 'org.usages' });
    await call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Point d’étape', fields: { date_reunion: '2026-10-01' } });
    const v2 = await call<{ key: string; version: string; definition: MethodDefinition }>('methods.createDraft', { from: { key: 'org.usages', version: '1.0.0' } });
    const definition = { ...v2.definition, objectTypes: v2.definition.objectTypes.map((t) => (t.key === 'reunion' ? { ...t, traits: [] } : t)) };
    await call('methods.updateDraft', { key: v2.key, version: v2.version, definition });
    await call('methods.publish', { key: v2.key, version: v2.version });
  });
  await ouvrirProjet(page, 'Suivi des usages');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).filter((n) => n === 'Réunions')).toHaveLength(1);

  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
  const dialog = page.getByRole('dialog');
  const row = dialog.locator('[data-migration="trait"]');
  await expect(row).toContainText('Usage retiré : Réunion');
  await expect(row.locator('td').last()).toHaveText('1');
  await expect(dialog.locator('[data-migration="traits"]')).toContainText('ces éléments et leurs données sont conservés');
  // Rien n'est bloquant ni à confirmer : la migration est proposée directement.
  await dialog.getByRole('button', { name: 'Passer à la version 1.1.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode à usages, version 1.1.0.')).toBeVisible();

  // Le module ne présente plus la réunion ; la vue de la méthode la garde, avec ses données.
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Réunions');
  await ongletProjet(page, 'Registre des réunions');
  await expect(page.getByText('Point d’étape')).toBeVisible();
  await app.close();
});

test('ce que la nouvelle version arrête et retire se lit avant d’accepter ; une personne retirée revient au retour', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Passage');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Passage'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Passage');
  const api = <T,>(method: string, params: unknown) =>
    page.evaluate(
      async ({ method, params }) => {
        const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
        if (!r.ok) throw new Error(r.error.message);
        return r.data as unknown;
      },
      { method, params },
    ) as Promise<T>;
  await api('methods.importDefinition', { definition: chantier('1.0.0') });
  const p = await api<{ id: string }>('projects.create', { name: 'Résidence', methodKey: 'essai.chantier' });
  const lot = await api<{ id: string; ref: string }>('items.create', { projectId: p.id, typeKey: 'lot', title: 'Gros œuvre' });
  await api('items.create', { projectId: p.id, typeKey: 'action', title: 'Couler la dalle', fields: { lot: lot.id, cause: 'usure', relecteur: 'Yann Seul' } });
  await api('flow.save', { projectId: p.id, name: 'Signaler un blocage', spec: { typeKey: 'action', when: { kind: 'state', to: 'bloquee' }, only: [], then: [{ kind: 'comment', text: 'Vu' }] } });
  await api('methods.importDefinition', { definition: chantier('1.1.0', { champs: sans('lot', 'cause', 'relecteur'), bloquee: false }) });

  await ouvrirProjet(page, 'Résidence');
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-migration="arrets"] li')).toHaveText(['L’automatisme « Signaler un blocage » n’agira plus : un statut choisi n’existe pas pour ce type d’élément.']);
  await expect(dialog).toContainText(`A-1 — Lot : ${lot.ref} — Gros œuvre`);
  await expect(dialog).toContainText('A-1 — Cause : Usure normale');
  await dialog.getByRole('checkbox', { name: /J’accepte le retrait/ }).check();
  await dialog.getByRole('button', { name: 'Passer à la version 1.1.0' }).click();
  await expect(dialog).toBeHidden();

  // La personne n'est plus citée : elle se retire de la liste ; le retour arrière l'annonce, puis la rend.
  const { people } = await api<{ people: { id: string; name: string }[] }>('people.list', {});
  await api('people.remove', { id: people.find((x) => x.name === 'Yann Seul')!.id });
  await ongletProjet(page, 'Historique');
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
  const back = page.getByRole('dialog', { name: 'Annuler le changement de version ?' });
  await expect(back).toContainText('« Yann Seul » n’est plus dans la liste des personnes : cette personne y reviendra.');
  await back.getByRole('button', { name: 'Annuler le changement de version' }).click();
  await expect(page.locator('.migration-history')).toContainText('annulée le');
  const names = await api<{ people: { name: string }[] }>('people.list', {});
  expect(names.people.map((x) => x.name)).toContain('Yann Seul');
  await app.close();
});
