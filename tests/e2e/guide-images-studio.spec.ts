/**
 * Images du guide, thème « Studio » : galerie des méthodes, assistant, frise, documents d'une étape, règle, essai, publication.
 * Pour le chapitre 3 (`03-methodes-studio.md`) et le guide court du Studio (`studio/*.md`).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { carte, cartesCompletes, nouvelleMethode } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

const PHRASE = 'girafe cartable orage velours';
const NOM = 'Site internet';
const CLE = 'user.site_internet';
const CLE_ESSAI = 'user.projet_rapide';
const QUESTIONS = ['chef_projet', 'date_debut', 'date_fin', 'enveloppe_budgetaire'];

/** La méthode de l'exemple. `suite` : le brouillon 1.1.0, qui ajoute à la 1.0.0 un accord, un document, une réunion et deux règles. */
function siteInternet(suite: boolean): MethodDefinition {
  const { projectForm: _fiche, ...base } = structuredClone(phasesMethod);
  const sortie = (id: string, label: string) => ({ exit: { id, label, deciderRole: 'comite', checks: [] } });
  const document = { typeKey: 'document', category: 'cat_projet' } as const;
  const definition = {
    ...base,
    key: CLE,
    version: suite ? '1.1.0' : '1.0.0',
    name: NOM,
    description: 'Créer ou refaire un site, de la demande au bilan.',
    formatVersion: 2,
    projectFields: [
      ...base.projectFields.filter((f) => QUESTIONS.includes(f.key)).map((f) => (f.key === 'enveloppe_budgetaire' ? { ...f, required: true } : f)),
      { key: 'prestataire', label: 'Prestataire externe', type: 'enum', required: true, options: [{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }] },
    ],
    projectRoles: [
      { key: 'comite', label: 'Comité de suivi' },
      { key: 'budget', label: 'Responsable du budget' },
    ],
    phases: [
      { key: 'demande', label: 'Demande', color: '#1d4ed8', ...sortie('sortie_demande', 'Demande acceptée') },
      {
        key: 'etude',
        label: 'Étude',
        color: '#6d28d9',
        deliverableTypes: ['document'],
        ...sortie('sortie_etude', 'Validation de l’étude'),
        ...(suite ? { points: [{ id: 'pt_budget', label: 'Accord sur le budget', level: 'required', deciderRole: 'budget', checks: [] }] } : {}),
      },
      { key: 'realisation', label: 'Réalisation', color: '#0f766e', ...sortie('sortie_realisation', 'Mise en ligne acceptée') },
      { key: 'bilan', label: 'Bilan', color: '#c2410c', ...sortie('sortie_bilan', 'Bilan accepté') },
    ],
    closure: undefined,
    deliverableCategories: [{ id: 'cat_projet', label: 'Dossier du projet' }],
    deliverables: [
      { ...document, id: 'doc_charges', label: 'Cahier des charges', phase: 'etude', obligation: 'required', evidence: { level: 'file' } },
      ...(suite ? [{ ...document, id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', obligation: 'optional' }] : []),
      { ...document, id: 'doc_ligne', label: 'Procès-verbal de mise en ligne', phase: 'realisation', obligation: 'required' },
    ],
    expectedMeetings: [
      { id: 'reu_lancement', label: 'Réunion de lancement', phase: 'demande', obligation: 'required' },
      ...(suite ? [{ id: 'reu_bilan', label: 'Réunion de bilan', phase: 'bilan', obligation: 'optional' }] : []),
    ],
    conditionalRules: suite
      ? [
          { id: 'regle_budget', label: 'Gros budget', when: { op: 'gt', field: 'enveloppe_budgetaire', value: 40000 }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_etude' } }] },
          { id: 'regle_prestataire', label: 'Travail avec un prestataire', when: { op: 'eq', field: 'prestataire', value: 'oui' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_bilan' } }] },
        ]
      : [],
  };
  return JSON.parse(JSON.stringify(definition)) as MethodDefinition;
}

/** Le brouillon de l'essai : une question, deux étapes, une règle. Réponses, étapes et différences tiennent ainsi dans une seule vue. */
function projetRapide(): MethodDefinition {
  const site = siteInternet(true);
  return {
    ...site,
    key: CLE_ESSAI,
    version: '1.0.0',
    name: 'Projet rapide',
    description: 'Un petit projet, en deux étapes.',
    projectFields: site.projectFields.filter((f) => f.key === 'enveloppe_budgetaire'),
    projectRules: [],
    projectRoles: [{ key: 'comite', label: 'Comité' }],
    phases: [
      { key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Accord', deciderRole: 'comite', checks: [] } },
      { key: 'realisation', label: 'Réalisation' },
    ],
    deliverables: [{ id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', typeKey: 'document', obligation: 'optional' }],
    deliverableCategories: [],
    expectedMeetings: [],
    conditionalRules: [{ id: 'regle_budget', label: 'Gros budget', when: { op: 'gt', field: 'enveloppe_budgetaire', value: 40000 }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_etude' } }] }],
  } as MethodDefinition;
}

/** Un Espace de travail, la méthode publiée en 1.0.0 et suivie par deux projets, puis son brouillon 1.1.0. */
async function preparer(page: Page): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill(PHRASE);
  await page.locator('#ws-password2').fill(PHRASE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await appelPont(page, 'methods.createDraft', { key: CLE, version: '1.0.0', name: NOM, definition: siteInternet(false) });
  await appelPont(page, 'methods.publish', { key: CLE, version: '1.0.0' });
  for (const [name, enveloppe_budgetaire] of [['Refonte du site', 60_000], ['Nouvel accueil', 20_000]] as const)
    await appelPont(page, 'projects.create', { name, methodKey: CLE, fields: { enveloppe_budgetaire, prestataire: 'non' } });
  await appelPont(page, 'methods.createDraft', { from: { key: CLE, version: '1.0.0' }, version: '1.1.0' });
  await appelPont(page, 'methods.updateDraft', { key: CLE, version: '1.1.0', definition: siteInternet(true) });
  await appelPont(page, 'methods.createDraft', { key: CLE_ESSAI, version: '1.0.0', name: 'Projet rapide', definition: projetRapide() });
}

/** Amène un repère en haut ou en bas de la zone qui défile. */
const placer = (repere: Locator, block: 'start' | 'end'): Promise<void> =>
  repere.evaluate((e, b) => (e as unknown as { scrollIntoView(o: { block: string }): void }).scrollIntoView({ block: b }), block);

/** Le bouton du bas, par son texte : la croix du haut porte le même nom, sans texte. */
const fermer = async (fenetre: Locator): Promise<void> => {
  await fenetre.getByText('Fermer', { exact: true }).click();
  await expect(fenetre).toBeHidden();
};

test('images du guide : le Studio', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  /** La souris hors de l'écran : aucune ligne surlignée. Les blocs dépliés le sont exprès : ils restent ouverts. */
  const photo = async (nom: string): Promise<void> => {
    await page.mouse.move(0, 0);
    await photoGuide(page, nom, { plis: false });
  };
  try {
    await preparer(page);

    // 1. La galerie, « Nouvelle méthode » dépliée : les cinq façons de partir.
    await rubrique(page, 'Méthodes');
    await nouvelleMethode(page);
    await cartesCompletes(page);
    await expect(page.locator('[data-gallery-path]')).toHaveCount(5);
    await photo('img-studio-galerie');

    // 2. L'assistant, à la page des étapes : l'aperçu les montre dans l'ordre.
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const assistant = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await assistant.getByLabel('Nom de la méthode').fill('Petit projet');
    await assistant.getByRole('button', { name: 'Suivant' }).click();
    await assistant.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nBilan');
    await expect(assistant).toContainText('Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)');
    await photo('img-studio-creer');
    await assistant.getByRole('button', { name: 'Annuler' }).click();
    await page.getByRole('button', { name: /^Quitter/ }).click();
    await expect(assistant).toBeHidden();

    // 3. La Vue simple du brouillon 1.1.0 : la frise, l'étape « Étude » choisie, son panneau.
    await page.getByRole('button', { name: /^Reprendre le brouillon 1\.1\.0/ }).click();
    await expect(page.getByRole('heading', { name: /Site internet v1\.1\.0/ })).toBeVisible();
    await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
    const frise = page.getByRole('region', { name: 'Frise des étapes' });
    await frise.getByRole('button', { name: /Étude/ }).click();
    const panneau = page.getByRole('region', { name: 'Étape Étude' });
    const titre = panneau.getByRole('heading', { name: 'Étude', exact: true });
    await expect(titre).toBeFocused();
    await titre.blur();
    await placer(page.locator('#studio-mode-simple'), 'start');
    await photo('img-studio-frise');

    // 4. Les documents de l'étape : un obligatoire, un facultatif. Le titre qui suit, en bas de l'écran, reste entier.
    await expect(panneau.locator('[data-document]')).toHaveCount(2);
    await expect(panneau.getByLabel('Modèle de document du document « Cahier des charges »')).toBeEnabled();
    await placer(panneau.getByRole('heading', { name: 'Réunions à tenir' }), 'end');
    await photo('img-studio-documents');

    // 5. Une règle remplie, jusqu'à sa phrase « En clair ».
    await ouvrirReglagesDetailles(page);
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    await expect(regles).toContainText('En clair : Si « Budget envisagé » est supérieur à');
    await placer(regles.getByRole('heading', { name: 'Règles de la méthode' }), 'start');
    await photo('img-studio-regle');

    // 6. Avant la publication : ce qui change, et des projets qui gardent leur version. La méthode est essayée d'abord : pas de rappel.
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await fermer(essai);
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publier = page.getByRole('dialog', { name: /^Publier « Site internet »/ });
    await expect(publier).toContainText('Vos projets actuels ne changent pas.');
    await publier.getByLabel('Note de version (facultatif)').fill('Deux règles de plus, selon le budget et le prestataire.');
    await publier.getByText('Voir le détail').click();
    await expect(publier).toContainText('Dossier d’étude');
    await expect(publier).not.toContainText('pas encore essayé');
    await expect(publier.getByRole('button', { name: 'Publier définitivement la version 1.1.0' })).toBeEnabled();
    await photo('img-studio-publier');
    await publier.getByRole('button', { name: 'Annuler' }).click();
    await expect(publier).toBeHidden();

    // 7. L'essai de l'autre brouillon : deux budgets, et ce qu'ils changent.
    await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
    await carte(page, 'Projet rapide').getByRole('button', { name: /^Ouvrir/ }).click();
    await expect(page.getByRole('heading', { name: /Projet rapide v1\.0\.0/ })).toBeVisible();
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    for (const [nom, projet, budget] of [['Scénario 1', 'Nouvel accueil', '20000'], ['Scénario 2', 'Refonte du site', '60000']] as const) {
      const scenario = essai.getByRole('region', { name: nom });
      await scenario.getByLabel('Titre du projet (facultatif)').fill(projet);
      await scenario.getByLabel('Budget envisagé').fill(budget);
    }
    const differences = essai.getByRole('region', { name: 'Différences entre les scénarios' });
    await expect(differences).toContainText('Dossier d’étude');
    await essai.getByLabel('Budget envisagé').last().blur();
    await placer(differences, 'end');
    await photo('img-studio-essayer');
  } finally {
    await app.close().catch(() => undefined);
  }
});
