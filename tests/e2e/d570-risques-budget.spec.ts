/**
 * Risques et budget complétés (D-570, D-571 ; UC-17, UC-18), dans l'application assemblée : chiffres de tête, opportunité, matrice avant
 * et après traitement, coût probable, évolution, réserve comparée au budget, virement validé depuis l'onglet Budget et courbe des
 * dépenses. `CAP=<dossier>` écrit aussi des captures en clair et en sombre.
 */
import { expect, test, type Page } from '@playwright/test';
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

test('risques chiffrés, réserve conseillée, virement et courbe des dépenses', async () => {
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

  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', {
    name: 'Nouveau site internet',
    code: 'SITE',
    methodKey: 'builtin.phases',
    fields: { enveloppe_budgetaire: 70000 },
  });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey, title, fields });
  await creer('risque', 'Le prestataire livre en retard', {
    probabilite: 'probable',
    impact: 'fort',
    cout_si_arrive: 10000,
    delai_si_arrive: 20,
    cout_traitement: 500,
    probabilite_apres: 'rare',
    impact_apres: 'modere',
    cout_apres: 4000,
    prochaine_revue: jour(-3),
  });
  await creer('risque', 'Perte de documents pendant la reprise', { probabilite: 'rare', impact: 'critique', cout_si_arrive: 8000 });
  await creer('risque', 'Hébergement plus cher que prévu', { probabilite: 'possible', impact: 'faible' });
  await creer('risque', 'Aide financière obtenue', { nature: 'opportunite', probabilite: 'possible', impact: 'modere', cout_si_arrive: 3000 });
  const hebergement = await creer('ligne_budgetaire', 'Hébergement', { categorie: 'materiel', montant_prevu: 12000, montant_engage: 9000, montant_realise: 4000, date_commande: jour(-70), date_prevue: jour(40) });
  await creer('ligne_budgetaire', 'Réalisation', { categorie: 'prestation', montant_prevu: 40000, montant_engage: 30000, montant_realise: 15000, date_commande: jour(-40), date_prevue: jour(80) });
  const reserve = await creer('ligne_budgetaire', 'Réserve pour imprévus', { categorie: 'reserve', montant_prevu: 2000 });
  await creer('virement', 'Hébergement plus cher', { ligne_origine: reserve.id, ligne_arrivee: hebergement.id, montant: 500 });

  await ouvrirProjet(page, 'Nouveau site internet');
  await ongletProjet(page, 'RAID', { exact: true });

  // Trois secondes : ouverts, coût probable, réserve conseillée et ce qui manque au budget.
  const chiffres = page.locator('[data-figures="risques"]');
  await expect(chiffres.locator('[data-figure="open"]')).toContainText('3');
  await expect(chiffres.locator('[data-figure="open"]')).toContainText('et 1 opportunité');
  await expect(chiffres.locator('[data-figure="reviews"]')).toContainText('1');
  // 10 % × 4 000 + 10 % × 8 000 − 30 % × 3 000 = 300.
  await expect(chiffres.locator('[data-figure="expected"]')).toContainText(/300,00\s€/);
  await expect(chiffres.locator('[data-figure="reserve"]')).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Aide financière obtenue' }).first()).toContainText('Opportunité');
  await capture(page, 'risques');

  const matrice = page.locator('[data-raid="matrice"], .raid-risk-matrix').first();
  await matrice.scrollIntoViewIfNeeded();
  await page.getByRole('group', { name: 'Moment montré par la matrice' }).getByRole('button', { name: 'Après traitement' }).click();
  await expect(page.getByRole('group', { name: 'Moment montré par la matrice' }).getByRole('button', { name: 'Après traitement' })).toHaveAttribute('aria-pressed', 'true');
  const cout = page.locator('[data-risks="cout"]');
  await cout.locator('summary').click();
  await expect(cout.locator('[data-spread="expected"]')).toContainText(/300,00\s€/);
  await expect(cout).toContainText('Hébergement plus cher que prévu');
  // Une opportunité compte en moins : du plus petit coût au plus grand, elle passe avant les menaces (D-1544).
  const parRisque = cout.getByRole('table', { name: 'Coût probable par risque' });
  const titre = parRisque.getByRole('button', { name: 'Coût s’il arrive', exact: true });
  await titre.click();
  await expect(parRisque.locator('tbody tr').first()).toContainText('Le prestataire livre en retard');
  await titre.click();
  await expect(parRisque.locator('tbody tr').first()).toContainText('Aide financière obtenue');
  await cout.scrollIntoViewIfNeeded();
  await capture(page, 'risques-cout');
  await page.locator('[data-risks="evolution"] summary').click();
  await expect(page.locator('[data-risks="evolution"]')).toContainText(/L’évolution paraît|Risques ouverts/);

  // Budget : le virement ne compte qu'une fois validé.
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="reserve"]')).toContainText(/il reste 2\s000,00\s€ sur 2\s000,00\s€/);
  const virements = page.locator('[data-finance="virements"]');
  await expect(virements).toContainText('À valider');
  await capture(page, 'budget');
  await virements.getByRole('button', { name: /^Valider/ }).click();
  await expect(virements).toContainText('Compté');
  await expect(page.locator('[data-finance="reserve"]')).toContainText(/il reste 1\s500,00\s€ sur 1\s500,00\s€/);
  const ligne = page.locator(`[data-finance="lignes"] tr[data-item-ref="${hebergement.ref}"]`);
  await expect(ligne.locator('[data-finance-col="planned"]')).toContainText(/12\s500,00\s€/);
  await expect(ligne.locator('[data-finance-col="planned"]')).toContainText(/au départ 12\s000,00\s€/);
  await page.locator('[data-finance="detail-calculs"] > summary').click();
  await expect(page.locator('[data-finance="courbe"]')).toBeVisible();
  await page.locator('[data-finance="courbe"]').scrollIntoViewIfNeeded();
  await capture(page, 'budget-courbe');
  await app.close();
});
