/**
 * SM-22 — règles de la méthode « Si… alors… » dans l'application assemblée (Electron réel ; UC-10, UC-20 ; critères (1), (5), (6) du plan).
 * Parcours : méthode au format 2 copiée par le pont d'API ; à l'écran, onglet « Règles de la méthode », une règle de la méthode composée avec des listes
 * (sans syntaxe), une autre tirée d'un modèle, « Dupliquer » puis « Retirer » ; enregistrement ; publication ; projet « données
 * personnelles Oui » : l'analyse est demandée à la sortie de l'Étude ; Étude validée, la criticité passe à « Critique » : l'Étude reste
 * validée, la fiche de risques apparaît « manquante, devenue obligatoire le ‹date› » au prochain point, qui ne passe pas sans elle.
 * 1024×640 et 1366×768 : aucun défilement horizontal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('règles de la méthode : composées sans syntaxe, enregistrées, publiées ; obligation née après coup au prochain point, passé gardé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Regles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Regles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Regles');

  const key = 'user.methode_regles';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  const oui = [{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }];
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à règles', formatVersion: 2 });
  source.projectFields = [
    ...source.projectFields,
    { key: 'criticite', label: 'Criticité du projet', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
    { key: 'donnees_perso', label: 'Le projet contient des données personnelles', type: 'enum', options: oui },
  ];
  source.phases = [
    { key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Validation de l’étude', derogable: false, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Recette prononcée', derogable: true, checks: [] } },
  ];
  source.closure = { id: 'fin_projet', checks: [] };
  source.deliverables = [
    { id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_dp', label: 'Analyse des données personnelles', phase: 'etude', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_risques', label: 'Fiche de risques', phase: 'etude', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
  ];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à règles v1\.0\.0/ })).toBeVisible();
  // SM-29 (Demande D2 de SM-22) : les règles de la méthode ont leur onglet.
  await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
  const regles = page.getByRole('region', { name: 'Règles de la méthode' });
  await expect(regles).toContainText('Aucune règle de la méthode');

  // Règle 1, composée au clavier avec des listes : SI [question] [est] [Oui] ALORS [document] [devient obligatoire].
  const ajouter = regles.getByRole('button', { name: 'Ajouter une règle de la méthode' });
  await ajouter.focus();
  await page.keyboard.press('Enter');
  const un = 'de la règle de la méthode « Données personnelles »';
  await regles.getByLabel('Nom de la règle de la méthode « Nouvelle règle de la méthode »').fill('Données personnelles');
  await regles.getByLabel(`Question de la condition 1 ${un}`).selectOption({ label: 'Le projet contient des données personnelles' });
  await regles.getByLabel(`Valeur de la condition 1 ${un}`).selectOption({ label: 'Oui' });
  await regles.getByRole('button', { name: `Ajouter un effet ${un}` }).click();
  await regles.getByLabel(`Élément visé par l’effet 1 ${un}`).selectOption({ label: 'Analyse des données personnelles' });
  await expect(regles.getByLabel(`Effet 1 ${un}`, { exact: true })).toHaveValue('require');
  await expect(regles).toContainText('En clair : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');

  // Règle 2, tirée d'un modèle : « Criticité » (au moins le deuxième niveau), ramenée à « Critique ».
  await regles.getByLabel('Choisir un modèle de règle de la méthode').selectOption({ label: 'Criticité' });
  const deux = 'de la règle de la méthode « Criticité élevée »';
  await expect(regles.getByLabel(`Valeur de la condition 1 ${deux}`)).toHaveValue('elevee');
  await regles.getByLabel(`Valeur de la condition 1 ${deux}`).selectOption({ label: 'Critique' });
  await regles.getByLabel(`Nom ${deux}`).fill('Criticité critique');
  const critique = 'de la règle de la méthode « Criticité critique »';
  await regles.getByRole('button', { name: `Ajouter un effet ${critique}` }).click();
  await regles.getByLabel(`Élément visé par l’effet 1 ${critique}`).selectOption({ label: 'Fiche de risques' });
  await expect(regles).toContainText('est au moins « Critique »');

  // « Dupliquer » puis « Retirer ».
  await regles.getByRole('button', { name: 'Dupliquer la règle de la méthode « Données personnelles »' }).click();
  await expect(regles.locator('[data-rule]')).toHaveCount(3);
  await regles.getByRole('button', { name: 'Retirer la règle de la méthode « Données personnelles (copie) »' }).click();
  await expect(regles.locator('[data-rule]')).toHaveCount(2);

  // Retirer une question lue par une règle de la méthode : refusé à l'écran (sous « Champs du projet »), la question reste (§40).
  await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer le champ Le projet contient des données personnelles' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retirer le champ Le projet contient des données personnelles' })).toBeVisible();

  await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
  // Aucune clé technique, aucun « règle » seul, aucun défilement horizontal.
  const texte = await regles.innerText();
  expect(texte).not.toMatch(/\bregle_[a-z0-9]{6}|\bdoc_[a-z0-9]{6}|\bat_least|\bdonnees_perso\b|\(s\)/);
  expect(texte).not.toMatch(/(?<![A-Za-zé])[rR]ègles?(?! de la méthode)(?![a-zé])/);
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.conditionalRules).toHaveLength(2);
  expect(enregistre.conditionalRules[0]).toMatchObject({ label: 'Données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_dp' } }] });
  expect(enregistre.conditionalRules[1]).toMatchObject({ label: 'Criticité critique', when: { op: 'at_least', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
  expect(enregistre.conditionalRules[0].id).toMatch(/^regle_/);

  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();

  // Projet « données personnelles Oui » : l'analyse est demandée à la sortie de l'Étude.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode à règles/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet Atelier');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet Atelier')!;
  await api(page, 'projects.update', { id: projet.id, rev: projet.rev, fields: { criticite: 'standard', donnees_perso: 'oui' } });
  await ongletProjet(page, 'Étapes et jalons');
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByText('Projet Atelier', { exact: true }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.getByText('Manquants : « Dossier d’étude », « Analyse des données personnelles ».')).toBeVisible();

  // Étude validée : l'analyse et le dossier fournis.
  for (const [element, titre] of [['doc_etude', 'Dossier d’étude'], ['doc_dp', 'Analyse']] as const) {
    const it = await api(page, 'items.create', { projectId: projet.id, typeKey: 'livrable', title: titre, methodElement: element });
    await api(page, 'items.transition', { id: it.id, rev: it.rev, to: 'valide' });
  }
  const p1 = (await api(page, 'projects.get', { id: projet.id })).project as Json;
  await api(page, 'phases.decide', { projectId: projet.id, rev: p1.rev, phaseKey: 'etude', kind: 'approved' });
  await attendre(60);

  // « Critique » après coup : le passé est gardé ; la fiche de risques s'ajoute au prochain point.
  const p2 = (await api(page, 'projects.get', { id: projet.id })).project as Json;
  await api(page, 'projects.update', { id: projet.id, rev: p2.rev, fields: { criticite: 'critique' } });
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByText('Projet Atelier', { exact: true }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.getByText(/« Fiche de risques » \(manquant, devenu obligatoire le \d{2}\/\d{2}\/\d{4}\)/)).toBeVisible();
  const vue = (await api(page, 'phases.overview', { projectId: projet.id })) as Json;
  expect(vue.current).toBe('realisation');
  expect(vue.phases.find((p: Json) => p.key === 'etude').status).toBe('passed');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await sansDefilementHorizontal(page);
  expect(erreurs).toEqual([]);
  await app.close();
});
