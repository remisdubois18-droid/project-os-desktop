/**
 * Chantier G, mission 2 — packs d'éléments (UC-13, EC-39, ADR G-2), parcours réel dans l'application assemblée :
 * créer un pack depuis une méthode (workflow + formulaire) → exporter → importer dans un autre espace (aperçu, copie)
 * → insérer le formulaire puis le workflow dans un brouillon depuis le Studio → modifier la copie → publier → projet
 * sur la nouvelle méthode (sections du pack) → relancer : la bibliothèque est conservée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot, choisirFichier } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { fermerFiche } from './helpers/fiche';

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

/** Audit US-020 : les packs d'éléments s'ouvrent depuis la page « Méthodes » (plus de rubrique du menu). */
async function openElementPacks(page: Page): Promise<void> {
  await rubrique(page, 'Méthodes');
  // Audit de simplicité (S4, D-448) : geste rare, rangé sous « Autres gestes » en bas de la page « Méthodes ».
  await autresGestes(page);
  await page.getByRole('button', { name: 'Éléments réutilisables', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Éléments réutilisables', exact: true })).toBeVisible();
}

async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

/** Méthode source (importée par l'API) : type « Tâche » en sections, formule, workflow conditionné. */
const SOURCE: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'user.source',
  version: '1.0.0',
  name: 'Méthode source',
  description: 'Source des éléments du pack.',
  projectFields: [],
  phases: [],
  views: [{ key: 'taches', label: 'Tâches', kind: 'list', typeKeys: ['tache'] }],
  objectTypes: [
    {
      key: 'tache',
      label: 'Tâche',
      pluralLabel: 'Tâches',
      refPrefix: 'T',
      traits: ['action'],
      workflow: 'suivi',
      fields: [
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'charge', label: 'Charge', type: 'number', min: 0 },
        { key: 'taux', label: 'Taux', type: 'number' },
        { key: 'cout', label: 'Coût', type: 'number', formula: { op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] } },
      ],
      form: {
        sections: [
          { key: 'pilotage', label: 'Pilotage', fields: ['responsable'] },
          { key: 'couts', label: 'Coûts', fields: ['charge', 'taux', 'cout'] },
        ],
      },
    },
  ],
  workflows: [
    {
      key: 'suivi',
      label: 'Suivi',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'fait', label: 'Fait', category: 'done' },
      ],
      transitions: [
        { from: ['a_faire'], to: 'fait', conditions: [{ op: 'filled', field: 'responsable', message: 'Indiquez un responsable.' }] },
        { from: ['fait'], to: 'a_faire' },
      ],
    },
  ],
};

