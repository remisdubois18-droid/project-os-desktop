/**
 * BAO-22 (D-259) — onglet « Analyses » dans l'application assemblée. Étape 1a : créer une SWOT, la modifier, l'archiver et la
 * restaurer ; relancer l'application (les données restent) ; projet clos : lecture seule, sans bouton. Étape 2 : Pareto et
 * Ishikawa. Étape 1b : matrice de décision (score de l'aide de BAO-17, phrase « il ne décide pas »), relue après relance.
 * Relance D-264, étape R-1 : l'onglet selon la méthode — absent sur la méthode simple, présent sur une méthode de la
 * bibliothèque, présent sur une méthode copiée dans le Studio avec la case cochée, présent sur une copie d'une méthode de la
 * bibliothèque (case cochée d'office, relance R-1, demande D1), et gardé par un projet qui a des analyses.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const PROJECT = 'Projet analysé';
const WITH_ANALYSES = 'Méthode simple avec analyses';

/** Publie une copie de la méthode simple qui porte le bloc `modules.analyses: {}` (case du Studio, par l'API). */
async function publishWithAnalyses(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: simpleMethod.key, version: simpleMethod.version },
    key: 'test.analyses',
    name: WITH_ANALYSES,
  });
  const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), analyses: {} } };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

/** Libellés de tous les onglets de la barre « Rubriques du projet ». */
async function tabLabels(page: Page): Promise<string[]> {
  return (await ongletsProjet(page)).flatMap((f) => f.onglets);
}

async function openAnalyses(page: Page): Promise<void> {
  await ongletProjet(page, 'Analyses', { exact: true });
  await page.locator('[data-analyses="racine"]').waitFor();
}

test('analyses : une SWOT créée, modifiée, archivée, restaurée, relue après relance ; projet clos en lecture seule', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Analyses');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Analyses'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Relance D-264 (R-1) : méthode de l'espace avec le bloc « modules.analyses » (règle 1 a). La méthode de la bibliothèque
  // (règle 1 b) est essayée par le dernier essai : sa clôture demande des prérequis que cet essai n'a pas à remplir.
  await publishWithAnalyses(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: new RegExp(WITH_ANALYSES) }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(PROJECT);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  await openAnalyses(page);
  await expect(page.locator('[data-analyses="vide"]')).toHaveText('Aucune analyse dans ce projet.');

  // Créer une SWOT, la remplir, l'enregistrer.
  await page.getByLabel('Nouvelle analyse').selectOption('swot');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'swot');
  await editor.getByLabel('Titre').fill('Diagnostic de départ');
  await editor.getByRole('button', { name: 'Ajouter une ligne à Forces' }).click();
  await editor.getByLabel('Forces, ligne 1').fill('Équipe motivée');
  await editor.getByRole('button', { name: 'Ajouter une ligne à Menaces' }).click();
  await editor.getByLabel('Menaces, ligne 1').fill('Retard du fournisseur');
  // Une ligne vide n'est pas gardée.
  await editor.getByRole('button', { name: 'Ajouter une ligne à Opportunités' }).click();
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Diagnostic de départ');
  // Relance 1 (point 2) : « Enregistré. » reste visible après le rechargement de la liste, et un second enregistrement, sans
  // rouvrir l'analyse, part avec la révision à jour (aucun refus « modifiée entre-temps »).
  await expect(editor.getByRole('status')).toHaveText('Enregistré.');
  await editor.getByRole('button', { name: 'Ajouter une ligne à Forces' }).click();
  await editor.getByLabel('Forces, ligne 2').fill('Sponsor présent');
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(editor.getByRole('status')).toHaveText('Enregistré.');
  await expect(editor).not.toContainText('modifiée entre-temps');
  await expect(editor).toHaveAttribute('data-rev', '3');
  await editor.getByLabel('Forces, ligne 2').fill('Sponsor très présent');
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(editor.getByRole('status')).toHaveText('Enregistré.');
  await expect(editor).toHaveAttribute('data-rev', '4');
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(editor.getByLabel('Forces, ligne 2')).toHaveValue('Sponsor très présent');
  await expect(editor.getByLabel('Forces, ligne 1')).toHaveValue('Équipe motivée');
  await expect(editor.getByLabel('Opportunités, ligne 1')).toHaveCount(0);
  await shot(page, 'bao22-01-swot');

  // Archiver : la liste ne la montre plus ; « Afficher les archivées » ; restaurer.
  await editor.getByRole('button', { name: 'Archiver' }).click();
  await expect(page.locator('[data-analyses="vide"]')).toBeVisible();
  await page.getByLabel('Afficher les archivées').check();
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(editor).toContainText('archivée');
  await expect(editor.getByLabel('Titre')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Restaurer' }).click();
  await page.getByLabel('Afficher les archivées').uncheck();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Diagnostic de départ');

  // Relancer : les données restent.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: PROJECT }).first().click();
  await openAnalyses(page);
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(page.locator('[data-analyses="editeur"]').getByLabel('Forces, ligne 1')).toHaveValue('Équipe motivée');
  await expect(page.locator('[data-analyses="editeur"]').getByLabel('Menaces, ligne 1')).toHaveValue('Retard du fournisseur');

  // Projet clos : lecture seule, sans bouton ni champ ; le contenu reste lisible.
  const projects = await api<{ id: string; rev: number }[]>(page, 'projects.list', {});
  await api(page, 'projects.close', { id: projects[0]!.id, rev: projects[0]!.rev, kind: 'approved', comment: 'Terminé' });
  await expect(page.locator('[data-analyses="lecture-seule"]')).toBeVisible();
  await expect(page.locator('[data-analyses="nouvelle"]')).toHaveCount(0);
  await page.locator('[data-analyses="liste"] button').first().click();
  const readOnly = page.locator('[data-analyses="editeur"]');
  await expect(readOnly.locator('[data-swot="strengths"]')).toContainText('Équipe motivée');
  await expect(readOnly.locator('button, input')).toHaveCount(0);
  await shot(page, 'bao22-02-lecture-seule');
  await app.close();
});

