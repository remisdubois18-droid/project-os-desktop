/**
 * TL3 — filtres complets du Kanban et filtre gardé pendant la session (UC-16 partiel ; D-66, D-84). Le filtre ne change aucune
 * donnée : le Journal du projet et les marques « Terminé » sont les mêmes avant et après. Il est gardé tant que l'application reste
 * ouverte et que la personne reste dans le projet (autre vue, fiche ouverte), et oublié en ouvrant un autre projet, sous un autre
 * compte (dès le premier rendu) et à la relance. Les cases du filtre se pilotent par clic puis attente de l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';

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
const shown = (page: Page) => page.locator('.kanban-card .ref').allTextContents();
const banner = (page: Page) => page.getByTestId('kanban-filter-banner');
const eventsOf = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;
const doneRowsOf = (page: Page, projectId: string) => api<unknown>(page, 'board.getDone', { projectId });

const filterOpen = async (page: Page) => {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await expect(dlg).toBeVisible();
  return dlg;
};
const filterClose = async (page: Page) => {
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog', { name: 'Filtrer les cartes' })).toBeHidden();
};
/** Coche ou décoche une case du filtre : on clique puis on attend l'état (jamais `check()` ni `uncheck()`). */
const setBox = async (page: Page, id: string, on: boolean) => {
  const box = page.getByTestId(id);
  if ((await box.isChecked()) !== on) await box.click();
  if (on) await expect(box).toBeChecked();
  else await expect(box).not.toBeChecked();
};
/** Ouvre la fenêtre, applique `fn`, la ferme et rend les cartes affichées. */
async function withFilter(page: Page, fn: (dlg: ReturnType<Page['getByRole']>) => Promise<void>) {
  const dlg = await filterOpen(page);
  await fn(dlg);
  await filterClose(page);
}
const clearAll = async (page: Page) => {
  if ((await banner(page).count()) > 0) await page.getByTestId('kanban-filter-clear').click();
  await expect(banner(page)).toHaveCount(0);
};

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Filtres');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Filtres'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  return { app, page };
}

async function createBoard(page: Page, name: string, cards: { title: string; fields?: Record<string, string> }[]) {
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  for (const c of cards) await api(page, 'items.create', { projectId, typeKey: 'carte', title: c.title, fields: c.fields ?? {} });
  return projectId;
}

