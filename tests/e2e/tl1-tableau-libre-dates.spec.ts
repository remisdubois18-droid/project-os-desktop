/**
 * TL1 — « Tableau libre » 1.2.0 : responsable, début et échéance d'une carte, à la souris réelle et au clavier (UC-04, UC-14,
 * UC-16 partiel). L'échéance est une information de la carte (D-66) : « Échéance dépassée » est une indication du tableau qui
 * disparaît quand on coche « Terminé » ; elle ne change aucun nombre du projet. Les cases se **cliquent** puis on attend
 * l'état (jamais `check()` ni `uncheck()` sur la case « Terminé » : le composant se réécrit après l'écriture).
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { autresGestes } from './helpers/autres-gestes';
import { enregistrerEtFermer } from './helpers/fiche';

// D228-PORT-7 : l'application installée ignore PROJECT_OS_FAKE_NOTIFICATION (src/main/main.ts, `app.isPackaged`) ; les parcours qui lisent
// le fichier du double de notification n'y ont rien à lire. Ils ne sont donc joués que sur l'application construite depuis les sources.
const SANS_DOUBLE_NOTIFICATION = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const MOTIF_SANS_DOUBLE = 'PROJECT_OS_FAKE_NOTIFICATION ignorée par l’application installée : aucun fichier de notifications à lire';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** « Cette semaine » va du lundi au dimanche : demain n'en fait plus partie un dimanche ; l'échéance de C-3 reste donc dans la semaine en cours quel que soit le jour d'exécution de l'essai. */
const dueThisWeek = (iso: string) => (new Date(`${iso}T12:00:00`).getDay() === 0 ? iso : addDays(iso, 1));
const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const doneBox = (page: Page, ref: string, title: string) => page.getByRole('checkbox', { name: `Terminé : ${ref} — ${title}` });
const shown = (page: Page) => page.locator('.kanban-card .ref').allTextContents();

async function createBoard(page: Page, name: string, count: number) {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'carte', title: `Carte ${n}` });
  return projectId;
}

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Dates');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Dates'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { app, page };
}