test('analyses : une Pareto comptée depuis les éléments (corbeille et archivées écartées), une Ishikawa saisie, relues après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Analyses 2');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Analyses 2'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Relance D-264 (R-1) : méthode de l'espace copiée de la méthode simple, avec le bloc « modules.analyses » (règle 1 a).
  await publishWithAnalyses(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: new RegExp(WITH_ANALYSES) }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(PROJECT);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  // Six actions : deux « Haute » comptées, une « Normale », une sans valeur ; une « Haute » à la corbeille, une « Haute » archivée.
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const make = (title: string, priorite: string | null) => api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { priorite } });
  await make('Haute 1', 'haute');
  await make('Haute 2', 'haute');
  await make('Normale', 'normale');
  await make('Sans priorité', null);
  const trashed = await make('À la corbeille', 'haute');
  const archived = await make('Archivée', 'haute');
  await api(page, 'items.delete', { id: trashed.id, rev: trashed.rev });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [archived.id] });

  await openAnalyses(page);
  await page.getByLabel('Nouvelle analyse').selectOption('pareto');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'pareto');
  await editor.getByLabel('Compter depuis les éléments du projet').selectOption({ label: 'Actions — Priorité' });
  await editor.getByRole('button', { name: 'Compter', exact: true }).click();
  await expect(editor.locator('[data-pareto="message"]')).toContainText('4 éléments comptés, dont 1 sans valeur ; 1 écarté (archivé ou à la corbeille)');
  // L'élément à la corbeille n'est pas dans les éléments de l'écran : il n'est ni compté ni dit écarté ; l'archivé est écarté.
  const rows = editor.locator('[data-pareto="tableau"] tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Haute');
  await expect(rows.nth(0)).toContainText('50 %');
  await expect(rows.nth(1)).toContainText('à égalité');
  await expect(rows.nth(2)).toContainText('Sans valeur');
  await expect(rows.nth(2)).toContainText('80 % atteint');
  await expect(editor.locator('[data-chart="pareto"]')).toBeVisible();
  // BAO-22-D6 (FINITIONS-D280 F1) : part en barres, part cumulée en courbe (chemin ouvert, sans remplissage), repère à 80 %.
  const paretoChart = editor.locator('[data-chart="pareto"]');
  await expect(paretoChart).toHaveAttribute('data-chart-status', 'ready');
  // Courbe : chemin ouvert, sans remplissage, trait plein de 2 (le repère à 80 % a le même trait, mais en pointillé ; grille et axes : 1).
  const paretoPaths = await paretoChart.locator('.chart-canvas svg path').evaluateAll((paths) =>
    paths.map((p) => ({ fill: p.getAttribute('fill'), width: p.getAttribute('stroke-width'), dash: p.getAttribute('stroke-dasharray'), d: p.getAttribute('d') ?? '' })),
  );
  expect(paretoPaths.filter((p) => (p.fill === 'none' || p.fill === null) && p.width === '2' && !p.dash && /L/.test(p.d)).length).toBe(1);
  await expect(paretoChart.locator('.chart-canvas svg')).toContainText('Part cumulée');
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Pareto du projet');
  await shot(page, 'bao22-03-pareto');

  // Ishikawa : six familles proposées ; un effet et une cause saisis.
  await page.getByLabel('Nouvelle analyse').selectOption('ishikawa');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(editor).toHaveAttribute('data-kind', 'ishikawa');
  await expect(editor.getByLabel('Nom de la famille 6')).toHaveValue('Mesure');
  await editor.getByLabel('Effet étudié').fill('Retards de livraison');
  await editor.getByRole('button', { name: 'Ajouter une cause à Méthodes' }).click();
  await editor.getByLabel('Méthodes, cause 1').fill('Procédure floue');
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Ishikawa du projet');
  await shot(page, 'bao22-04-ishikawa');

  // Relancer : les deux restent, la Pareto garde son origine datée.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: PROJECT }).first().click();
  await openAnalyses(page);
  await page.locator('[data-analyses="liste"] button', { hasText: 'Pareto du projet' }).click();
  const again = page.locator('[data-analyses="editeur"]');
  await expect(again.locator('[data-pareto="origine"]')).toContainText('depuis Actions, champ « Priorité »');
  await expect(again.locator('[data-pareto="tableau"] tbody tr')).toHaveCount(3);
  await page.locator('[data-analyses="liste"] button', { hasText: 'Ishikawa du projet' }).click();
  await expect(again.getByLabel('Effet étudié')).toHaveValue('Retards de livraison');
  await expect(again.getByLabel('Méthodes, cause 1')).toHaveValue('Procédure floue');
  await app.close();
});

