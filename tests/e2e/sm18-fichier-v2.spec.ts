/**
 * SM-18 — Fichier de méthode v2 dans l'application assemblée (Electron réel) : (i) la fenêtre d'export dit que le nom est inscrit ;
 * (ii) l'import d'une première version, puis d'une seconde du même fichier d'origine : l'aperçu dit « Ce qui change » avant toute
 * écriture et l'import ajoute une version ; (iii) un fichier modifié est refusé par la phrase attendue et rien n'est écrit.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { checksumOf } from '../../src/backend/util/hash';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { launch, sandbox, choisirFichier, optionsCreation } from './app';
import { carte, cartesCompletes, nouvelleMethode } from './helpers/studio-galerie';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const UID = '8f3c2f0e-1b7a-4d55-9a0e-2f6f6c1d7a10';
const META = { author: 'Poste d’origine', exportedAt: '2026-11-10T08:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } };

test('fichier de méthode v2 : texte d’export, aperçu « Ce qui change », import, fichier modifié refusé', async () => {
  const s = sandbox();
  const { page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Fichiers');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fichiers'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Fichiers');

  // Deux fichiers d'un autre espace : même méthode d'origine (même identité), versions 1.0.0 et 1.1.0.
  // Méthode au format 2 minimale : la méthode fournie « phases » avec une catégorie et un document attendu (membres du format 2).
  const d1 = { ...structuredClone(phasesMethod), key: 'user.atelier_ext', version: '1.0.0', name: 'Atelier importé', formatVersion: 2 } as unknown as MethodDefinition & Record<string, unknown>;
  d1.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  d1.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', category: 'cat_etudes', typeKey: 'document', obligation: 'optional' }] as never;
  const d2 = structuredClone(d1);
  d2.version = '1.1.0';
  d2.deliverables = [...(d2.deliverables as unknown[]), { id: 'doc_plan', label: 'Plan de charge', phase: 'cadrage', category: 'cat_etudes', typeKey: 'document', obligation: 'optional' }] as never;
  const f1 = join(s.root, 'atelier-1.0.0.json');
  const f2 = join(s.root, 'atelier-1.1.0.json');
  const v2 = (note: string) => ({ uid: UID, note, appliesTo: 'Projets de moins de 50 000 €', publishedAt: '2026-11-09T09:00:00.000Z' });
  writeFileSync(f1, serializePack(buildPack(d1, { ...META, v2: v2('Première version') }, checksumOf)));
  writeFileSync(f2, serializePack(buildPack(d2, { ...META, v2: v2('Ajout du plan de charge') }, checksumOf)));
  const abime = join(s.root, 'atelier-abime.json');
  writeFileSync(abime, readFileSync(f2, 'utf8').replace('Ajout du plan de charge', 'Autre note'));

  await rubrique(page, 'Méthodes');
  const dialog = page.getByRole('dialog');
  const lire = async (fichier: string) => {
    // Après un import, l'écran ouvre la méthode importée : retour à la galerie d'abord.
    const retour = page.getByRole('button', { name: 'Retour aux méthodes' });
    if (await retour.isVisible()) await retour.click();
    await nouvelleMethode(page);
    await page.getByRole('button', { name: 'Importer un fichier' }).click();
    await choisirFichier(dialog, fichier, 'open');
  };

  // (ii) première version : aperçu avec la note, rien à comparer ; l'import ajoute la version.
  await lire(f1);
  await expect(dialog.getByLabel('Aperçu du fichier de méthode')).toContainText('Atelier importé');
  await expect(dialog.getByRole('region', { name: 'Ce qui change' })).toContainText('Première version de cette méthode : il n’y a rien à comparer.');
  await expect(dialog).toContainText('Première version');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await api<{ version: string }[]>(page, 'methods.list', {})).filter((m) => (m as unknown as { key: string }).key === 'user.atelier_ext')).toHaveLength(1);

  // Seconde version : l'aperçu dit ce qui change AVANT toute écriture (la liste n'a pas bougé), puis l'import ajoute.
  await lire(f2);
  const bloc = dialog.getByRole('region', { name: 'Ce qui change' });
  await expect(bloc).toContainText('Par rapport à la version 1.0.0');
  await expect(bloc).toContainText('+ 1 nouveau document');
  await expect(dialog).not.toContainText('équipe'); // STU-20 : plus de rappel du mode équipe.
  expect((await api<unknown[]>(page, 'methods.list', {})).filter((m) => (m as { key: string }).key === 'user.atelier_ext')).toHaveLength(1);
  // STU-01 : fichier non signé qui ajoute une version à une méthode existante : la saisie du nom est exigée.
  await expect(dialog.getByRole('button', { name: 'Importer', exact: true })).toBeDisabled();
  await dialog.getByLabel('Pour confirmer, écrivez le nom de la méthode : Atelier importé').fill('Atelier importé');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await api<unknown[]>(page, 'methods.list', {})).filter((m) => (m as { key: string }).key === 'user.atelier_ext')).toHaveLength(2);

  // (iii) fichier modifié : la phrase attendue, aucune version de plus.
  await lire(abime);
  await expect(dialog).toContainText('Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  expect((await api<unknown[]>(page, 'methods.list', {})).filter((m) => (m as { key: string }).key === 'user.atelier_ext')).toHaveLength(2);

  // (i) texte d'export : le nom est dit, aucune promesse « aucun nom ».
  await cartesCompletes(page);
  const c = carte(page, 'Atelier importé');
  await c.getByRole('button', { name: 'Plus d’actions pour « Atelier importé »' }).click();
  await c.getByRole('button', { name: /^Exporter la version 1\.1\.0 de «\sAtelier importé\s»/ }).click();
  await expect(dialog).toContainText('porte le nom de la personne qui exporte');
  await expect(dialog).not.toContainText(/aucun nom/i);
  const cible = join(s.root, 'sortie.json');
  await choisirFichier(dialog, cible, 'save');
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(cible)).toBe(true);
  const sortie = JSON.parse(readFileSync(cible, 'utf8')) as { formatVersion: number; author: string; lineage: { uid: string } };
  expect(sortie.formatVersion).toBe(2);
  expect(sortie.author).not.toBe('');
});
