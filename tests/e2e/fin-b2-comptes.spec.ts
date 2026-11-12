/**
 * FIN-B2 (D-214) — UC-36, périmètre réduit du recadrage du 2026-10-25 (RC-4, RC-16), joué dans l'application assemblée :
 * (1) un chef de projet modifie ses projets et n'en voit pas d'autres ; (2) il donne à un autre chef de projet la Lecture
 * (le lecteur n'écrit **rien**, refus au serveur et pas seulement un bouton absent) puis la Modification ; (3) un compte
 * « Lit tout l'espace » (PMO ou DSI) lit tout et ne modifie rien ; un compte désactivé ne peut plus être pris et ne
 * donne plus aucun droit ; chaque état survit à la relance. La grille complète des droits n'est pas jouée ici (en pause).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, passerEnEquipe, creerCompte } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

interface Reply<T> { ok: boolean; data?: T; code?: string; message?: string }
/** Appel brut : rend la réponse (réussite ou refus) sans lever, pour constater les refus du serveur. */
async function call<T>(page: Page, method: string, params: unknown): Promise<Reply<T>> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true, data: r.data } : { ok: false, code: String(r.error.code), message: r.error.message };
    },
    [method, params] as const,
  ) as Promise<Reply<T>>;
}
async function ok<T>(page: Page, method: string, params: unknown): Promise<T> {
  const r = await call<T>(page, method, params);
  if (!r.ok) throw new Error(`${method} : ${r.message}`);
  return r.data as T;
}
async function refused(page: Page, method: string, params: unknown): Promise<string> {
  const r = await call(page, method, params);
  expect(r.ok, `${method} aurait dû être refusé`).toBe(false);
  return r.code ?? '';
}

async function createProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}
async function useAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}
async function projectId(page: Page, name: string): Promise<string> {
  const list = await ok<{ id: string; name: string }[]>(page, 'projects.list', {});
  const p = list.find((x) => x.name === name);
  if (!p) throw new Error(`projet « ${name} » absent de la liste`);
  return p.id;
}
const names = async (page: Page): Promise<string[]> => (await ok<{ name: string }[]>(page, 'projects.list', {})).map((p) => p.name).sort();

