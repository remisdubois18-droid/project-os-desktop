/**
 * BAO-10 étape 3 — marchés et achats dans l'application assemblée (UC-18, UC-15, UC-08) : méthode avec l'exemple, un marché,
 * un avenant créé depuis le marché (référence préremplie), une commande et une facture liées ; l'onglet montre les montants et
 * l'alerte de plafond ; l'encart du tableau de bord la reprend ; le marché dont la fin tombe dans trois jours de travail est
 * dans « Échéances proches » du centre « Rappels » ; registre par la vue liste générique ; projet clos : lecture seule.
 * Étape 5 : la date limite de préavis d'un marché ouvert est dans « À revoir dans vos projets » du centre « Rappels » (point
 * d'extension de BAO-11). Le cas du compte sans droit sur le module a été retiré avec le travail en équipe (D-313).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { withRecommendedProcurement } from '../../src/core/procurement/recommended';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet, plusDeChamps } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { passerCommande } from '../helpers/achats';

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

/** Sept jours sur sept, aucun férié : jours de travail = jours du calendrier, quel que soit le jour réel de l'essai. */
async function sevenDays(page: Page): Promise<void> {
  const year = Number(isoToday().slice(0, 4));
  const keys = frenchHolidays(2000).map((h) => h.key);
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => keys.map((key) => ({ year: y, key }))),
  });
}

async function publishMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'test.marches',
    name: 'Méthode de test marchés',
  });
  const definition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
  definition.modules!.procurement = { ...(definition.modules!.procurement as object), warningRatio: 0.9 };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

/** Montant tel qu'affiché (séparateur de milliers : espace insécable). */
const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + (s.includes(',') ? '' : ',00') + '\\s€');

