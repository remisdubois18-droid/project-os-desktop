/**
 * Décisions, changements et livrables complétés (D-572 à D-574 ; UC-17, UC-19, UC-09), dans l'application assemblée : décision en retard,
 * remplacement, action reliée ; demande en retard et effet sur l'enveloppe ; livrable remis, refusé, validé avec réserves ; fichier Excel
 * du suivi. `CAP=<dossier>` écrit aussi des captures en clair et en sombre.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const DOSSIER = process.env.CAP;

const jour = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function capture(page: Page, nom: string) {
  if (!DOSSIER) return;
  for (const [theme, suffixe] of [['dark', 'sombre'], ['light', 'clair']] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    await page.screenshot({ path: join(DOSSIER, `${nom}-${suffixe}.png`), animations: 'disabled' });
  }
}

test('décision remplacée, changement en retard, livrable validé avec réserves', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mes projets'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site internet', code: 'SITE', methodKey: 'builtin.phases', fields: { enveloppe_budgetaire: 70000 } });
  type Element = { id: string; ref: string; rev: number };
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => appelPont<Element>(page, 'items.create', { projectId, typeKey, title, fields });
  const passer = (i: Element, to: string, comment?: string) => appelPont<Element>(page, 'items.transition', { id: i.id, rev: i.rev, to, ...(comment ? { comment } : {}) });

  const prise = { decideur: 'Camille Martin', motif: 'Seule solution prête avant l’ouverture.' };
  await passer(await creer('decision', 'Héberger le site en interne', { ...prise, date_decision: jour(-90), date_revue: jour(-2), options_etudiees: 'Interne : moins cher\nExterne : plus sûr', consequences: 'Former une personne à la maintenance.' }), 'prise');
  await creer('decision', 'Choisir l’outil de mesure', { date_limite: jour(-3), decideur: 'Alex Petit' });
  await creer('decision', 'Garder l’ancien site en lecture', { date_limite: jour(2) });
  let paiement = await creer('changement', 'Ajouter le paiement en ligne', { impact_cout: 2500, impact_delai: 14, demandeur: 'Alex Petit', justification: 'Demande des usagers' });
  paiement = await passer(paiement, 'en_instruction');
  await passer(paiement, 'approuvee', 'Accord du comité');
  await creer('changement', 'Traduire le site en anglais', { impact_cout: 4000, impact_delai: 10, urgence: 'immediate', reponse_avant: jour(-4), decideur: 'Camille Martin' });
  await passer(await creer('livrable', 'Maquette des pages', { responsable: 'Alex Petit', valideur: 'Camille Martin', echeance: jour(3), criteres_validation: 'Lisible au téléphone.' }), 'a_valider');
  await creer('livrable', 'Plan de reprise des contenus', { responsable: 'Dominique Roy', echeance: jour(-5) });

  await ouvrirProjet(page, 'Nouveau site internet');

  // Décisions : le retard se lit d'abord, puis la décision à relire est remplacée.
  await ongletProjet(page, 'Registre des décisions', { exact: true });
  const chiffres = page.locator('[data-figures="decisions"]');
  await expect(chiffres.locator('[data-figure="pending"]')).toContainText('2');
  await expect(chiffres.locator('[data-figure="late"]')).toContainText('1');
  await expect(chiffres.locator('[data-figure="review"]')).toContainText('1');
  await expect(page.getByText(/^\d+ jours? de travail de retard$|^En retard$/).first()).toBeVisible();
  const interne = page.locator('.decision-register tr[data-item-ref="D-1"]');
  await interne.locator('.decision-details > summary').click();
  await expect(interne).toContainText('Externe : plus sûr');
  await capture(page, 'decisions');
  await interne.getByRole('button', { name: /^Créer une action/ }).click();
  await expect(interne).toContainText('1 action');
  await interne.getByRole('button', { name: /^Remplacer .* par une nouvelle décision/ }).click();
  await expect(interne).toContainText('Remplacement à l’étude');

  // Changements : la réponse en retard, et ce que l'enveloppe deviendrait.
  await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
  const chg = page.locator('[data-figures="changements"]');
  await expect(chg.locator('[data-figure="pending"]')).toContainText('1 en retard');
  await expect(chg.locator('[data-figure="envelope"]')).toContainText(/76\s500,00\s€ si tout est accepté et reporté/);
  await expect(page.locator('tr[data-change-ref="C-2"]')).toContainText(/Réponse en retard( de \d+ jours? de travail)?/);
  await capture(page, 'changements');
  await page.locator('tr[data-change-ref="C-1"]').getByRole('button', { name: /^Créer une action/ }).click();
  await expect(page.locator('tr[data-change-ref="C-1"]')).toContainText('sur 1');

  // Livrables : refus motivé, nouvelle remise, validation avec deux réserves.
  await ongletProjet(page, 'Suivi des livrables', { exact: true });
  const maquette = page.locator('tr[data-deliverable="L-1"]');
  await capture(page, 'livrables');
  await maquette.getByRole('button', { name: 'Refuser L-1' }).click();
  const fenetre = page.getByRole('dialog');
  await expect(fenetre).toContainText('Lisible au téléphone.');
  await expect(fenetre.getByRole('button', { name: 'Refuser', exact: true })).toBeDisabled();
  await fenetre.getByLabel('Ce qui doit être repris').fill('Couleurs trop pâles.');
  await fenetre.getByRole('button', { name: 'Refuser', exact: true }).click();
  await expect(maquette).toContainText('En rédaction');
  await maquette.getByRole('button', { name: 'Remettre L-1 pour validation' }).click();
  await maquette.getByRole('button', { name: 'Valider L-1 avec réserves' }).click();
  await fenetre.getByLabel('Réserves, une par ligne').fill('Logo flou\nMenu à raccourcir');
  await fenetre.getByRole('button', { name: 'Valider avec réserves' }).click();
  await expect(maquette).toContainText('2 réserves à lever');
  await maquette.locator('.deliverables-details > summary').click();
  await expect(maquette.locator('[data-step="refused"]')).toContainText('Couleurs trop pâles.');
  await expect(maquette).toContainText('2 remises, 1 refus');
  await capture(page, 'livrables-valide');

  // Fichier Excel du suivi.
  const fichier = join(s.root, 'livrables.xlsx');
  await app.evaluate(({ dialog }, cible) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: cible })) as never;
  }, fichier);
  await page.locator('[data-export="register-deliverables"]').click();
  await fenetre.getByText('Excel (.xlsx)').click();
  await fenetre.getByRole('button', { name: 'Exporter' }).click();
  await expect(fenetre.locator('[data-export-done]')).toBeVisible();
  expect(existsSync(fichier)).toBe(true);
  await app.close();
});