test('UC-36 réduit : chef de projet, relais en Lecture puis Modification, PMO qui lit tout sans rien modifier, compte désactivé, relance', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Direction de projets');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Direction'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  await page.getByRole('tab', { name: 'Comptes' }).click();
  for (const n of ['Nina', 'Max', 'Pia']) {
    await creerCompte(page, n);
    await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(n);
  }
  // Le PMO ou la DSI : « lit tout l'espace » donné par l'administratrice (jamais de rôle d'écriture).
  await page.getByLabel('Pia lit tout l’espace').click();
  await expect(page.getByLabel('Pia lit tout l’espace')).toBeChecked();
  // Identifiants relevés une fois par l'administratrice (un chef de projet ne liste pas les comptes).
  const ids: Record<string, string> = {};
  for (const a of await ok<{ id: string; name: string }[]>(page, 'access.accounts', {})) ids[a.name] = a.id;

  // (1) Chaque chef de projet crée et modifie ses projets ; il ne voit pas ceux des autres.
  await useAccount(page, 'Nina');
  await createProject(page, 'Projet de Nina');
  const ninaProject = await projectId(page, 'Projet de Nina');
  const mine = await ok<{ id: string; rev: number }>(page, 'items.create', { projectId: ninaProject, typeKey: 'action', title: 'Action de Nina' });
  await useAccount(page, 'Max');
  await createProject(page, 'Projet de Max');
  const maxProject = await projectId(page, 'Projet de Max');
  expect(await names(page)).toEqual(['Projet de Max']);
  // Sans relais, Max ne lit ni ne modifie rien chez Nina : refus du serveur.
  expect(await refused(page, 'items.list', { projectId: ninaProject })).toBe('FORBIDDEN');
  expect(await refused(page, 'items.create', { projectId: ninaProject, typeKey: 'action', title: 'Intrusion' })).toBe('FORBIDDEN');
  expect(await refused(page, 'items.update', { id: mine.id, rev: 1, title: 'Intrusion' })).toBeTruthy();
  await shot(page, 'fin-b2-comptes-01-max');

  // (2) Relais : Nina donne la Lecture à Max (absence de Nina) puis la Modification.
  await useAccount(page, 'Nina');
  await ok(page, 'access.shareProject', { projectId: ninaProject, accountId: ids['Max']!, level: 'read' });
  await useAccount(page, 'Max');
  expect(await names(page)).toEqual(['Projet de Max', 'Projet de Nina']);
  const seen = await ok<{ title: string }[]>(page, 'items.list', { projectId: ninaProject });
  expect(seen.map((i) => i.title)).toEqual(['Action de Nina']);
  // Lecture seule : aucune écriture ne passe, le contenu de Nina est intact.
  expect(await refused(page, 'items.create', { projectId: ninaProject, typeKey: 'action', title: 'Relais en lecture' })).toBe('FORBIDDEN');
  expect(await refused(page, 'items.update', { id: mine.id, rev: mine.rev, title: 'Changé en lecture' })).toBeTruthy();
  expect(await refused(page, 'access.shareProject', { projectId: ninaProject, accountId: ids['Pia']!, level: 'write' })).toBeTruthy();
  expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: ninaProject })).map((i) => i.title)).toEqual(['Action de Nina']);
  await useAccount(page, 'Nina');
  await ok(page, 'access.shareProject', { projectId: ninaProject, accountId: ids['Max']!, level: 'write' });
  await useAccount(page, 'Max');
  const relay = await ok<{ id: string; title: string }>(page, 'items.create', { projectId: ninaProject, typeKey: 'action', title: 'Fait par Max pendant l’absence' });
  expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: ninaProject })).map((i) => i.title).sort()).toEqual(['Action de Nina', 'Fait par Max pendant l’absence']);
  // Le relais ne donne pas la gestion des accès ni la propriété.
  expect(await refused(page, 'access.shareProject', { projectId: ninaProject, accountId: ids['Pia']!, level: 'write' })).toBeTruthy();
  await shot(page, 'fin-b2-comptes-02-relais');

  // (3) Le PMO lit tout et ne modifie rien.
  await useAccount(page, 'Pia');
  expect(await names(page)).toEqual(['Projet de Max', 'Projet de Nina']);
  for (const p of [ninaProject, maxProject]) {
    expect((await ok<unknown[]>(page, 'items.list', { projectId: p })).length).toBeGreaterThanOrEqual(0);
    expect(await refused(page, 'items.create', { projectId: p, typeKey: 'action', title: 'Écriture du PMO' })).toBe('FORBIDDEN');
  }
  expect(await refused(page, 'items.update', { id: relay.id, rev: 1, title: 'Écriture du PMO' })).toBeTruthy();
  expect(await refused(page, 'items.delete', { id: relay.id, rev: 1 })).toBeTruthy();
  expect(await refused(page, 'access.shareProject', { projectId: ninaProject, accountId: ids['Pia']!, level: 'write' })).toBeTruthy();
  expect(await refused(page, 'access.createAccount', { name: 'Intrus' })).toBeTruthy();
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await shot(page, 'fin-b2-comptes-03-pmo');

  // Compte désactivé : ne peut plus être pris, ne donne plus aucun droit ; la réactivation rend l'état.
  await useAccount(page, 'Camille Test');
  await nav(page, 'Membres et rôles');
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByRole('row', { name: /Max/ }).getByRole('button', { name: 'Désactiver' }).click();
  await expect(page.getByRole('row', { name: /Max/ }).getByRole('button', { name: 'Réactiver' })).toBeVisible();
  const maxId = ids['Max']!;
  expect(await refused(page, 'access.selectAccount', { accountId: maxId })).toBe('VALIDATION');
  const eff = await ok<unknown>(page, 'access.effective', { accountId: maxId, projectId: ninaProject });
  expect(JSON.stringify(eff)).toContain('Compte désactivé : toutes ses opérations sont refusées');
  await page.getByRole('row', { name: /Max/ }).getByRole('button', { name: 'Réactiver' }).click();
  await expect(page.getByRole('row', { name: /Max/ }).getByRole('button', { name: 'Désactiver' })).toBeVisible();
  await useAccount(page, 'Max');

  // Relance : comptes, relais et lecture complète conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await nav(page, 'Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Max');
  expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: await projectId(page, 'Projet de Nina') })).length).toBe(2);
  await useAccount(page, 'Pia');
  expect(await names(page)).toEqual(['Projet de Max', 'Projet de Nina']);
  expect(await refused(page, 'items.create', { projectId: ninaProject, typeKey: 'action', title: 'Après relance' })).toBe('FORBIDDEN');
  await app.close();
});
