/**
 * Chantier D — parcours réel « document géré » dans l'application assemblée (UC-23 à UC-28) :
 * méthode de test avec un type « Note » (trait document) créée par l'API → importer un modèle DOCX (dialogue simulé),
 * relier ses emplacements, prévisualiser, publier → générer pour un projet (valeur absente signalée) → le document
 * apparaît avec son statut et sa version → ouvrir avec l'éditeur du poste (ouverture simulée : bon fichier) →
 * modification externe du fichier → retour dans l'application : nouvelle version et divergence affichées → reporter
 * la valeur dans la donnée → changer le statut par le workflow → rechercher → fermer, relancer : tout est conservé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { editDocx, IDENTIFYING_PROPS, readPart, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { isoToday, launch, sandbox, shot } from './app';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { gesteDocuments, gesteVersion } from './helpers/documents';
import { ajouterDocument } from './helpers/documents';


async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Remplace l'ouverture par l'éditeur du poste : mémorise le chemin demandé. */
async function stubOpenPath(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return '';
    };
  });
}
const openedPaths = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);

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

test('document géré : modèle, génération, ouverture, modification externe, divergence, statut, redémarrage', async () => {
  const s = sandbox();
  const today = isoToday();
  const template = writeDocx(join(s.root, 'Note de lancement.docx'));

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace documents');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace documents'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace documents');

  // Méthode de test : type « Note » de trait document (workflow Brouillon → À valider → Validée), par l'API.
  await api(page, 'methods.importDefinition', { definition: noteMethod() });

  // Projet et données de référence.
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const project = (await api<{ id: string; rev: number }[]>(page, 'projects.list', undefined))[0]!;
  // Le responsable, rempli à la création, est retiré : l'essai suit une donnée absente jusque dans le document.
  await api(page, 'projects.update', { id: project.id, rev: project.rev, fields: { objectif: 'Moderniser l’intranet', responsable: null } });
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await dialog.getByLabel('Échéance').fill(today);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // 1. UC-23 : importer le modèle (dialogue natif simulé).
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  await expect(page.getByRole('heading', { name: 'Modèles de documents', exact: true })).toBeVisible();
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel(/^Fichier modèle/)).toHaveValue(template);
  await expect(dialog.getByLabel('Nom du modèle')).toHaveValue('Note de lancement');
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode de test documentaire (1.0.0)' });
  await expect(dialog.getByLabel('Type de document')).toHaveValue('note');
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Note de lancement"]');
  await expect(tpl).toContainText('Non publiée');
  await expect(tpl.locator('.documents-slot')).toHaveCount(8);

  // 2. UC-24 : correspondances explicites ; publication bloquée tant qu'un emplacement n'est pas relié.
  await expect(tpl.getByRole('button', { name: 'Publier la version 1' })).toBeDisabled();
  await expect(tpl.locator('.documents-ko')).toContainText('problèmes bloquants');
  const bind = async (slot: string, label: string) => tpl.getByLabel(`Donnée pour « ${slot} »`).selectOption({ label });
  await bind('projet', 'Projet — Nom');
  await bind('objectif', 'Projet — Objectif');
  await bind('responsable', 'Projet — Responsable du projet');
  await bind('redacteur', 'Note — Rédacteur');
  await bind('statut', 'Note — Statut');
  await bind('reference', 'Note — Référence');
  await bind('date', 'Date de génération');
  await tpl.getByLabel('Éléments listés pour « actions »').selectOption({ label: 'Actions' });
  await tpl.getByLabel('Filtre').selectOption('open');
  await tpl.getByLabel('{{actions.ref}}').selectOption({ label: 'Référence' });
  await tpl.getByLabel('{{actions.titre}}').selectOption({ label: 'Titre' });
  await tpl.getByLabel('{{actions.echeance}}').selectOption({ label: 'Échéance' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode « Méthode de test documentaire » (version 1.0.0).');
  // Aperçu avec des données d'exemple puis avec celles du projet.
  await expect(tpl.locator('.documents-preview')).toContainText('Objectif : ‹Projet — Objectif›');
  await tpl.getByLabel('Données de l’aperçu').selectOption({ label: 'Projet « Refonte intranet »' });
  await expect(tpl.locator('.documents-preview')).toContainText('Objectif : Moderniser l’intranet');
  await expect(tpl.getByRole('status').filter({ hasText: /valeurs? absentes? signalées?/ })).toContainText('Projet — Responsable du projet');
  await shot(page, 'd01-modele-correspondances');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');
  await expect(tpl.getByLabel('Donnée pour « objectif »')).toBeDisabled();

  // 3. UC-25 : générer pour le projet.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByText('Aucun document pour l’instant').first()).toBeVisible();
  await ajouterDocument(page, 'Générer un document');
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Note de lancement');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Brouillon');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await expect(doc.locator('tr[data-version="1"]')).toContainText('Générée depuis le modèle');
  await expect(doc.locator('.documents-missing')).toContainText('Projet — Responsable du projet — Donnée non renseignée');
  await expect(doc.locator('.documents-ok').filter({ hasText: 'Aucun écart' })).toBeVisible();
  await shot(page, 'd02-document-genere');

  // 4. UC-26 : ouvrir avec l'éditeur du poste (ouverture simulée) : c'est bien la copie de travail du document.
  const detail = await api<{ item: { id: string }; workingPath: string }>(page, 'documents.list', { projectId: project.id }).then(
    (list) => api<{ item: { id: string }; workingPath: string; versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: (list as unknown as { item: { id: string } }[])[0]!.item.id }),
  );
  await stubOpenPath(app);
  await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await expect.poll(() => openedPaths(app)).toEqual([detail.workingPath]);
  expect(readPart(detail.workingPath)).toContain('À compléter : responsable du projet');
  await gesteVersion(doc, 1, 'Ouvrir la version 1 dans l’éditeur du poste');
  await expect.poll(async () => (await openedPaths(app)).length).toBe(2);
  // Une ancienne version, gardée chiffrée, s'ouvre par une copie hors de l'Espace de travail (D-500).
  const ouverte = (await openedPaths(app))[1]!;
  expect(ouverte.startsWith(s.workspaces)).toBe(false);
  expect(readPart(ouverte)).toContain('À compléter : responsable du projet');

  // Modification dans l'éditeur (fichier réécrit), puis retour dans l'application.
  editDocx(detail.workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Moderniser et simplifier l’intranet') : x));
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await expect(doc.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');
  await expect(doc.locator('.documents-header')).toContainText('Version 2');
  await expect(doc.locator('tr[data-version="1"]')).toContainText('Générée depuis le modèle');
  // Demande explicite (bouton) : chaque copie relue ; sans nouvelle version, le message le dit — seul ce relevé l'affiche
  // (relecture du correctif du 2026-10-16 : le branchement du bouton n'était éprouvé par aucun essai).
  await gesteDocuments(page, 'Vérifier les fichiers modifiés');
  await expect(page.getByRole('status').filter({ hasText: 'Vérification faite' })).toContainText('aucune nouvelle version enregistrée');
  await expect(doc.locator('tr[data-version="3"]')).toHaveCount(0);

  // 5. UC-28 : divergence présentée avec sa provenance ; aucune correction silencieuse.
  const row = doc.locator('tr[data-divergence="objectif"]');
  await expect(row).toContainText('Modifiée dans le document');
  await expect(row).toContainText('Moderniser et simplifier l’intranet');
  await expect(row).toContainText('Champ « Objectif » du projet « Refonte intranet »');
  await shot(page, 'd03-divergence');
  await row.getByRole('button', { name: 'Reporter dans la donnée : Projet — Objectif' }).click();
  await expect(dialog).toContainText('Nouvelle valeur (lue dans le document) : Moderniser et simplifier l’intranet');
  await dialog.getByRole('button', { name: 'Confirmer le report' }).click();
  await expect(dialog).toBeHidden();
  await expect(doc.locator('tr[data-divergence="objectif"]')).toHaveCount(0);
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Objectif')).toHaveValue('Moderniser et simplifier l’intranet');

  // 6. UC-27 : statut par le workflow du noyau ; recherche plein texte.
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  await doc.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Soumettre à validation' }).click();
  await expect(dialog.locator('.badge[data-state="a_valider"]')).toBeVisible();
  await fermerFiche(dialog);
  await expect(doc.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await page.getByLabel('Rechercher (titre, statut, texte)').fill('simplifier');
  await expect(page.locator('.documents-row[data-item-ref="N-1"]')).toContainText('Moderniser et simplifier');
  await page.getByLabel('Rechercher (titre, statut, texte)').fill('introuvable');
  await expect(page.getByText('Aucun document ne correspond à la recherche.')).toBeVisible();

  // 7. Fermer, relancer : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const again = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(again.locator('.documents-header .badge[data-state="a_valider"]')).toBeVisible();
  await expect(again.locator('.documents-header')).toContainText('Version 2');
  await expect(again.locator('tbody tr[data-version]')).toHaveCount(2);
  // Le statut a changé depuis la génération : écart « donnée de référence modifiée », à reprendre en régénérant.
  await expect(again.locator('tr[data-divergence="statut"]')).toContainText('Donnée de référence modifiée');
  await expect(again.locator('tr[data-divergence="statut"]')).toContainText('À valider');
  await expect(again.locator('tr[data-divergence="objectif"]')).toHaveCount(0);
  await rubrique(page, 'Modèles de documents');
  await page.locator('.documents-row[data-template="Note de lancement"]').click();
  await expect(page.locator('.documents-template .documents-header')).toContainText('Publiée v1');
  await shot(page, 'd04-apres-redemarrage');
  await app.close();
});

test('bibliothèque générique : aperçu, ajout sans association, copie, association ultérieure, conservation après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace bibliothèque');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace bibliotheque'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace bibliothèque');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  const dialog = page.getByRole('dialog');
  const lib = page.locator('.documents-library');
  await expect(lib.locator('[data-library]')).toHaveCount(10); // x-e (mandat D-288) : dossier d'exploitation ajouté (essai recalé, note x-e).
  await lib.getByRole('button', { name: 'Aperçu de Note (modèle générique)' }).click();
  await expect(dialog.locator('.documents-preview')).toContainText('Rédaction : ‹redacteur›');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();

  // Conservé sans association : origine visible, publication expliquée.
  const tpl = page.locator('.documents-template[data-template="Note (modèle générique)"]');
  await expect(tpl.locator('.documents-header')).toContainText('Sans méthode');
  await expect(tpl.locator('.documents-header')).toContainText('Bibliothèque générique (generique.note v1)');
  await expect(tpl.getByText('Publication possible après le choix d’une méthode.')).toBeVisible();
  await expect(tpl.locator('.documents-preview')).toContainText('Objet');

  // Copie pour adaptation : l'original reste inchangé.
  await tpl.getByRole('button', { name: 'Copier…' }).click();
  await dialog.getByLabel('Nom de la copie').fill('Note adaptée');
  await dialog.getByRole('button', { name: 'Copier' }).click();
  await expect(dialog).toBeHidden();
  const copy = page.locator('.documents-template[data-template="Note adaptée"]');
  await expect(copy.locator('.documents-header')).toContainText('Copie de « Note (modèle générique) v1 »');

  // Association décidée ensuite par l'utilisateur.
  await copy.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode de test documentaire (1.0.0)' });
  await expect(copy.getByRole('combobox', { name: 'Type de document' })).toHaveValue('note');
  await copy.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(copy.locator('.documents-header')).toContainText('Note · méthode Méthode de test documentaire');
  await expect(copy.getByLabel('Donnée pour « objet »')).toBeVisible();
  await shot(page, 'd05-bibliotheque');

  // Filtre « Sans rattachement » : seul le modèle fourni ajouté y figure.
  const filterSel = page.getByLabel('Afficher', { exact: true });
  await filterSel.selectOption('none');
  await expect(page.locator('.documents-row')).toHaveText([/Note \(modèle générique\)/]);
  await filterSel.selectOption('all');

  // Dissociation volontaire : le modèle est conservé sans rattachement.
  await page.locator('.documents-row[data-template="Note adaptée"]').click();
  await copy.getByRole('button', { name: 'Retirer la méthode' }).click();
  await expect(copy.locator('.documents-header')).toContainText('Sans méthode');

  // Archivage puis restauration (aucune suppression).
  await copy.getByRole('button', { name: 'Archiver' }).click();
  await expect(page.locator('.documents-row[data-template="Note adaptée"]')).toHaveCount(0);
  await page.getByLabel('Afficher les modèles archivés').check();
  await page.locator('.documents-row[data-template="Note adaptée"]').click();
  await copy.getByRole('button', { name: 'Restaurer' }).click();
  await expect(copy.locator('.documents-header')).not.toContainText('Archivé');
  await page.getByLabel('Afficher les modèles archivés').uncheck();
  await expect(page.locator('.documents-row[data-template="Note adaptée"]')).toBeVisible();

  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Modèles de documents');
  await expect(page.locator('.documents-row[data-template="Note (modèle générique)"]')).toContainText('Sans méthode');
  await expect(page.locator('.documents-row[data-template="Note adaptée"]')).toContainText('Sans méthode');
  await app.close();
});