test('carte datée : fiche, « Échéance dépassée », case « Terminé », filtre, Calendrier, Planning, Liste', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await start(s);
  const projectId = await createBoard(page, 'Plan d’été', 4);
  const today = isoToday();
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  const idOf = (ref: string) => items.find((i) => i.ref === ref)!.id;
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(4);
  for (const t of ['Kanban', 'Liste', 'Calendrier', 'Planning']) await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain(t);

  // 1. La fiche reçoit les trois champs ; le tableau les écrit.
  await card(page, 'C-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await pickPerson(dialog.getByLabel('Responsable'), 'Camille');
  await dialog.getByLabel('Début').fill(addDays(today, -20));
  await dialog.getByLabel('Échéance', { exact: true }).fill(addDays(today, -5));
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await expect(card(page, 'C-1')).toContainText('Camille');
  await expect(card(page, 'C-1')).toContainText('Échéance');
  // Les autres cartes par l'API : future, proche (cette semaine), sans date.
  const rev = async (id: string) => (await api<{ rev: number }>(page, 'items.get', { id })).rev;
  await api(page, 'items.update', { id: idOf('C-2'), rev: await rev(idOf('C-2')), fields: { echeance: addDays(today, 40), responsable: 'Alex' } });
  await api(page, 'items.update', { id: idOf('C-3'), rev: await rev(idOf('C-3')), fields: { echeance: dueThisWeek(today), debut: today } });

  // 2. « Échéance dépassée » : en toutes lettres, seulement sur la carte datée du passé.
  await expect(card(page, 'C-1').locator('[data-date-passed]')).toHaveText('Échéance dépassée');
  await expect(card(page, 'C-2').locator('[data-date-passed]')).toHaveCount(0);
  await expect(card(page, 'C-4').locator('[data-date-passed]')).toHaveCount(0);
  await expect(card(page, 'C-1').locator('.overdue-tag')).toHaveCount(0); // ce n'est pas le retard du projet
  await shot(page, 'tl1-carte-echeance-depassee');

  // 3. Case « Terminé » : cliquer puis attendre l'état ; la mention disparaît, décocher la remet.
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).toBeChecked();
  await expect(card(page, 'C-1').locator('[data-date-passed]')).toHaveCount(0);
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).not.toBeChecked();
  await expect(card(page, 'C-1').locator('[data-date-passed]')).toHaveText('Échéance dépassée');

  // 4. Filtre « En retard » : retient la carte ; la cocher la fait sortir du filtre, le focus va à « Filtrer », une phrase le dit.
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await dlg.getByTestId('kanban-filter-overdue').check();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await expect(page.getByTestId('kanban-date-passed-note')).toContainText('cartes à échéance dépassée');
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(page.locator('.kanban-card')).toHaveCount(0);
  await expect(page.getByTestId('kanban-live')).toContainText('C-1 n’est plus affichée');
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  // « Cette semaine » retient la carte proche, le filtre « personne » le responsable.
  await page.getByTestId('kanban-filter-open').click();
  await dlg.getByTestId('kanban-filter-overdue').uncheck();
  await dlg.getByTestId('kanban-filter-week').check();
  await page.keyboard.press('Escape');
  await expect.poll(() => shown(page)).toContain('C-3');
  await page.getByTestId('kanban-filter-open').click();
  await dlg.getByTestId('kanban-filter-clear-all').click();
  await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: 'Alex' }).getByRole('checkbox').check();
  await page.keyboard.press('Escape');
  await expect.poll(() => shown(page)).toEqual(['C-2']);
  await page.getByTestId('kanban-filter-open').click();
  await dlg.getByTestId('kanban-filter-clear-all').click();
  await page.keyboard.press('Escape');

  // 5. Calendrier : la carte au bon jour, les cartes sans échéance comptées ; Planning : une barre ; Liste : cinq colonnes.
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.getByText('1 élément sans date non affiché')).toBeVisible();
  await shot(page, 'tl1-calendrier');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.timeline-row[data-item-ref="C-3"]')).toBeVisible();
  await shot(page, 'tl1-planning');
  await ongletProjet(page, 'Liste', { exact: true });
  for (const h of ['Réf', 'Titre', 'Responsable', 'Début', 'Échéance']) await expect(page.getByRole('columnheader', { name: new RegExp(h) })).toBeVisible();
  await shot(page, 'tl1-liste');
});

test('deux tableaux : aucun filtre ni état de l’un ne subsiste dans l’autre', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await start(s);
  const a = await createBoard(page, 'Tableau A', 2);
  const itemA = (await api<{ id: string }[]>(page, 'items.list', { projectId: a }))[0]!;
  await api(page, 'items.update', { id: itemA.id, rev: itemA.id ? (await api<{ rev: number }>(page, 'items.get', { id: itemA.id })).rev : 1, fields: { echeance: addDays(isoToday(), -3) } });
  await ongletProjet(page, 'Kanban', { exact: true });
  await page.getByTestId('kanban-filter-open').click();
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).getByTestId('kanban-filter-overdue').check();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('kanban-date-passed-note')).toBeVisible();
  await rubrique(page, 'Projets');
  await createBoard(page, 'Tableau B', 2);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.getByTestId('kanban-date-passed-note')).toHaveCount(0);
  await expect(page.locator('.kanban-card')).toHaveCount(2);
});

test('rappels : une carte à échéance dépassée ne déclenche pas la notification des rappels du projet ; la sienne est séparée (D-66, D-69, TL1B)', async () => {
  test.skip(SANS_DOUBLE_NOTIFICATION, MOTIF_SANS_DOUBLE);
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const projectId = await createBoard(page, 'Tableau en retard', 1);
  const it = (await api<{ id: string; rev: number }[]>(page, 'items.list', { projectId }))[0]!;
  await api(page, 'items.update', { id: it.id, rev: it.rev, fields: { echeance: addDays(isoToday(), -10) } });
  await app.close();
  const file = join(s.root, 'notifications.jsonl');
  process.env.PROJECT_OS_FAKE_NOTIFICATION = file;
  let next;
  try {
    next = await launch(s);
  } finally {
    delete process.env.PROJECT_OS_FAKE_NOTIFICATION;
  }
  await expect(next.page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible({ timeout: 15_000 });
  await next.page.waitForTimeout(8_000); // attente voulue : notifications du lancement ; l'égalité exacte vérifie aussi une absence
  // TL1B (D-69) : la carte a sa propre notification, nombres seulement ; la notification des rappels du projet ne la compte pas.
  const sent = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { title: string; body: string }) : [];
  expect(sent).toEqual([{ title: 'Project OS · Cartes du tableau', body: '1 carte en retard' }]);
  await next.app.close();
});

