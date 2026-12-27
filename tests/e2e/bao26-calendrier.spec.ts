/**
 * BAO-26, étape 3, sur l'application assemblée — glisser une date dans le calendrier (Méthode simple, mars 2027, lundi à vendredi de l'équipe) :
 * - souris : A-1 (du lundi 8 au vendredi 12) glissée au mercredi 17 → échéance au 17, début au jeudi 11 (durée gardée) ; A-2, qui dépend de A-1, ne bouge
 *   pas d'elle-même : la phrase le dit et « Repousser les suivantes » la repousse ; un seul « Annuler » remet les deux ;
 * - clavier : Alt + → sur un vendredi → samedi, permis avec la phrase du jour non travaillé, focus gardé sur la pastille ; « Annuler » au clavier ;
 *   Alt + ↓ : une semaine ;
 * - la Liste et le Planning montrent la même date sous la même référence ; après relance, tout est gardé ;
 * - projet clos : ni glisser ni raccourci, une phrase, aucune écriture.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

type Item = { id: string; ref: string; fields: Record<string, unknown> };
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
const chip = (page: Page, iso: string, ref: string) => page.locator(`td[data-date="${iso}"] li[data-item-ref="${ref}"] .calendar-chip`);
const announce = (page: Page) => page.getByTestId('calendar-move-announce');
const undo = (page: Page) => page.getByTestId('calendar-move').getByRole('button', { name: 'Annuler', exact: true });
/**
 * Glisser une pastille sur une case : le glisser natif de la souris ne passe pas par Playwright dans Electron ; les événements HTML du glisser
 * (`dragstart`, `dragover`, `drop`, `dragend`, un même `DataTransfer`) sont envoyés aux vrais éléments, et les gestionnaires de la vue les traitent.
 * Rend si la case a accepté la dépose (`dragover` empêché).
 */
async function drag(page: Page, fromIso: string, ref: string, toIso: string): Promise<boolean> {
  return page.evaluate(
    ({ fromIso, ref, toIso }) => {
      const d = globalThis as unknown as {
        document: { querySelector(s: string): { dispatchEvent(e: unknown): boolean } | null };
        DragEvent: new (type: string, init: unknown) => { defaultPrevented: boolean };
        DataTransfer: new () => unknown;
      };
      const source = d.document.querySelector(`td[data-date="${fromIso}"] li[data-item-ref="${ref}"] .calendar-chip`)!;
      const target = d.document.querySelector(`td[data-date="${toIso}"]`)!;
      const dataTransfer = new d.DataTransfer();
      const ev = (type: string) => new d.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });
      source.dispatchEvent(ev('dragstart'));
      const over = ev('dragover');
      target.dispatchEvent(over);
      target.dispatchEvent(ev('drop'));
      source.dispatchEvent(ev('dragend'));
      return over.defaultPrevented;
    },
    { fromIso, ref, toIso },
  );
}
const dates = async (page: Page, id: string) => {
  const f = (await api<Item>(page, 'items.get', { id })).fields;
  return [f.debut, f.echeance];
};

async function openCalendar(page: Page, closed = false) {
  await rubrique(page, 'Projets');
  if (closed) {
    // Un projet clôturé se retrouve par ce choix : « Récents » ne paraît qu'à partir de six projets actifs (D-644).
    await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
    await page.locator('#contenu').getByRole('button', { name: 'Chantier' }).first().click();
  } else await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Calendrier', { exact: true });
  const title = page.locator('.calendar-title');
  for (let k = 0; k < 120 && (await title.textContent()) !== 'mars 2027'; k += 1) {
    const [m, y] = (await title.textContent())!.split(' ');
    const before = Number(y) < 2027 || (Number(y) === 2027 && ['janvier', 'février'].includes(m!));
    await page.getByRole('button', { name: before ? 'Mois suivant' : 'Mois précédent' }).click();
  }
  await expect(title).toHaveText('mars 2027');
}

/** La Liste (« Actions ») et le Planning montrent l'échéance du 19 mars sous la référence A-1. */
async function checkOtherViews(page: Page) {
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('19/03/2027');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.timeline-row[data-item-ref="A-1"] .timeline-bar')).toHaveAttribute('aria-label', /^A-1 Recette, du 15\/03\/2027 au 19\/03\/2027/);
}

