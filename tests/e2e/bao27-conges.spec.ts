/**
 * BAO-27 sur l'application assemblée (D-259, « Sans motif, sur un poste ») — trois comptes sur un même poste, avec relance. Marie demande une
 * absence (dates, aucun motif) ; Paul (Administrateur) voit la demande en attente, la valide au clavier, l'absence est inscrite dans la foulée ;
 * après relance, Marie lit « validée par Paul … et inscrite » et l'absence est dans ses jours ; un troisième compte, qui lit tout l'espace, ne
 * voit que les dates de l'absence, comme aujourd'hui, et rien de la demande. Seconde demande validée par le responsable (N+1), qui n'écrit pas
 * les jours d'autrui : Marie l'inscrit elle-même. L'écran dit « Cette demande reste sur ce poste » et que la validation n'est pas exigée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, passerEnEquipe, sandbox, shot } from './app';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
type Res = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
const bridgeTry = (page: Page, method: string, params?: unknown): Promise<Res> =>
  page.evaluate(([m, p]) => (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<Res> } }).projectOs.invoke(m as string, p), [method, params] as const);
async function bridgeCall<T>(page: Page, method: string, params?: unknown): Promise<T> {
  const r = await bridgeTry(page, method, params);
  if (!r.ok) throw new Error(`${method} → ${r.error!.code} : ${r.error!.message}`);
  return r.data as T;
}
const open = async (page: Page) => {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await nav(page).getByRole('button', { name: 'Mes jours de travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mes jours de travail', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Demander une absence et la faire valider', exact: true })).toBeVisible();
};
const as = async (page: Page, accountId: string) => {
  await bridgeCall(page, 'access.selectAccount', { accountId });
  await open(page);
};
interface Leave { id: string; rev: number; from: string; status: string; recorded: boolean; accountName: string }
const WS = { kind: 'workspace' };

test('trois comptes sur un poste : demander, valider et inscrire, relancer ; un tiers ne voit rien de la demande ; le responsable valide, la personne inscrit', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await nav(page).getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  const marie = await bridgeCall<{ id: string; rev: number }>(page, 'access.createAccount', { name: 'Marie' });
  const paul = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Paul' });
  const remi = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Rémi' });
  const zoe = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Zoé' });
  const admin = await bridgeCall<{ id: string }>(page, 'access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: WS }] });
  const reader = await bridgeCall<{ id: string }>(page, 'access.createRole', { name: 'Lit tout', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
  await bridgeCall(page, 'access.assign', { accountId: paul.id, roleId: admin.id, scope: WS });
  await bridgeCall(page, 'access.assign', { accountId: zoe.id, roleId: reader.id, scope: WS });
  await bridgeCall(page, 'access.updateAccount', { id: marie.id, rev: marie.rev, managerId: remi.id });

  // Marie demande : deux dates, une partie de journée, rien d'autre.
  await as(page, marie.id);
  const section = page.getByTestId('leave-requests');
  await expect(page.getByTestId('leave-station')).toContainText('Cette demande reste sur ce poste');
  await expect(page.getByTestId('leave-optional')).toContainText('La validation est une aide ; elle n’est pas exigée');
  await expect(section.locator('textarea, input[type="text"]')).toHaveCount(0);
  await expect(page.getByTestId('leave-to-decide')).toHaveCount(0);
  // Une demande sans date est dite avant tout appel.
  await section.getByRole('button', { name: 'Demander', exact: true }).click();
  await expect(page.getByTestId('leave-problem')).toContainText('Indiquez le premier jour');
  await page.getByLabel('Demande d’absence : premier jour').fill('2031-03-10');
  await page.getByLabel('Demande d’absence : dernier jour').fill('2031-03-14');
  await section.getByRole('button', { name: 'Demander', exact: true }).click();
  await expect(page.getByTestId('leave-message')).toContainText('Demande enregistrée sur ce poste');
  await expect(page.getByTestId('leave-mine').getByTestId('leave-row')).toHaveText(/du 10 mars 2031 au 14 mars 2031 : en attente de validation/);
  await page.getByTestId('leave-requests').scrollIntoViewIfNeeded();
  await shot(page, 'bao27-01-demande-en-attente', { hideNotifications: true });
  // Rien n'a changé dans ses jours ni dans les calculs.
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveCount(0);
  expect((await bridgeCall<{ people: unknown[] }>(page, 'workcal.get')).people).toEqual([]);

  // Paul (Administrateur) : une demande en attente ; il valide au clavier ; l'absence est inscrite dans la foulée.
  await as(page, paul.id);
  await expect(page.getByTestId('leave-pending-count')).toHaveText('1 demande en attente.');
  const row = page.getByTestId('leave-to-decide').getByTestId('leave-row');
  await expect(row).toHaveText(/Marie — du 10 mars 2031 au 14 mars 2031 : en attente de validation/);
  await page.getByTestId('leave-requests').scrollIntoViewIfNeeded();
  await shot(page, 'bao27-02-a-valider', { hideNotifications: true });
  const approve = page.getByRole('button', { name: 'Valider : Marie, du 10 mars 2031 au 14 mars 2031' });
  await approve.focus();
  await expect(approve).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('leave-message')).toContainText('Demande validée et absence inscrite');
  await expect(row).toHaveAttribute('data-stage', 'recorded');
  await expect(row).toContainText('validée par Paul');
  await expect(page.getByTestId('leave-pending-count')).toHaveText('Aucune demande en attente.');
  const afterApprove = await bridgeCall<{ people: { account: string | null; off: { from: string; to: string; part: string }[] }[] }>(page, 'workcal.get');
  expect(afterApprove.people.find((p) => p.account === marie.id)?.off).toEqual([{ from: '2031-03-10', to: '2031-03-14', part: 'day' }]);

  // Relance de l'application : tout est gardé sur ce poste.
  await app.close();
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1280, height: 900 });
  await as(page, marie.id);
  const mine = page.getByTestId('leave-mine').getByTestId('leave-row');
  await expect(mine).toHaveText(/du 10 mars 2031 au 14 mars 2031 : validée par Paul le .* et inscrite/);
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveValue('2031-03-10');
  await expect(page.getByLabel('Jours non travaillés : fin 1')).toHaveValue('2031-03-14');
  await page.getByTestId('leave-requests').scrollIntoViewIfNeeded();
  await shot(page, 'bao27-03-validee-et-inscrite', { hideNotifications: true });

  // Zoé lit tout l'espace : les dates de l'absence, comme aujourd'hui ; rien de la demande, ni à l'écran ni par l'API.
  await as(page, zoe.id);
  const zoeSection = page.getByTestId('leave-requests');
  await expect(zoeSection).toContainText('Aucune demande.');
  await expect(zoeSection).not.toContainText('Marie');
  await expect(zoeSection).not.toContainText('2031');
  await expect(page.getByTestId('leave-to-decide')).toHaveCount(0);
  const zoeState = await bridgeCall<{ people: { name: string; off: { from: string }[] }[] }>(page, 'workcal.get');
  expect(zoeState.people.find((p) => p.name === 'Marie')?.off.map((o) => o.from)).toEqual(['2031-03-10']);
  expect(JSON.stringify(zoeState)).not.toMatch(/approved|pending|leave/);
  expect((await bridgeCall<{ requests: unknown[] }>(page, 'workcal.leaves')).requests).toEqual([]);

  // Seconde demande de Marie (un matin) ; Zoé ne peut pas la décider ; Rémi, son responsable, la valide mais n'inscrit pas.
  await as(page, marie.id);
  await page.getByLabel('Demande d’absence : premier jour').fill('2031-04-07');
  await page.getByLabel('Demande d’absence : partie de journée').selectOption({ label: 'Matin' });
  await page.getByTestId('leave-requests').getByRole('button', { name: 'Demander', exact: true }).click();
  await expect(page.getByTestId('leave-mine').getByTestId('leave-row')).toHaveCount(2);
  const second = (await bridgeCall<{ requests: Leave[] }>(page, 'workcal.leaves')).requests.find((r) => r.from === '2031-04-07')!;
  await as(page, zoe.id);
  const denied = await bridgeTry(page, 'workcal.leaveDecide', { id: second.id, rev: second.rev, decision: 'approve' });
  expect(denied.error?.code).toBe('FORBIDDEN');
  expect(denied.error?.message).not.toMatch(/Marie|2031/);
  await as(page, remi.id);
  await expect(page.getByTestId('leave-pending-count')).toHaveText('1 demande en attente.');
  await page.getByRole('button', { name: 'Valider : Marie, le 7 avril 2031 (matin)' }).click();
  await expect(page.getByTestId('leave-message')).toContainText('La personne inscrit maintenant l’absence dans ses jours');
  await expect(page.getByRole('button', { name: /Inscrire dans ses jours/ })).toHaveCount(0);
  const stillOne = await bridgeCall<{ people: unknown[] }>(page, 'workcal.get');
  expect(JSON.stringify(stillOne)).not.toContain('2031-04-07');

  // Marie : « validée par Rémi — à inscrire », elle l'inscrit elle-même ; son absence d'avant reste.
  await as(page, marie.id);
  const toRecord = page.getByTestId('leave-mine').locator('[data-stage="to-record"]');
  await expect(toRecord).toContainText('validée par Rémi');
  await expect(toRecord).toContainText('à inscrire dans mes jours');
  await page.getByTestId('leave-requests').scrollIntoViewIfNeeded();
  await shot(page, 'bao27-04-a-inscrire', { hideNotifications: true });
  await toRecord.getByRole('button', { name: /Inscrire dans mes jours/ }).click();
  await expect(page.getByTestId('leave-message')).toContainText('Absence inscrite dans les jours');
  await expect(page.getByTestId('leave-mine').locator('[data-stage="recorded"]')).toHaveCount(2);
  const final = await bridgeCall<{ people: { account: string | null; off: { from: string; part: string }[] }[] }>(page, 'workcal.get');
  expect(final.people.find((p) => p.account === marie.id)?.off.map((o) => [o.from, o.part])).toEqual([['2031-03-10', 'day'], ['2031-04-07', 'am']]);

  // Troisième demande : Marie la retire ; elle reste gardée, marquée « retirée ».
  await page.getByLabel('Demande d’absence : premier jour').fill('2031-05-05');
  await page.getByTestId('leave-requests').getByRole('button', { name: 'Demander', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer la demande : le 5 mai 2031' }).click();
  await expect(page.getByTestId('leave-message')).toContainText('Demande retirée');
  await expect(page.getByTestId('leave-mine').locator('[data-stage="withdrawn"]')).toHaveText(/le 5 mai 2031 : retirée/);

  // Le Journal lu par l'Administrateur ne dit rien des demandes ; aucun refus inscrit par l'écran (aucune lecture « pour voir »).
  await bridgeCall(page, 'access.selectAccount', { accountId: paul.id });
  const events = await bridgeCall<{ action: string; entityKind: string; data: unknown }[]>(page, 'history.list', { limit: 1000 });
  expect(JSON.stringify(events)).not.toMatch(/leave|2031-05-05|demande d.absence/i);
  await app.close();
});
