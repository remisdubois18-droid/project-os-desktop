/**
 * Images du guide, chapitres 10 et 11 : l'import d'un tableau de suivi (colonnes, aperçu, compte rendu), puis une extension inspectée,
 * installée, et l'accord des permissions d'une extension à code (Linux seulement, comme dans le produit).
 */
import { expect, test, type Page } from '@playwright/test';
import { createPublicKey, type KeyObject } from 'node:crypto';
import { join } from 'node:path';
import { keyFingerprint } from '../../src/backend/modules/extensions/signature';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { buildExtension, neutralMethod, publisherKey, type ExtensionSpec } from '../fixtures/extensions/builder';
import { excelSerial, writeXlsx, type XlsxCell } from '../fixtures/imports/xlsx-builder';
import { launch, sandbox } from './app';
import { montrerMenu, ouvrirProjet, rubrique } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

const EDITEUR = 'Atelier des méthodes';
const date = (n: number): XlsxCell => ({ date: excelSerial(jour(n)) });

/** Le tableau à reprendre : une tâche déjà dans le projet, une date impossible (ligne 3), un statut que la méthode ne connaît pas. */
const TABLEAU: XlsxCell[][] = [
  ['Tâche', 'Responsable', 'Échéance', 'Statut', 'Durée (jours)'],
  ['Valider la maquette', CAMILLE, date(6), 'En cours', 3],
  ['Choisir les photos', HUGO, `31/02/${jour(70).slice(0, 4)}`, 'À faire', 2],
  ['Réserver l’adresse du site', NADIA, date(-12), 'Terminée', 1],
  ['Relire les pages d’aide', INES, date(9), 'En pause', 4],
  ['Annoncer l’ouverture', NADIA, date(34), 'À faire', 1],
];

/** Un paquet signé par l'éditeur de l'exemple, au contenu neutre. */
function extension(path: string, cle: KeyObject, description: string, spec: ExtensionSpec): string {
  return buildExtension(path, {
    minAppVersion: '0.9.0',
    sign: { key: cle, publisher: EDITEUR },
    ...spec,
    mutate: (m) => Object.assign(m, { publisher: EDITEUR, description, license: 'MIT' }),
  });
}

/** Ouvre « Installer une extension » et fait inspecter le fichier. */
async function inspecter(page: Page, fichier: string) {
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Installer une extension' });
  await fenetre.getByLabel('Fichier de l’extension').fill(fichier);
  await fenetre.getByRole('button', { name: 'Inspecter' }).click();
  await expect(fenetre.getByLabel('Rapport d’inspection')).toContainText(`Éditeur vérifié : « ${EDITEUR} »`);
  return fenetre;
}

