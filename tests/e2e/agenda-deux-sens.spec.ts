/**
 * D-586 (UC-39) : agenda dans les deux sens à l'écran, dans l'application assemblée, contre un serveur CalDAV simulé. Relier,
 * comparer, envoyer, reprendre un changement, trancher un conflit, créer une réunion depuis l'agenda. Aucun compte réel.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startAgendaCaldav, vevent, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';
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
    await review.getByRole('button', { name: 'Comparer', exact: true }).click();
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
    await review.getByRole('button', { name: 'Comparer', exact: true }).click();
    await expect(review.locator('[data-agenda-summary]')).toHaveText('Tout est à jour.');
    // Gestes rares de l'agenda : dans son menu « … » (réglages, historique, détacher après confirmation).
    const agenda = page.locator('[data-agenda]');
    const others = agenda.getByRole('button', { name: /^Autres gestes pour «\s/ });
    await others.click();
    await agenda.getByRole('menuitem', { name: 'Historique' }).click();
    await expect(agenda.getByRole('list', { name: 'Mises à jour de l’agenda' }).getByRole('listitem').first()).toContainText('2 changements faits');
    await others.click();
    await agenda.getByRole('menuitem', { name: 'Détacher…' }).click();
    const confirmation = page.getByRole('dialog', { name: /^Détacher l’agenda «\s/ });
    await expect(confirmation).toContainText('Plus rien ne sera échangé.');
    await confirmation.getByRole('button', { name: 'Annuler' }).click();
    await expect(agenda).toHaveCount(1);
    expect((await api<{ item: { title: string } }[]>(page, 'meetings.list', { projectId: project.id })).map((m) => m.item.title)).toEqual(['Comité de suivi']);
  } finally {
    await app.close();
    await dav.close();
  }
});

/** Espace, projet et agenda relié par l'API : les essais ci-dessous portent sur l'écran d'analyse seul. */
async function agendaRelie(page: Page, root: string, dav: AgendaCaldav, titres: readonly string[]): Promise<{ id: string; rev: number }[]> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace agenda');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(root, 'espace-agenda'));
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace agenda');
  await ensureTestVault(page);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  const items: { id: string; rev: number }[] = [];
  for (const title of titres) items.push(await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { echeance: isoToday() } }));
  await api(page, 'connectors.agendaCreate', {
    projectId: project.id,
    provider: 'caldav',
    server: { url: dav.url, auth: 'basic', username: dav.username },
    secret: dav.password,
    calendarId: dav.calendar,
    label: 'Agenda commun',
    include: { actions: true, meetings: true, milestones: true },
    proposeNew: true,
    backDays: 7,
    aheadDays: 90,
  });
  await rubrique(page, 'Connecteurs');
  await page.getByRole('button', { name: 'Comparer l’agenda « Agenda commun »' }).click();
  return items;
}

