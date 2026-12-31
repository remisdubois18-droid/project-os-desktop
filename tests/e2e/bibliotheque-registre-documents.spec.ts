/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) — parcours réel sur le produit construit : la fenêtre « Méthodes
 * prêtes à l'emploi » montre 86 entrées (dix de D-809 et D-811, trois de D-803, trois « suivi des sprints » de D-709, vingt-six versions d'avant, dix de D-271, dix de D-294, dix de la suite de STU-08) ; un projet en `pret.hybride@1.1.0` et un
 * projet en `pret.etapes@2.1.0` ont l'onglet « Registre des documents » (vue `documents`) et un seul onglet « Documents »
 * (le module), barre et menu « Plus » compris ; un projet resté en `pret.etapes@2.0.0` garde ses deux onglets « Documents »
 * tant que personne ne le migre ; une fois la version nouvelle importée (`methods.importDefinition`) puis le projet migré
 * (`projects.migrate`), même résultat que sur un projet neuf, et le document du projet est toujours dans la vue.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { etapes_2_0_0 } from '../../src/core/methods/library/etapes-2.0.0';
import { etapes_2_1_0 } from '../../src/core/methods/library/etapes-2.1.0';
import { hybride_1_1_0 } from '../../src/core/methods/library/hybride-1.1.0';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Champs d'exemple valides du type Document d'une méthode (première option des listes, texte, date, personne). */
function champsDocument(d: MethodDefinition): { typeKey: string; fields: Record<string, unknown> } {
  const type = d.objectTypes.find((t) => t.traits.includes('document'))!;
  const fields: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference') continue;
    if (f.type === 'enum') fields[f.key] = f.options![0]!.key;
    else if (f.type === 'date') fields[f.key] = '2026-11-20';
    else if (f.type === 'person') fields[f.key] = 'Alex Durand';
    else if (f.type === 'number') fields[f.key] = 3;
    else if (f.type === 'text' || f.type === 'longtext') fields[f.key] = 'Exemple';
  }
  return { typeKey: type.key, fields };
}

const tousLesOnglets = async (page: Page) => (await ongletsProjet(page)).flatMap((f) => f.onglets);
const combien = (liste: string[], nom: string) => liste.filter((o) => o === nom).length;

async function ouvrirProjet(page: Page, nom: string) {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  // Entrée du projet dans la navigation (toujours là) : la carte des récents, qui paraît plus tard, porte le même nom.
  await rubrique(nav, nom);
  await expect(page.getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

/** Projet en version nouvelle : un seul « Documents » (le module), « Registre des documents » ouvre la vue et montre le document. */
async function verifierRegistre(page: Page, document: string) {
  await expect.poll(async () => combien(await tousLesOnglets(page), 'Registre des documents')).toBe(1);
  expect(combien(await tousLesOnglets(page), 'Documents')).toBe(1);
  await ongletProjet(page, 'Registre des documents', { exact: true });
  await expect(page.getByRole('row', { name: new RegExp(document) })).toBeVisible();
}

test('Registre des documents : 86 entrées de bibliothèque, projets neufs et projet migré', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Registre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Registre'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Registre');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // La fenêtre « Méthodes prêtes à l'emploi » : seize versions d'avant D-265, les dix de D-265 et les dix de D-271.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  const dialog = page.getByRole('dialog');
  // Une carte par méthode, la plus récente (G-studio-1) ; les versions plus anciennes sont repliées dessous.
  await expect(dialog.getByRole('list', { name: 'Méthodes prêtes à l’emploi' }).locator('[data-library]')).toHaveCount(10);
  const list = dialog;
  await expect(list.locator('[data-library]')).toHaveCount(93); // + pret.flux 2.7.0 ; + une version avec le journal de chantier ; + trois versions de D-1231 et D-1232 ; + quatre avec « Invités et programme » (D-1112) ; + dix versions corrigées (D-870 à D-873) ; + cinq méthodes par type de projet (D-809), cinq versions « enseignements » (D-811), trois « anomalies » (D-803) ; trois versions « suivi des sprints » (D-709) ; + dix de la suite de STU-08 ; 36 + dix versions « Réserve » (D-294, tranche CH-RD-M)
  await expect(list.locator('[data-library="pret.hybride"]')).toHaveCount(7); // + 1.6.0 (D-803), 1.5.0 (D-709), + 1.3.0 (D-294), 1.4.0 (suite de STU-08)
  await expect(list.locator('[data-library="pret.etapes"]')).toHaveCount(6); // + 2.3.0 (D-294), 2.4.0 (suite de STU-08)
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Versions ajoutées à l'espace, projets créés (chemin de l'API, comme BAO-13).
  for (const definition of [hybride_1_1_0, etapes_2_1_0, etapes_2_0_0]) await api(page, 'methods.importDefinition', { definition });
  const creer = async (name: string, d: MethodDefinition, doc: string) => {
    const p = await api<{ id: string }>(page, 'projects.create', { name, methodKey: d.key, methodVersion: d.version });
    await api(page, 'items.create', { projectId: p.id, title: doc, ...champsDocument(d) });
    return p;
  };
  await creer('Hybride neuf', hybride_1_1_0, 'Note de cadrage hybride');
  await creer('Étapes neuf', etapes_2_1_0, 'Note de cadrage étapes');
  const ancien = await creer('Étapes ancien', etapes_2_0_0, 'Note de cadrage ancienne');

  await ouvrirProjet(page, 'Hybride neuf');
  await verifierRegistre(page, 'Note de cadrage hybride');
  await ouvrirProjet(page, 'Étapes neuf');
  await verifierRegistre(page, 'Note de cadrage étapes');

  // Projet resté en 2.0.0 : « Documents » (module) et « Documents (liste) » (vue, D-877), aucun « Registre des documents ».
  await ouvrirProjet(page, 'Étapes ancien');
  await expect.poll(async () => combien(await tousLesOnglets(page), 'Documents (liste)')).toBe(1);
  expect(combien(await tousLesOnglets(page), 'Documents')).toBe(1);
  expect(combien(await tousLesOnglets(page), 'Registre des documents')).toBe(0);

  // Migration choisie : version 2.1.0 déjà importée, puis `projects.migrate`.
  const rev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: ancien.id })).project.rev;
  const migre = await api<{ project: { methodVersion: string } }>(page, 'projects.migrate', { id: ancien.id, rev, toVersion: '2.1.0' });
  expect(migre.project.methodVersion).toBe('2.1.0');
  await ouvrirProjet(page, 'Hybride neuf');
  await ouvrirProjet(page, 'Étapes ancien');
  await verifierRegistre(page, 'Note de cadrage ancienne');
  await app.close();
});
