/**
 * MC26-COORD-1 (coordination) : la barre latérale relit la liste des projets au changement de compte, sans rechargement
 * de la fenêtre. Avant : le compte choisi voyait encore les projets du compte précédent (nom d'un projet qu'il ne lit
 * pas) jusqu'au rechargement ; après « Quitter ce compte », la liste précédente restait (MC26-COORD-12). Application
 * Electron réelle, mode équipe.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inv = (page: Page, method: string, params?: unknown): Promise<any> =>
  page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as string, p);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data;
    },
    [method, params] as const,
  );

async function useAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

test('barre latérale : projets du compte choisi, relus au changement de compte sans rechargement', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const sidebar = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await expect(sidebar).toBeVisible();

  const alpha = await inv(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await inv(page, 'projects.create', { name: 'Bêta confidentiel', methodKey: 'builtin.simple' });
  await inv(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await inv(page, 'access.createAccount', { name: 'Lou' });
  const rw = await inv(page, 'access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await inv(page, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha.id } });

  // Propriétaire : les deux projets dans la barre latérale.
  await nav(page, 'Projets');
  await expect(sidebar).toContainText('Alpha');
  await expect(sidebar).toContainText('Bêta confidentiel');

  // Lou (droits sur Alpha seulement) : Bêta disparaît de la barre latérale, sans rechargement de la fenêtre.
  await useAccount(page, 'Lou');
  await expect(sidebar).toContainText('Alpha');
  await expect(sidebar).not.toContainText('Bêta confidentiel');

  // Retour au propriétaire : Bêta revient.
  await useAccount(page, 'Camille Test');
  await expect(sidebar).toContainText('Bêta confidentiel');

  // Compte quitté (aucun compte choisi, lecture des projets refusée) : plus rien de la liste précédente (MC26-COORD-12).
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await expect(sidebar).not.toContainText('Bêta confidentiel');
  await expect(sidebar).not.toContainText('Alpha');
  await app.close();
});
