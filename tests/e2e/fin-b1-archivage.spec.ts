/**
 * FIN-B1 — UC-22 : archiver un projet clôturé, le retrouver, le lire, le sortir des archives, avec relance de l'application.
 * Parcours réel par les écrans (aucune API de raccourci pour l'archivage lui-même).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function ouvrirProjet(page: Page, filtre: 'Actifs' | 'Clôturés' | 'Archivés', nom: string): Promise<void> {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: filtre, exact: true }).click();
  await page.locator('.project-card', { hasText: nom }).click();
  await ongletProjet(page, 'Fiche projet');
}

test('archivage du projet : archiver, retrouver, lire, relancer, sortir des archives', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Archives');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Archives'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Archives');

  // Projet simple (sans étapes), une action terminée, clôture par l'écran.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Migration messagerie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Basculer les boîtes');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Fiche projet');
  const closure = page.locator('.closure-panel');
  // Archiver n'est pas proposé tant que le projet est actif.
  await expect(closure.getByRole('button', { name: 'Archiver' })).toHaveCount(0);
  await closure.getByRole('button', { name: 'Clôturer le projet…' }).click();
  await dialog.getByLabel('Bilan de clôture').fill('Messagerie migrée.');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(closure.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Clôturé');

  // Archivage.
  await closure.getByRole('button', { name: 'Archiver' }).click();
  await expect(closure.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Archivé');
  await expect(closure.getByRole('button', { name: 'Rouvrir le projet…' })).toHaveCount(0);
  await expect(closure.getByRole('button', { name: 'Sortir des archives' })).toBeVisible();
  // Lecture seule : aucune création, mais l'action reste lisible.
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Basculer les boîtes');
  // Intégration g44 (revue) : la lecture seule tient au serveur, pas seulement à l'écran.
  const projets = await api<{ id: string; name: string }[]>(page, 'projects.list', { status: ['archived'] });
  const archive = projets.find((p) => p.name === 'Migration messagerie')!;
  await expect(api(page, 'items.create', { projectId: archive.id, typeKey: 'action', title: 'Écriture refusée' })).rejects.toThrow();

  // Retrouver : absent de « Actifs » et de « Clôturés », présent dans « Archivés ».
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Migration messagerie' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Migration messagerie' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archivés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Migration messagerie' })).toContainText('Archivé');

  // Relance : l'archivage persiste, le projet se relit.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Archivés', 'Migration messagerie');
  await expect(page.locator('.closure-panel .decision-history')).toContainText('Messagerie migrée.');
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' })).toBeVisible();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Basculer les boîtes');

  // Désarchiver : retour dans « Clôturés », réouverture à nouveau proposée, historique tracé.
  await ongletProjet(page, 'Fiche projet');
  await page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' }).click();
  await expect(page.locator('.closure-panel').getByRole('heading', { name: /Clôture du projet/ })).toContainText('Clôturé');
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Rouvrir le projet…' })).toBeVisible();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText(/archiv/i);
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Archivés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Migration messagerie' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Migration messagerie' })).toContainText('Clôturé');
  await app.close();
});

test('archivage et droits réduits : les comptes en Lecture et en Modification retrouvent et lisent le projet archivé sans pouvoir le sortir des archives ; l’administrateur le sort', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Archives et droits');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Archives et droits'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Projets', exact: true })).toBeVisible();
  const projet = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Ancien projet', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Dernière action' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const zoe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Zoé' });
  await api(page, 'access.shareProject', { projectId: projet.id, accountId: lou.id, level: 'read' });
  await api(page, 'access.shareProject', { projectId: projet.id, accountId: zoe.id, level: 'write' });
  const fresh = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
  const closed = await api<{ rev: number }>(page, 'projects.close', { id: projet.id, rev: fresh.project.rev, kind: 'approved', comment: 'Terminé.' });
  await api(page, 'projects.archive', { id: projet.id, rev: closed.rev });

  const retrouver = async () => {
    await page.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Archivés', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Ancien projet' }).click();
    await ongletProjet(page, 'Fiche projet');
  };

  // Lecture : retrouvé dans « Archivés », lisible, sans geste d'écriture ni sortie des archives.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await retrouver();
  const closure = page.locator('.closure-panel');
  await expect(closure.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Archivé');
  await expect(closure).toContainText('Vous n’avez pas le droit de sortir le projet des archives.');
  await expect(closure.getByRole('button', { name: 'Sortir des archives' })).toHaveCount(0);
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Dernière action');
  await expect(api(page, 'projects.unarchive', { id: projet.id, rev: closed.rev + 1 })).rejects.toThrow();

  // Modification (S3a-1b, perte décidée par la bascule) : sortir des archives est un geste sur le projet entier, qu'elle n'a plus.
  // L'écran le dit (note lue, bouton absent) et l'appel est refusé.
  await api(page, 'access.selectAccount', { accountId: zoe.id });
  await expect(page.getByTestId('current-account')).toContainText('Zoé');
  await retrouver();
  await expect(page.locator('.closure-panel').getByRole('heading', { name: /Clôture du projet/ })).toContainText('Archivé');
  await expect(page.locator('.closure-panel')).toContainText('Vous n’avez pas le droit de sortir le projet des archives.');
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' })).toHaveCount(0);
  await expect(api(page, 'projects.unarchive', { id: projet.id, rev: closed.rev + 1 })).rejects.toThrow();

  // Le compte qui a créé le projet et activé l'équipe (administrateur) : sort le projet des archives.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await retrouver();
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' })).toBeVisible();
  await page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' }).click();
  await expect(page.locator('.closure-panel').getByRole('heading', { name: /Clôture du projet/ })).toContainText('Clôturé');
  await app.close();
});
