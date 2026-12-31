/**
 * D-1513 et D-1511 — sur l'application assemblée : la fiche projet s'enregistre champ par champ, sans envoi en boucle ni question à la sortie (UC-05) ;
 * les tableaux du portefeuille descendent avec la page, et un tableau trop large garde sa barre à portée dans une fenêtre étroite.
 */
import { expect, test } from '@playwright/test';
import { sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

test('fiche projet enregistrée champ par champ, portefeuille à un seul défilement', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Archives', 0, false, /Méthode simple/, 'action');
  const projet = async () => (await api<{ project: { rev: number; description: string; methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId })).project;

  await ongletProjet(page, 'Fiche projet');
  const etat = page.getByTestId('sheet-save-state');
  const depart = (await projet()).rev;
  expect(depart).toBeGreaterThan(0);
  await test.step('espace au bout du nom : rien ne change, rien ne tourne', async () => {
    await page.getByLabel('Nom du projet').fill('Archives ');
    await page.getByRole('heading', { level: 1 }).first().click();
    await expect(etat).toHaveAttribute('data-save-state', 'saved');
    // L'état de l'enregistrement ne bouge plus : une boucle le ferait passer sans fin par « envoi ».
    const passages = await page.evaluate<number>(`new Promise((fin) => {
      let n = 0;
      const vu = new MutationObserver((m) => { n += m.length; });
      vu.observe(document.querySelector('[data-testid="sheet-save-state"]'), { attributes: true, childList: true, characterData: true, subtree: true });
      setTimeout(() => { vu.disconnect(); fin(n); }, 800);
    })`);
    expect(passages).toBe(0);
    expect((await projet()).rev).toBe(depart);
  });
  await test.step('un champ quitté est enregistré ; le bouton remet la dernière valeur, même cliqué dans la foulée', async () => {
    const texte = page.getByLabel('Description', { exact: true });
    await texte.fill('Avant');
    await texte.press('Tab');
    await expect.poll(async () => (await projet()).description).toBe('Avant');
    await texte.fill('Après');
    await page.getByRole('button', { name: 'Annuler la dernière modification' }).click();
    await expect(texte).toHaveValue('Avant');
    await expect.poll(async () => (await projet()).description).toBe('Avant');
  });
  await test.step('sortie sans question', async () => {
    await page.getByLabel('Description', { exact: true }).fill('Dernier mot');
    await ongletProjet(page, 'Tableau de bord');
    await expect(rubriqueProjet(page, 'Tableau de bord')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(async () => (await projet()).description).toBe('Dernier mot');
  });

  const { methodKey, methodVersion } = await projet();
  for (let i = 1; i <= 30; i++) await api(page, 'projects.create', { name: `Projet d’essai ${i}`, methodKey, methodVersion, fields: {} });
  await rubrique(page, 'Vue d’ensemble');
  const cadre = page.locator('main.content .table-wrap').filter({ hasText: 'Projet d’essai 1' }).first();
  await expect(cadre).toContainText('Projet d’essai 30');
  const mesure = () => cadre.evaluate((el) => ({ dedans: el.scrollHeight - el.clientHeight, aCote: el.scrollWidth - el.clientWidth, haut: el.clientHeight, fenetre: el.ownerDocument.documentElement.clientHeight }));
  await test.step('tableau qui tient en largeur : seule la page défile', async () => {
    const m = await mesure();
    expect(m.aCote).toBeLessThanOrEqual(1);
    expect(m.dedans).toBeLessThanOrEqual(1);
    expect(m.haut).toBeGreaterThan(m.fenetre);
  });
  await test.step('tableau trop large : le cadre est plus bas que la fenêtre', async () => {
    await cadre.evaluate((el) => (el.style.width = '420px'));
    await expect.poll(async () => { const m = await mesure(); return m.aCote > 1 && m.haut < m.fenetre * 0.8; }).toBe(true);
  });
  await app.close();
});
