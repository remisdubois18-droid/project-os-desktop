/**
 * Chantier D4 de l'audit du 18/12/2026 (GES-01, PAR-05, TRV-09, TRV-16, REG-09 ; D-464) sur le produit assemblé, harnais sans dépliage
 * automatique (`depliages: false`) pour voir les replis par défaut :
 * - tableau de bord : « Prochaine réunion » ouvre la page de la réunion, onglet « Préparation » (TRV-09) ;
 * - page Réunions : la prochaine réunion est montrée d'office ; un seul bouton bleu ; la réunion d'hier « À clore » sans pastille
 *   « Planifiée » ni « Marquer tenue » bleu (REG-09) ;
 * - « Préparation » sans chiffre, courte : dossier, horaire, outils repliés ; ni micro ni transcription (GES-01) ;
 * - « Pendant la réunion » : « Avant de démarrer » replié, puis outils ouverts d'un clic ; choix du son montré une fois, sans
 *   « macOS à vérifier » (GES-01) ;
 * - « Clore la réunion » dans l'en-tête le jour même ; la réunion passe dans « Passées » (PAR-05, point ajouté) ;
 * - « Rédiger le compte rendu » crée le texte et pose le curseur dans la première section (TRV-16).
 */
import { expect, test, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { fenetre } from './helpers/sm29-releves';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Boutons bleus visibles hors des fenêtres de dialogue (même règle que s7-un-bouton-bleu). */
const BLEUS = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  return Array.from(document.querySelectorAll('.btn-primary'))
    .filter((b) => vis(b) && !b.closest('[role=dialog], [role=alertdialog], dialog, .modal, .toast'))
    .map((b) => (b.innerText || b.getAttribute('aria-label') || '?').trim().replace(/\\s+/g, ' '));
})()`;
const bleus = (page: Page) => page.evaluate(BLEUS) as Promise<string[]>;

test('page d’une réunion : préparation courte, outils repliés, clôture dans l’en-tête, compte rendu à écrire, un seul bouton bleu', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const today = isoToday();
  // Espace et données créés avec le harnais habituel, puis application relancée sans dépliage automatique (replis par défaut).
  const first = await launch(s);
  let app = first.app;
  let page = first.page;
  try {
    await page.getByLabel('Nom de l’espace').fill('Lot D4');
    await page.getByLabel('Votre nom').fill('Léa Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple' });
    const action = await api<{ ref: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relancer le prestataire', fields: { responsable: 'Léa Martin', echeance: addDays(today, -3) } });
    const hier = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId: projet.id, title: 'Point d’équipe', date: addDays(today, -1) });
    const jour = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de pilotage n° 2', date: today });
    await api(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de pilotage n° 3', date: addDays(today, 14) });
    await app.close();
    ({ app, page } = await launch(s, { depliages: false }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Lot D4');
    // Préférence « outils ouverts » posée par le harnais au premier lancement : retirée, pour voir le défaut d'une personne.
    await page.evaluate(`localStorage.removeItem('project-os.reunion.outils-replies')`);
    await fenetre(app, 1366, 768, 1);

    // TRV-09 : « Prochaine réunion » du tableau de bord → page de la réunion, onglet « Préparation ».
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Tableau de bord');
    await page.locator('[data-cockpit="prochaine-reunion"]').getByRole('button', { name: /Comité de pilotage n° 2/ }).click();
    const r = page.locator(`.meetings-meeting[data-meeting-ref="${jour.meeting.ref}"]`);
    await expect(r).toBeVisible();
    await expect(r.getByRole('tab', { name: 'Préparation', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // REG-09 : page Réunions ouverte directement : la prochaine réunion est montrée d'office.
    await ongletProjet(page, 'Tableau de bord');
    await ongletProjet(page, 'Réunions', { exact: true });
    await expect(r).toBeVisible();
    await expect(page.getByText('Sélectionnez une réunion')).toHaveCount(0);
    const aClore = page.locator(`[data-testid="meeting-to-close"][data-meeting-ref="${hier.meeting.ref}"]`);
    await expect(aClore).toContainText('À clore');
    await expect(page.locator(`.meetings-row[data-item-ref="${hier.meeting.ref}"]`)).not.toContainText('Planifiée');
    await expect(aClore).not.toContainText('Date passée');
    expect(await bleus(page)).toEqual(['Planifier une réunion']);

    // GES-01 : « Préparation » sans chiffre ; dossier, horaire et outils repliés ; ni micro ni transcription.
    await expect(r.getByRole('tab', { name: 'Préparation', exact: true })).toBeVisible();
    await expect(r.locator('details[data-prep-dossier]')).not.toHaveAttribute('open', '');
    await expect(r.locator('details[data-before-session]')).not.toHaveAttribute('open', '');
    await expect(r.locator('details[data-meeting-tools]')).not.toHaveAttribute('open', '');
    await expect(r.getByRole('button', { name: 'Tester le micro' })).toBeHidden();
    await expect(r.locator('[data-engine-action]').first()).toBeHidden();
    const hauteur = await page.locator('.meetings-detail').evaluate((e) => e.scrollHeight);
    const ecran = await page.evaluate(() => (globalThis as unknown as { innerHeight: number }).innerHeight);
    test.info().annotations.push({ type: 'mesure', description: `Préparation : ${(hauteur / ecran).toFixed(1)} écrans de haut (${hauteur} px pour ${ecran})` });
    expect(hauteur / ecran).toBeLessThan(3);
    await shot(page, 'd4-01-preparation');
    // « Reprendre depuis le dossier » : la tâche en retard se met à l'ordre du jour.
    await r.locator('details[data-prep-dossier] > summary').click();
    await r.getByRole('button', { name: `Ajouter à l’ordre du jour : ${action.ref}` }).click();
    await expect(r.locator('.meetings-agenda li')).toHaveCount(1);

    // GES-01 : « Pendant la réunion » : vérifications repliées, outils ouverts d'un clic, choix du son montré une fois.
    await r.getByRole('tab', { name: 'Pendant la réunion' }).click();
    const avant = r.locator('details[data-before-start]');
    await expect(avant).not.toHaveAttribute('open', '');
    await avant.locator('summary').click();
    await expect(avant.getByRole('button', { name: 'Tester le micro' })).toBeVisible();
    await avant.getByRole('button', { name: 'Ouvrir l’enregistrement et la transcription' }).click();
    await expect(r.locator('details[data-meeting-tools]')).toHaveAttribute('open', '');
    await expect(r.locator('[data-capture-source]')).toHaveCount(1);
    await expect(r).not.toContainText('macOS');
    expect(await bleus(page)).toEqual(['Planifier une réunion']);
    await shot(page, 'd4-02-pendant');

    // PAR-05 : « Clore la réunion » dans l'en-tête le jour même ; la réunion tenue passe dans « Passées ».
    const gestes = r.getByTestId('meeting-close-gestures');
    await gestes.getByRole('button', { name: 'Clore la réunion' }).click();
    await expect(r.locator('[data-meeting-state="held"]')).toBeVisible();
    await expect(gestes).toHaveCount(0);
    const liste = page.getByRole('navigation', { name: 'Réunions du projet' });
    const passees = liste.locator('h3:has-text("Passées") + ul');
    await expect(passees.locator(`[data-item-ref="${jour.meeting.ref}"]`)).toBeVisible();

    // TRV-16 : réunion d'hier, sans texte : « Rédiger le compte rendu » crée le texte et pose le curseur dans la première section.
    await liste.getByRole('button', { name: /Point d’équipe/ }).click();
    const rh = page.locator(`.meetings-meeting[data-meeting-ref="${hier.meeting.ref}"]`);
    await rh.getByRole('tab', { name: 'Compte rendu' }).click();
    const rediger = rh.getByRole('button', { name: 'Rédiger le compte rendu' });
    await expect(rediger).toBeVisible();
    expect(await bleus(page)).toEqual(['Planifier une réunion']);
    await rediger.click();
    const premiere = rh.locator('.meetings-minutes-sections textarea').first();
    await expect(premiere).toBeFocused();
    expect(await bleus(page)).toEqual(['Planifier une réunion']);
    await shot(page, 'd4-03-compte-rendu');
  } finally {
    await app.close();
  }
});