test('images du guide : import d’un tableau, extension installée, permissions', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const tableau = join(s.root, 'Suivi du site.xlsx');
  writeXlsx(tableau, [{ name: 'Suivi', rows: TABLEAU }]);
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    const site = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', code: 'SITE', methodKey: 'builtin.simple' });
    await appelPont(page, 'items.create', { projectId: site.id, typeKey: 'action', title: 'Valider la maquette', fields: { responsable: CAMILLE, echeance: jour(-3) } });

    // Chapitre 10 : le tableau de suivi importé dans le projet.
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Imports');
    await page.getByRole('button', { name: 'Importer un fichier…' }).click();
    await page.getByLabel('Fichier à importer').fill(tableau);
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await page.getByLabel('Valeur retenue pour « En pause » (Statut)').selectOption({ label: 'Bloquée' });
    await expect(page.getByLabel('Destination de la colonne « Tâche »')).toHaveValue('title');
    await expect(page.getByLabel('Valeur retenue pour « En pause » (Statut)')).toHaveValue('bloquee');
    await cadrer(page.getByRole('button', { name: 'Voir l’aperçu' }));
    await reposer(page);
    await photoGuide(page, 'img-import-colonnes');

    await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Choisir les photos' })).toContainText('cette date n’existe pas');
    // À la taille de départ de la fenêtre, la dernière colonne (l'explication) dépasse : le menu de gauche se masque par son bouton.
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await cadrer(page.getByRole('region', { name: /^3\. Aperçu/ }));
    await reposer(page);
    await photoGuide(page, 'img-import-apercu');
    await montrerMenu(page); // Les photos suivantes ont de nouveau le menu.

    await page.getByRole('button', { name: 'Importer 4 lignes' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('3 créés, 1 mis à jour');
    await cadrer(page.getByRole('heading', { name: '4. Compte rendu' }));
    await reposer(page);
    await photoGuide(page, 'img-import-bilan');

    // Chapitre 11 : une extension de contenu, signée par un éditeur déjà approuvé.
    const cle = publisherKey();
    const empreinte = keyFingerprint(createPublicKey(cle).export({ type: 'spki', format: 'der' }));
    await appelPont(page, 'extensions.setPolicy', { requireSignature: true, approvedPublishers: [{ fingerprint: empreinte, name: EDITEUR }] });
    const modeles = (noms: readonly string[]) => noms.map((name, i) => ({ name, docx: writeDocx(join(s.root, `modele-${i}.docx`)) }));
    const evenements = extension(join(s.root, 'evenements.posext'), cle, 'Une méthode et deux modèles pour préparer une journée portes ouvertes.', {
      id: 'atelier.evenements',
      name: 'Organiser un événement',
      version: '1.2.0',
      methods: [neutralMethod('1.2.0', 'evenement', 'Événement')],
      templates: modeles(['Déroulé de la journée', 'Bilan de l’événement']),
    });
    const reunions = extension(join(s.root, 'reunions.posext'), cle, 'Trois modèles pour préparer et suivre vos réunions.', {
      id: 'atelier.reunions',
      name: 'Modèles de réunion',
      methods: [],
      templates: modeles(['Ordre du jour', 'Compte rendu', 'Relevé de décisions']),
    });
    const { checksum } = await appelPont<{ checksum: string }>(page, 'extensions.inspect', { path: reunions });
    await appelPont(page, 'extensions.install', { path: reunions, checksum });
    await appelPont(page, 'extensions.disable', { id: 'atelier.reunions', reason: 'Remplacée par nos propres modèles' });
    await rubrique(page, 'Extensions');
    await expect(page.getByRole('row', { name: /Modèles de réunion/ })).toContainText('Désactivée');
    const installation = await inspecter(page, evenements);
    await expect(installation.getByRole('table').getByText('Ajoutée', { exact: true })).toHaveCount(3);
    await cadrer(installation.getByLabel('Rapport d’inspection'));
    await reposer(page);
    await photoGuide(page, 'img-extension-installer');
    await installation.getByRole('button', { name: 'Installer l’extension' }).click();
    await expect(installation).toBeHidden();
    await expect(page.getByRole('region', { name: 'Extension Organiser un événement' })).toContainText('Active');
    await expect(page.getByRole('row', { name: /^Organiser un événement/ })).toContainText('Active');
    await cadrer(page.getByRole('heading', { name: 'Extensions', level: 1 }));
    await reposer(page);
    await photoGuide(page, 'img-extension');

    // Extension à code : chaque permission demandée, accordée ou non, avec sa portée.
    const relances = extension(join(s.root, 'relances.posext'), cle, 'Repère les actions en retard et propose une relance, sur le modèle que vous choisissez.', {
      id: 'atelier.relances',
      name: 'Relancer les retards',
      methods: [],
      code: 'return (await pos.call("items.list", { projectId: input.projectId })).length;',
      permissions: ['data.read', 'schedule', 'data.write', 'files.choose'],
    });
    const demande = await inspecter(page, relances);
    // Windows : le code est refusé et le dit ; la fenêtre d'accord n'y existe pas, son image se prend sous Linux.
    const refus = codeExtensionsDisabledMessage(process.platform);
    if (refus !== null) {
      await expect(demande.getByRole('alert').filter({ hasText: refus })).toHaveCount(1);
      await expect(demande.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
      return;
    }
    const accord = demande.getByRole('region', { name: 'Accord des permissions' });
    await accord.getByLabel(/Accorder «\sLire des données\s»/).check();
    await accord.getByLabel('Portée').selectOption({ label: 'Un projet (fiche et éléments)' });
    await accord.getByLabel('Projet').selectOption({ label: 'Refonte du site' });
    await accord.getByLabel(/Accorder «\sPlanification\s»/).check();
    await accord.getByLabel(/Intervalle des exécutions/).fill('60');
    await expect(demande.getByRole('button', { name: 'Installer l’extension' })).toBeEnabled();
    await cadrer(demande.getByText('Cette extension exécute du code'));
    await reposer(page);
    await photoGuide(page, 'img-extension-accord');
  } finally {
    await app.close().catch(() => undefined);
  }
});