test('marché, avenant, commande et facture ; alerte de plafond ; encart ; rappels ; registre ; projet clos ; compte sans droit', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Marchés');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Marchés'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await sevenDays(page);
  await publishMethod(page);

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test marchés/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet achats');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projet achats' })).toBeVisible();
  const project = (await api<{ id: string; rev: number }[]>(page, 'projects.list', {}))[0]!;

  const fo = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'fournisseur', title: 'Fournisseur Exemple' });
  const mc = await api<{ id: string; ref: string }>(page, 'items.create', {
    projectId: project.id,
    typeKey: 'marche',
    title: 'Marché de maintenance',
    fields: { numero: 'M-2026-01', titulaire: fo.id, montant_initial: 1000, plafond: 1000, date_fin: addDays(isoToday(), 2) },
  });
  // Étape 5 : marché à reconduire, fin dans 40 jours, préavis de 38 jours → date limite de préavis dans 2 jours.
  await api(page, 'items.create', { projectId: project.id, typeKey: 'marche', title: 'Marché à reconduire', fields: { date_fin: addDays(isoToday(), 40), preavis_jours: 38 } });

  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  const card = page.locator(`[data-procurement="marche"][data-item-ref="${mc.ref}"]`);
  await expect(card).toContainText('Marché de maintenance');
  await expect(card).toContainText('N° M-2026-01');
  await expect(card).toContainText('Fournisseur : Fournisseur Exemple');

  // Avenant créé depuis le marché : la fiche existante s'ouvre, référence au marché préremplie.
  await card.getByRole('button', { name: '+ Avenant' }).click();
  await expect(dialog.getByLabel('Marché ou contrat')).toHaveValue(mc.id);
  await dialog.getByLabel('Objet de l’avenant').fill('Avenant de révision');
  await dialog.getByLabel('Montant').fill('100');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // D-866 : pas encore signé, l'avenant est montré à part ; signé, il entre dans le montant du marché.
  await expect(card.locator('[data-procurement="avenants-en-attente"]')).toContainText(eur('100'));
  await expect(card.locator('[data-procurement="actuel"]')).toContainText(eur('1 000'));
  const av = (await api<{ id: string; rev: number; typeKey: string }[]>(page, 'items.list', { projectId: project.id })).find((i) => i.typeKey === 'avenant')!;
  await api(page, 'items.transition', { id: av.id, rev: av.rev, to: 'en_cours' });

  // Commande puis facture liées au marché (et la facture à la commande).
  await card.getByRole('button', { name: '+ Commande' }).click();
  await expect(dialog.getByLabel('Marché ou contrat')).toHaveValue(mc.id);
  await dialog.getByLabel('Titre').fill('Commande de pièces');
  await dialog.getByLabel('Montant').fill('950');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  // D-773 : la commande compte une fois passée ; d'ici là, elle est dite « pas encore passée ».
  await expect(card.locator('[data-procurement="en-attente"]')).toContainText(eur('950'));
  const bc = (await api<{ id: string; typeKey: string }[]>(page, 'items.list', { projectId: project.id })).find((i) => i.typeKey === 'commande')!;
  await passerCommande((m, q) => api(page, m, q), bc.id);
  await card.getByRole('button', { name: '+ Facture' }).click();
  await expect(dialog.getByLabel('Marché ou contrat')).toHaveValue(mc.id);
  await dialog.getByLabel('Titre').fill('Facture de pièces');
  await dialog.getByLabel('Commande facturée').selectOption({ index: 1 });
  await dialog.getByLabel('Montant').fill('500');
  // Étape 4 : date de paiement saisie (D-270) ; la facture compte toujours dans le facturé du marché.
  await plusDeChamps(dialog);
  await dialog.getByLabel('Date de paiement').fill('2026-11-02');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  await expect(card.locator('[data-procurement="actuel"]')).toContainText(eur('1 100'));
  await expect(card.locator('[data-procurement="actuel"]')).toContainText('Montant initial + avenants');
  await expect(card.locator('[data-procurement="commande"]')).toContainText(eur('950'));
  await expect(card.locator('[data-procurement="facture"]')).toContainText(eur('500'));
  await expect(card.locator('[data-procurement="reste"]')).toContainText(eur('50'));
  await expect(card.locator('[data-procurement="pieces-marche"]')).toContainText('Avenant de révision');
  await expect(card.locator('[data-procurement="pieces-marche"]')).toContainText('Facture de pièces');
  await expect(card.locator('[data-procurement="pieces-marche"] tr', { hasText: 'Facture de pièces' })).toContainText('Payée le 02/11/2026');
  await expect(card.locator('[data-procurement="pieces-marche"] tr', { hasText: 'Commande de pièces' })).not.toContainText('Payée');
  const alerts = page.locator('[data-procurement="alertes"]');
  await expect(alerts).toContainText(/consommé 950,00\s€, soit 95\s% du plafond \(seuil d’alerte\s: 90\s%\)/i);
  await expect(alerts).not.toContainText('sans commande');
  await shot(page, 'bao10-01-onglet');

  // Encart du tableau de bord : même calcul, même alerte.
  await ongletProjet(page, 'Tableau de bord');
  const cockpit = page.locator('[data-cockpit="marches"]');
  await expect(cockpit).toContainText('Marchés et achats');
  await expect(cockpit.locator('[data-measure="marches-ouverts"]')).toHaveText('2');
  await expect(cockpit).toContainText(/consommé 950,00\s€, soit 95\s% du plafond/);

  // Rappels existants (rôle « échéance » = date de fin) : fin dans 2 jours = 2 jours de travail après aujourd'hui (D-863).
  const reminders = page.getByTestId('reminders-button');
  await reminders.click();
  const panel = page.getByTestId('reminders-panel');
  await expect(panel.locator('[data-group="soon"]')).toContainText('Marché de maintenance');
  await expect(panel.locator('[data-group="soon"]')).toContainText('dans 2 jours de travail');
  // Étape 5 : préavis du marché par le point d'extension « échéances des modules » (BAO-11), en jours de travail.
  const notice = panel.locator('[data-group="modules"]');
  await expect(notice.getByRole('heading')).toHaveText('À revoir dans vos projets (1)');
  await expect(notice).toContainText('Préavis du marché : Marché à reconduire');
  await expect(notice).toContainText('dans 2 jours de travail');
  await expect(notice).not.toContainText('Marché de maintenance');
  await expect(panel.locator('[data-group="soon"]')).not.toContainText('Marché à reconduire');
  await shot(page, 'bao10-03-rappels-preavis');
  await page.keyboard.press('Escape');

  // Registre des marchés : vue liste générique du type (impression et exports des vues), onglet de l'écran « Marchés et achats »
  // depuis D-363 (plus une rubrique du menu).
  expect((await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Registre des marchés');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Registre des marchés' }).click();
  const register = page.locator('[data-project-panel]');
  await expect(register.getByRole('table')).toContainText('Marché de maintenance');
  await expect(register.getByRole('table')).toContainText('M-2026-01');
  await expect(page.getByRole('main').getByRole('button', { name: 'Exporter…' })).toBeVisible();

  // Projet clos : lecture seule (aucun bouton de création), montants toujours lus.
  const rev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: project.id })).project.rev;
  await api(page, 'projects.close', { id: project.id, rev, kind: 'approved', comment: 'Terminé' });
  // La page du projet reste ouverte (un projet clos n'est plus dans la liste des projets actifs).
  await expect(page.getByRole('heading', { level: 1, name: 'Projet achats' })).toBeVisible();
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Suivi des marchés' }).click();
  await expect(card.locator('[data-procurement="actuel"]')).toContainText(eur('1 100'));
  await expect(page.getByRole('button', { name: /^Ajouter\s: / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
  await shot(page, 'bao10-02-projet-clos');
  await app.close();
});

test('Studio : « Partir de l’exemple recommandé » et réglage guidé du bloc, enregistrés dans le brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Studio marchés');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Studio marchés'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode achats');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode achats v1\.0\.0/ })).toBeVisible();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();

  const insert = page.getByTestId('procurement-studio');
  await insert.locator('summary', { hasText: /^Marchés et achats$/ }).click();
  await expect(insert).toContainText('aucun seuil ni procédure d’une organisation n’est fourni');
  await insert.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(insert.getByLabel('Montant initial')).toHaveValue('montant_initial');
  await expect(insert.getByLabel('Plafond', { exact: true })).toHaveValue('plafond');
  // Étape 4 : un choix « Date de paiement » par type de facture du bloc, réglé par l'exemple.
  await expect(insert.getByLabel('Date de paiement : Facture')).toHaveValue('date_paiement');
  await expect(insert).toContainText('Aucun seuil : aucune alerte de seuil.');
  await insert.getByLabel('Libellé du seuil').fill('Seuil saisi par l’organisation');
  await insert.getByLabel('Montant', { exact: true }).fill('40000');
  await insert.getByRole('button', { name: 'Ajouter le seuil' }).click();
  await expect(insert.getByTestId('procurement-thresholds')).toContainText('Seuil saisi par l’organisation : 40000');
  await insert.getByLabel('Seuil d’alerte du plafond (%)').fill('90');
  await insert.getByLabel('Seuil d’alerte du plafond (%)').blur();
  await expect(insert.getByTestId('procurement-issues')).toHaveCount(0);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await shot(page, 'bao10-03-studio');

  const drafts = await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true });
  const draft = drafts.find((d) => d.status === 'draft')!;
  const record = await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
  expect(record.definition.modules!.procurement).toMatchObject({ warningRatio: 0.9, thresholds: [{ label: 'Seuil saisi par l’organisation', amount: 40000 }] });
  expect(record.definition.objectTypes.map((t) => t.key)).toEqual(expect.arrayContaining(['marche', 'avenant', 'devis', 'commande', 'facture', 'fournisseur']));
  expect((record.definition.modules!.procurement as { pieces: { typeKey: string; paymentDateField?: string }[] }).pieces.find((x) => x.typeKey === 'facture')!.paymentDateField).toBe('date_paiement');
  await app.close();
});