test('tableau de bord : encart « Documents à examiner » pour une nouvelle version d’un document validé ; import : ce qui sera retiré', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace examen');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace examen'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace examen');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet examen', methodKey: 'test.documents' });
  const tpl = writeDocx(join(s.root, 'Note.docx'), undefined, undefined, IDENTIFYING_PROPS);
  const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: tpl, name: 'Note', methodKey: 'test.documents', typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await api<{ document: { item: { id: string; rev: number }; workingPath: string } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note validée' });
  let item = await api<{ id: string; rev: number }>(page, 'items.transition', { id: g.document.item.id, rev: g.document.item.rev, to: 'a_valider' });
  item = await api<{ id: string; rev: number }>(page, 'items.transition', { id: item.id, rev: item.rev, to: 'validee' });
  await api(page, 'documents.generate', { projectId: project.id, templateId: t.id, documentId: item.id });

  await ouvrirProjet(page, 'Projet examen');
  const card = page.locator('[data-cockpit="documents"]');
  await expect(card).toContainText('Documents à examiner');
  await expect(card.locator('li[data-item-ref="N-1"]')).toContainText('version 2 postérieure à la version au statut « Validée »');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.locator('.documents-row[data-item-ref="N-1"]')).toContainText('Version 2 à examiner');
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version validée : v1 (état « Validée »)');
  await expect(doc.locator('.documents-header')).toContainText('Version 2 à examiner');
  await shot(page, 'd06-a-examiner');

  // Import : la liste de ce qui sera retiré s'affiche avant l'import ; case cochée par défaut.
  await rubrique(page, 'Modèles de documents');
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Fichier modèle/).fill(tpl);
  await expect(dialog.getByRole('checkbox', { name: /Retirer les métadonnées identifiantes/ })).toBeChecked();
  await expect(dialog.locator('[data-import-inspection]')).toContainText('Seront retirées de la copie : ');
  await expect(dialog.locator('[data-import-inspection]')).toContainText('Auteur : Camille Martin');
  // Contrôle R-16 : retirer les métadonnées n'est pas anonymiser le contenu ; l'écran invite à relire le contenu visible.
  await expect(dialog.locator('[data-content-review]')).toContainText('Retirer les métadonnées ne rend pas le modèle anonyme');
  await expect(dialog.locator('[data-content-review]')).toContainText('Relisez-le avant de le partager ou de le verser dans la bibliothèque générique.');
  // Aide à la relecture (EC-33) : texte visible hors emplacements, par partie.
  const review = dialog.locator('[data-content-review-list]');
  await expect(review.locator('summary')).toContainText(/Relire le contenu visible\s: \d+ paragraphes?, 0 image/);
  await review.locator('summary').click();
  await expect(review.getByRole('region', { name: 'Corps du document' })).toContainText('Objectif : […]');
  await expect(review).toContainText('rien n’est détecté ni modifié');
  await expect(dialog.getByRole('radio', { name: 'Bibliothèque générique de l’Espace de travail (sans méthode, métadonnées identifiantes retirées de la copie)' })).toBeVisible();
  await expect(dialog).not.toContainText('anonymisé');
  await dialog.getByRole('checkbox', { name: /Retirer les métadonnées identifiantes/ }).uncheck();
  await expect(dialog.locator('[data-import-inspection]')).toContainText('Seront conservées');
  await app.close();
});
