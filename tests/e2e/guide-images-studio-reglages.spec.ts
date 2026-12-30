/**
 * Images du guide, thème « réglages du Studio » : champs, formulaire, statuts, transition, calcul, risques, tableau de bord, import,
 * versions, et le passage d'un projet à la nouvelle version. Pour le chapitre 3 (`03-methodes-studio.md`) et les pages `studio/*.md`.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import type { FieldDef, MethodDefinition, WorkflowDef } from '../../src/core/contracts/method';
import { checksumOf } from '../../src/backend/util/hash';
import { simpleMethod_1_0_0 } from '../../src/core/methods/builtin/simple-1.0.0';
import { RECOMMENDED_RISKS_BLOCK, withRecommendedRisks } from '../../src/core/risks/recommended';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { choisirFichier, launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { carte, cartesCompletes, nouvelleMethode } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

const NOM = 'Site internet';
const CLE = 'user.site_internet';

/** Les statuts d'un document. « À revoir » (1.0.0) laisse la place à « En relecture » et « Bloqué » : au passage, la personne choisit. */
const statutsDocument = (suite: boolean): WorkflowDef => ({
  key: 'document',
  label: 'Rédaction et relecture',
  initial: 'brouillon',
  states: [
    { key: 'brouillon', label: 'Brouillon', category: 'todo' },
    ...(suite
      ? ([
          { key: 'en_relecture', label: 'En relecture', category: 'active' },
          { key: 'bloque', label: 'Bloqué', category: 'active', blocked: true },
        ] as const)
      : ([{ key: 'a_revoir', label: 'À revoir', category: 'active' }] as const)),
    { key: 'valide', label: 'Validé', category: 'done' },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
  ],
  ...(suite
    ? {
        transitions: [
          { from: ['brouillon', 'bloque'], to: 'en_relecture', label: 'Envoyer en relecture', conditions: [{ op: 'filled', field: 'relecteur', message: 'Choisissez un relecteur.' }] },
          { from: ['en_relecture'], to: 'brouillon', label: 'Demander des corrections', commentRequired: true },
          { from: ['en_relecture'], to: 'valide', label: 'Valider' },
          { from: ['brouillon', 'en_relecture'], to: 'bloque', label: 'Signaler un blocage', commentRequired: true },
          { from: '*', to: 'abandonne', label: 'Abandonner', commentRequired: true },
        ],
      }
    : {}),
});

