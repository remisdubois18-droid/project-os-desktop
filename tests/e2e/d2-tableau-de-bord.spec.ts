/**
 * Audit du 18/12/2026, chantier D2 (PIL-02, VIS-03) : tableau de bord du projet, mesuré à 1366×768 sur le scénario de l'audit
 * (une action en retard, sept à venir, un livrable, deux risques, rien au budget, aux documents ni aux points d'avancement), pour la
 * Méthode par phases et la Méthode simple :
 * - rien de vide : aucun encart visible à zéro (Budget, Marchés, Documents à examiner, Météo, Prochain jalon sans jalon) ; ils sont
 *   nommés sur une ligne « Rien à signaler » ;
 * - « Prochaine action » ne répète pas l'action déjà listée dans « En retard » ;
 * - l'avancement est dit une fois (une barre, une phrase avec le pourcentage du portefeuille), le détail replié ;
 * - « Risques principaux » commence dans le premier écran ;
 * - aucune carte étirée : chaque encart garde sa hauteur ; une seule rangée de commandes ;
 * - « Dernières modifications » : trois lignes et « Voir tout l’historique ».
 * Captures et mesures : `test-results/d2-tableau-de-bord/`.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const SORTIE = join(process.cwd(), 'test-results', 'd2-tableau-de-bord');
const HAUTEUR = 768;

function jour(decalage: number): string {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function stable(page: Page) {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300);
}

/** Hauteur de la page du tableau de bord, en écrans (défilement compris). */
async function ecransDeHaut(page: Page): Promise<number> {
  return page.evaluate(`(() => {
    const root = document.querySelector('[data-print-root="dashboard"]');
    let el = root;
    while (el && el !== document.body) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight) return Math.round((el.scrollHeight / window.innerHeight) * 100) / 100;
      el = el.parentElement;
    }
    return Math.round((document.documentElement.scrollHeight / window.innerHeight) * 100) / 100;
  })()`);
}