test('glisser une date dans le calendrier : souris, suivantes par le bouton, un seul « Annuler », clavier, Liste et Planning, relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Glisser');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Glisser'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(nav(page)).toBeVisible();

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'builtin.simple', fields: {} });
  const a1 = await api<Item>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recette', fields: { debut: '2027-03-08', echeance: '2027-03-12' } });
  const a2 = await api<Item>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Mise en ligne', fields: { debut: '2027-03-15', echeance: '2027-03-16' } });
  expect([a1.ref, a2.ref]).toEqual(['A-1', 'A-2']);
  await api(page, 'links.create', { projectId: project.id, fromId: a2.id, toId: a1.id, kind: 'depends_on' });

  // 1. Souris : A-1 du vendredi 12 au mercredi 17. Le début suit (durée gardée) ; A-2 ne bouge pas d'elle-même.
  await openCalendar(page);
  await expect(page.getByTestId('calendar-move')).toContainText('Les éléments qui en dépendent ne bougent pas seuls : après le déplacement, un bouton propose de les repousser.');
  await expect(chip(page, '2027-03-12', 'A-1')).toHaveAttribute('draggable', 'true');
  expect(await drag(page, '2027-03-12', 'A-1', '2027-03-17')).toBe(true);
  await expect(announce(page)).toContainText('A-1 déplacé au 17/03/2027. Début au 11/03/2027 : durée gardée en jours de travail (');
  await expect(announce(page)).toContainText('1 suivante ne respecte plus son lien : A-2. Les éléments qui en dépendent ne bougent pas seuls : le bouton les repousse.');
  await expect(chip(page, '2027-03-17', 'A-1')).toBeVisible();
  expect(await dates(page, a1.id)).toEqual(['2027-03-11', '2027-03-17']);
  expect(await dates(page, a2.id)).toEqual(['2027-03-15', '2027-03-16']);
  await page.getByTestId('calendar-move').scrollIntoViewIfNeeded();
  await shot(page, 'bao26-07-calendrier-glisser');

  // 2. « Repousser les suivantes » : A-2 commence après la fin de A-1, sa durée gardée.
  await page.getByRole('button', { name: 'Repousser les suivantes' }).click();
  await expect(announce(page)).toContainText('1 élément repoussé : A-2');
  await expect.poll(() => dates(page, a2.id)).toEqual(['2027-03-18', '2027-03-19']);
  await expect(page.getByRole('button', { name: 'Repousser les suivantes' })).toHaveCount(0);

  // 3. Un seul « Annuler » remet le geste et la suivante.
  await undo(page).click();
  await expect(announce(page)).toContainText('Changement annulé.');
  await expect.poll(() => dates(page, a1.id)).toEqual(['2027-03-08', '2027-03-12']);
  expect(await dates(page, a2.id)).toEqual(['2027-03-15', '2027-03-16']);
  await expect(chip(page, '2027-03-12', 'A-1')).toBeVisible();

  // 4. Clavier : Alt + → sur le vendredi 12 → samedi 13 (permis, la phrase le dit) ; le focus suit la pastille.
  await chip(page, '2027-03-12', 'A-1').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce(page)).toContainText('A-1 déplacé au 13/03/2027.');
  await expect(announce(page)).toContainText('Le 13/03/2027 n’est pas un jour de travail (');
  await expect(chip(page, '2027-03-13', 'A-1')).toBeFocused();
  expect(await dates(page, a1.id)).toEqual(['2027-03-08', '2027-03-13']);
  // « Annuler » au clavier.
  await undo(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => dates(page, a1.id)).toEqual(['2027-03-08', '2027-03-12']);
  // Alt + ↓ : une semaine (vendredi 19) ; début gardé à cinq jours de travail (lundi 15).
  await chip(page, '2027-03-12', 'A-1').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(chip(page, '2027-03-19', 'A-1')).toBeFocused();
  expect(await dates(page, a1.id)).toEqual(['2027-03-15', '2027-03-19']);
  await page.getByTestId('calendar-move').scrollIntoViewIfNeeded();
  await shot(page, 'bao26-08-calendrier-clavier');
  await checkOtherViews(page);
  await app.close();

  // 5. Relance : la date est gardée, dans le calendrier, la Liste et le Planning.
  ({ app, page } = await launch(s));
  await openCalendar(page);
  await expect(chip(page, '2027-03-19', 'A-1')).toBeVisible();
  await checkOtherViews(page);

  // 6. Projet clos : ni glisser ni raccourci, une phrase ; aucune date écrite.
  const closing = (await api<{ id: string; rev: number }[]>(page, 'projects.list', {})).find((p) => p.id === project.id)!;
  await api(page, 'projects.close', { id: project.id, rev: closing.rev, kind: 'approved', comment: 'Terminé' });
  await openCalendar(page, true);
  const readonly = 'Ce projet n’est pas modifiable : les dates ne se changent pas ici.';
  await expect(page.getByTestId('calendar-move')).toContainText(readonly);
  await expect(chip(page, '2027-03-19', 'A-1')).toHaveAttribute('draggable', 'false');
  await expect(chip(page, '2027-03-19', 'A-1')).not.toHaveAttribute('aria-keyshortcuts', /.+/);
  expect(await drag(page, '2027-03-19', 'A-1', '2027-03-24')).toBe(false);
  await chip(page, '2027-03-19', 'A-1').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce(page)).toHaveText(readonly);
  await expect(undo(page)).toHaveCount(0);
  expect(await dates(page, a1.id)).toEqual(['2027-03-15', '2027-03-19']);
  await app.close();
});