/** La méthode de l'exemple. La 1.1.0 ajoute à la 1.0.0 le relecteur, le coût d'une action et un tableau de bord ; la 1.2.0, une étape. */
function siteInternet(version: '1.0.0' | '1.1.0' | '1.2.0'): MethodDefinition {
  const suite = version !== '1.0.0';
  const base = structuredClone(simpleMethod_1_0_0);
  const action = base.objectTypes.find((t) => t.key === 'action')!;
  const champ = (key: string): FieldDef => action.fields.find((f) => f.key === key)!;
  const etape = (key: string, label: string, sortie: string) => ({ key, label, exit: { label: sortie, checks: [] } });
  const prix: FieldDef = { key: 'prix', label: 'Prix d’une journée', type: 'number', min: 0, format: 'amount' };
  const cout: FieldDef = { key: 'cout', label: 'Coût', type: 'number', format: 'amount', formula: { op: 'mul', args: [{ field: 'charge' }, { field: 'prix' }] } };
  const definition: MethodDefinition = {
    ...base,
    key: CLE,
    version,
    name: NOM,
    description: '',
    objectTypes: [
      {
        ...action,
        fields: [
          champ('responsable'),
          champ('echeance'),
          { key: 'charge', label: 'Charge', type: 'number', min: 0, max: 60, defaultValue: 2, unit: 'jours', description: 'Le nombre de jours de travail prévus.' },
          champ('priorite'),
          champ('debut'),
          ...(suite ? [prix, cout] : []),
          champ('description'),
        ],
      },
      {
        key: 'document',
        label: 'Document',
        pluralLabel: 'Documents',
        refPrefix: 'DOC',
        traits: ['document'],
        workflow: 'document',
        fields: [
          { key: 'redacteur', label: 'Rédacteur', type: 'person' },
          ...(suite ? [{ key: 'relecteur', label: 'Relecteur', type: 'person' } as const] : []),
          { key: 'echeance', label: 'Échéance', type: 'date' },
          { key: 'pages', label: 'Nombre de pages', type: 'number' },
        ],
        roles: { assignee: 'redacteur', due: 'echeance' },
        form: {
          sections: [
            { key: 'qui', label: 'Qui s’en occupe', fields: suite ? ['redacteur', 'relecteur'] : ['redacteur'] },
            { key: 'suivi', label: 'Suivi', fields: ['echeance', 'pages'] },
          ],
        },
      },
      ...base.objectTypes.filter((t) => t.key !== 'action'),
    ],
    workflows: [...base.workflows, statutsDocument(suite)],
    phases: [
      etape('demande', 'Demande', 'Demande acceptée'),
      etape('etude', 'Étude', 'Étude validée'),
      etape('realisation', 'Réalisation', 'Mise en ligne acceptée'),
      ...(version === '1.2.0' ? [etape('garantie', 'Garantie', 'Fin de garantie')] : []),
      etape('bilan', 'Bilan', 'Bilan accepté'),
    ],
    views: [...base.views, { key: 'documents', label: 'Documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'redacteur', 'echeance'] }],
    ...(suite
      ? {
          dashboard: {
            cards: [
              { kind: 'builtin', key: 'retards' },
              { kind: 'builtin', key: 'prochaine-reunion' },
              { kind: 'view', view: 'documents', label: 'Documents à relire', categories: ['active'] },
              { kind: 'builtin', key: 'decisions' },
              { kind: 'builtin', key: 'avancement' },
            ],
          },
        }
      : {}),
  };
  // Le plus haut niveau de risque porte un nom choisi par la personne : le Studio ne rappelle plus que ce sont des valeurs d'exemple.
  const complete = withRecommendedRisks(definition);
  const risques = structuredClone(RECOMMENDED_RISKS_BLOCK);
  risques.levels.at(-1)!.label = 'Très élevé';
  return { ...complete, modules: { ...complete.modules, risks: risques }, formatVersion: 2 };
}

/** La 1.0.0 publiée, deux projets qui la suivent, puis le brouillon 1.1.0. */
async function preparer(page: Page): Promise<void> {
  const pont = <T = { id: string; rev: number }>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
  await pont('methods.createDraft', { key: CLE, version: '1.0.0', name: NOM, definition: siteInternet('1.0.0') });
  await pont('methods.publish', { key: CLE, version: '1.0.0' });
  for (const name of [NADIA, HUGO, INES]) await pont('people.add', { name });
  const { id: projectId } = await pont('projects.create', { name: 'Refonte du site', methodKey: CLE });
  await pont('projects.create', { name: 'Nouvel accueil', methodKey: CLE });
  for (const [title, redacteur, echeance, statut] of [
    ['Cahier des charges', NADIA, -6, 'valide'],
    ['Textes de la page d’accueil', HUGO, 4, 'a_revoir'],
    ['Guide des couleurs', INES, 9, 'a_revoir'],
  ] as const) {
    const d = await pont('items.create', { projectId, typeKey: 'document', title, fields: { redacteur, echeance: jour(echeance) } });
    await pont('items.transition', { id: d.id, rev: d.rev, to: statut });
  }
  for (const [title, responsable, echeance, charge] of [
    ['Dessiner la maquette', INES, 3, 4],
    ['Écrire les pages', HUGO, 12, 6],
  ] as const)
    await pont('items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance: jour(echeance), charge } });
  await pont('methods.createDraft', { from: { key: CLE, version: '1.0.0' }, version: '1.1.0' });
  await pont('methods.updateDraft', { key: CLE, version: '1.1.0', definition: siteInternet('1.1.0') });
}

/** Le fichier que Nadia Leroy envoie : la version 1.2.0 de la même méthode, non signée. */
async function ecrireFichier(page: Page, chemin: string): Promise<void> {
  const { methodUid } = await appelPont<MethodVersionRecord>(page, 'methods.get', { key: CLE, version: '1.1.0' });
  const envoi = {
    author: NADIA,
    exportedAt: `${jour(-1)}T09:12:00.000Z`,
    software: { name: 'Project OS', version: '0.9.1' },
    v2: { uid: methodUid ?? null, note: 'Une étape de garantie après la mise en ligne.' },
  };
  writeFileSync(chemin, serializePack(buildPack(siteInternet('1.2.0'), envoi, checksumOf)));
}

/** Fait défiler jusqu'au repère, posé contre le bord choisi avec `marge` pixels de jeu. */
const caler = (repere: Locator, marge = 8, bord: 'start' | 'end' = 'start'): Promise<void> =>
  repere.evaluate(
    (e, [px, block]) => {
      const bloc = e as unknown as { style: { scrollMarginBlock: string }; scrollIntoView(o: { block: string; behavior: string }): void };
      bloc.style.scrollMarginBlock = `${px}px`;
      bloc.scrollIntoView({ block, behavior: 'instant' });
    },
    [marge, bord] as const,
  );

test('images du guide : les réglages du Studio', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  // La langue du poste : les champs de date montrent « jj/mm/aaaa ».
  const { app, page } = await launch(s, { depliages: false, env: { LANGUAGE: 'fr' } });
  const dialog = page.getByRole('dialog');
  const photo = async (nom: string): Promise<void> => {
    await reposer(page);
    await photoGuide(page, nom, { plis: false });
  };
  const onglet = (nom: string | RegExp): Locator => page.getByRole('tab', { name: nom, exact: true });
  try {
    await creerMesProjets(page);
    await preparer(page);

    await rubrique(page, 'Méthodes');
    await cartesCompletes(page);
    await page.getByRole('button', { name: /^Reprendre le brouillon 1\.1\.0/ }).click();
    await expect(page.getByRole('heading', { name: /Site internet v1\.1\.0/ })).toBeVisible();
    await ouvrirReglagesDetailles(page);
    await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

    // 1. Les champs d'une action, « Charge » ouvert : son type, son unité, ses bornes, son aide.
    await onglet('Types d’éléments').click();
    await page.getByRole('button', { name: 'Modifier le champ Charge' }).click();
    await expect(page.getByRole('group', { name: 'Champ Charge' }).getByLabel('Unité (facultatif)')).toHaveValue('jours');
    await caler(page.getByRole('heading', { name: 'Champs', exact: true }), 4);
    await photo('img-studio-champ');

    // 2. Le coût calculé, charge × prix d'une journée, jusqu'au résultat de l'aperçu.
    await page.getByRole('button', { name: 'Modifier le champ Coût' }).click();
    const apercu = page.getByRole('region', { name: 'Aperçu de la formule de Coût' });
    await apercu.getByLabel('Charge (exemple)').fill('4');
    await apercu.getByLabel('Prix d’une journée (exemple)').fill('450');
    await expect(apercu.getByRole('status')).toContainText(/Résultat\s: 1.?800/);
    await caler(apercu, 4, 'end');
    await photo('img-studio-calcul');

    // 3. Le formulaire d'un document, composé à la souris : les genres de champ, la fiche et les réglages du champ choisi.
    await page.getByRole('button', { name: /^Document/ }).click();
    await onglet('Formulaire').click();
    const fiche = page.getByRole('region', { name: 'Aperçu du formulaire Document' });
    await fiche.getByRole('button', { name: 'Échéance', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Réglages de la case choisie' })).toContainText('Échéance');
    await caler(page.getByRole('group', { name: 'Champs à ajouter' }), 24);
    await photo('img-studio-formulaire');

    // 4. Les statuts d'un document. À la taille de départ de la fenêtre, le tableau dépasse : le menu de gauche se masque par son bouton.
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await onglet('Statuts').click();
    await page.getByRole('navigation', { name: 'Statuts' }).getByRole('button', { name: 'Rédaction et relecture' }).click();
    const statuts = page.getByRole('region', { name: 'Statuts Rédaction et relecture' });
    await expect(statuts.getByLabel('Libellé du statut 3')).toHaveValue('Bloqué');
    await caler(statuts, 0);
    await photo('img-studio-statuts');

    // 5. Le passage « Brouillon, Bloqué → En relecture », et sa condition.
    const passage = statuts.locator('summary').filter({ hasText: 'Envoyer en relecture' });
    await passage.click();
    await expect(statuts).toContainText('Résumé : Relecteur est renseigné.');
    await caler(passage, 44);
    await photo('img-studio-transition');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');

    // 6. Les niveaux de risque, jusqu'au module suivant, « Non configuré ».
    await onglet('Modules').click();
    const risques = page.getByRole('region', { name: 'Module Risques' });
    await risques.locator('summary').filter({ hasText: 'Réglages du module Risques' }).click();
    await expect(risques.getByLabel('Libellé du niveau 4')).toHaveValue('Très élevé');
    await caler(page.getByRole('region', { name: 'Module Budget et charge' }).getByText('Non configuré', { exact: true }), 8, 'end');
    await photo('img-studio-risques');

    // 7. Les encarts du tableau de bord, dont une liste de documents.
    await onglet('Tableau de bord').click();
    const encarts = page.getByRole('group', { name: 'Encarts du tableau de bord' });
    await expect(encarts.locator('[data-block="view:documents#1"]')).toContainText('Documents à relire');
    await caler(encarts, 100);
    await photo('img-studio-tableau-bord');

    // 8. Un projet passe à la 1.1.0 : ce qui change, et le statut qui remplace celui qui disparaît.
    await appelPont(page, 'methods.publish', { key: CLE, version: '1.1.0', releaseNote: 'Relecture des documents et coût des actions.' });
    await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Version de la méthode', exact: true }).click();
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    await dialog.getByLabel(/«\sÀ revoir\s» \(2 éléments\) devient/).selectOption({ label: 'En relecture' });
    const passer = dialog.getByRole('button', { name: 'Passer à la version 1.1.0' });
    await expect(passer).toBeEnabled();
    await photo('img-changer-version');
    await passer.click();
    await expect(dialog).toBeHidden();

    // 9. L'import de la 1.2.0, reçue dans un fichier : son contenu, son auteur, sa signature et ce qui change.
    const fichier = join(s.root, 'site-internet-1.2.0.json');
    await ecrireFichier(page, fichier);
    await rubrique(page, 'Méthodes');
    await nouvelleMethode(page);
    await page.getByRole('button', { name: 'Importer un fichier' }).click();
    await choisirFichier(dialog, fichier, 'open');
    const contenu = dialog.getByLabel('Aperçu du fichier de méthode');
    await expect(contenu).toContainText('Garantie');
    await dialog.getByLabel(/écrivez le nom de la méthode/).fill(NOM);
    await expect(dialog.getByRole('button', { name: 'Importer', exact: true })).toBeEnabled();
    await dialog.getByText('Voir le détail').click();
    await caler(contenu, -10);
    await photo('img-studio-importer');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();

    // 10. Les versions : un brouillon, une version publiée, une version archivée avec son motif.
    await appelPont(page, 'methods.deprecate', { key: CLE, version: '1.0.0', reason: 'Remplacée par la version 1.1.0' });
    await appelPont(page, 'methods.createDraft', { from: { key: CLE, version: '1.1.0' }, version: '1.2.0' });
    await cartesCompletes(page);
    await carte(page, NOM).getByRole('button', { name: /^Ouvrir/ }).click();
    const versions = page.locator('[data-gallery-versions]');
    await versions.locator('summary').click();
    await expect(versions.getByRole('row', { name: /^1\.0\.0/ })).toContainText('Remplacée par la version 1.1.0');
    await expect(versions.getByRole('row', { name: /^1\.2\.0/ })).toContainText('Brouillon');
    await photo('img-studio-versions');
  } finally {
    await app.close().catch(() => undefined);
  }
});
