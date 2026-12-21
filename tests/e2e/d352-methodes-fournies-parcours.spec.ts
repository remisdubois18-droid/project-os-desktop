/**
 * D-352 (audit du 2026-12-11, US-028 QA-03) — un parcours par méthode fournie publiée, dans l'application assemblée, de la création
 * à la clôture, sans méthode d'essai : « Nouveau projet » → méthode choisie → éléments principaux → jalon (quand la méthode en a)
 * → « Clôturer le projet… ». Les onglets ajoutés par US-026 (Parties prenantes, Marchés et achats, Recette) sont ouverts et
 * servis ; la note de cadrage d'une fiche remplie (US-027) ne garde aucune « [Valeur absente : …] » ni section « à rédiger ».
 *
 * Le remplissage de la fiche et les éléments qui ne sont pas le sujet de l'écran passent par l'API réelle (même processus que
 * l'écran) ; tout le reste est fait à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet as ouvrirNouveauProjet } from './helpers/espaces';
import { creerDepuisModele } from './helpers/documents-gestes';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

type Projet = { id: string; rev: number; name: string; methodKey: string; methodVersion: string };

async function espace(page: Page, dossier: string, workspaces: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(dossier);
  await page.getByLabel('Dossier de l’espace').fill(join(workspaces, dossier));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(dossier);
}

/** « Nouveau projet » avec la méthode nommée (dernière version publiée) ; rend le projet créé, lu par l'API. */
async function nouveauProjet(page: Page, methode: RegExp, nom: string): Promise<Projet> {
  await ouvrirNouveauProjet(page);
  await page.getByRole('radio', { name: methode }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(nom);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(nom) })).toBeVisible();
  return (await api<Projet[]>(page, 'projects.list', {})).find((p) => p.name === nom)!;
}

/** Fiche remplie (cadrage compris), par l'API : le sujet est la note générée, pas la saisie. */
async function remplirFiche(page: Page, p: Projet): Promise<void> {
  const fields = {
    objectifs: 'Réduire de moitié le délai de traitement',
    chef_projet: 'Camille Exemple',
    contexte: 'Outil de demandes vieillissant',
    besoin: 'Suivre chaque demande',
    perimetre: 'Services techniques',
    exclusions: 'Écoles',
    parties_prenantes: 'Services techniques, accueil',
    contraintes: 'Avant l’été',
    hypotheses: 'Données reprenables',
    jalons: 'Pilote en mars',
    enveloppe_budgetaire: 45000,
    moyens: 'Deux personnes',
    organisation: 'Comité mensuel',
    decisions_attendues: 'Lancer la réalisation',
    criteres_reussite: 'Délai moyen sous dix jours',
  };
  const cur = (await api<{ project: Projet }>(page, 'projects.get', { id: p.id })).project;
  await api(page, 'projects.update', { id: p.id, rev: cur.rev, fields });
}

/** Onglet Documents → « Créer un livrable… » → note de cadrage → « Générer » : aucune valeur absente, rien à rédiger. */
async function noteDeCadrage(page: Page): Promise<void> {
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await creerDepuisModele(page, 'Créer un livrable…');
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix.getByRole('button', { name: 'Créer ce livrable : Note de cadrage' }).click();
  await expect(choix).toBeHidden();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  const lu = page.getByTestId('native-editor').getByTestId('native-read');
  await expect(lu).toContainText('Outil de demandes vieillissant');
  await expect(lu).toContainText('Critères de réussite');
  await expect(lu).toContainText('Délai moyen sous dix jours');
  await expect(lu).toContainText('Camille Exemple');
  await expect(lu).not.toContainText('Valeur absente');
  await expect(lu).not.toContainText('À rédiger');
}