test('analyses : une matrice de décision saisie, score de l’aide de BAO-17 et phrase « il ne décide pas », relue après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Analyses 3');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Analyses 3'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Relance D-264 (R-1) : méthode de l'espace copiée de la méthode simple, avec le bloc « modules.analyses » (règle 1 a).
  await publishWithAnalyses(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: new RegExp(WITH_ANALYSES) }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(PROJECT);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  await openAnalyses(page);
  await page.getByLabel('Nouvelle analyse').selectOption('decision_matrix');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'decision_matrix');
  await expect(editor).toContainText('Aucun critère ni option');
  await editor.getByLabel('Titre').fill('Choix du logiciel');

  // Deux critères : Coût (poids 3, plus haut = moins bien), Qualité (poids 2).
  await editor.getByRole('button', { name: 'Ajouter un critère' }).click();
  await editor.getByLabel('Nom du critère 1').fill('Coût');
  await editor.getByLabel('Poids de Coût').selectOption('3');
  await editor.getByLabel('Sens de Coût').selectOption('higher_worse');
  await editor.getByRole('button', { name: 'Ajouter un critère' }).click();
  await editor.getByLabel('Nom du critère 2').fill('Qualité');
  await editor.getByLabel('Poids de Qualité').selectOption('2');
  // Trois options : A (85), B (35), C sans note de qualité (incomplète).
  for (const [i, name] of ['Logiciel A', 'Logiciel B', 'Logiciel C'].entries()) {
    await editor.getByRole('button', { name: 'Ajouter une option' }).click();
    await editor.getByLabel(`Nom de l’option ${i + 1}`).fill(name);
  }
  await editor.getByLabel('Note de Logiciel A pour Coût').selectOption('2');
  await editor.getByLabel('Note de Logiciel A pour Qualité').selectOption('5');
  await editor.getByLabel('Note de Logiciel B pour Coût').selectOption('4');
  await editor.getByLabel('Note de Logiciel B pour Qualité').selectOption('3');
  await editor.getByLabel('Note de Logiciel C pour Coût').selectOption('1');

  const result = editor.locator('[data-matrice="resultat"]');
  await expect(result.locator('[data-matrice="aide"]')).toContainText('Ce score aide à comparer ; il ne décide pas.');
  await expect(result.locator('[data-matrice-ligne="o1"]')).toContainText('85 %');
  await expect(result.locator('[data-matrice-ligne="o2"]')).toContainText('35 %');
  await expect(result.locator('[data-matrice-ligne="o3"]')).toContainText('Incomplète : 1 note sur 2');
  await expect(editor.getByRole('button', { name: /Décider|Retenir/ })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(editor.getByRole('status')).toHaveText('Enregistré.');
  await expect(editor).toHaveAttribute('data-rev', '2');
  await shot(page, 'bao22-05-matrice');

  // Rien d’autre que critères et options n’est gardé : ni score, ni option « retenue ».
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const saved = await api<{ data: { criteria: unknown[]; options: unknown[] } }[]>(page, 'analysis.list', { projectId });
  expect(Object.keys(saved[0]!.data).sort()).toEqual(['criteria', 'options']);

  // Relancer : la matrice et son score se relisent.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: PROJECT }).first().click();
  await openAnalyses(page);
  await page.locator('[data-analyses="liste"] button').first().click();
  const again = page.locator('[data-analyses="editeur"]');
  await expect(again.getByLabel('Note de Logiciel B pour Coût')).toHaveValue('4');
  await expect(again.getByLabel('Note de Logiciel C pour Qualité')).toHaveValue('');
  await expect(again.locator('[data-matrice-ligne="o1"]')).toContainText('85 %');
  await expect(again.locator('[data-matrice="aide"]')).toContainText('Ce score aide à comparer ; il ne décide pas.');

  // Archiver la matrice : elle quitte la liste comme les autres analyses (la restauration est essayée ailleurs).
  await again.getByRole('button', { name: 'Archiver' }).click();
  await expect(page.locator('[data-analyses="vide"]')).toBeVisible();
  await app.close();
});

