/**
 * UC-18 — budget, achats, ressources et charge dans l'application assemblée : méthode de test créée par l'API
 * (configuration recommandée), totaux et dépassement affichés avec leur explication, annulation exclue des
 * totaux, charge au-delà de la capacité signalée (capacité de la personne, D-328), enveloppe de la fiche projet, fermeture et relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { pickPerson } from './helpers/personne';

/**
 * R5-D1 (a), BAO-4 relance 6 : semaine d'essai calculée à partir du jour, mêmes jours de la semaine qu'avant (lundi à vendredi) :
 * le prochain lundi (jamais aujourd'hui), ou un lundi suivant si sa semaine compte un jour férié (la capacité en serait réduite).
 * Une date fixe redevient passée, et un élément ouvert dont la fin est passée est compté « non planifié » (D-264, question 4) ;
 * l'horloge du produit ne se fixe pas. L'attendu reste écrit à la main : seules les dates suivent le jour.
 */
function testWeek() {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
  const week = () => [0, 1, 2, 3, 4].map((n) => iso(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n, 12)));
  while (week().some((d) => holidayDates(Number(d.slice(0, 4))).includes(d))) monday.setDate(monday.getDate() + 7);
  const [mon, tue, wed, thu, fri] = week() as [string, string, string, string, string];
  return { mon, tue, wed, thu, fri, monFr: `${mon.slice(8)}/${mon.slice(5, 7)}/${mon.slice(0, 4)}` };
}
const W = testWeek();


async function publishTestMethod(page: Page): Promise<void> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.finance', name: 'Méthode de test finance' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const definition = withRecommendedFinance(draft.definition);
  await page.evaluate(
    async ({ key, version, definition }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      for (const [method, params] of [
        ['methods.updateDraft', { key, version, definition }],
        ['methods.publish', { key, version }],
      ] as const) {
        const r = await b.invoke(method, params);
        if (!r.ok) throw new Error(r.error.message);
      }
    },
    { key: draft.key, version: draft.version, definition },
  );
}

/** Montant tel qu'affiché (séparateur de milliers : espace insécable). */
const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + '\\s€');