test('un choix pour tout un groupe : ne rien envoyer, tout envoyer, tout retirer, toujours après l’accord', async () => {
  const dav = await startAgendaCaldav();
  const box = sandbox();
  const { app, page } = await launch(box);
  try {
    const items = await agendaRelie(page, box.root, dav, ['Relire', 'Signer', 'Classer', 'Archiver']);
    const review = page.locator('[data-agenda-review]');
    const summary = review.locator('[data-agenda-summary]');
    const consent = review.getByLabel('J’ai lu ces changements et je les accepte.');
    const send = review.locator('[data-agenda-group="send"]');
    await expect(summary).toHaveText('Prêt : 4 changements vers l’agenda.');
    await send.getByRole('button', { name: 'Ne rien envoyer' }).click();
    await expect(summary).toHaveText('Rien à appliquer pour l’instant.');
    await expect(review.getByRole('button', { name: 'Appliquer' })).toHaveCount(0);
    await send.getByRole('button', { name: 'Tout envoyer dans l’agenda' }).click();
    await expect(summary).toHaveText('Prêt : 4 changements vers l’agenda.');
    // Un choix d'ensemble retire l'accord déjà donné : il se redonne sur ce qui sera fait.
    await consent.check();
    await send.getByRole('button', { name: 'Ne plus rien suivre' }).click();
    await expect(consent).not.toBeChecked();
    await send.getByRole('button', { name: 'Tout envoyer dans l’agenda' }).click();
    expect(dav.resources.size).toBe(0);
    await consent.check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText('4 changements faits');

    // Trois éléments supprimés du projet : un seul geste choisit de les retirer, l'accord et « Appliquer » le font.
    for (const x of items.slice(0, 3)) await api(page, 'items.delete', { id: x.id, rev: x.rev });
    await review.getByRole('button', { name: 'Comparer', exact: true }).click();
    const gone = review.locator('[data-agenda-group="attention"]');
    await expect(summary).toHaveText('Rien à appliquer pour l’instant. En attente de votre choix : 3 à trancher.');
    await gone.getByRole('button', { name: 'Tout retirer de l’agenda' }).click();
    await expect(summary).toHaveText('Prêt : 3 changements vers l’agenda.');
    await shot(page, 'agenda-deux-sens-tout-retirer');
    expect(dav.resources.size).toBe(4);
    await expect(review.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
    await consent.check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText('3 changements faits');
    expect(dav.resources.size).toBe(1);
  } finally {
    await app.close();
    await dav.close();
  }
});

test('« Comparer » relance une comparaison déjà ouverte ; les choix des lignes inchangées restent', async () => {
  const dav = await startAgendaCaldav();
  const box = sandbox();
  const { app, page } = await launch(box);
  try {
    const items = await agendaRelie(page, box.root, dav, ['Relire', 'Signer']);
    const compare = page.getByRole('button', { name: 'Comparer l’agenda « Agenda commun »' });
    const review = page.locator('[data-agenda-review]');
    const summary = review.locator('[data-agenda-summary]');
    await expect(summary).toHaveText('Prêt : 2 changements vers l’agenda.');
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText('2 changements faits');

    // Résultat encore affiché, deux éléments supprimés entre-temps : « Comparer » relit l'agenda.
    for (const x of items) await api(page, 'items.delete', { id: x.id, rev: x.rev });
    // Un événement au fuseau inconnu est nommé, sans arrêter la comparaison (D-850).
    dav.put('illisible.ics', vevent({ uid: 'illisible', summary: 'Comité lointain', start: `;TZID=Inconnu/Ailleurs:${isoToday().replaceAll('-', '')}T090000` }));
    const before = dav.log.length;
    await compare.click();
    await expect(summary).toHaveText('Rien à appliquer pour l’instant. En attente de votre choix : 2 à trancher.');
    await expect(review.locator('[data-agenda-unread]')).toContainText('« Comité lointain »');
    await shot(page, 'agenda-deux-sens-illisible');
    expect(dav.log.length).toBeGreaterThan(before);

    // Deux choix faits, puis l'un des deux événements change dans l'agenda : seul ce choix est à refaire, et c'est dit.
    for (const t of ['Relire', 'Signer']) await review.locator(`[data-agenda-row="${t}"]`).getByRole('combobox').selectOption({ label: 'Retirer de l’agenda' });
    await expect(summary).toHaveText('Prêt : 2 changements vers l’agenda.');
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    const path = [...dav.resources.keys()].find((p) => dav.eventOf(p).includes('Signer'))!;
    dav.put(path, dav.eventOf(path).replace('Signer', 'Signer en deux exemplaires'));
    await compare.click();
    await expect(summary).toHaveText('Prêt : 1 changement vers l’agenda. En attente de votre choix : 1 à trancher.');
    await expect(review.locator('[data-agenda-redo]')).toHaveText('1 choix à refaire : la ligne a changé depuis la comparaison précédente. Les autres choix sont gardés.');
    await expect(review.locator('[data-agenda-row="Relire"]').getByRole('combobox')).toHaveValue('remove');
    await expect(review.getByLabel('J’ai lu ces changements et je les accepte.')).not.toBeChecked();
    await shot(page, 'agenda-deux-sens-comparer-de-nouveau');

    // L'agenda ne répond plus : les choix restent à l'écran, avec l'erreur.
    dav.options.truncate = true;
    await compare.click();
    await expect(review.getByRole('alert')).toBeVisible();
    await expect(review.locator('[data-agenda-row="Relire"]').getByRole('combobox')).toHaveValue('remove');
    expect(dav.resources.size).toBe(3); // les deux éléments, et l'événement illisible laissé tel quel
  } finally {
    await app.close();
    await dav.close();
  }
});

test('envoi long : le compteur avance, l’arrêt garde ce qui est parti, et la page rouverte retrouve l’envoi en cours', async () => {
  const dav = await startAgendaCaldav();
  const box = sandbox();
  const { app, page } = await launch(box);
  try {
    dav.options.beforeWrite = () => new Promise((done) => setTimeout(done, 700));
    await agendaRelie(page, box.root, dav, Array.from({ length: 8 }, (_, i) => `Action ${i + 1}`));
    const review = page.locator('[data-agenda-review]');
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-count]')).toHaveText('1 sur 8');
    await shot(page, 'agenda-deux-sens-avancement');
    // Page quittée puis rouverte pendant l'envoi : il se suit et s'arrête toujours.
    await rubrique(page, 'Projets');
    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Comparer l’agenda « Agenda commun »' }).click();
    await expect(review.locator('[data-agenda-count]')).toHaveText(/^[2-7] sur 8$/);
    await review.getByRole('button', { name: 'Arrêter' }).click();
    await expect(review.locator('[data-agenda-progress]')).toContainText('Arrêt demandé');
    await expect(review.locator('[data-agenda-summary]')).toContainText(/Prêt\s: [1-6] changements? vers l’agenda/);
    // Le bilan de l'envoi suivi se lit aussi, à côté de ce qui reste.
    await expect(review.locator('[data-agenda-result]')).toContainText(/arrêté avant/);
    const sent = dav.resources.size;
    expect(sent).toBeLessThan(8);
    dav.options.beforeWrite = null;
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText(/^\d changements? faits?\.$/);
    expect(dav.resources.size).toBe(8);
  } finally {
    await app.close();
    await dav.close();
  }
});

test('envoi arrêté sans quitter la page : le bilan dit ce qui reste', async () => {
  const dav = await startAgendaCaldav();
  const box = sandbox();
  const { app, page } = await launch(box);
  try {
    dav.options.beforeWrite = () => new Promise((done) => setTimeout(done, 700));
    await agendaRelie(page, box.root, dav, Array.from({ length: 6 }, (_, i) => `Action ${i + 1}`));
    const review = page.locator('[data-agenda-review]');
    await review.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await review.getByRole('button', { name: 'Appliquer' }).click();
    await expect(review.locator('[data-agenda-count]')).toHaveText('1 sur 6');
    // Aucun choix ne se change pendant l'envoi.
    await expect(review.getByRole('combobox')).toHaveCount(0);
    await review.getByRole('button', { name: 'Arrêter' }).click();
    await expect(review.locator('[data-agenda-result]')).toContainText(/arrêté avant \d autres? changements?/);
    expect(dav.resources.size).toBeLessThan(6);
    await shot(page, 'agenda-deux-sens-arret');
  } finally {
    await app.close();
    await dav.close();
  }
});
