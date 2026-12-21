/**
 * SM-26 — changer la version d’un projet dans l’application assemblée (Electron réel ; UC-14 ; E15, E16, E18 ; critères (1), (2), (4) du plan).
 * Parcours : méthode au format 2 en 1.0.0 puis 1.1.0 (étape « Étude » ajoutée avant l’étape en cours, document et réunion neufs dans le Cadrage déjà
 * passé) ; projet A resté en 1.0.0 : « Comparer avec un autre projet… » (projet B en 1.1.0) montre ce que chacun attend et « ce qui change » ;
 * « Examiner la migration » liste les éléments restés derrière le projet : le bouton reste bloqué tant qu’un élément n’est pas tranché ; « Non applicable : projet
 * géré sous la version 1.0.0 » puis « Repasser en À compléter » par la même personne ; l’obligation née du changement est datée.
 * 1024×640 et 1366×768 : aucun défilement horizontal, boîte ouverte comprise.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

test('changer de version avec des éléments restés derrière : liste, choix un par un, validation, reprise ; comparaison de deux projets', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Changement');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Changement'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Changement');

  // Méthode 1.0.0 : Cadrage, Réalisation ; un document et une réunion attendus au Cadrage.
  const key = 'user.methode_version';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode Atelier', formatVersion: 2 });
  source.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', derogable: true, checks: [] } },
  ];
  source.closure = { id: 'fin_projet', derogable: true, checks: [] };
  source.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  source.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', obligation: 'required' }];
  await api(page, 'methods.importDefinition', { definition: source });

  // Le projet A reste en 1.0.0 ; le Cadrage est passé.
  const a = await api(page, 'projects.create', { name: 'Projet A', methodKey: key, methodVersion: '1.0.0' });
  await api(page, 'phases.decide', { projectId: a.id, rev: a.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Exception pour le parcours' });

  // 1.1.0 : « Étude » avant le Cadrage ; un document et une réunion neufs dans le Cadrage ; un document neuf en Réalisation.
  const draft = await api(page, 'methods.createDraft', { from: { key, version: '1.0.0' } });
  const def = structuredClone(draft.definition) as Json;
  def.phases.unshift({ key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Fin de l’étude', derogable: true, checks: [] } });
  def.deliverables.push(
    { id: 'doc_etude', label: 'Rapport d’étude', phase: 'etude', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_charte', label: 'Charte du projet', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_futur', label: 'Dossier de livraison', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
  );
  def.expectedMeetings.push({ id: 'reu_bilan', label: 'Réunion de bilan', phase: 'cadrage', obligation: 'required' });
  await api(page, 'methods.updateDraft', { key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key, version: draft.version });
  await api(page, 'projects.create', { name: 'Projet B', methodKey: key, methodVersion: draft.version });

  await rubrique(page, 'Projets');
  await page.getByText('Projet A', { exact: true }).first().click();
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByText(`Ce projet suit la version 1.0.0 de « Méthode Atelier ». La version ${draft.version} existe : rien ne change pour ce projet tant que vous ne changez pas de version.`)).toBeVisible();

  // E18 : comparer A (1.0.0) et B (1.1.0).
  await page.getByText('Détails et autres versions').click(); // D6 : replié sous la ligne d'état
  await page.getByRole('button', { name: 'Comparer avec un autre projet…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Comparer « Projet A » avec/).selectOption({ label: 'Projet B' });
  await expect(dialog.locator('[data-compare-row="documents"]')).toBeVisible();
  await expect(dialog.locator('[data-compare-note]')).toContainText(`Ce qui change de la version 1.0.0 à la version ${draft.version}.`);
  await expect(dialog.locator('[data-compare-changes]')).toContainText('nouveaux documents');
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await sansDefilementHorizontal(page);
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).first().click();
  await page.setViewportSize({ width: 1366, height: 768 });

  // E16 : les éléments restés derrière le projet, à trancher un par un.
  await page.getByRole('button', { name: `Examiner la migration vers ${draft.version}` }).click();
  await expect(dialog).toContainText('Éléments nouveaux restés derrière le projet');
  await expect(dialog).toContainText('1 étape ajoutée avant l’étape en cours : Étude');
  await expect(dialog).toContainText('Charte du projet');
  await expect(dialog).toContainText('Réunion de bilan');
  await expect(dialog).toContainText('Ce qui change pour ce projet');
  await expect(dialog).toContainText('Le document « Charte du projet » devient obligatoire pour ce projet.');
  await expect(dialog).toContainText(`L’état d’avant est gardé : tant que rien d’autre n’est fait dans le projet, vous pourrez revenir à la version 1.0.0.`);
  const migrer = dialog.getByRole('button', { name: `Migrer vers la version ${draft.version}` });
  await expect(migrer).toBeDisabled(); // aucun élément tranché : le changement n’est pas proposé
  await sansDefilementHorizontal(page);

  const choisir = async (cle: string, mot: RegExp) => dialog.locator(`[data-left-behind="${cle}"]`).getByRole('radio', { name: mot }).check();
  await choisir('phase:etude', /^Non applicable : projet géré sous la version 1\.0\.0$/);
  await choisir('deliverable:doc_charte', /^À compléter$/);
  await expect(migrer).toBeDisabled(); // un élément reste à trancher
  await choisir('meeting:reu_bilan', /^À compléter$/);
  await expect(migrer).toBeEnabled();
  await migrer.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle(`Méthode du projet : Méthode Atelier, version ${draft.version}.`)).toBeVisible();

  // Nom, date et version à l’historique ; « Repasser en À compléter » par la même personne ; les deux décisions restent.
  const tranches = page.locator('[data-migration="tranches"]');
  await expect(tranches).toContainText('Non applicable : projet géré sous la version 1.0.0 — validé par');
  await tranches.getByRole('button', { name: 'Repasser en « À compléter »' }).click();
  await expect(tranches.locator('[data-resolved="phase:etude"]')).toContainText('À compléter — décidé par');
  await tranches.getByText('Voir toutes les décisions, les premières comprises').click();
  await expect(tranches).toContainText('(plus en vigueur)');
  const decisions = (await api<Json[]>(page, 'projects.resolutions', { id: a.id })).filter((d) => d.key === 'phase:etude');
  expect(decisions.map((d) => [d.decision, d.active])).toEqual(expect.arrayContaining([['not_applicable', false], ['complete', true]]));
  await sansDefilementHorizontal(page);

  // L’obligation née du changement est datée, au prochain point ; le passé est gardé (le Cadrage reste validé).
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.getByText(/« Charte du projet »[^.]*\(manquant, devenu obligatoire le \d{2}\/\d{2}\/\d{4}\)/)).toBeVisible();
  const vue = (await api(page, 'phases.overview', { projectId: a.id })) as Json;
  expect(vue.phases.find((p: Json) => p.key === 'cadrage').status).toBe('passed');
  expect(vue.current).toBe('realisation');

  expect(erreurs).toEqual([]);
  await app.close();
});
