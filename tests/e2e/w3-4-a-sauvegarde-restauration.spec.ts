/**
 * W3-4 (vague 3 de l’audit avant diffusion, D-220), moment A — le parcours d’une personne qui sauvegarde puis change de PC :
 * données saisies à l’écran (projet, action modifiée), deux projets reliés, un document à deux versions → sauvegarde chiffrée
 * depuis l’écran → vérification (bon mot de passe, mauvais, fichier étranger) → fermeture → installation propre (autre dossier,
 * autres réglages) → restauration par l’écran → données, relation, versions du document, historique retrouvés → relance.
 *
 * Dit : l’API ne sert qu’à préparer le décor impossible à l’écran d’une traite (second projet, relation, document et sa
 * deuxième version) et à relire ce que l’écran ne montre pas (relation). Les dialogues natifs sont remplacés (`dialog.show*`).
 * Rien n’est vu par une personne ; ni Windows ni deux vrais ordinateurs.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { controlerEcran } from './helpers/w3-4-controles';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { enregistrerEtFermer } from './helpers/fiche';
async function stubDialogs(app: ElectronApplication, paths: { save?: string; open?: string }): Promise<void> {
  await app.evaluate(({ dialog }, q) => {
    const d = dialog as unknown as Record<string, unknown>;
    if (q.save) d.showSaveDialog = async () => ({ canceled: false, filePath: q.save });
    if (q.open) d.showOpenDialog = async () => ({ canceled: false, filePaths: [q.open] });
  }, paths);
}

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const nav = (page: Page, name: string) => rubrique(page, name);

test('sauvegarde chiffrée, installation propre, restauration : données, relation, versions et historique retrouvés', async () => {
  test.setTimeout(300_000);
  const poste1 = sandbox();
  const poste2 = sandbox();
  const sorties = join(poste1.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const archive = join(sorties, 'Espace DSI.posbackup');
  const PW = 'mot-de-passe-w3-4';

  // ---------------------------------------------------------------- Poste 1
  let { app, page } = await launch(poste1);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace DSI');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(poste1.workspaces, 'Espace DSI'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  await controlerEcran(page, 'accueil de l’Espace de travail');

  // Projet et action par l’écran, puis une modification (version 2 de l’élément, inscrite à l’historique).
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator('.view-list tr[data-item-ref="A-1"]');
  await row.getByRole('button', { name: 'Recenser les besoins' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins des services');
  await enregistrerEtFermer(dialog);
  await expect(row).toContainText('Recenser les besoins des services');

  // Décor par l’API : un second projet, une relation entre deux éléments, un document à deux versions.
  const projets = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const refonte = projets.find((x) => x.name === 'Refonte intranet')!;
  const a1 = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId: refonte.id }))[0]!;
  const a2 = await api<{ id: string }>(page, 'items.create', { projectId: refonte.id, typeKey: 'action', title: 'Former les équipes' });
  await api(page, 'links.create', { projectId: refonte.id, fromId: a2.id, toId: a1.id, kind: 'depends_on' });
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const archives = await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' });
  const v1 = writeDocx(join(poste1.root, 'note-v1.docx'), p('Première rédaction'));
  const v2 = writeDocx(join(poste1.root, 'note-v2.docx'), p('Seconde rédaction'));
  const doc = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: archives.id, typeKey: 'note', sourcePath: v1, title: 'Note de cadrage' });
  await api(page, 'documents.importVersion', { documentId: doc.item.id, sourcePath: v2, note: 'Seconde version' });

  // Sauvegarde par l’écran.
  await nav(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  await expect(page.getByRole('heading', { name: 'Sauvegarde et restauration', level: 1 })).toBeVisible();
  await controlerEcran(page, 'Sauvegarde et restauration');
  await stubDialogs(app, { save: archive });
  const carte = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
  // Bouton grisé qui dit pourquoi (ERG-17), puis mot de passe trop court, courant, non confirmé : refus expliqué, aucun fichier.
  await expect(carte.getByRole('button', { name: 'Créer une sauvegarde…' })).toBeDisabled();
  await expect(carte.getByTestId('backup-create-pw-why')).toHaveText('Saisissez et confirmez le mot de passe pour activer ce bouton.');
  await carte.getByLabel('Mot de passe de la sauvegarde').fill('court');
  await carte.getByLabel('Confirmation').fill('court');
  await expect(carte.getByRole('button', { name: 'Créer une sauvegarde…' })).toBeDisabled();
  await expect(carte.getByTestId('backup-create-pw-why')).toContainText('au moins 12 caractères, comme celui de l’Espace de travail');
  // Huit caractères ou plus, accepté avant l'audit du 21/12/2026 (FDP-02) : refusé désormais, comme pour l'espace.
  await carte.getByLabel('Mot de passe de la sauvegarde').fill('tortuelampe');
  await carte.getByLabel('Confirmation').fill('tortuelampe');
  await expect(carte.getByRole('button', { name: 'Créer une sauvegarde…' })).toBeDisabled();
  await carte.getByLabel('Mot de passe de la sauvegarde').fill('motdepasse2024');
  await carte.getByLabel('Confirmation').fill('motdepasse2024');
  await expect(carte.getByRole('button', { name: 'Créer une sauvegarde…' })).toBeDisabled();
  await expect(carte.getByTestId('backup-create-pw-why')).toContainText('trop courant');
  await carte.getByLabel('Mot de passe de la sauvegarde').fill(PW);
  await carte.getByLabel('Confirmation').fill(`${PW}x`);
  await expect(carte.getByRole('button', { name: 'Créer une sauvegarde…' })).toBeDisabled();
  expect(existsSync(archive)).toBe(false);
  await carte.getByLabel('Confirmation').fill(PW);
  await carte.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
  await expect(page.locator('.backup-result')).toContainText(archive);
  expect(readdirSync(sorties)).toEqual(['Espace DSI.posbackup']);
  await controlerEcran(page, 'sauvegarde créée');
  await shot(page, 'w3-4-a-01-sauvegarde');

  // Vérification : mauvais mot de passe, fichier étranger, puis le bon.
  await stubDialogs(app, { open: archive });
  await page.getByRole('button', { name: 'Vérifier une sauvegarde…' }).click();
  await page.getByLabel('Mot de passe du fichier chiffré').fill('mot-de-passe-faux');
  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Mot de passe incorrect');
  await page.getByLabel('Mot de passe du fichier chiffré').fill(PW);
  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde valide' })).toBeVisible();
  const etranger = join(sorties, 'facture.posbackup');
  writeFileSync(etranger, 'pas une sauvegarde');
  await stubDialogs(app, { open: etranger });
  await page.getByRole('button', { name: 'Vérifier une sauvegarde…' }).click();
  await expect(page.getByRole('alert')).toContainText('n’est pas une sauvegarde Project OS');
  await controlerEcran(page, 'vérification refusée');
  await app.close();

  // ---------------------------------------------------------------- Poste 2 : installation propre
  ({ app, page } = await launch(poste2));
  await expect(page.getByRole('heading', { name: 'Créer mon Espace de travail' })).toBeVisible();
  await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
  const restore = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
  await controlerEcran(page, 'Restaurer une sauvegarde');
  await stubDialogs(app, { open: archive });
  await restore.getByRole('button', { name: 'Parcourir…' }).first().click();
  // Mauvais mot de passe : refus expliqué, rien de créé.
  await restore.getByLabel('Mot de passe de la sauvegarde').fill('mot-de-passe-faux');
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByRole('alert')).toContainText('Mot de passe incorrect');
  await restore.getByLabel('Mot de passe de la sauvegarde').fill(PW);
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByText('Sauvegarde valide.')).toBeVisible();
  const cible = join(poste2.root, 'restaurations', 'Espace DSI');
  await restore.getByLabel('Dossier du nouvel Espace de travail').fill(cible);
  await restore.getByRole('radio', { name: 'À l’identique' }).check();
  await controlerEcran(page, 'Restaurer une sauvegarde (vérifiée)');
  await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
  const fait = page.getByRole('dialog', { name: 'Espace de travail restauré' });
  await expect(fait).toContainText(cible);
  // Première ouverture refusée (dossier déplacé un instant) : la suivante demande le mot de passe de l'espace, dans la même fenêtre.
  const ouvrir = fait.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' });
  renameSync(cible, `${cible} parti`);
  await ouvrir.click();
  await expect(fait.getByRole('alert')).toBeVisible();
  renameSync(`${cible} parti`, cible);
  await ouvrir.click();
  const motDePasse = fait.getByLabel('Mot de passe de l’Espace de travail');
  await expect(motDePasse).toBeFocused();
  await expect(fait.getByRole('alert')).toHaveCount(0);
  await expect(ouvrir).toBeDisabled();
  await motDePasse.fill('mot-de-passe-faux');
  await motDePasse.press('Enter');
  await expect(fait.getByRole('alert')).toContainText('n’ouvre pas cet Espace de travail');
  await controlerEcran(page, 'Espace restauré (mot de passe demandé)');
  await motDePasse.fill('essai-chiffrement');
  await ouvrir.click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');

  // Données retrouvées par l’écran.
  const verifier = async (): Promise<void> => {
    await nav(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Actions');
    await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Recenser les besoins des services');
    await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toContainText('Former les équipes');
    // Relation et document relus (l’API sert à relire, dit plus haut).
    const rp = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).map((x) => x.name).sort();
    expect(rp).toEqual(['Archives', 'Refonte intranet']);
    const liens = await api<{ kind: string }[]>(page, 'links.list', { projectId: (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((x) => x.name === 'Refonte intranet')!.id });
    expect(liens.map((l) => l.kind)).toEqual(['depends_on']);
    const archivesId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((x) => x.name === 'Archives')!.id;
    const docs = await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: archivesId });
    expect(docs).toHaveLength(1);
    const detail = await api<{ versions: { intact: boolean }[] }>(page, 'documents.get', { documentId: docs[0]!.item.id });
    expect(detail.versions).toHaveLength(2);
    expect(detail.versions.every((v) => v.intact)).toBe(true);
    await nav(page, 'Projets');
    await ouvrirProjet(page, 'Archives');
    await ongletProjet(page, 'Documents', { exact: true });
    await expect(page.locator('.documents-row').filter({ hasText: 'Note de cadrage' }).first()).toBeVisible();
    await controlerEcran(page, 'Documents restaurés');
    // Historique : l’édition de l’action et la création de l’autre action sont là (la sauvegarde est écrite après l’instantané).
    await nav(page, 'Journal');
    const journal = page.locator('.history-audit-table');
    await expect(journal).toContainText('Recenser les besoins des services');
    await expect(journal).toContainText('Former les équipes');
    // Ni clé technique (depends_on) ni identifiant de document dans le Journal restauré (défaut W3-4, revue g47 `sauvegarde-coffre-2`).
    await expect(journal).not.toContainText(/depends_on|produced_by|[0-9a-f]{8}-[0-9a-f]{4}-/);
    await controlerEcran(page, 'Journal restauré');
  };
  await verifier();
  await app.close();

  // ---------------------------------------------------------------- Relance de l’application restaurée : rien de perdu.
  ({ app, page } = await launch(poste2));
  // D-315 : restauré sans cocher « Se souvenir sur ce poste » : relancé, l'espace demande son mot de passe.
  const keyPrompt = page.locator('[data-workspace-key-prompt]');
  await expect(keyPrompt).toBeVisible();
  await keyPrompt.getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
  await keyPrompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  await verifier();
  await app.close();
});