test('filtres complets : mots, échéances, mes cartes, terminées ; gardé d’une vue à l’autre, oublié ailleurs ; aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const today = isoToday();
  const projectId = await createBoard(page, 'Plan d’été', [
    { title: 'Rapport budget annuel', fields: { responsable: 'Camille', echeance: addDays(today, -5) } }, // C-1 : échéance passée
    { title: 'Budget prévisionnel', fields: { responsable: 'Alex', echeance: addDays(today, 40) } }, // C-2 : loin
    { title: 'Réunion équipe', fields: { responsable: 'Camille', echeance: today } }, // C-3 : aujourd'hui
    { title: 'Rapport sans date', fields: { description: 'chiffrage détaillé' } }, // C-4 : sans échéance, description
    { title: 'Livrer le lot', fields: { echeance: addDays(today, 3) } }, // C-5 : dans les 7 jours
  ]);
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  const eventsBefore = await eventsOf(page, projectId);

  // 1. Plusieurs mots : tous requis, ordre libre, sans casse ni accents, dans le titre, la référence et la description.
  await withFilter(page, async (dlg) => {
    await expect(dlg).toContainText('Mots (titre, référence ou description)');
    await dlg.locator('#kanban-filter-text').fill('rapport  budget');
  });
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await expect(banner(page)).toContainText('4 cartes masquées par le filtre');
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('BUDGET rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('reunion'));
  await expect.poll(() => shown(page)).toEqual(['C-3']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('chiffrage'));
  await expect.poll(() => shown(page)).toEqual(['C-4']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport inexistant'));
  await expect.poll(() => shown(page)).toEqual([]);
  await clearAll(page);

  // 2. Plages d’échéance : OU dans le critère.
  const ranges: [string, string[]][] = [
    ['kanban-filter-none', ['C-4']],
    ['kanban-filter-overdue', ['C-1']],
    ['kanban-filter-today', ['C-3']],
    ['kanban-filter-days7', ['C-3', 'C-5']],
  ];
  for (const [id, expected] of ranges) {
    await withFilter(page, async () => setBox(page, id, true));
    await expect.poll(() => shown(page), id).toEqual(expected);
    await withFilter(page, async () => setBox(page, id, false));
    await expect(banner(page)).toHaveCount(0);
  }
  await withFilter(page, async () => {
    await setBox(page, 'kanban-filter-none', true);
    await setBox(page, 'kanban-filter-today', true);
  });
  await expect.poll(() => shown(page)).toEqual(['C-3', 'C-4']);
  await expect(banner(page)).toContainText('échéance : sans échéance ou aujourd’hui');
  await withFilter(page, async () => setBox(page, 'kanban-filter-month', true));
  expect(await shown(page)).toContain('C-3');
  expect(await shown(page)).toContain('C-4');
  await clearAll(page);

  // 3. « Mes cartes » : le responsable porte exactement le nom de la session.
  await withFilter(page, async (dlg) => {
    await expect(dlg).toContainText('Mes cartes (responsable : Camille)');
    await setBox(page, 'kanban-filter-mine', true);
  });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-3']);
  await expect(banner(page)).toContainText('mes cartes');
  await clearAll(page);

  expect(await eventsOf(page, projectId)).toBe(eventsBefore); // mots, échéances, « Mes cartes » : rien écrit

  // 4. Terminées : « seulement » et « masquer » s’excluent.
  const box5 = page.getByRole('checkbox', { name: 'Terminé : C-5 — Livrer le lot' });
  await box5.click();
  await expect(box5).toBeChecked();
  await withFilter(page, async () => setBox(page, 'kanban-filter-done-only', true));
  await expect.poll(() => shown(page)).toEqual(['C-5']);
  await withFilter(page, async () => {
    await setBox(page, 'kanban-filter-hide-done', true);
    await expect(page.getByTestId('kanban-filter-done-only')).not.toBeChecked();
  });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);
  await clearAll(page);
  await box5.click();
  await expect(box5).not.toBeChecked();
  const eventsMarks = await eventsOf(page, projectId);
  const doneMarks = JSON.stringify(await doneRowsOf(page, projectId));

  // 5. Le filtre est gardé : autre vue, fiche ouverte, autre rubrique du projet.
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await page.getByRole('tab', { name: 'Calendrier', exact: true }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await expect(banner(page)).toContainText('3 cartes masquées par le filtre');
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await page.locator('.kanban-card[data-item-ref="C-1"] .kanban-card-open').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await withFilter(page, async () => undefined);
  await shot(page, 'tl3-filtre-complet-kanban');

  // 6. Aucune écriture : Journal et marques identiques avant et après les filtres, les changements de vue et la fiche ouverte.
  expect(await eventsOf(page, projectId)).toBe(eventsMarks);
  expect(JSON.stringify(await doneRowsOf(page, projectId))).toBe(doneMarks);

  // 7. Un autre projet efface le filtre : le retour dans le premier le trouve vide.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  const second = await createBoard(page, 'Autre projet', [{ title: 'Seule carte' }]);
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(second).not.toBe(projectId);
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Plan d’été' }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await expect(banner(page)).toHaveCount(0);

  // 8. Relance complète : plus de filtre (rien n’a été écrit sur le disque).
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: 'Plan d’été' }).first().click();
  await next.page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(next.page.locator('.kanban-card')).toHaveCount(5);
  await expect(banner(next.page)).toHaveCount(0);
  await next.app.close();
});

test('filtre : posé sous un compte, jamais rendu sous un autre (dès le premier rendu)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const projectId = await createBoard(page, 'Alpha', [{ title: 'Texte confidentiel' }, { title: 'Autre carte' }]);
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const lecture = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId } });
  // Le passage en équipe change la clé du compte : l'écran revient à la première rubrique du projet.
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(2);

  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('confidentiel'));
  await expect.poll(() => shown(page)).toEqual(['C-1']);

  // Changement de compte depuis « Mon travail », retour dans le même projet : filtre vide.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await expect(banner(page)).toHaveCount(0);

  // Et le compte de départ ne retrouve pas non plus le texte de l’autre session.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await expect(banner(page)).toHaveCount(0);
  await app.close();
});