for (const methode of [
  { cle: 'builtin.phases', nom: 'phases', livrable: 'livrable' },
  { cle: 'builtin.simple', nom: 'simple', livrable: 'document' },
] as const) {
  test(`tableau de bord resserré (${methode.nom}) : rien de vide, avancement dit une fois, risques dans le premier écran`, async () => {
    test.setTimeout(300_000);
    mkdirSync(SORTIE, { recursive: true });
    const s = sandbox();
    const { app, page } = await launch(s);
    await fenetre(app, 1366, HAUTEUR, 1);
    const erreurs: string[] = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    await page.getByLabel('Nom de l’espace').fill('Tableau');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Tableau'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();

    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: methode.cle, fields: {} });
    const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont(page, 'items.create', { projectId: projet.id, typeKey, title, fields });
    await creer('action', 'Relancer le prestataire', { echeance: jour(-3) });
    for (let n = 1; n <= 7; n++) await creer('action', `Tâche à venir ${n}`, { echeance: jour(5 + n) });
    await creer(methode.livrable, 'Cahier des charges', { echeance: jour(20) });
    await creer('risque', 'Indisponibilité du prestataire', { probabilite: 'probable', impact: 'fort' });
    await creer('risque', 'Retard de la recette', { probabilite: 'possible', impact: 'modere' });
    await ouvrirProjet(page, 'Refonte de l’intranet');
    await ongletProjet(page, 'Tableau de bord');
    await stable(page);

    const mesures: Record<string, unknown> = {};
    const visible = (id: string) => page.locator(`[data-cockpit="${id}"]`);

    // Rien de vide : les encarts sans rien à montrer sont masqués et nommés sur une ligne.
    const rien = page.getByTestId('cockpit-rien-a-signaler');
    await expect(rien).toBeVisible();
    await expect(rien).toContainText('Rien à signaler :');
    for (const id of ['meteo', 'budget', 'marches', 'documents']) {
      if (await visible(id).count()) await expect(visible(id), id).toBeHidden();
    }
    if (methode.nom === 'simple') {
      await expect(visible('prochain-jalon')).toBeHidden();
      await expect(rien).toContainText('Prochain jalon');
    }
    await expect(rien).toContainText('Météo du projet');
    const cartesVisibles = await page.locator('.cockpit-card:visible').evaluateAll((els) => els.map((e) => e.getAttribute('data-cockpit')));
    mesures['encarts visibles'] = cartesVisibles;
    for (const vide of ['meteo', 'budget', 'marches', 'documents', 'blocages', 'propositions']) expect(cartesVisibles, vide).not.toContain(vide);

    // « Prochaine action » ne répète pas A-1, déjà dans « En retard ».
    await expect(visible('retards')).toContainText('Relancer le prestataire');
    await expect(visible('prochaine-action')).toBeHidden();

    // Avancement dit une fois : une barre, une phrase (avec le pourcentage), le détail replié.
    const avancement = visible('avancement');
    await expect(avancement.locator('[role="progressbar"]:visible')).toHaveCount(1);
    await expect(page.getByTestId('avancement-total')).toHaveText(/^0 sur 9 éléments terminés \(0 %\)/);
    await expect(avancement.getByTestId('avancement-detail')).not.toHaveAttribute('open', '');
    await expect(avancement.locator('[data-measure="termines"]')).toBeHidden();

    // Risques principaux dans le premier écran.
    const risquesCarte = visible('risques');
    await expect(risquesCarte).toBeVisible();
    const br = (await risquesCarte.boundingBox())!;
    mesures['risques-haut'] = Math.round(br.y);
    expect(br.y, 'Risques principaux : haut de l’encart dans le premier écran').toBeLessThan(HAUTEUR);

    // Aucune carte étirée : chaque encart garde la hauteur de son contenu (pas celle du voisin).
    const etirees = await page.locator('.cockpit-grid').first().evaluate((g) =>
      [...g.querySelectorAll<HTMLElement>(':scope > .cockpit-card, :scope > div > .cockpit-card')]
        .filter((c) => c.offsetParent !== null)
        .filter((c) => {
          const last = [...c.children].filter((x) => (x as HTMLElement).offsetParent !== null).at(-1) as HTMLElement | undefined;
          if (!last) return false;
          const vide = c.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
          return vide > 60;
        })
        .map((c) => c.dataset.cockpit),
    );
    expect(etirees, 'encarts étirés (plus de 60 px de blanc sous le contenu)').toEqual([]);

    // Une seule rangée de commandes : Exporter, Imprimer et Personnaliser sur la même ligne.
    const bar = page.locator('.cockpit-personal-bar');
    await expect(bar).toHaveCount(1);
    const ys = await bar.locator('button:visible').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(ys.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ys).size, 'commandes sur une seule ligne').toBe(1);

    // Dernières modifications : trois lignes, puis « Voir tout l’historique ».
    const activite = visible('activite');
    await expect(activite.locator('.cockpit-entry')).toHaveCount(3);
    await expect(activite.getByRole('button', { name: 'Voir tout l’historique' })).toBeVisible();

    mesures['ecrans-de-haut'] = await ecransDeHaut(page);
    writeFileSync(join(SORTIE, `mesures-${methode.nom}.json`), JSON.stringify(mesures, null, 2));
    await page.screenshot({ path: join(SORTIE, `tableau-de-bord-${methode.nom}-1366x768.png`), fullPage: true });
    // Audit : 2,9 écrans (phases) et 2,1 (simple). Le tableau resserré tient en moins de deux écrans.
    expect(mesures['ecrans-de-haut'] as number, 'hauteur du tableau de bord en écrans').toBeLessThan(2);

    await activite.getByRole('button', { name: 'Voir tout l’historique' }).click();
    await expect(page.locator('.project-history')).toBeVisible();
    expect(erreurs).toEqual([]);
    await app.close();
  });
}