test('analyses selon la méthode : absent sur la méthode simple, présent sur la bibliothèque, sur une copie du Studio à la case cochée et sur une copie de la bibliothèque', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Analyses 4');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Analyses 4'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Méthode simple : pas d'onglet « Analyses ».
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /^Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet simple');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await expect.poll(async () => (await tabLabels(page)).includes('Analyses')).toBe(false);
  await expect.poll(async () => (await tabLabels(page)).includes('RAID')).toBe(true);

  // Méthode de la bibliothèque (règle 1 b) : onglet présent, sans version nouvelle de la méthode.
  await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Hybride : jalons et itérations/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet hybride');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  // La méthode Hybride propose des éléments de départ : l'essai passe cette étape.
  await page.getByRole('button', { name: 'Passer cette étape' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await expect.poll(async () => (await tabLabels(page)).includes('Analyses')).toBe(true);

  // Studio : copie de la méthode simple, case cochée dans « Types d'éléments », publiée.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: `Copier « ${simpleMethod.name} » v${simpleMethod.version}` }).click();
  await page.getByRole('dialog').getByLabel('Nom de la méthode').fill('Méthode simple choisie');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple choisie/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.getByTestId('analyses-studio');
  await expect(insert).toContainText('peut alourdir une méthode simple');
  const box = insert.getByLabel('Onglet « Analyses » dans les projets de cette méthode');
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeChecked();
  await shot(page, 'bao22-06-studio-case');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const drafts = await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true });
  const draft = drafts.find((d) => d.status === 'draft')!;
  expect((await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition.modules!.analyses).toEqual({});
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple choisie/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet choisi');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await expect.poll(async () => (await tabLabels(page)).includes('Analyses')).toBe(true);

  // Copie d'une méthode de la bibliothèque dans le Studio (relance R-1, demande D1) : la case arrive cochée, la copie garde l'onglet.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: `Copier « ${hybride_1_0_0.name} » v${hybride_1_0_0.version}` }).click();
  await page.getByRole('dialog').getByLabel('Nom de la méthode').fill('Hybride copiée');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Hybride copiée/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByTestId('analyses-studio').getByLabel('Onglet « Analyses » dans les projets de cette méthode')).toBeChecked();
  const copies = await api<{ key: string; version: string; status: string; name: string }[]>(page, 'methods.list', { includeDrafts: true });
  const copie = copies.find((d) => d.status === 'draft' && d.name === 'Hybride copiée')!;
  expect((await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: copie.key, version: copie.version })).definition.modules!.analyses).toEqual({});
  await api(page, 'methods.publish', { key: copie.key, version: copie.version });
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Hybride copiée/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet hybride copié');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: 'Passer cette étape' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await expect.poll(async () => (await tabLabels(page)).includes('Analyses')).toBe(true);

  // Règle 1 c : un projet de la méthode simple qui a une analyse garde l'onglet (aucune donnée cachée), après relance.
  const simple = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet simple')!;
  await api(page, 'analysis.create', { projectId: simple.id, kind: 'swot', title: 'Faite avant D-264' });
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet simple');
  await page.locator('[data-cockpit="retards"]').waitFor();
  await openAnalyses(page);
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Faite avant D-264');
  await app.close();
});
