/**
 * F3D-RETOUR-LECTURE-SEULE (UC-42 partiel ; D-132 (4), D-136) — dans l'application assemblée, avec **deux applications Electron réelles**
 * (Paul et Marie : deux bacs à sable, deux espaces) qui règlent le même dossier : Paul prête, Marie reprend et écrit, puis **rend**.
 * Ensuite, sans relancer l'application, la copie de Marie se lit mais ne se modifie plus : bandeau « Rendu à Paul le … », aucun
 * bouton de création, une écriture refusée avec la phrase du service et rien au Journal, « Exporter le projet… » encore offert. Puis Paul
 * reprend le retour et reprête : Marie reprend, le bandeau redevient « Prêté par Paul … » et la modification repasse.
 * **Dit** : l'application tourne sur l'horloge réelle (la date attendue est celle d'aujourd'hui, lue au moment de l'essai) ; ni deux
 * ordinateurs, ni Windows, ni une personne devant l'écran ; la phrase de refus est lue par l'appel, non cliquée dans l'éditeur d'un
 * élément.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { details: r.error.details });
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}
async function refused(page: Page, method: string, params: unknown): Promise<string> {
  try {
    await invoke(page, method, params);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('un refus était attendu');
}

async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}

async function recognizeOnScreen(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Reconnaître cette personne' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'C’est bien cette personne' }).click();
  await expect(dialog).toBeHidden();
}

/** Marie ou Paul ouvre le plus récent fichier d'un auteur, le reconnaît si besoin, et le reprend (nom gardé). */
async function openAndTake(page: Page, fromName: string, motive?: string): Promise<void> {
  await section(page, 'Partage de projets').click();
  await page.getByRole('button', { name: 'Actualiser' }).click();
  const entries = page.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
  await entries.filter({ hasText: fromName }).first().getByRole('button', { name: /Voir ce que contient/ }).click();
  await expect(page.getByRole('heading', { name: 'Déménagement', level: 2 })).toBeVisible();
  if (await page.getByRole('button', { name: 'Reconnaître cette personne' }).count()) await recognizeOnScreen(page);
  if (motive) await page.getByLabel(/Pourquoi reprenez-vous ce projet/).fill(motive);
  await page.getByRole('button', { name: 'Reprendre', exact: true }).click();
  const dialog = page.getByRole('dialog');
  if (await dialog.getByRole('button', { name: 'Garder ce nom' }).count()) await dialog.getByRole('button', { name: 'Garder ce nom' }).click();
  await expect(dialog).toBeHidden();
  // « Reprendre » est asynchrone : sans fenêtre du nom, l'attente ci-dessus passe aussitôt. Le résultat (création ou mise à
  // jour) est attendu avant le geste suivant ; sinon un nouveau prêt part avant la reprise (seconde recette Windows, run
  // 43733136882 : « Ce projet a déjà un don ou un prêt en cours sur ce poste », D-231).
  await expect(page.locator('#sharing-create-result')).toContainText(/Le projet « Déménagement » est (repris sur ce poste|mis à jour)/);
}

async function openProject(page: Page, name: string): Promise<void> {
  await section(page, 'Projets').click();
  await page.getByRole('link', { name: new RegExp(name) }).or(page.getByRole('button', { name: new RegExp(`^${name}`) })).first().click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

test('après « Rendre », la copie de Marie se lit mais ne se modifie plus ; un nouveau prêt de Paul rend l’écriture', async () => {
  test.setTimeout(600_000);
  mkdirSync(share, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const frToday = today.split('-').reverse().join('/');
  const until = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const until2 = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    const p = paul.page;
    const m = marie.page;
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    for (const title of ['Réserver le camion', 'Emballer la cuisine']) await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title });
    await invoke(p, 'documents.setFolder', { folderPath: share });
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await invoke(m, 'documents.setFolder', { folderPath: share });

    /* Paul prête, Marie reprend et écrit (permis). */
    await invoke(p, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until });
    await openAndTake(m, 'Paul');
    const mine = (await invoke(m, 'projects.list', {}))[0];
    const items = await invoke(m, 'items.list', { projectId: mine.id });
    for (const it of items) await invoke(m, 'items.update', { id: it.id, rev: it.rev, title: `${it.title} (Marie)` });

    /* Marie rend. Sans relancer l'application : bandeau, tableau, refus, export. */
    await invoke(m, 'projectfile.handBack', { projectId: mine.id, plain: true });
    await openProject(m, 'Déménagement');
    const banner = m.getByRole('note', { name: 'Partage de ce projet' });
    await expect(banner).toContainText(`Rendu à Paul le ${frToday} : ce projet se consulte ici mais ne se modifie plus.`);
    await expect(banner).not.toContainText(/verrou|bloqu|gel\b|interdit/i);
    await expect(m.locator('.create-group')).toHaveCount(0);
    const history = async (): Promise<number> => (await invoke(m, 'history.list', { projectId: mine.id, limit: 1000 })).length;
    const events = await history();
    const current = (await invoke(m, 'items.list', { projectId: mine.id }))[0];
    const message = await refused(m, 'items.update', { id: current.id, rev: current.rev, title: 'Après le rendu' });
    expect(message).toContain(`Rendu à Paul le ${frToday}`);
    expect(await history()).toBe(events); // aucune ligne de refus au Journal
    await ongletProjet(m, 'Kanban', { exact: true });
    await expect(m.getByTestId('kanban-board-menu')).toBeVisible();
    await expect(m.getByRole('button', { name: '+ Ajouter une carte' })).toHaveCount(0);
    await expect(m.getByRole('button', { name: /^Archiver la carte/ })).toHaveCount(0);
    await m.getByTestId('kanban-board-menu').click();
    await expect(m.getByRole('menuitem', { name: 'Exporter le projet…' })).toBeVisible();
    await m.keyboard.press('Escape');

    /* Paul reprend le retour, reprête ; Marie reprend : l'écriture revient. */
    await openAndTake(p, 'Marie');
    await invoke(p, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until: until2 });
    await openAndTake(m, 'Paul');
    await openProject(m, 'Déménagement');
    await ongletProjet(m, 'Tableau de bord', { exact: true }); // le bandeau est posé sur la fiche
    await expect(m.getByRole('note', { name: 'Partage de ce projet' })).toContainText(`Prêté par Paul jusqu’au ${until2.split('-').reverse().join('/')}`);
    const again = (await invoke(m, 'items.list', { projectId: mine.id }))[0];
    const written = await invoke(m, 'items.update', { id: again.id, rev: again.rev, title: 'Marie écrit de nouveau' });
    expect(written.title).toBe('Marie écrit de nouveau');
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
