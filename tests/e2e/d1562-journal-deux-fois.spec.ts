/**
 * D-1562 (UC-16) sur le produit construit : l'avis d'une journée de chantier entrée deux fois, ce qu'il demande et ce que la personne lit. Les deux
 * ordinateurs sont simulés ; ce que le choix fait entre eux est prouvé par `tests/integration/d1562-journal-deux-fois.test.ts`.
 */
import { expect, test } from '@playwright/test';
import type { Item } from '../../src/core/contracts/entities';
import { travaux_1_3_0 } from '../../src/core/methods/library/travaux-1.3.0';
import { siteDayTitle } from '../../src/core/sitelog';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { dernierAppel, installerEquipe } from './helpers/equipe';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('une journée entrée deux fois se dit, et la personne choisit celle à garder', async () => {
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const jour = isoToday();
    await appelPont(page, 'methods.importDefinition', { definition: { ...travaux_1_3_0, key: 'test.travaux' } });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénover la salle', methodKey: 'test.travaux', fields: {} });
    const note = (travaux: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'journee_chantier', title: siteDayTitle(jour), fields: { jour, travaux } });
    const [un, deux] = [await note('Dalle'), await note('Dalle\nMurs')];
    await page.reload();
    await ouvrirProjet(page, 'Rénover la salle');
    await ongletProjet(page, 'Journal de chantier', { exact: true });
    await expect(page.locator(`[data-day="${jour}"]`)).toHaveCount(2);
    await expect(page.getByTestId('twin-cards')).toHaveCount(0);

    await installerEquipe(app, { 'sitelog.twins': { data: [{ ids: [un.id, deux.id], same: false }] }, 'sitelog.keepTwins': { data: { removed: 1, restored: 0 }, next: { 'sitelog.twins': [] } as never } });
    await page.reload();
    await ouvrirProjet(page, 'Rénover la salle');
    await ongletProjet(page, 'Journal de chantier', { exact: true });
    const avis = page.getByTestId('twin-cards');
    await expect(avis).toContainText('1 journée est notée deux fois');
    await expect(avis).toContainText('Elles ne disent plus la même chose');
    await shot(page, 'd1562-avis');
    await lisibleClairEtSombre(page, 'Journée de chantier en double');
    await avis.getByRole('button', { name: `Garder ${deux.ref}`, exact: false }).click();
    await page.getByRole('dialog').or(page.getByRole('alertdialog')).getByRole('button', { name: `Garder ${deux.ref}`, exact: true }).click();
    await expect(page.getByText('1 fiche en double mise à la corbeille.')).toBeVisible();
    expect(await dernierAppel(app, 'sitelog.keepTwins')).toEqual({ projectId, keep: [{ id: deux.id, over: [un.id] }] });
  } finally {
    await app.close();
  }
});
