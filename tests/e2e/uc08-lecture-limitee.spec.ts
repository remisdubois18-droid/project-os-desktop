/**
 * Fiche `uc08-visibilite`, tranche T0 (UC-08, UC-36 « aucun échec silencieux ») — poste qui détient le projet, espace
 * d'équipe. Cinq comptes qui ne lisent pas tout le projet Alpha : Tia (le type « action »), Oto (un seul objet), Carla
 * (les actions dont elle est responsable, règle « @moi », sans « Lister les projets »), Gil (invité à la réunion, aucun
 * rôle), Mia (le type « réunion »).
 *
 * Avant T0 : la page du projet ouverte reste sur « Chargement… » sans fin (lecture de base abstenue), et la liste des
 * projets refusée s'affiche en refus brut. Attendu : un message qui explique, choisi par l'aperçu des droits
 * (`projects.get` : « partie » ou « non »), un lien vers « Membres et rôles », et pour la liste refusée un message
 * expliqué avec « Détails » (message du noyau). Relance : revenu au compte propriétaire, la page et la liste se
 * rechargent normalement.
 *
 * Garde : T0 n'ajoute aucun appel contrôlé. Les seuls refus inscrits pendant le parcours portent sur `projects.list`
 * (limite assumée de la fiche : Carla et Gil ont encore un refus inscrit à l'ouverture de « Projets »).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletsProjet } from './helpers/onglets-projet';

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

const READ = { kind: 'nature', nature: 'read' } as const;
const PARTIAL = 'Votre compte ne lit qu’une partie de ce projet. La vue partielle n’est pas encore disponible sur ce poste.';
const NONE = 'Votre compte ne lit pas ce projet.';

test('lecture limitée sur le poste détenteur : message au lieu d’un chargement sans fin ou d’un refus brut', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Équipe');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    const navigation = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    // Préparation sur l'Aide : aucun chargement d'écran ne court pendant les écritures de l'essai.
    await navigation.getByRole('button', { name: 'Aide', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

    // Données fictives : Alpha, deux actions (une pour Carla), une décision, une réunion.
    const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
    const a1 = await api<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Carla', fields: { responsable: 'Carla' } });
    await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Dan', fields: { responsable: 'Dan' } });
    await api(page, 'items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision secrète' });
    const copil = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: alpha.id, typeKey: 'reunion', title: 'Copil', date: '2099-01-15' });
    const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
    await sansCodeSurCePoste(page);
    const member = async (name: string, permissions: unknown[] | null) => {
      await api(page, 'access.selectAccount', { accountId: owner.id });
      const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
      if (permissions) {
        const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
        await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      }
      return acc;
    };
    const tia = await member('Tia', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }]);
    const oto = await member('Oto', [{ grant: READ, scope: { kind: 'object', objectId: a1.id } }]);
    const carla = await member('Carla', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    const gil = await member('Gil', null);
    const mia = await member('Mia', [{ grant: READ, scope: { kind: 'type', typeKey: 'reunion' } }]);
    await api(page, 'access.selectAccount', { accountId: owner.id });
    await api(page, 'meetings.addParticipant', { meetingId: copil.meeting.id, accountId: gil.id });
    const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
    const fromSeq = before[0]?.seq ?? 0;

    // Le propriétaire ouvre Alpha ; la page reste montée pendant les changements de compte (relecture sous le compte choisi).
    await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
    await expect(page.getByRole('heading', { name: /Alpha/ })).toBeVisible();
    const cases: { name: string; id: string; text: string; listRefused: boolean }[] = [
      { name: 'Tia', id: tia.id, text: PARTIAL, listRefused: false },
      { name: 'Oto', id: oto.id, text: PARTIAL, listRefused: false },
      { name: 'Carla', id: carla.id, text: PARTIAL, listRefused: false },
      { name: 'Gil', id: gil.id, text: NONE, listRefused: false },
      { name: 'Mia', id: mia.id, text: PARTIAL, listRefused: false },
    ];
    const notice = page.getByTestId('partial-read-notice');
    for (const c of cases) {
      await api(page, 'access.selectAccount', { accountId: c.id });
      await expect(page.getByTestId('current-account')).toContainText(c.name);
      await expect(notice, `message de ${c.name}`).toContainText(c.text);
      await expect(notice.getByRole('button', { name: 'Ouvrir « Membres et rôles »' })).toBeVisible();
      // Aucun « Chargement… » qui dure : trois secondes après, la page ne charge toujours rien.
      await page.waitForTimeout(3000);
      await expect(page.locator('.page .spinner'), `chargement sans fin pour ${c.name}`).toHaveCount(0);
      await expect(notice).toContainText(c.text);
      if (c.name === 'Tia') await shot(page, 'uc08-lecture-limitee-projet');
    }

    // Depuis P1a (RC-16), « Lister les projets » est permise à tout compte actif : plus de refus de liste (le message expliqué
    // `list-refused-notice` reste couvert par ses essais d'unité), jamais de refus brut ni de chargement sans fin ; la liste de
    // Gil, qui ne lit rien d'Alpha, ne montre pas Alpha.
    for (const c of cases) {
      await api(page, 'access.selectAccount', { accountId: c.id });
      await expect(page.getByTestId('current-account')).toContainText(c.name);
      for (const [entry, heading] of [
        ['Projets', 'Projets'],
        ['Mon travail', 'Mon travail'],
        ['Réunions', 'Réunions'],
      ] as const) {
        await navigation.getByRole('button', { name: entry, exact: true }).click();
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        const refused = page.getByTestId('list-refused-notice');
        if (c.listRefused) {
          await expect(refused, `${entry}, ${c.name}`).toContainText('Votre compte ne peut pas lister les projets de cet espace.');
          await expect(refused.locator('summary')).toHaveText('Détails');
          await expect(page.locator('.page [role="alert"]'), `refus brut, ${entry}, ${c.name}`).toHaveCount(0);
          if (c.name === 'Gil' && entry === 'Projets') await shot(page, 'uc08-lecture-limitee-liste');
        } else {
          await page.waitForTimeout(300);
          await expect(refused, `${entry}, ${c.name}`).toHaveCount(0);
          if (c.name === 'Gil' && entry === 'Projets') await expect(page.locator('.project-card', { hasText: 'Alpha' }), 'Alpha dans la liste de Gil').toHaveCount(0);
          await expect(page.locator('.page [role="alert"]'), `erreur, ${entry}, ${c.name}`).toHaveCount(0);
        }
        await expect(page.locator('.page .spinner')).toHaveCount(0);
      }
    }

    // Relance : revenu au compte propriétaire, la liste et la page du projet se rechargent normalement.
    await api(page, 'access.selectAccount', { accountId: owner.id });
    await expect(page.getByTestId('current-account')).toContainText('Camille Test');
    await expect(page.getByTestId('list-refused-notice')).toHaveCount(0);
    await navigation.getByRole('button', { name: 'Projets', exact: true }).click();
    await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
    await page.locator('.project-card', { hasText: 'Alpha' }).click();
    await expect.poll(async () => (await ongletsProjet(page)).length).toBeGreaterThan(0);
    await expect(notice).toHaveCount(0);

    // Aucun appel contrôlé ajouté : aucun refus n'est inscrit pendant le parcours (« Lister les projets » n'est plus refusée).
    const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
    const denied = [...new Set(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId))];
    expect(denied).toEqual([]);
  } finally {
    await app.close();
  }
});