/** Partie prenante créée depuis l'onglet du module, visible au registre et sur la carte. */
async function partiePrenante(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Parties prenantes', { exact: true });
  await page.getByRole('button', { name: '+ Partie prenante' }).click();
  await dialog.getByLabel('Personne ou groupe').fill('Services techniques');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Influence').selectOption({ label: 'Forte' });
  await dialog.getByLabel('Intérêt').selectOption({ label: 'Fort' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-stk="registre"] tr[data-item-ref="PP-1"]')).toContainText('Services techniques');
  await expect(page.locator('[data-stk="carte"] td[data-influence="forte"][data-interest="fort"]')).toHaveAttribute('data-count', '1');
}

/** Clôture par la fiche du projet ; le projet passe en lecture seule. */
async function cloturer(page: Page, bilan: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Fiche projet');
  const closure = page.locator('.closure-panel');
  await closure.getByRole('button', { name: 'Clôturer le projet…' }).click();
  await dialog.getByLabel('Bilan de clôture').fill(bilan);
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(closure.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
}

const onglets = async (page: Page) => (await ongletsProjet(page)).flatMap((f) => f.onglets);

test('Méthode simple : action, risque, partie prenante, mise en production, note de cadrage, clôture', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await espace(page, 'Simple', s.workspaces);
    const p = await nouveauProjet(page, /Méthode simple/, 'Portail des demandes');
    expect([p.methodKey, p.methodVersion]).toEqual(['builtin.simple', '1.15.0']);
    // D6 (D-479) : outils avancés éteints, la Méthode simple montre l'essentiel ; « Parties prenantes » et « Mises en production » sont
    // rangées (l'aide `ongletProjet` coche « Afficher les outils avancés » quand une rubrique rangée est demandée plus bas).
    expect(await onglets(page)).toEqual(expect.arrayContaining(['Risques', 'Registre des décisions']));
    expect(await onglets(page)).not.toContain('Parties prenantes');
    const dialog = page.getByRole('dialog');

    // Élément principal : une action, terminée à l'écran.
    await page.getByRole('button', { name: '+ Tâche' }).click();
    await dialog.getByLabel('Titre').fill('Recenser les demandes');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Liste des tâches');
    await page.locator('tr[data-item-ref="A-1"]').getByRole('button', { name: /Recenser les demandes/ }).click();
    await dialog.getByRole('button', { name: 'Terminée' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Risque coté au RAID (échelles d'exemple).
    await ongletProjet(page, 'Risques et points ouverts', { exact: true });
    await page.locator('.create-group').getByRole('button', { name: /^\+ Risque/ }).click();
    await dialog.getByLabel('Titre').fill('Retard du prestataire');
    await dialog.getByLabel('Probabilité').selectOption({ label: 'Probable' });
    await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Fort' });
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-raid-section="risks"] .raid-table tbody tr').first()).toContainText('Élevé');

    await partiePrenante(page);

    // Jalon : une mise en production créée à l'écran, menue jusqu'à la transmission à l'exploitation.
    await ongletProjet(page, 'Mises en production', { exact: true });
    await page.getByRole('button', { name: '+ Mise en production' }).click();
    await dialog.getByLabel('Titre').fill('Ouverture du portail');
    await dialog.getByLabel('Date de bascule').fill('2027-03-06');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    const mep = (await api<{ id: string; typeKey: string; rev: number }[]>(page, 'items.list', { projectId: p.id })).find((i) => i.typeKey === 'mise_en_production')!;
    await api(page, 'items.update', { id: mep.id, rev: mep.rev, fields: { plan_retour_arriere: 'Rouvrir l’ancien formulaire', verifications: 'Demande test reçue', fin_garantie: '2027-04-06', reprise_exploitation: 'Support' } });
    const ligne = page.locator('tr', { hasText: 'Ouverture du portail' });
    for (const geste of ['Lancer la bascule', 'Bascule réussie', 'Transmettre à l’exploitation']) {
      await ligne.getByRole('button', { name: /Ouverture du portail/ }).click();
      await dialog.getByRole('button', { name: geste }).click();
      await expect(dialog.getByRole('button', { name: geste })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    await expect(ligne).toContainText('Transmise à l’exploitation');

    await remplirFiche(page, p);
    await noteDeCadrage(page);
    await cloturer(page, 'Portail ouvert.');
  } finally {
    await app.close();
  }
});

test('Méthode par phases : livrable, jalon de cadrage, parties prenantes, marchés, recette, note de cadrage, clôture', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await espace(page, 'Phases', s.workspaces);
    const p = await nouveauProjet(page, /Méthode par phases/, 'Téléphonie');
    expect([p.methodKey, p.methodVersion]).toEqual(['builtin.phases', '1.12.0']);
    expect(await onglets(page)).toEqual(expect.arrayContaining(['Risques et points ouverts', 'Parties prenantes', 'Marchés et achats', 'Recette']));
    const dialog = page.getByRole('dialog');
    const stepper = page.getByRole('list', { name: 'Étapes du projet' });

    // Élément principal : un livrable du cadrage, validé ; le jalon de cadrage est validé et le projet passe en réalisation.
    await ongletProjet(page, 'Livrables');
    await page.getByRole('button', { name: '+ Livrable' }).click();
    await dialog.getByLabel('Titre').fill('Note d’objectifs');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await page.locator('tr[data-item-ref="L-1"]').getByRole('button', { name: /Note d’objectifs/ }).click();
    await dialog.getByRole('button', { name: 'Validé' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Étapes et jalons');
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(stepper.locator('[aria-current="step"]')).toContainText('Réalisation');

    await partiePrenante(page);

    // Marchés et achats : un marché saisi à l'écran apparaît au registre du module.
    await ongletProjet(page, 'Marchés et achats', { exact: true });
    await page.getByRole('button', { name: /^Nouvel élément : Marché ou contrat$|^\+ Marché ou contrat$/ }).first().click();
    await dialog.getByLabel('Objet du marché').fill('Téléphonie fixe');
    await dialog.getByLabel('Numéro').fill('M-2027-01');
    await dialog.getByLabel('Montant initial').fill('20000');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-procurement="marche"]').first()).toContainText('N° M-2027-01');

    // Recette : deux cas de test et une campagne (API), exécutions préparées à l'écran.
    const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: p.id, typeKey, title, fields });
    await mk('cas_de_test', 'Appel sortant', { resultat_attendu: 'Tonalité' });
    await mk('cas_de_test', 'Messagerie vocale', { resultat_attendu: 'Message déposé' });
    const ca = await mk('campagne', 'Recette du pilote', { debut: '2027-03-01', fin: '2027-03-15' });
    await ongletProjet(page, 'Recette', { exact: true });
    const recette = page.locator('[data-quality="onglet"]');
    const prep = recette.locator('[data-quality="preparer"]');
    await prep.getByLabel('Campagne').selectOption({ label: `${ca.ref} — Recette du pilote` });
    await prep.getByRole('checkbox', { name: /Appel sortant/ }).check();
    await prep.getByRole('checkbox', { name: /Messagerie vocale/ }).check();
    await prep.getByRole('button', { name: 'Préparer 2 exécutions' }).click();
    await expect(prep.getByRole('status')).toContainText('2 exécutions créées');
    await expect(recette.locator(`tr[data-campaign="${ca.ref}"] [data-count="todo"]`)).toHaveText('2');

    // Fin de la réalisation, puis clôture des étapes.
    await ongletProjet(page, 'Étapes et jalons');
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(stepper.locator('[aria-current="step"]')).toContainText('Clôture');
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(page.getByText('Toutes les étapes sont passées')).toBeVisible();

    await remplirFiche(page, p);
    await noteDeCadrage(page);
    await cloturer(page, 'Téléphonie basculée.');
  } finally {
    await app.close();
  }
});

test('Méthode vierge et Tableau libre : un élément chacun, puis clôture', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await espace(page, 'Libres', s.workspaces);
    const dialog = page.getByRole('dialog');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

    const v = await nouveauProjet(page, /Méthode vierge/, 'Inventaire');
    expect([v.methodKey, v.methodVersion]).toEqual(['builtin.blank', '1.1.0']);
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill('Compter les postes');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await cloturer(page, 'Inventaire fait.');

    await rubrique(nav, 'Projets');
    const t = await nouveauProjet(page, /Tableau libre/, 'Idées');
    expect([t.methodKey, t.methodVersion]).toEqual(['builtin.board', '1.2.0']);
    await page.getByRole('button', { name: /^\+ Carte/ }).first().click();
    await dialog.getByLabel('Titre').fill('Boîte à idées');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    expect((await api<{ title: string }[]>(page, 'items.list', { projectId: t.id })).map((i) => i.title)).toEqual(['Boîte à idées']);
    await cloturer(page, 'Idées rangées.');
  } finally {
    await app.close();
  }
});