test('ensembles d’éléments réutilisables : créer, exporter, importer dans un autre espace, insérer, modifier, publier, relancer', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi-taches.json');
  const fileExt = join(s.root, 'suivi-taches-1.1.0.json');
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  const dialog = page.getByRole('dialog');
  await createWorkspace(page, join(s.workspaces, 'Source'), 'Source');
  await api(page, 'methods.importDefinition', { definition: SOURCE });

  // 1. Créer un pack depuis la méthode : un workflow et un formulaire.
  await openElementPacks(page);
  await expect(page.getByRole('heading', { name: 'Éléments réutilisables', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Créer un ensemble…' }).click();
  await dialog.getByLabel('Méthode d’origine').selectOption({ label: 'Méthode source (1.0.0)' });
  await dialog.getByLabel('Statuts Suivi').check();
  await dialog.getByLabel('Formulaire Tâche').check();
  await dialog.getByLabel('Nom de l’ensemble').fill('Suivi des tâches');
  await expect(dialog.getByLabel('Nom court')).toHaveValue('suivi_des_taches');
  await dialog.getByLabel('Auteur (facultatif)').fill('');
  await dialog.getByRole('button', { name: 'Créer l’ensemble' }).click();
  await expect(dialog).toBeHidden();
  const detail = page.getByRole('region', { name: 'Ensemble Suivi des tâches v1.0.0' });
  await expect(detail).toContainText('Auteur : (non indiqué)');
  await expect(detail).toContainText('Pilotage (Responsable) ; Coûts (Charge, Taux, Coût)');
  await expect(detail).toContainText('champs supposés : Responsable');
  await shot(page, 'packs-01-bibliotheque');

  // 2. Exporter vers un fichier choisi.
  await detail.getByRole('button', { name: 'Exporter…' }).click();
  await choisirFichier(dialog, file, 'save');
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Ensemble exporté : ${file}`)).toBeVisible();
  // Seconde version, qui sera importée par une extension (mission 3, MC10-G-2).
  await api(page, 'packs.create', {
    methodKey: 'user.source',
    methodVersion: '1.0.0',
    key: 'suivi_des_taches',
    version: '1.1.0',
    name: 'Suivi des tâches',
    workflows: ['suivi'],
    forms: ['tache'],
    templates: [],
  });
  await api(page, 'packs.export', { key: 'suivi_des_taches', version: '1.1.0', path: fileExt });

  // 3. Autre espace : aperçu puis import par copie.
  await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
  await createWorkspace(page, join(s.workspaces, 'Cible'), 'Cible');
  await openElementPacks(page);
  await page.getByRole('button', { name: 'Importer un ensemble…' }).click();
  await choisirFichier(dialog, file, 'open');
  const preview = dialog.getByRole('region', { name: 'Aperçu de l’ensemble d’éléments réutilisables' });
  await expect(preview).toContainText('Suivi des tâches');
  await expect(preview).toContainText('sera ajoutée à la bibliothèque');
  await expect(preview).toContainText('Formulaires : Tâche');
  await shot(page, 'packs-02-apercu');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('tr[data-pack="suivi_des_taches@1.0.0"]')).toContainText('Importé');
  // Import par une extension (chemin de N) : provenance affichée dans la liste et le détail (MC10-G-2).
  const read = await api<{ pack: { checksum: string } }>(page, 'packs.read', { path: fileExt });
  await api(page, 'packs.import', { path: fileExt, checksum: read.pack.checksum, via: { extensionId: 'ext.suivi', extensionVersion: '2.1.0' } });
  await openElementPacks(page);
  const extRow = page.locator('tr[data-pack="suivi_des_taches@1.1.0"]');
  await expect(extRow).toContainText('Extension « ext.suivi »');
  await expect(page.locator('tr[data-pack="suivi_des_taches@1.0.0"]')).toContainText('Importé');
  await extRow.getByRole('button', { name: 'Suivi des tâches' }).click();
  await expect(page.getByRole('region', { name: 'Ensemble Suivi des tâches v1.1.0' })).toContainText('importé par l’extension « ext.suivi » version 2.1.0');
  // MC74-G-1 : textes de la bibliothèque au terme du glossaire (« Méthodes », jamais « le Studio »).
  await expect(page.getByRole('region', { name: 'Ensemble Suivi des tâches v1.1.0' })).toContainText('rien n’est appliqué aux méthodes sans votre choix dans Méthodes.');
  await expect(page.getByText('insérés par copie dans le brouillon d’une méthode.')).toBeVisible();
  await expect(page.locator('.packs-page')).not.toContainText('Studio');
  await page.locator('tr[data-pack="suivi_des_taches@1.0.0"]').getByRole('button', { name: 'Suivi des tâches' }).click();
  await expect(page.getByRole('region', { name: 'Ensemble Suivi des tâches v1.0.0' })).not.toContainText('extension');

  // 4. Studio : nouvelle méthode avec un type « Action », insertion du formulaire puis du workflow.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode cible');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await page.getByLabel('Nouveau type d’élément').fill('Action');
  await page.getByLabel('Créer des statuts dédiés').uncheck();
  await page.getByRole('button', { name: 'Ajouter le type' }).click();
  await page.getByLabel('Action suivie').check();

  await page.getByText('Insérer un formulaire depuis un ensemble d’éléments réutilisables').click();
  await page.getByLabel('Ensemble d’éléments réutilisables').selectOption({ label: 'Suivi des tâches v1.0.0' });
  await expect(page.getByLabel('Type d’élément qui le reçoit')).toHaveValue('action');
  const plan = page.getByRole('list', { name: 'Ce que fera l’insertion' });
  await expect(plan).toContainText('Champs ajoutés à « Action » : Responsable (responsable), Charge (charge), Taux (taux), Coût (cout).');
  await expect(plan).toContainText('Section « Coûts » ajoutée (3 champs).');
  await shot(page, 'packs-03-insertion-formulaire');
  await page.getByRole('button', { name: 'Insérer le formulaire dans le brouillon' }).click();
  // La copie est librement modifiable : la section « Pilotage » est renommée (volet « Formulaire » du type).
  await page.getByRole('region', { name: 'Type Action' }).getByRole('tab', { name: 'Formulaire', exact: true }).click();
  const pilotage = page.getByRole('group', { name: 'Section Pilotage' });
  await pilotage.getByLabel('Intitulé de la section').fill('Pilotage interne');
  await expect(page.getByRole('group', { name: 'Section Pilotage interne' })).toBeVisible();

  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await page.getByText('Insérer des statuts depuis un ensemble d’éléments réutilisables').click();
  await page.getByLabel('Ensemble d’éléments réutilisables').selectOption({ label: 'Suivi des tâches v1.0.0' });
  await page.getByLabel('Libellé des nouveaux statuts').fill('Suivi importé');
  await page.getByLabel('Attribuer au type (sans statuts)').selectOption({ label: 'Action' });
  await expect(page.getByRole('list', { name: 'Ce que fera l’insertion' })).toContainText('Champs réutilisés dans « Action » : Responsable.');
  await page.getByRole('button', { name: 'Insérer les statuts dans le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // 5. Publier.
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Vues' }).click();
  await page.getByLabel('Libellé de la nouvelle vue').fill('Actions');
  await page.getByRole('button', { name: 'Ajouter la vue' }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode cible v1\.0\.0/ })).toBeVisible();

  // 6. Projet : la fiche d'une action présente les sections du pack ; le workflow du pack bloque sans responsable.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode cible/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet cible');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await expect(dialog.locator('fieldset.form-section > legend').filter({ hasText: 'Pilotage interne' })).toBeVisible();
  await expect(dialog.locator('fieldset.form-section[data-section="couts"]')).toContainText('Coût');
  await dialog.getByLabel('Titre').fill('Chiffrer');
  await dialog.getByLabel('Charge').fill('2');
  await dialog.getByLabel('Taux').fill('500');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Chiffrer' }).first().click();
  await expect(dialog.locator('#item-f-cout')).toContainText(/1\s?000/);
  await expect(dialog.getByText('Indiquez un responsable.')).toBeVisible();
  await shot(page, 'packs-04-projet');
  await fermerFiche(dialog);
  await app.close();

  // 7. Relance : la bibliothèque de l'espace est conservée.
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Cible');
  await openElementPacks(page);
  await expect(page.locator('tr[data-pack="suivi_des_taches@1.0.0"]')).toContainText('Importé');
  await app.close();
});
