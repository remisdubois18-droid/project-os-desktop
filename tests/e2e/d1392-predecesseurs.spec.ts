/**
 * D-1392 (UC-16), dans l'application construite, au clavier réel : la colonne « Prédécesseurs » du tableau du Gantt. Lire, taper, se tromper, fermer une boucle,
 * tout annuler d'un Ctrl + Z, garder un lien non montré, et rester dans une variante. Dates fixes lointaines.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

test('taper les prédécesseurs dans le tableau du Gantt', async () => {
  test.setTimeout(240_000);
  const { app, page } = await (async () => {
    const s = sandbox();
    const started = await launch(s);
    await applyHostedDisplay(started.app);
    await started.page.getByLabel('Nom de l’Espace de travail').fill('Liens');
    await started.page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Liens'));
    return started;
  })();
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = async (title: string, fields: Record<string, string>) => (await api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields }));
  const a = await mk('Recenser les besoins', { debut: '2031-10-13', echeance: '2031-10-17' });
  const b = await mk('Rédiger le cahier', { debut: '2031-10-20', echeance: '2031-10-31' });
  const c = await mk('Consulter les fournisseurs', { debut: '2031-11-03', echeance: '2031-11-14' });
  const d = await mk('Préparer la salle', { debut: '2031-11-03', echeance: '2031-11-05' });
  const undated = await mk('Choisir la couleur', {});
  await api(page, 'links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: c.id, toId: b.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
  await api(page, 'links.create', { projectId, fromId: c.id, toId: undated.id, kind: 'depends_on' });
  const number = (i: { ref: string }) => i.ref.split('-').at(-1)!;
  const named = new Map([a, b, c, d, undated].map((i) => [i.id, i.ref]));
  const linksOf = async (i: { id: string }) =>
    (await api<{ kind: string; fromId: string; toId: string; dependencyType?: string; lagDays?: number }[]>(page, 'links.list', { projectId }))
      .filter((l) => l.kind === 'depends_on' && l.fromId === i.id)
      .map((l) => `${named.get(l.toId)} ${l.dependencyType ?? 'fs'} ${l.lagDays ?? 0}`)
      .sort();
  const datesOf = async (i: { id: string }) => {
    const { fields } = (await api<{ id: string; fields: Record<string, string> }[]>(page, 'items.list', { projectId })).find((x) => x.id === i.id)!;
    return `${fields.debut!.slice(5)} ${fields.echeance!.slice(5)}`;
  };

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radio', { name: 'Gantt' }).check();
  // Facultative : la colonne n'est pas là tant qu'on ne la choisit pas.
  await expect(page.locator('.plan-table').getByRole('columnheader', { name: 'Prédécesseurs' })).toHaveCount(0);
  await page.getByTestId('plan-columns-open').click();
  const dialog = page.getByRole('dialog', { name: 'Colonnes du planning' });
  await dialog.locator('[data-column="preds"]').check();
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.locator('.plan-table').getByRole('columnheader', { name: /Prédécesseurs/ })).toBeVisible();

  const said = page.getByTestId('gantt-announce');
  const row = (i: { id: string }) => page.locator(`.plan-table tr[data-plan-row="${i.id}"]`);
  const cell = (i: { id: string }) => row(i).getByRole('button', { name: /^Prédécesseurs/ });
  const field = (i: { id: string }) => row(i).getByRole('textbox', { name: /^Prédécesseurs/ });
  const type = async (i: { id: string }, text: string) => {
    await cell(i).click();
    await field(i).fill(text);
    await field(i).press('Enter');
  };
  // Les liens d'avant se lisent comme ils se tapent, et celui d'une tâche sans dates aussi.
  await expect(cell(b)).toHaveText(a.ref);
  await expect(cell(c)).toHaveText(`${b.ref}DD+2 ; ${undated.ref} (sans dates)`);
  await shot(page, 'd1392-lire');

  // Une faute, puis une boucle : rien n'est écrit, la saisie reste.
  await type(a, `${number(d)};99FD`);
  await expect(said).toContainText('« 99FD » : aucune tâche 99 dans ce projet.');
  await expect(field(a)).toHaveValue(`${number(d)};99FD`);
  await shot(page, 'd1392-faute');
  await field(a).fill(number(c));
  await field(a).press('Enter');
  await expect(said).toContainText(`${c.ref} attend déjà ${a.ref}, directement ou non. Ce lien formerait une boucle.`);
  await field(a).press('Escape');
  await expect(cell(a)).toBeFocused();
  expect([await linksOf(a), await linksOf(b)]).toEqual([[], [`${a.ref} fs 0`]]);

  // Un lien changé et un ajouté d'une seule saisie : la tâche est repoussée ; un seul Ctrl + Z rend tout.
  const wasC = await linksOf(c);
  await type(c, `${number(b)}FF+1;${number(d)}fs+3`);
  await expect(said).toContainText(`${c.ref} attend ${b.ref}FF+1 ; ${d.ref}FD+3.`);
  await expect(cell(c)).toHaveText(`${b.ref}FF+1;${d.ref}FD+3 ; ${undated.ref} (sans dates)`);
  expect(await linksOf(c)).toEqual([`${b.ref} ff 1`, `${d.ref} fs 3`, `${undated.ref} fs 0`].sort());
  // La salle finit le 5, trois jours d'attente (6, 7, 10), le 11 est férié : le 12. Neuf jours de travail gardés : fin le 24.
  expect(await datesOf(c)).toBe('11-12 11-24');
  await shot(page, 'd1392-ecrit');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => [await linksOf(c), await datesOf(c)]).toEqual([wasC, '11-03 11-14']);
  await expect(cell(c)).toHaveText(`${b.ref}DD+2 ; ${undated.ref} (sans dates)`);
  await expect(page.getByTestId('gantt-undo')).toHaveCount(0);

  // Vider retire ce que la case montre, pas le lien de la tâche sans dates.
  await type(c, '');
  await expect(said).toContainText(`${undated.ref} (sans dates)`);
  expect(await linksOf(c)).toEqual([`${undated.ref} fs 0`]);
  await page.getByTestId('gantt-undo').click();
  await expect.poll(() => linksOf(c)).toEqual(wasC);

  // Dans une variante, la saisie ne touche pas le projet.
  await page.getByTestId('plan-variants').click();
  await page.getByTestId('plan-variant-new').click();
  await page.getByLabel('Nom de la variante').fill('Salle d’abord');
  await page.getByTestId('variant-name-save').click();
  await expect(page.getByTestId('variant-summary')).toHaveText('Aucun changement pour l’instant.');
  await type(c, `${number(b)}DD+2;${number(d)}FD+3`);
  await expect(page.getByTestId('variant-summary')).toContainText('changement');
  await expect(page.getByTestId('variant-summary')).not.toContainText('Aucun');
  await expect(cell(c)).toContainText(`${d.ref}FD+3`);
  await shot(page, 'd1392-variante');
  expect([await linksOf(c), await datesOf(c)]).toEqual([wasC, '11-03 11-14']);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('variant-summary')).toHaveText('Aucun changement pour l’instant.');
  expect(await linksOf(c)).toEqual(wasC);
  await app.close();
});