test('budget expliqué, dépassements, annulation, charge au-delà de la capacité, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Finances');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Finances'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishTestMethod(page);

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test finance/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet chiffré');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  // Lignes budgétaires.
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Aucune ligne budgétaire');
  const createLine = async (title: string, category: string, planned: string, committed?: string) => {
    await page.getByRole('button', { name: 'Nouvel élément : Ligne budgétaire' }).click();
    await dialog.getByLabel('Objet de la dépense').fill(title);
    await dialog.getByLabel('Catégorie').selectOption({ label: category });
    await dialog.getByLabel('Montant prévu').fill(planned);
    if (committed) await dialog.getByLabel('Montant commandé').fill(committed);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createLine('Serveurs', 'Matériel', '10000', '12500'); // B-1 : dépassement de l'engagé
  await createLine('Licences', 'Logiciel', '3000'); // B-2

  const planned = page.locator('[data-finance="total-planned"]');
  await expect(planned).toContainText(eur('13 000'));
  await expect(planned).toContainText('Total « Montant prévu » sur 2 lignes');
  const committed = page.locator('[data-finance="total-committed"]');
  await expect(committed).toContainText(eur('12 500'));
  await expect(committed).toContainText('1 ligne sans montant, comptée pour 0');
  await expect(page.locator('[data-finance="total-variance_committed"]')).toContainText('Total prévu − total commandé');
  const alerts = page.locator('[data-finance="alertes"]');
  await expect(alerts).toContainText('B-1 « Serveurs » : commandé');
  await expect(alerts).toContainText('Seuil d’alerte atteint');
  await expect(page.locator('[data-finance="lignes"] tr[data-item-ref="B-1"]')).toContainText('Dépassement (commandé)');
  await expect(page.locator('[data-finance="par-categorie"]')).toContainText('Matériel');
  await shot(page, 'e03-budget');

  // Annulation d'une ligne (workflow du type) : exclue des totaux, dépassement global signalé.
  await page.locator('[data-finance="lignes"]').getByRole('button', { name: 'Licences' }).click();
  await dialog.getByRole('button', { name: 'Annuler l’achat' }).click();
  await dialog.getByLabel(/Commentaire pour « Annuler l’achat »/).fill('Licences mutualisées');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog.locator('[data-state="annulee"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(planned).toContainText(eur('10 000'));
  await expect(planned).toContainText('1 ligne annulée, non comptée');
  await expect(alerts).toContainText('Dépassement : le total commandé');
  await expect(page.locator('[data-finance="lignes"] tr[data-item-ref="B-2"]')).toContainText('exclue des totaux');
  await expect(page.locator('[data-finance="par-etat"]')).toContainText('Annulée (exclu des totaux)');

  // Enveloppe saisie dans la fiche projet.
  await ongletProjet(page, 'Fiche projet');
  await page.getByLabel('Enveloppe budgétaire').fill('9000');
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(alerts).toContainText('dépasse « Enveloppe budgétaire »');

  // Charge : deux actions d'Alice dans la même semaine.
  const createAction = async (title: string, start: string | null, due: string, load: string) => {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(title);
    await pickPerson(dialog.getByLabel('Responsable'), 'Alice');
    if (start) await dialog.getByLabel('Début').fill(start);
    await dialog.getByLabel('Échéance').fill(due);
    await dialog.locator('details[data-section="more-details"] > summary').click();
    await dialog.getByLabel('Charge (j)').fill(load);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  // C5 (D-392) : dans « Budget », le bouton principal crée une ligne budgétaire ; les actions se créent depuis le tableau de bord.
  await ongletProjet(page, 'Tableau de bord');
  await createAction('Analyse des besoins', W.mon, W.tue, '4');
  await createAction('Recette', null, W.fri, '3');
  await ongletProjet(page, 'Charge', { exact: true });
  // D-328 : une seule capacité, celle de la personne, la même dans tous les projets et dans le portefeuille.
  await expect(page.locator('[data-finance="capacite-appliquee"]')).toContainText('Capacité : celle de la personne');
  await expect(page.getByRole('columnheader', { name: 'Capacité de la personne (j / semaine)' })).toBeVisible();
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('La capacité est celle de la fiche de la personne : une seule, la même dans tous les projets');
  const alice = page.locator('tr[data-resource="Alice"]');
  await expect(alice.locator(`td[data-period="${W.mon}"]`)).toContainText('7 j');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText('Aucune surcharge');
  await alice.getByLabel('Capacité de Alice (j par semaine, pour tous les projets)').fill('5');
  await alice.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-finance="surcharges"]')).toContainText(`Alice — Semaine du ${W.monFr} : 7 j pour une capacité de 5 j (dépassement de 2 j).`);
  await expect(alice.locator(`td[data-period="${W.mon}"]`)).toContainText('surcharge');
  await expect(alice.locator('th')).toContainText('Surcharge');
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('au prorata des jours de travail de la ressource');
  await shot(page, 'e04-charge');

  // Fermer et relancer : budget, capacité et surcharge conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet chiffré');
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="total-planned"]')).toContainText(eur('10 000'));
  await expect(page.locator('[data-finance="alertes"]')).toContainText('B-1 « Serveurs » : commandé');
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.getByLabel('Capacité de Alice (j par semaine, pour tous les projets)')).toHaveValue('5');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText('7 j pour une capacité de 5 j');
  await app.close();
});

test('capacité : deux ressources dont les noms ne diffèrent que par un accent restent distinctes', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Accents');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Accents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Les méthodes fournies n'ont plus de charge d'exemple (retrait avant diffusion) : méthode de test publiée explicitement.
  await publishTestMethod(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test finance/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet accents');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  for (const who of ['Chloé', 'Chloë']) {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(`Travail de ${who}`);
    await pickPerson(dialog.getByLabel('Responsable'), who);
    await dialog.getByLabel('Échéance').fill(W.fri);
    await dialog.locator('details[data-section="more-details"] > summary').click();
    await dialog.getByLabel('Charge (j)').fill('3');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  }
  await ongletProjet(page, 'Charge', { exact: true });
  // Avant correction, les deux champs partageaient l'identifiant « finance-capacity-Chlo- » : la capacité
  // saisie pour Chloë était enregistrée pour Chloé.
  await page.getByLabel('Capacité de Chloë (j par semaine, pour tous les projets)').fill('1');
  await page.locator('tr[data-resource="Chloë"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-finance="surcharges"]')).toContainText(`Chloë — Semaine du ${W.monFr} : 3 j pour une capacité de 1 j`);
  await expect(page.locator('[data-finance="surcharges"]')).not.toContainText('Chloé');
  await expect(page.getByLabel('Capacité de Chloé (j par semaine, pour tous les projets)')).toHaveValue('');
  await app.close();
});
