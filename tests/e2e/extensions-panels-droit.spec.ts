/**
 * Chantier N — revue MC71-UB-7 (demande U-12, LIV-20261005-1430-N) : en espace d'équipe, un compte limité à un projet
 * ouvre l'écran « Projets » (panneaux d'extension de l'espace) puis l'écran de son projet (panneaux du projet) **sans**
 * qu'aucun refus `extensions.panels` ne soit inscrit au Journal : `ExtensionPanels` lit le droit sans trace
 * (`callIfAllowed`, `access.myPermissions`) avant l'appel ; Bob ne voit pas le panneau d'espace (cible espace).
 * Propriétaire (droit acquis, MC72-N-1) : l'écran affiche exactement ce que rend le service. Le panneau n'est rendu que
 * si l'accord `ui.panel` est en vigueur sur ce poste : en espace d'équipe, il faut le coffre du poste (EC-46, aucun
 * repli) ; dans un conteneur sans coffre, l'accord est inerte et le service ne rend rien. Le chemin « équipe + droit
 * acquis » de l'interface est éprouvé sans coffre par `tests/unit/extensions-panels-load.test.ts`.
 * Passage facultatif avec coffre (MC73-N-1), **hors de `npm run verify`** (à la demande seulement, commande dans la
 * fiche N, « Suites de la revue MC74 ») : sous un trousseau réel, `POS_P_COFFRE=1` lance l'application par
 * `launchAvecCoffre` (chantier Q, `tests/qualite/aides.ts`, lu seulement) et **exige** le panneau affiché au propriétaire
 * en équipe (1 panneau). Arrivée après « Créer l'espace » : attente du menu, indépendante de l'écran d'arrivée (U-15).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { launchAvecCoffre } from '../qualite/aides';
import { launch, sandbox, sansCodeSurCePoste } from './app';

/** Passage sous trousseau réel (voir l'en-tête) : coffre du poste disponible, panneau exigé en équipe. */
const withVault = process.env.POS_P_COFFRE === '1';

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

test('compte limité à un projet : écran Projets et écran du projet sans refus extensions.panels inscrit au Journal', async () => {
  // D-226 : là où la règle du produit désactive les extensions à code (REV-IA-5 a, SEC-6 ; Windows), l'extension du panneau
  // ne peut pas être installée : la précondition manque (refus vérifié par extensions-code.spec.ts et extensions-panel.spec.ts).
  const codeRefusal = codeExtensionsDisabledMessage(process.platform);
  test.skip(codeRefusal !== null, `Extensions à code désactivées sur ce système (REV-IA-5 a, SEC-6). ${codeRefusal ?? ''}`);
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'panneau.posext'), 'return 1;', { id: 'exemple.panneau', name: 'Panneau d’équipe', permissions: ['ui.panel'] });
  const { page, close } = withVault
    ? await launchAvecCoffre(s)
    : await launch(s).then(({ app, page }) => ({ page, close: () => app.close() }));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Écran d'arrivée laissé au choix du propriétaire (R-50 Q2, U-15) : on attend le menu, pas un écran donné.
  await expect(nav.getByRole('button', { name: 'Projets', exact: true })).toBeVisible();

  // Préparation par l'API (données fictives) : deux projets, un compte « Bob » responsable d'Alpha seulement.
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  // Extension de panneau (fictive, non signée) accordée pour l'espace : le propriétaire doit la voir en équipe.
  const i = await api<{ checksum: string }>(page, 'extensions.inspect', { path: ext });
  await api(page, 'extensions.install', { path: ext, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'ui.panel', scope: { kind: 'workspace' } }] });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable d’Alpha', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  // Propriétaire, en espace d'équipe, droit acquis (MC72-N-1) : l'écran affiche ce que rend le service, sans masquer.
  const panel = page.getByRole('article', { name: 'Panneau de l’extension exemple.panneau' });
  const inForce = (await api<{ grants: { permission: string; onThisStation: boolean }[] }>(page, 'extensions.get', { id: 'exemple.panneau' })).grants.some((g) => g.permission === 'ui.panel' && g.onThisStation);
  const served = await api<{ extensionId: string }[]>(page, 'extensions.panels', { placement: 'workspace' });
  expect(served.map((p) => p.extensionId)).toEqual(inForce ? ['exemple.panneau'] : []);
  // Avec coffre (MC73-N-1) : l'accord est en vigueur et le panneau doit être affiché au propriétaire en équipe.
  if (withVault) expect(served).toHaveLength(1);
  await nav.getByRole('button', { name: 'Journal', exact: true }).click();
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await expect(panel).toHaveCount(served.length);
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await expect(page.getByTestId('current-account')).toContainText('Bob');

  // Bob : écran Projets (panneaux de l'espace), puis l'écran d'Alpha (panneaux du projet), puis de nouveau Projets.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await expect(page.getByRole('heading', { name: 'Alpha' }).first()).toBeVisible();
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  // Refus témoin (MC72-N-2) : Bob appelle une méthode d'administration qui lui est refusée ; il est inscrit après les
  // requêtes des écrans ci-dessus, et on attend qu'il figure au Journal avant de chercher `extensions.panels`.
  await expect(api(page, 'access.roles')).rejects.toThrow();

  // Retour au compte propriétaire : aucun refus de `extensions.panels` inscrit depuis le choix de Bob.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const denials = async () =>
    (await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 }))
      .filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')
      .map((e) => e.entityId);
  await expect.poll(denials).toContain('access.roles');
  expect(await denials()).not.toContain('extensions.panels');
  // Le propriétaire garde l'appel et l'affichage de ce que rend le service.
  await nav.getByRole('button', { name: 'Journal', exact: true }).click();
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await expect(panel).toHaveCount(served.length);
  await close();
});