const projectsPage = (page: Page) => ({ click: () => rubrique(page, 'Projets') });

test('« Nouveau tableau » : un nom, Entrée ; un seul tableau malgré les doubles envois ; nom vide ou trop long refusé ; focus rendu ; clavier seul', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await start(s);
  await projectsPage(page).click().catch(() => undefined);
  // S4 (D-450) : le bouton de l'en-tête est sous « Autres façons de créer ».
  await autresGestes(page, 'Autres façons de créer');
  const buttons = page.getByRole('button', { name: 'Nouveau tableau' });
  await expect(buttons).toHaveCount(2); // l'en-tête et l'état vide
  const names = async () => (await api<{ name: string; methodKey: string; methodVersion: string }[]>(page, 'projects.list', {}));

  // 1. Échap et « Annuler » : le champ se ferme et le focus revient au bouton qui l'a ouvert (celui de l'état vide, puis celui de l'en-tête).
  await buttons.nth(1).click();
  const field = page.getByLabel('Nom du tableau');
  await expect(field).toBeFocused();
  await expect(page.getByTestId('new-board-field')).toContainText('Un tableau est un projet « Tableau libre » : des cartes rangées dans des colonnes que vous créez.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('new-board-field')).toHaveCount(0);
  await expect(buttons.nth(1)).toBeFocused();
  await buttons.nth(0).click();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByTestId('new-board-field')).toHaveCount(0);
  await expect(buttons.nth(0)).toBeFocused();
  expect(await names()).toEqual([]);

  // 2. Nom vide, d'espaces ou de 201 signes : message dit, rien créé, le champ garde le texte et le focus.
  await buttons.nth(0).click();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Donnez un nom au tableau.');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAttribute('aria-describedby', /new-board-error/);
  await field.fill('     ');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Donnez un nom au tableau.');
  const long = 'é'.repeat(201);
  await field.fill(long);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Ce nom est trop long : 200 signes au plus.');
  await expect(field).toHaveValue(long);
  expect(await names()).toEqual([]);

  // 3. Un nom valide + Entrée deux fois : un seul tableau, méthode « Tableau libre » 1.2.0, onglet Kanban, tableau vide et invite.
  await field.fill('  Plan d’été  ');
  await field.press('Enter');
  await field.press('Enter').catch(() => undefined);
  await expect(rubriqueProjet(page, 'Kanban', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('kanban-start-columns')).toBeVisible();
  await expect(page.locator('.kanban-card')).toHaveCount(0);
  const created = await names();
  expect((await api<{ columns: unknown[] }>(page, 'board.get', { projectId: (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id, viewKey: 'kanban' })).columns).toEqual([]); // aucune colonne créée d'office (P3)
  expect(created.map((p) => [p.name, p.methodKey, p.methodVersion])).toEqual([['Plan d’été', 'builtin.board', '1.2.0']]);
  await shot(page, 'tl1-nouveau-tableau-cree');

  // 4. Clic puis Entrée, et un second tableau de même nom : permis (deux projets). Parcours au clavier seul (Tab, Entrée).
  await projectsPage(page).click();
  await autresGestes(page, 'Autres façons de créer');
  const header = page.getByRole('button', { name: 'Nouveau tableau' });
  await header.focus();
  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  await page.keyboard.type('Plan d’été');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Créer le tableau' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(rubriqueProjet(page, 'Kanban', { exact: true })).toHaveAttribute('aria-current', 'page');
  expect((await names()).filter((p) => p.name === 'Plan d’été')).toHaveLength(2);
});
