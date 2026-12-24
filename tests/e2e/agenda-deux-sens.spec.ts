/**
 * D-586 (UC-39) : agenda dans les deux sens à l'écran, dans l'application assemblée, contre un serveur CalDAV simulé. Relier,
 * comparer, envoyer, reprendre un changement, trancher un conflit, créer une réunion depuis l'agenda. Aucun compte réel.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startAgendaCaldav, vevent } from '../helpers/simulated/agenda-caldav';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { nouvelleConnexion } from './helpers/connecteurs';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('relier un agenda, comparer, trancher, appliquer', async () => {
  const dav = await startAgendaCaldav();
  const box = sandbox();
  const { app, page } = await launch(box);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace agenda');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(box.root, 'espace-agenda'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace agenda');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const action = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relire le dossier', fields: { echeance: isoToday() } });

    // Relier : recherche des agendas, puis réglages proposés.
    await rubrique(page, 'Connecteurs');
    await nouvelleConnexion(page, 'agenda');
    const form = page.locator('[data-agenda-form]');
    await form.getByLabel('Adresse du serveur ou de l’agenda').fill(dav.url);
    await form.getByLabel('Identifiant', { exact: true }).fill(dav.username);
    await form.getByLabel('Mot de passe d’application').fill(dav.password);
    await form.getByRole('button', { name: 'Chercher les agendas' }).click();
    await expect(form.getByLabel('Agenda', { exact: true })).toContainText('Projets & réunions');
    await form.getByRole('button', { name: 'Relier cet agenda' }).click();

    // Première comparaison : rien n'est écrit avant l'accord.
    const review = page.locator('[data-agenda-review]');
    await expect(review.locator('[data-agenda-summary]')).toHaveText('Prêt : 1 changement vers l’agenda.');
    await shot(page, 'agenda-deux-sens-envoi');
    await expect(review.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
    expect(dav.resources.size).toBe(0);
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText('1 changement fait');
    expect(dav.resources.size).toBe(1);

    // Titre changé des deux côtés, et nouvel événement dans l'agenda.
    const path = [...dav.resources.keys()][0]!;
    dav.put(path, dav.eventOf(path).replace('Relire le dossier', 'Relire le dossier complet'));
    await api(page, 'items.update', { id: action.id, rev: action.rev, title: 'Relire et signer' });
    const day = isoToday().replaceAll('-', '');
    dav.put('comite.ics', vevent({ uid: 'comite', summary: 'Comité de suivi', start: `;TZID=Europe/Paris:${day}T100000`, end: `;TZID=Europe/Paris:${day}T110000` }));
    await review.getByRole('button', { name: 'Analyser de nouveau' }).click();
    await expect(review.locator('[data-agenda-summary]')).toHaveText('Rien à appliquer pour l’instant. En attente de votre choix : 1 à trancher, 1 nouvel événement proposé.');
    await shot(page, 'agenda-deux-sens-conflit');
    const conflict = review.locator('[data-agenda-group="attention"]');
    await expect(conflict).toContainText('Titre : changé des deux côtés');
    await conflict.getByLabel('Prendre l’agenda').check();
    const proposed = review.locator('[data-agenda-row="Comité de suivi"]').getByRole('checkbox');
    await expect(proposed).not.toBeChecked();
    await proposed.check();
    await expect(review.locator('[data-agenda-summary]')).toHaveText('Prêt : 2 changements vers le projet.');
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText('2 changements faits');
    expect((await api<{ title: string }>(page, 'items.get', { id: action.id })).title).toBe('Relire le dossier complet');
    await review.getByRole('button', { name: 'Analyser de nouveau' }).click();
    await expect(review.locator('[data-agenda-summary]')).toHaveText('Tout est à jour.');
    // Gestes rares de l'agenda : dans son menu « … » (réglages, historique, détacher après confirmation).
    const agenda = page.locator('[data-agenda]');
    const others = agenda.getByRole('button', { name: /^Autres gestes pour « / });
    await others.click();
    await agenda.getByRole('menuitem', { name: 'Historique' }).click();
    await expect(agenda.getByRole('list', { name: 'Mises à jour de l’agenda' }).getByRole('listitem').first()).toContainText('2 changements faits');
    await others.click();
    await agenda.getByRole('menuitem', { name: 'Détacher…' }).click();
    const confirmation = page.getByRole('dialog', { name: /^Détacher l’agenda « / });
    await expect(confirmation).toContainText('Plus rien ne sera échangé.');
    await confirmation.getByRole('button', { name: 'Annuler' }).click();
    await expect(agenda).toHaveCount(1);
    expect((await api<{ item: { title: string } }[]>(page, 'meetings.list', { projectId: project.id })).map((m) => m.item.title)).toEqual(['Comité de suivi']);
  } finally {
    await app.close();
    await dav.close();
  }
});
